"""
Routes /api/v1 des candidatures en ligne au Bootcamp Elle Fournit (note GCL-SITE-2026-11-EF, formulaire en huit etapes).

Candidate (toute session valide : la candidate est « inscrite sur la plateforme », quel que soit son profil) :
  GET    /elle-fournit/<campagne>                        etat de la periode, catalogue, ma candidature
  PATCH  /elle-fournit/<campagne>/candidature            enregistrer une etape (brouillon) ou modifier le dossier soumis
  POST   /elle-fournit/<campagne>/candidature/pieces     joindre une piece (multipart : file, slot)
  DELETE /elle-fournit/<campagne>/candidature/pieces/<id>
  POST   /elle-fournit/<campagne>/candidature/valider    « Soumettre ma candidature »
Equipe de selection (`elle-fournit:review` : responsable des jurys JURY_OFFICER et administration ; double
authentification exigee des roles internes ; donnees sensibles : `elle-fournit:sensitive`) :
  GET    /comite/elle-fournit/<campagne>/candidatures[.csv]
  GET    /comite/elle-fournit/<campagne>/candidatures-synthese.csv
  GET    /comite/elle-fournit/<campagne>/candidatures/<id>
  POST   /comite/elle-fournit/<campagne>/candidatures/<id>/statut
  GET    /comite/elle-fournit/<campagne>/candidatures/<id>/pieces/<piece_id>
Donneurs d'ordre (`elle-fournit:buyer-tools`) :
  GET    /donneur-ordre/elle-fournit/documents               calculateur TCO Elle Fournit (bibliotheque protegee)
"""

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.internal_access import InternalApiView
from core.openapi import api_doc, doc_serializer, envelope
from core.permissions import AUTHENTICATED
from core.validators import validate
from core.views import ApiView
from documents import library_files
from documents.programme_api import _file
from documents.reference_api import RubriqueItem, rubrique_items
from elle_fournit import catalog as cat
from elle_fournit import services
from elle_fournit.models import ApplicationStatus, Category, Edition

TAG = "Elle Fournit (candidate)"
TAG_COMMITTEE = "Elle Fournit (comité de sélection)"
REVIEW_PERMISSION = "elle-fournit:review"

