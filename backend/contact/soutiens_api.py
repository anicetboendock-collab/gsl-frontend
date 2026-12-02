"""
Routes /api/v1 des fiches Contributeur santé (FE-GCL-CONTRIBUTEUR-SANTE-2026) et Partenaire/Sponsor
(FE-GCL-PARTENAIRE-2026).

Public : POST /formulaires/contribution-sante, GET /formulaires/contribution-sante/parametres (seuils),
GET /formulaires/contribution-sante/contributeurs (liste publique, consentement de la section 7),
GET /formulaires/contribution-sante/attestation (PDF par lien signe), POST /formulaires/partenaire-sponsor,
GET/POST /formulaires/pieces (depot par lien signe). Memes protections que les autres formulaires
(ALTCHA, limites par route et par IP, champ piege, consentement, cles inconnues refusees).

Administration : `soutiens:manage` ; coordonnees de versement dechiffrees : `soutiens:bank-details`.
"""

from django.conf import settings
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework.response import Response

from contact import soutiens_catalog as cat
from contact import soutiens_schemas as s
from contact import soutiens_services as services
from contact.api import PROTECTION, PUBLIC_READ_LIMIT, PublicSubmitView, _file_response
from contact.inputs import StrictSerializer, patch_text
from contact.services import guard_public_submission
from contact.soutiens_inputs import (
    AdminPiecesUploadForm,
    ContributionDecisionInput,
    HealthContributionInput,
    PartnerApplicationInput,
    PartnerDecisionInput,
    PiecesUploadForm,
    ThresholdsInput,
)
from core.errors import ForbiddenError, PayloadTooLargeError, ValidationError
from core.openapi import Message, api_doc, envelope
from core.validators import validate
from core.views import ApiView

LIST_LIMIT = 500
ID_PARAM = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant du dossier.")
TOKEN_PARAM = OpenApiParameter("jeton", str, required=True, description="Jeton signe du lien recu par courriel.")


def _read_upload(request):
    try:
        content_length = int(request.META.get("CONTENT_LENGTH") or 0)
    except ValueError:
        content_length = 0
    if content_length > settings.MAX_UPLOAD_SIZE_BYTES:
        raise PayloadTooLargeError()
    upload = request.FILES.get("file")
    if upload is None:
        raise ValidationError("Aucun fichier fourni.")
    if upload.size > settings.MAX_UPLOAD_SIZE_BYTES:
        raise PayloadTooLargeError()
    return upload


# --- Public : Contributeur santé ----------------------------------------------------------------------------


class ContributionSubmitView(PublicSubmitView):
    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="formulairesContributionSanteCreate",
        summary="Fiche d'enregistrement Contributeur (Soutenir la Santé)",
        description=(
            "FE-GCL-CONTRIBUTEUR-SANTE-2026, sans paiement (aucun mode de versement ni reference de transaction). "
            "Sections 4 et 5 obligatoires seulement si un seuil est fixe par GCL pour la devise et que le montant "
            "l'atteint (`enhancedRequired`) : 400 si l'origine des fonds manque alors. Les trois declarations sont "
            "obligatoires. N° de dossier FE-SANTE-AAAA-NNNNNN ; accuse de reception par courriel. " + PROTECTION
        ),
        request=HealthContributionInput,
        responses={201: OpenApiResponse(envelope(s.DossierReceipt), description="Dossier enregistre.")},
    )
    def post(self, request):
        data = validate(HealthContributionInput, request.data)
        if not guard_public_submission(data):
            return Response({"data": {"reference": services.fake_reference(cat.PREFIX_CONTRIBUTION), "enhanced_required": False}}, status=201)
        c = services.submit_contribution(data)
        return Response({"data": {"reference": c.reference, "enhanced_required": c.enhanced_required}}, status=201)


class ContributionSettingsView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_READ_LIMIT

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="formulairesContributionSanteSettings",
        summary="Seuils de la fiche Contributeur",
        description="Public, 60 requetes/min/IP. Liste vide tant que GCL n'a fixe aucun seuil : sections 4 et 5 facultatives.",
        responses={200: envelope(s.ContributionSettings)},
    )
    def get(self, request):
        return Response({"data": services.settings_json()})


class PublicContributorsView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_READ_LIMIT

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="formulairesContributionSanteContributors",
        summary="Liste publique des contributeurs de la campagne",
        description=(
            "Public, 60 requetes/min/IP. Seuls les contributeurs ayant consenti a figurer nommement (section 7), dossier "
            "recevable. Nom et annee seulement : aucun montant, aucune coordonnee."
        ),
        responses={200: envelope(s.PublicContributor, many=True)},
    )
    def get(self, request):
        return Response({"data": services.public_contributors()})


