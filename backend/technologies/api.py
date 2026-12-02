"""Routes /api/v1 du Guichet international : espace du detenteur de technologie et administration."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.openapi import api_doc, envelope
from core.validators import validate
from core.views import ApiView
from technologies import schemas as s
from technologies import services
from technologies.models import DocumentKind, HolderType, LicenceType, PatentStatus, ReviewDecision, Sector, TechnologyStatus

HOLDER_PERMISSION = "technology:submit-own"
ADMIN_PERMISSION = "technology:review"
ID_PARAM = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la fiche technologie.")
NDA_GATE = "403 tant que l'accord de confidentialité en vigueur n'est pas signé."


def _text(max_length: int, **kwargs):
    return serializers.CharField(max_length=max_length, required=False, allow_blank=True, allow_null=True, **kwargs)


# --- Entrees ---------------------------------------------------------------------------------------


class ProfileInput(serializers.Serializer):
    full_name = serializers.CharField(min_length=2, max_length=200, required=False)
    phone = serializers.RegexField(r"^\+?[0-9\s-]{8,20}$", required=False, allow_blank=True)
    organization = _text(200, help_text="Entreprise, université, centre ou agence.")
    holder_type = serializers.ChoiceField(choices=HolderType.values, required=False, allow_null=True)
    country = _text(100)
    website = _text(255)
    function = _text(150, help_text="Fonction du signataire dans l'organisation.")
    description = _text(3000)


class NdaAcceptInput(serializers.Serializer):
    version = serializers.IntegerField(min_value=1, help_text="Numéro de la version lue (doit être la version en vigueur, 409 sinon).")
    signature_name = serializers.CharField(min_length=2, max_length=200, help_text="Nom complet saisi, valant signature.")
    accept = serializers.BooleanField(help_text="Doit valoir `true`.")

    def validate_accept(self, value):
        if value is not True:
            raise serializers.ValidationError("L'accord doit être accepté.")
        return value


class TechnologyDraftInput(serializers.Serializer):
    """Champs de la fiche FE-GCL-BREVET-2026 ; tous facultatifs (enregistrement automatique du brouillon)."""

    title = _text(220)
    description = _text(8000, help_text="Description de la technologie ou du procédé.")
    trl = serializers.IntegerField(min_value=1, max_value=9, required=False, allow_null=True, help_text="Maturité (TRL 1 à 9).")
    maturity_evidence = _text(5000, help_text="Preuves de maturité : exploitation en conditions réelles, essais, certifications.")
    applications = _text(5000)
    sectors = serializers.ListField(child=serializers.ChoiceField(choices=Sector.values), max_length=6, required=False)
    industrial_references = _text(5000)
    patent_status = serializers.ChoiceField(choices=PatentStatus.values, required=False, allow_null=True)
    patent_title = _text(300)
    patent_number = _text(100)
    patent_countries = serializers.ListField(child=serializers.CharField(max_length=100), max_length=40, required=False)
    licence_conditions = _text(5000, help_text="Conditions de licence et de transfert envisagées.")
    transfer_support = _text(5000, help_text="Assistance technique et formation proposées.")


class DocumentAttachInput(serializers.Serializer):
    document_id = serializers.UUIDField(help_text="Pièce déposée par POST /documents (analyse antivirale).")
    kind = serializers.ChoiceField(choices=DocumentKind.values, default=DocumentKind.OTHER)


class LicenceInput(serializers.Serializer):
    licence_type = serializers.ChoiceField(choices=LicenceType.values, required=False)
    territory = _text(200)
    duration = _text(200)
    upfront_fee = _text(200)
    royalties = _text(300)
    technical_assistance = _text(3000)
    training = _text(3000)
    other_conditions = _text(3000)
    submit = serializers.BooleanField(default=False, help_text="`true` : transmet la proposition au Guichet (sinon brouillon).")


class ReviewInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=ReviewDecision.values)
    comment = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class MatchInput(serializers.Serializer):
    problem_id = serializers.UUIDField(help_text="Verrou publié (PUBLISHED, PUBLIC).")
    rationale = serializers.CharField(min_length=10, max_length=3000, help_text="Justification du rapprochement, lue par le détenteur.")


class ReportInput(serializers.Serializer):
    summary = serializers.CharField(min_length=20, max_length=5000, help_text="Synthèse du rapport d'appariement.")


class NdaPublishInput(serializers.Serializer):
    title = serializers.CharField(min_length=5, max_length=200)
    body = serializers.CharField(min_length=50, max_length=30000)
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)


# --- Detenteur -------------------------------------------------------------------------------------


class HolderView(ApiView):
    required_permission = HOLDER_PERMISSION


class OverviewView(HolderView):
    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="detenteurOverview",
        summary="Vue d'ensemble de l'espace détenteur",
        description=f"Permission `{HOLDER_PERMISSION}`. Accord signé, profil complet, fiches et verrous rapprochés.",
        responses={200: envelope(s.HolderOverview)},
    )
    def get(self, request):
        return Response({"data": services.holder_overview(self.auth.user_id)})


class ProfileView(HolderView):
    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="detenteurProfileRetrieve",
        summary="Mon profil de détenteur",
        description=f"Permission `{HOLDER_PERMISSION}`.",
        responses={200: envelope(s.HolderProfileSchema)},
    )
    def get(self, request):
        return Response({"data": services.get_profile(self.auth.user_id)})

    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="detenteurProfileUpdate",
        summary="Modifier mon profil de détenteur",
        description=f"Permission `{HOLDER_PERMISSION}`. Champs absents inchangés ; journalisé.",
        request=ProfileInput,
        responses={200: envelope(s.HolderProfileSchema)},
    )
    def patch(self, request):
        return Response({"data": services.update_profile(self.auth.user_id, validate(ProfileInput, request.data))})


class NdaView(HolderView):
    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="detenteurNdaRetrieve",
        summary="Accord de confidentialité en vigueur",
        description=f"Permission `{HOLDER_PERMISSION}`. Texte de la version en vigueur et signatures de l'appelant.",
        responses={200: envelope(s.NdaStatus)},
    )
    def get(self, request):
        return Response({"data": services.nda_status(self.auth.user_id)})


class NdaAcceptView(HolderView):
    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="detenteurNdaAccept",
        summary="Signer l'accord de confidentialité",
        description=(
            f"Permission `{HOLDER_PERMISSION}`. Signature électronique simple (nom saisi, date, empreinte de l'IP), "
            "en ajout seul. 409 si `version` n'est pas la version en vigueur. Idempotent."
        ),
        request=NdaAcceptInput,
        responses={200: envelope(s.NdaStatus)},
        errors_=(409,),
    )
    def post(self, request):
        data = validate(NdaAcceptInput, request.data)
        return Response({"data": services.accept_nda(self.auth.user_id, version=data["version"], signature_name=data["signature_name"])})


class TechnologyListView(HolderView):
    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="technologiesList",
        summary="Mes fiches technologie",
        description=f"Permission `{HOLDER_PERMISSION}`.",
        responses={200: envelope(s.TechnologyListItem, many=True)},
    )
    def get(self, request):
        return Response({"data": services.list_own(self.auth.user_id)})

    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="technologiesCreate",
        summary="Créer une fiche technologie (brouillon)",
        description=f"Permission `{HOLDER_PERMISSION}`. {NDA_GATE}",
        request=TechnologyDraftInput,
        responses={201: OpenApiResponse(envelope(s.TechnologySchema), description="Brouillon créé.")},
    )
    def post(self, request):
        data = validate(TechnologyDraftInput, request.data)
        return Response({"data": services.create_draft(self.auth.user_id, data)}, status=201)


class TechnologyDetailView(HolderView):
    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="technologiesRetrieve",
        summary="Détail de ma fiche technologie",
        description=(
            f"Permission `{HOLDER_PERMISSION}` ; fiche de l'appelant uniquement (404 sinon). Commentaires du Guichet, "
            "rapport d'appariement une fois publié, proposition de conditions de licence."
        ),
        parameters=[ID_PARAM],
        responses={200: envelope(s.TechnologySchema)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.get_own(self.auth.user_id, id)})

    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="technologiesUpdate",
        summary="Enregistrer le brouillon",
        description=f"Permission `{HOLDER_PERMISSION}`. Brouillon uniquement (409 sinon). {NDA_GATE}",
        parameters=[ID_PARAM],
        request=TechnologyDraftInput,
        responses={200: envelope(s.TechnologySchema)},
        errors_=(404, 409),
    )
    def patch(self, request, id):
        data = validate(TechnologyDraftInput, request.data)
        return Response({"data": services.update_draft(self.auth.user_id, id, data)})


class TechnologySubmitView(HolderView):
    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="technologiesSubmit",
        summary="Soumettre la fiche au Guichet international",
        description=(
            f"Permission `{HOLDER_PERMISSION}`. {NDA_GATE} 400 si une rubrique obligatoire manque "
            "(`missingForSubmission`). Attribue la référence BREVET-AAAA-NNNN."
        ),
        parameters=[ID_PARAM],
        request=None,
        responses={200: envelope(s.TechnologySchema)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": services.submit(self.auth.user_id, id)})


class TechnologyDocumentsView(HolderView):
    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="technologiesDocumentAttach",
        summary="Joindre une pièce à la fiche",
        description=(
            f"Permission `{HOLDER_PERMISSION}`. {NDA_GATE} La pièce est déposée au préalable par POST /documents "
            "(chiffrement, analyse antivirale) par le même compte."
        ),
        parameters=[ID_PARAM],
        request=DocumentAttachInput,
        responses={200: envelope(s.TechnologySchema)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(DocumentAttachInput, request.data)
        return Response({"data": services.attach_document(self.auth.user_id, id, data["document_id"], data["kind"])})


class TechnologyDocumentDetailView(HolderView):
    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="technologiesDocumentDetach",
        summary="Retirer une pièce (brouillon)",
        description=f"Permission `{HOLDER_PERMISSION}`. Brouillon uniquement (409 sinon).",
        parameters=[ID_PARAM, OpenApiParameter("link_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Pièce jointe.")],
        responses={200: envelope(s.TechnologySchema)},
        errors_=(404, 409),
    )
    def delete(self, request, id, link_id):
        return Response({"data": services.detach_document(self.auth.user_id, id, link_id)})


class TechnologyLicenceView(HolderView):
    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="technologiesLicenceSave",
        summary="Proposition de conditions de licence",
        description=(
            f"Permission `{HOLDER_PERMISSION}`. {NDA_GATE} Enregistre la proposition (`submit: true` la transmet au "
            "Guichet). Les conditions définitives de chaque transfert sont définies au cas par cas."
        ),
        parameters=[ID_PARAM],
        request=LicenceInput,
        responses={200: envelope(s.TechnologySchema)},
        errors_=(404, 409),
    )
    def put(self, request, id):
        data = validate(LicenceInput, request.data)
        submit = data.pop("submit", False)
        return Response({"data": services.save_licence_proposal(self.auth.user_id, id, data, submit_proposal=submit)})


class CompatibleProblemsView(HolderView):
    @api_doc(
        tag=s.TAG_HOLDER,
        operation_id="detenteurCompatibleProblems",
        summary="Verrous compatibles avec mes technologies",
        description=(
            f"Permission `{HOLDER_PERMISSION}`. Verrous rapprochés par le Guichet (rapports publiés). Un verrou "
            "anonyme apparaît comme « Entreprise confidentielle »."
        ),
        responses={200: envelope(s.CompatibleProblem, many=True)},
    )
    def get(self, request):
        return Response({"data": services.compatible_problems(self.auth.user_id)})


# --- Administration --------------------------------------------------------------------------------


class AdminView(ApiView):
    required_permission = ADMIN_PERMISSION


class AdminTechnologyListView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminTechnologiesList",
        summary="Fiches technologie soumises",
        description=f"Permission `{ADMIN_PERMISSION}`. Sans filtre : toutes sauf les brouillons.",
        parameters=[OpenApiParameter("status", str, enum=TechnologyStatus.values, description="Filtre par statut.")],
        responses={200: envelope(s.AdminTechnologyItem, many=True)},
    )
    def get(self, request):
        return Response({"data": services.admin_list(request.query_params.get("status"))})


class AdminTechnologyDetailView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminTechnologiesRetrieve",
        summary="Détail d'une fiche technologie",
        description=f"Permission `{ADMIN_PERMISSION}`. Rapport d'appariement en préparation compris.",
        parameters=[ID_PARAM],
        responses={200: envelope(s.AdminTechnologyDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.admin_detail(id)})


class AdminTechnologyReviewView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminTechnologiesReview",
        summary="Examiner une fiche (décision, commentaire)",
        description=(
            f"Permission `{ADMIN_PERMISSION}`. UNDER_REVIEW : mise en examen ; CHANGES_REQUESTED : retour en brouillon "
            "pour compléments ; REJECTED : non retenue ; COMMENT : commentaire seul. Commentaire obligatoire sauf "
            "UNDER_REVIEW. Le détenteur est notifié."
        ),
        parameters=[ID_PARAM],
        request=ReviewInput,
        responses={200: envelope(s.AdminTechnologyDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(ReviewInput, request.data)
        return Response({"data": services.admin_review(self.auth.user_id, id, data["decision"], data.get("comment"))})


class AdminCandidateProblemsView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminTechnologiesCandidateProblems",
        summary="Verrous publiés proposables à l'appariement",
        description=f"Permission `{ADMIN_PERMISSION}`. Nom réel de l'entreprise, y compris pour un verrou anonyme.",
        parameters=[ID_PARAM],
        responses={200: envelope(s.CandidateProblem, many=True)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.admin_candidate_problems(id)})


class AdminMatchListView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminTechnologiesMatchAdd",
        summary="Rapprocher la technologie d'un verrou",
        description=(
            f"Permission `{ADMIN_PERMISSION}`. Appariement manuel, justifié ; invisible du détenteur tant que le "
            "rapport n'est pas publié. Un nouveau rapprochement du même verrou met à jour la justification."
        ),
        parameters=[ID_PARAM],
        request=MatchInput,
        responses={200: envelope(s.AdminTechnologyDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(MatchInput, request.data)
        return Response({"data": services.admin_add_match(self.auth.user_id, id, data["problem_id"], data["rationale"])})


class AdminMatchDetailView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminTechnologiesMatchRemove",
        summary="Retirer un rapprochement",
        description=f"Permission `{ADMIN_PERMISSION}`.",
        parameters=[ID_PARAM, OpenApiParameter("match_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Rapprochement.")],
        responses={200: envelope(s.AdminTechnologyDetail)},
        errors_=(404,),
    )
    def delete(self, request, id, match_id):
        return Response({"data": services.admin_remove_match(self.auth.user_id, id, match_id)})


class AdminReportView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminTechnologiesReportPublish",
        summary="Publier le rapport d'appariement",
        description=(
            f"Permission `{ADMIN_PERMISSION}`. Synthèse obligatoire ; au moins un verrou rapproché (409 sinon). La fiche "
            "passe au statut MATCHED et le détenteur est notifié. Republier met à jour la synthèse."
        ),
        parameters=[ID_PARAM],
        request=ReportInput,
        responses={200: envelope(s.AdminTechnologyDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(ReportInput, request.data)
        return Response({"data": services.admin_publish_report(self.auth.user_id, id, data["summary"])})


class AdminNdaView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminNdaVersionsList",
        summary="Versions de l'accord de confidentialité",
        description=f"Permission `{ADMIN_PERMISSION}`.",
        responses={200: envelope(s.NdaVersionAdminItem, many=True)},
    )
    def get(self, request):
        return Response({"data": services.admin_list_nda_versions()})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminNdaVersionsPublish",
        summary="Publier une nouvelle version de l'accord",
        description=(
            f"Permission `{ADMIN_PERMISSION}`. La nouvelle version entre en vigueur immédiatement ; les versions "
            "précédentes restent consultables et ne sont jamais modifiées. Chaque détenteur doit signer la nouvelle "
            "version avant tout nouveau dépôt."
        ),
        request=NdaPublishInput,
        responses={201: OpenApiResponse(envelope(s.NdaVersionSchema), description="Version publiée.")},
    )
    def post(self, request):
        data = validate(NdaPublishInput, request.data)
        return Response({"data": services.admin_publish_nda(self.auth.user_id, **data)}, status=201)