CAMPAIGN = OpenApiParameter("campagne", OpenApiTypes.STR, OpenApiParameter.PATH, enum=sorted(cat.CAMPAIGNS), description="Campagne (2027).")
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la candidature.")
PIECE_ID = OpenApiParameter("piece_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la pièce.")
FILTERS = [
    OpenApiParameter("statut", OpenApiTypes.STR, enum=[s for s in ApplicationStatus.values if s != "DRAFT"], description="Statut (annexe C.4)."),
    OpenApiParameter("categorie", OpenApiTypes.STR, enum=list(cat.CATEGORIES), description="Catégorie A ou B."),
    OpenApiParameter("province", OpenApiTypes.STR, description="Province de résidence (libellé exact)."),
    OpenApiParameter("secteur", OpenApiTypes.STR, enum=list(cat.SECTEURS), description="Catégorie d'achats (annexe C.1)."),
    OpenApiParameter(
        "profil",
        OpenApiTypes.STR,
        enum=list(cat.INCLUSION_PROFILES),
        description="Profil d'inclusion ; handicap et autochtone : rôles `elle-fournit:sensitive`, liste seulement (jamais l'export).",
    ),
    OpenApiParameter(
        "edition",
        OpenApiTypes.STR,
        enum=list(cat.EDITIONS),
        description="KOLWEZI ou KINSHASA : candidates ayant choisi cette édition ou les deux ; LES_DEUX : celles qui ont choisi les deux.",
    ),
    OpenApiParameter("q", OpenApiTypes.STR, description="Recherche : N° de dossier, nom de la dirigeante ou de l'entreprise."),
]
BINARY = {(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Pièce déchiffrée.")}
CSV = {(200, "text/csv"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier CSV (séparateur « ; », UTF-8).")}

# --- Documentation des reponses ------------------------------------------------------------------------------------------

Window = doc_serializer(
    "ElleFournitWindow",
    {
        "phase": serializers.ChoiceField(choices=["BEFORE", "OPEN", "CLOSED"]),
        "isOpen": serializers.BooleanField(),
        "forced": serializers.BooleanField(help_text="Ouverture forcée par ELLE_FOURNIT_FORCE_OPEN (essai, démonstration)."),
        "opensAt": serializers.DateTimeField(),
        "closesAt": serializers.DateTimeField(),
        "opensLabel": serializers.CharField(),
        "closesLabel": serializers.CharField(),
        "resultsLabel": serializers.CharField(),
    },
)
Piece = doc_serializer(
    "ElleFournitPiece",
    {
        "id": serializers.UUIDField(),
        "slot": serializers.ChoiceField(choices=list(cat.SLOTS)),
        "slotLabel": serializers.CharField(),
        "sensitive": serializers.BooleanField(help_text="Pièce d'identité ou document fiscal ou social : réservé au comité."),
        "originalName": serializers.CharField(),
        "mimeType": serializers.CharField(),
        "sizeBytes": serializers.IntegerField(),
        "scanStatus": serializers.CharField(),
        "createdAt": serializers.DateTimeField(),
    },
)
Issue = doc_serializer(
    "ElleFournitIssue", {"field": serializers.CharField(), "step": serializers.IntegerField(), "message": serializers.CharField()}
)


def _application_fields() -> dict:
    return {
        "id": serializers.UUIDField(),
        "campaign": serializers.CharField(),
        "status": serializers.ChoiceField(choices=ApplicationStatus.values),
        "statusLabel": serializers.CharField(),
        "editable": serializers.BooleanField(help_text="La candidate peut encore modifier son dossier (jusqu'à la clôture)."),
        "reference": serializers.CharField(allow_null=True, help_text="Numéro de dossier (EF27-000001), attribué à la soumission."),
        "category": serializers.ChoiceField(choices=Category.values, allow_null=True),
        "edition": serializers.ChoiceField(choices=Edition.values, allow_null=True),
        "answers": serializers.JSONField(
            help_text=(
                "Réponses des étapes 2 à 8, par nom de champ (clés jamais converties) ; `horodatage` : moment où chaque case "
                "d'engagement a été cochée. Handicap et peuple autochtone : rendus à la candidate et aux seuls rôles autorisés."
            )
        ),
        "pieces": Piece(many=True),
        "issues": Issue(many=True, help_text="Ce qui reste à compléter ou empêche la validation (vide : prête)."),
        "submittedAt": serializers.DateTimeField(allow_null=True),
        "updatedAt": serializers.DateTimeField(),
    }


Application = doc_serializer("ElleFournitApplication", _application_fields())
Overview = doc_serializer(
    "ElleFournitOverview",
    {
        "campaign": serializers.CharField(),
        "title": serializers.CharField(),
        "window": Window(),
        "account": doc_serializer(
            "ElleFournitAccount", {"fullName": serializers.CharField(), "email": serializers.CharField(), "phone": serializers.CharField()}
        )(),
        "catalog": serializers.JSONField(help_text="Catégories, éditions, rubriques de pièces, formats et taille admis."),
        "application": Application(allow_null=True),
    },
)
CommitteeItem = doc_serializer(
    "ElleFournitCommitteeItem",
    {
        "id": serializers.UUIDField(),
        "reference": serializers.CharField(),
        "status": serializers.ChoiceField(choices=ApplicationStatus.values),
        "statusLabel": serializers.CharField(),
        "category": serializers.ChoiceField(choices=Category.values),
        "edition": serializers.ChoiceField(choices=Edition.values),
        "leaderName": serializers.CharField(),
        "companyName": serializers.CharField(),
        "province": serializers.CharField(),
        "sector": serializers.CharField(),
        "sectorLabel": serializers.CharField(),
        "submittedAt": serializers.DateTimeField(),
        "inclusion": serializers.ListField(child=serializers.CharField(), help_text="Profils d'inclusion non sensibles."),
        "engagements": serializers.ListField(child=serializers.CharField(), help_text="Documents couverts par l'engagement clinique."),
        "piecesCount": serializers.IntegerField(),
        "possibleDuplicate": serializers.BooleanField(help_text="Même nom d'entreprise qu'une autre candidature validée."),
    },
)
CommitteeList = doc_serializer(
    "ElleFournitCommitteeList",
    {
        "campaign": serializers.CharField(),
        "title": serializers.CharField(),
        "window": Window(),
        "canSeeSensitive": serializers.BooleanField(),
        "counts": serializers.JSONField(help_text="Effectifs : total, par statut, par catégorie et par site, par profil d'inclusion."),
        "statuses": serializers.JSONField(),
        "items": CommitteeItem(many=True),
    },
)
CommitteeDetail = doc_serializer(
    "ElleFournitCommitteeDetail",
    {
        **_application_fields(),
        "canSeeSensitive": serializers.BooleanField(),
        "statusReason": serializers.CharField(),
        "history": serializers.JSONField(help_text="Changements de statut : statut, motif, auteur, date."),
        "accountEmail": serializers.CharField(),
        "accountName": serializers.CharField(),
        "leaderName": serializers.CharField(),
        "companyName": serializers.CharField(),
    },
)


class ElleFournitDraftInput(serializers.Serializer):
    category = serializers.ChoiceField(choices=Category.values, required=False, allow_null=True, allow_blank=True)
    edition = serializers.ChoiceField(choices=Edition.values, required=False, allow_null=True, allow_blank=True)
    answers = serializers.JSONField(
        required=False,
        help_text=(
            'Réponses modifiées, par nom de champ (clés jamais converties) ; null ou "" efface une réponse. '
            "Contrôle strict des types et des listes (400)."
        ),
    )


PieceForm = doc_serializer(
    "ElleFournitPieceForm",
    {
        "file": serializers.FileField(help_text="PDF ou image (JPEG, PNG) ; type réel vérifié sur le contenu ; 10 Mo au plus par fichier."),
        "slot": serializers.ChoiceField(choices=list(cat.SLOTS), help_text="Rubrique de l'étape 5."),
    },
)


# --- Candidate ----------------------------------------------------------------------------------------------------------


class CandidateView(ApiView):
    required_permission = AUTHENTICATED


class OverviewView(CandidateView):
    @api_doc(
        tag=TAG,
        operation_id="elleFournitOverview",
        summary="Ma candidature Elle Fournit",
        description=(
            "Session requise. Période de dépôt (heure de Kinshasa), catalogue du formulaire et candidature de l'appelante (null si aucune)."
        ),
        parameters=[CAMPAIGN],
        responses={200: envelope(Overview)},
        errors_=(404,),
    )
    def get(self, request, campagne):
        return Response({"data": services.overview(self.auth.user_id, campagne)})


class DraftView(CandidateView):
    @api_doc(
        tag=TAG,
        operation_id="elleFournitSaveDraft",
        summary="Enregistrer le brouillon",
        description=(
            "Session requise. Crée le brouillon au premier appel (une candidature par compte et par campagne) ; seuls les champs "
            "envoyés changent. Dossier soumis : modifiable jusqu'à la clôture, chaque modification est journalisée et doit laisser "
            "le dossier complet (400 CANDIDATURE_A_COMPLETER, rien n'est changé) ; 409 DOUBLON. 409 hors période "
            "(CANDIDATURES_PAS_ENCORE_OUVERTES, CANDIDATURES_CLOSES) ou si l'équipe a déjà décidé (CANDIDATURE_NON_MODIFIABLE)."
        ),
        parameters=[CAMPAIGN],
        request=ElleFournitDraftInput,
        responses={200: envelope(Overview)},
        errors_=(404, 409),
    )
    def patch(self, request, campagne):
        data = validate(ElleFournitDraftInput, request.data)
        return Response({"data": services.save_draft(self.auth.user_id, campagne, data)})


class PiecesView(CandidateView):
    @api_doc(
        tag=TAG,
        operation_id="elleFournitAttachPiece",
        summary="Joindre une pièce",
        description=(
            "Session requise. Multipart : `file`, `slot`. PDF ou image uniquement, 10 Mo au plus (ELLE_FOURNIT_MAX_PIECE_MO ; 413 avec "
            "un message explicite au-delà) ; pièce neutralisée, chiffrée et analysée par l'antivirus (pipeline des documents), "
            "confidentielle. 5 fichiers au plus par rubrique."
        ),
        parameters=[CAMPAIGN],
        request={"multipart/form-data": PieceForm},
        responses={200: envelope(Overview)},
        errors_=(404, 409, 413),
    )
    def post(self, request, campagne):
        slot = str(request.data.get("slot") or "")
        return Response({"data": services.attach_piece(self.auth.user_id, campagne, slot, request.FILES.get("file"))})


class PieceDetailView(CandidateView):
    @api_doc(
        tag=TAG,
        operation_id="elleFournitDetachPiece",
        summary="Retirer une pièce",
        description="Session requise ; journalisé. Dossier soumis : refusé (400) si le retrait le rendrait incomplet.",
        parameters=[CAMPAIGN, PIECE_ID],
        request=None,
        responses={200: envelope(Overview)},
        errors_=(404, 409),
    )
    def delete(self, request, campagne, piece_id):
        return Response({"data": services.detach_piece(self.auth.user_id, campagne, piece_id)})


class SubmitView(CandidateView):
    @api_doc(
        tag=TAG,
        operation_id="elleFournitSubmit",
        summary="Soumettre ma candidature",
        description=(
            "Session requise. Contrôle des champs obligatoires, des obligations par catégorie, des documents (dépôt ou engagement "
            "clinique) et des conditions d'éligibilité (400 CANDIDATURE_A_COMPLETER, `error.details.issues`) ; doublons : "
            "téléphone, courriel, numéros d'impôt, RCCM et d'identification nationale (409 DOUBLON). Attribue le numéro de dossier "
            "EF27-000001 et envoie l'accusé de réception par courriel et par SMS."
        ),
        parameters=[CAMPAIGN],
        request=None,
        responses={200: envelope(Overview)},
        errors_=(404, 409),
    )
    def post(self, request, campagne):
        return Response({"data": services.submit(self.auth.user_id, campagne)})


# --- Comite de selection ----------------------------------------------------------------------------------------------


class CommitteeView(InternalApiView):
    required_permission = REVIEW_PERMISSION


class CommitteeListView(CommitteeView):
    @api_doc(
        tag=TAG_COMMITTEE,
        operation_id="elleFournitCommitteeList",
        summary="Candidatures soumises",
        description=(
            f"`{REVIEW_PERMISSION}`. Dossiers soumis (jamais les brouillons), par ordre de dépôt, avec les effectifs par statut, "
            "catégorie, site et profil d'inclusion (handicap et autochtone : rôles autorisés seulement) ; aucune évaluation automatique."
        ),
        parameters=[CAMPAIGN, *FILTERS],
        responses={200: envelope(CommitteeList)},
        errors_=(404,),
    )
    def get(self, request, campagne):
        return Response({"data": services.committee_list(self.auth, campagne, request.query_params)})


class CommitteeExportView(CommitteeView):
    @api_doc(
        tag=TAG_COMMITTEE,
        operation_id="elleFournitCommitteeExport",
        summary="Exporter les candidatures (CSV)",
        description=(
            f"`{REVIEW_PERMISSION}`. Mêmes filtres que la liste ; réponses non sensibles et nombre de pièces par rubrique. Jamais "
            "de données sensibles (filtre handicap ou autochtone refusé, 400). Journalisé."
        ),
        parameters=[CAMPAIGN, *FILTERS],
        responses=CSV,
        errors_=(404,),
    )
    def get(self, request, campagne):
        content = services.committee_csv(self.auth, campagne, request.query_params)
        return _csv_response(content, f"candidatures-elle-fournit-{services.get_campaign(campagne).code}.csv")


def _csv_response(content: bytes, filename: str) -> HttpResponse:
    response = HttpResponse(content, content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


class CommitteeSummaryExportView(CommitteeView):
    @api_doc(
        tag=TAG_COMMITTEE,
        operation_id="elleFournitCommitteeSummaryExport",
        summary="Synthèse agrégée (CSV)",
        description=(
            f"`{REVIEW_PERMISSION}`. Effectifs des dossiers soumis par catégorie et site, statut, province, secteur et profil "
            "d'inclusion, sans aucune donnée nominative ; handicap et peuple autochtone pour les rôles `elle-fournit:sensitive` "
            "seulement. Journalisé."
        ),
        parameters=[CAMPAIGN],
        responses=CSV,
        errors_=(404,),
    )
    def get(self, request, campagne):
        content = services.committee_summary_csv(self.auth, campagne, request.query_params)
        return _csv_response(content, f"synthese-elle-fournit-{services.get_campaign(campagne).code}.csv")


class CommitteeDetailView(CommitteeView):
    @api_doc(
        tag=TAG_COMMITTEE,
        operation_id="elleFournitCommitteeDetail",
        summary="Dossier d'une candidate",
        description=(
            f"`{REVIEW_PERMISSION}`. Réponses, pièces, historique des statuts ; handicap et peuple autochtone seulement pour les "
            "rôles `elle-fournit:sensitive`. Lecture journalisée."
        ),
        parameters=[CAMPAIGN, ID],
        responses={200: envelope(CommitteeDetail)},
        errors_=(404,),
    )
    def get(self, request, campagne, id):
        return Response({"data": services.committee_detail(self.auth, campagne, id)})


class ElleFournitStatusInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=ApplicationStatus.values, help_text="Tout statut sauf DRAFT (400).")
    reason = serializers.CharField(max_length=2000, help_text="Motif du changement (obligatoire), conservé dans l'historique.")


class CommitteeStatusView(CommitteeView):
    @api_doc(
        tag=TAG_COMMITTEE,
        operation_id="elleFournitCommitteeStatus",
        summary="Changer le statut d'un dossier",
        description=(
            f"`{REVIEW_PERMISSION}`. Statuts de l'annexe C.4 (sauf Brouillon), motif obligatoire ; historique et journal. "
            "Phase 1 : aucun envoi automatique (modèles de messages par statut en phase 2)."
        ),
        parameters=[CAMPAIGN, ID],
        request=ElleFournitStatusInput,
        responses={200: envelope(CommitteeDetail)},
        errors_=(404, 409),
    )
    def post(self, request, campagne, id):
        data = validate(ElleFournitStatusInput, request.data)
        return Response({"data": services.change_status(self.auth, campagne, id, data)})


class CommitteePieceView(CommitteeView):
    @api_doc(
        tag=TAG_COMMITTEE,
        operation_id="elleFournitCommitteePiece",
        summary="Pièce d'une candidature",
        description=f"`{REVIEW_PERMISSION}`. Contenu déchiffré (pièce analysée par l'antivirus) ; chaque lecture est journalisée.",
        parameters=[CAMPAIGN, ID, PIECE_ID],
        responses=BINARY,
        errors_=(404,),
    )
    def get(self, request, campagne, id, piece_id):
        data, mime, name = services.committee_piece(self.auth, campagne, id, piece_id)
        return _file(data, mime, name)


# --- Donneurs d'ordre : calculateur TCO Elle Fournit -----------------------------------------------------------------


class BuyerDocumentsView(ApiView):
    required_permission = "elle-fournit:buyer-tools"

    @api_doc(
        tag="Elle Fournit (donneurs d'ordre)",
        operation_id="elleFournitBuyerDocuments",
        summary="Rubrique Elle Fournit des donneurs d'ordre",
        description=(
            "`elle-fournit:buyer-tools` (PRINCIPAL, ADMIN). Calculateur TCO Elle Fournit (classeur GCL-EF-CL-2026-03), servi "
            "chiffré par la bibliothèque protégée (GET /bibliotheque/code/<code>/fichier), jamais sous /public."
        ),
        responses={200: envelope(RubriqueItem, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        return Response({"data": rubrique_items(library_files.RUBRIQUE_ELLE_FOURNIT_DONNEURS)})