class AttestationDownloadView(ApiView):
    public = True
    anonymous_rate_limit = (30, 60)

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="formulairesContributionSanteAttestation",
        summary="Telecharger son attestation de don (lien signe)",
        description="Public, 30 requetes/min/IP. Lien recu par courriel (30 jours). 404 si le jeton est invalide ou expire.",
        parameters=[TOKEN_PARAM],
        responses={(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="PDF de l'attestation.")},
        errors_=(404,),
    )
    def get(self, request):
        from documents import official_pdf

        doc = services.resolve_attestation(request.query_params.get("jeton"))
        return _file_response(official_pdf.build_pdf(doc), "application/pdf", official_pdf.filename(doc))


# --- Public : Partenaire et sponsor ----------------------------------------------------------------------------


class PartnerSubmitView(PublicSubmitView):
    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="formulairesPartenaireSponsorCreate",
        summary="Fiche d'enregistrement Partenaire et Sponsor",
        description=(
            "FE-GCL-PARTENAIRE-2026, sections 1 a 11. Section 5 obligatoire pour un soutien financier ou en nature ; "
            "section 9 (coordonnees de versement) obligatoire pour un soutien financier et ignoree sinon, chiffree au "
            "repos. Declarations de la section 7 et des quatre engagements obligatoires. Les documents (section 10) "
            "sont demandes ensuite par GCL (lien signe). N° de dossier FE-PART-AAAA-NNNNNN. " + PROTECTION
        ),
        request=PartnerApplicationInput,
        responses={201: OpenApiResponse(envelope(s.DossierReceipt), description="Dossier enregistre.")},
    )
    def post(self, request):
        data = validate(PartnerApplicationInput, request.data)
        if not guard_public_submission(data):
            return Response({"data": {"reference": services.fake_reference(cat.PREFIX_PARTNER)}}, status=201)
        p = services.submit_partner(data)
        return Response({"data": {"reference": p.reference}}, status=201)


# --- Public : pieces par lien signe ------------------------------------------------------------------------------


class PiecesView(ApiView):
    public = True
    anonymous_rate_limit = (20, 600)

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="formulairesPiecesStatus",
        summary="Pieces attendues d'un dossier (lien signe)",
        description="Public, 20 requetes / 10 min / IP. 404 si le lien est invalide, expire (14 jours) ou remplace.",
        parameters=[TOKEN_PARAM],
        responses={200: envelope(s.PiecesStatus)},
        errors_=(404,),
    )
    def get(self, request):
        return Response({"data": services.pieces_status(request.query_params.get("jeton"))})

    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="formulairesPiecesUpload",
        summary="Deposer une piece (lien signe)",
        description=(
            "Public, 20 requetes / 10 min / IP. Multipart : `jeton`, `categorie`, `file` (50 Mo au plus). Le fichier est "
            "verifie (type reel), neutralise, chiffre et analyse par l'antivirus comme toute piece. 10 pieces au plus par "
            "dossier (409 au-dela)."
        ),
        request={"multipart/form-data": PiecesUploadForm},
        responses={201: OpenApiResponse(envelope(s.PiecesStatus), description="Piece enregistree.")},
        errors_=(404, 409, 413),
    )
    def post(self, request):
        upload = _read_upload(request)
        status = services.upload_piece(request.data.get("jeton"), request.data.get("categorie") or "", upload.read(), upload.name)
        return Response({"data": status}, status=201)


# --- Administration ----------------------------------------------------------------------------------------------


class AdminView(ApiView):
    required_permission = "soutiens:manage"


ADM_PARAM = OpenApiParameter(
    "admissibility", str, enum=["EN_ATTENTE", *cat.Admissibility.values], description="Recevabilite (EN_ATTENTE : non examine)."
)
Q_PARAM = OpenApiParameter("q", str, description="Recherche : nom, courriel ou N° de dossier.")
CONTRIBUTION_PARAMS = [
    ADM_PARAM,
    OpenApiParameter("contributorType", str, enum=cat.ContributorType.values, description="Type de contributeur."),
    OpenApiParameter("allocation", str, enum=cat.Allocation.values, description="Affectation souhaitee."),
    OpenApiParameter("enhanced", str, enum=["true", "false"], description="Sections 4 et 5 obligatoires (palier renforce)."),
    Q_PARAM,
]
PARTNER_PARAMS = [
    ADM_PARAM,
    OpenApiParameter("partnerType", str, enum=cat.PartnerType.values, description="Type de partenaire."),
    OpenApiParameter("engagementLevel", str, enum=cat.EngagementLevel.values, description="Niveau d'engagement souhaite."),
    OpenApiParameter("financial", str, enum=["true", "false"], description="Soutien financier."),
    Q_PARAM,
]


class PiecesRequestInput(StrictSerializer):
    message = patch_text(1000)


class AdminContributionListView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContributionsSanteList",
        summary="Lister les fiches Contributeur santé",
        description=f"Permission `soutiens:manage`. {LIST_LIMIT} dossiers au plus, les plus recents d'abord.",
        parameters=CONTRIBUTION_PARAMS,
        responses={200: envelope(s.ContributionSchema, many=True)},
    )
    def get(self, request):
        qs = services.list_contributions(request.query_params)[:LIST_LIMIT]
        return Response({"data": [services.contribution_json(c, full=False) for c in qs]})


class AdminContributionExportView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContributionsSanteExport",
        summary="Exporter les fiches Contributeur santé en CSV",
        description="Permission `soutiens:manage`. Memes filtres que la liste ; point-virgule, UTF-8 avec BOM, formules neutralisees.",
        parameters=CONTRIBUTION_PARAMS,
        responses={(200, "text/csv"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier CSV.")},
    )
    def get(self, request):
        return _file_response(services.contributions_csv(request.query_params), "text/csv; charset=utf-8", "contributeurs-sante.csv")


class AdminContributionSettingsView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContributionsSanteSettings",
        summary="Seuils des sections 4 et 5",
        description="Permission `soutiens:manage`.",
        responses={200: envelope(s.ContributionSettings)},
    )
    def get(self, request):
        return Response({"data": services.settings_json()})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContributionsSanteSettingsUpdate",
        summary="Fixer les seuils des sections 4 et 5",
        description=(
            "Permission `soutiens:manage`. Un seuil par devise ; liste vide : aucun seuil (sections 4 et 5 facultatives). "
            "Applique aux nouveaux dossiers seulement (le palier calcule est fige a l'enregistrement). Journalise."
        ),
        request=ThresholdsInput,
        responses={200: envelope(s.ContributionSettings)},
    )
    def put(self, request):
        data = validate(ThresholdsInput, request.data)
        return Response({"data": services.update_thresholds(data["thresholds"], self.auth.user_id)})


class AdminContributionDetailView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContributionSanteDetail",
        summary="Detail d'une fiche Contributeur santé",
        description="Permission `soutiens:manage`.",
        parameters=[ID_PARAM],
        responses={200: envelope(s.ContributionSchema)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.contribution_json(services.get_contribution(id))})


class AdminContributionDecisionView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContributionSanteDecide",
        summary="Cadre reserve a GCL : decision sur une fiche Contributeur",
        description=(
            "Permission `soutiens:manage`. Recevabilite, palier applique, verification de l'origine des fonds, attestation "
            "(« Oui » seulement par l'emission), affectation confirmee, suite donnee. Journalise ; le contributeur est "
            "prevenu par courriel si la recevabilite change (`notify`). 409 si le dossier est anonymise."
        ),
        parameters=[ID_PARAM],
        request=ContributionDecisionInput,
        responses={200: envelope(s.ContributionSchema)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(ContributionDecisionInput, request.data)
        return Response({"data": services.contribution_json(services.decide_contribution(id, data, self.auth.user_id))})


class AdminContributionAttestationView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminContributionSanteAttestation",
        summary="Emettre l'attestation de don",
        description=(
            "Permissions `soutiens:manage` et `official-document:issue`. Dossier recevable seulement ; une seule attestation "
            "par dossier (409). Document officiel « Attestation de don », verifiable sur /verifier sans aucun montant ; le "
            "contributeur recoit par courriel le code de verification et un lien signe vers le PDF (30 jours)."
        ),
        parameters=[ID_PARAM],
        request=None,
        responses={201: OpenApiResponse(envelope(s.ContributionSchema), description="Attestation emise.")},
        errors_=(404, 409),
    )
    def post(self, request, id):
        if not self.auth.has("official-document:issue"):
            raise ForbiddenError("Permission manquante : official-document:issue")
        return Response({"data": services.contribution_json(services.issue_attestation(id, self.auth.user_id))}, status=201)


def _pieces_views(kind: str, op: str):
    class RequestView(AdminView):
        @api_doc(
            tag=s.TAG_ADMIN,
            operation_id=f"admin{op}PiecesRequest",
            summary="Demander les pieces jointes au deposant",
            description=(
                "Permission `soutiens:manage`. Envoie au deposant un lien signe (14 jours) pour deposer les pieces de la fiche ; "
                "toute nouvelle demande invalide le lien precedent. Journalise."
            ),
            parameters=[ID_PARAM],
            request=PiecesRequestInput,
            responses={200: OpenApiResponse(envelope(Message), description="Lien envoye.")},
            errors_=(404, 409),
        )
        def post(self, request, id):
            data = validate(PiecesRequestInput, request.data or {})
            services.request_pieces(kind, id, self.auth.user_id, data.get("message") or "")
            return Response({"data": {"message": "Le lien de dépôt a été envoyé au déposant."}})

    class UploadView(AdminView):
        @api_doc(
            tag=s.TAG_ADMIN,
            operation_id=f"admin{op}PiecesUpload",
            summary="Ajouter une piece recue par un autre canal",
            description=(
                "Permission `soutiens:manage`. Multipart : `categorie`, `file` (50 Mo au plus) ; meme chaine de controle que "
                "toute piece."
            ),
            parameters=[ID_PARAM],
            request={"multipart/form-data": AdminPiecesUploadForm},
            responses={201: OpenApiResponse(envelope(s.Attachment), description="Piece ajoutee.")},
            errors_=(404, 409, 413),
        )
        def post(self, request, id):
            upload = _read_upload(request)
            services.admin_upload_piece(kind, id, request.data.get("categorie") or "", upload.read(), upload.name, self.auth.user_id)
            dossier = services._get(kind, id)
            return Response({"data": services._attachments_json(dossier)[-1]}, status=201)

    RequestView.__name__ = RequestView.__qualname__ = f"Admin{op}PiecesRequestView"
    UploadView.__name__ = UploadView.__qualname__ = f"Admin{op}PiecesUploadView"
    return RequestView, UploadView


AdminContributionPiecesRequestView, AdminContributionPiecesUploadView = _pieces_views(cat.DossierKind.CONTRIBUTION, "ContributionSante")
AdminPartnerPiecesRequestView, AdminPartnerPiecesUploadView = _pieces_views(cat.DossierKind.PARTENAIRE, "PartenaireSponsor")


class AdminPartnerListView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminPartenairesSponsorsList",
        summary="Lister les fiches Partenaire et Sponsor",
        description=f"Permission `soutiens:manage`. {LIST_LIMIT} dossiers au plus. Coordonnees bancaires jamais incluses.",
        parameters=PARTNER_PARAMS,
        responses={200: envelope(s.PartnerSchema, many=True)},
    )
    def get(self, request):
        qs = services.list_partners(request.query_params)[:LIST_LIMIT]
        return Response({"data": [services.partner_json(p, full=False) for p in qs]})


class AdminPartnerExportView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminPartenairesSponsorsExport",
        summary="Exporter les fiches Partenaire et Sponsor en CSV",
        description="Permission `soutiens:manage`. Sans coordonnees bancaires (seulement « fournies » et les 4 derniers caracteres).",
        parameters=PARTNER_PARAMS,
        responses={(200, "text/csv"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier CSV.")},
    )
    def get(self, request):
        return _file_response(services.partners_csv(request.query_params), "text/csv; charset=utf-8", "partenaires-sponsors.csv")


class AdminPartnerDetailView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminPartenaireSponsorDetail",
        summary="Detail d'une fiche Partenaire et Sponsor",
        description="Permission `soutiens:manage`. Coordonnees de versement masquees (route dediee).",
        parameters=[ID_PARAM],
        responses={200: envelope(s.PartnerSchema)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.partner_json(services.get_partner(id))})


class AdminPartnerPaymentView(ApiView):
    required_permission = "soutiens:bank-details"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminPartenaireSponsorPaymentDetails",
        summary="Coordonnees de versement dechiffrees",
        description="Permission `soutiens:bank-details`. Chaque lecture est journalisee. 404 si aucune coordonnee.",
        parameters=[ID_PARAM],
        responses={200: envelope(s.PaymentDetails)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.payment_details(id, self.auth.user_id)})


class AdminPartnerDecisionView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminPartenaireSponsorDecide",
        summary="Cadre reserve a GCL : decision sur une fiche Partenaire",
        description=(
            "Permission `soutiens:manage`. Recevabilite, niveau d'engagement confirme, verification reputationnelle (reserves "
            "a preciser), conflit d'interets juge bloquant (incompatible avec « Recevable »), suite donnee. Journalise ; le "
            "candidat est prevenu par courriel si la recevabilite change."
        ),
        parameters=[ID_PARAM],
        request=PartnerDecisionInput,
        responses={200: envelope(s.PartnerSchema)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(PartnerDecisionInput, request.data)
        return Response({"data": services.partner_json(services.decide_partner(id, data, self.auth.user_id))})

