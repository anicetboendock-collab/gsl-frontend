"""
Routes /api/v1 de la Reserve des ingenieurs du transfert technologique (note GCL-SITE-2026-11-RIT, livrable du 30 novembre).

Ingenieur (`reserve-ingenieurs:apply`, role RESERVE_ENGINEER seulement) :
  GET    /reserve-ingenieurs/mon-dossier                       tableau de bord : dossier, etapes, pieces, PME, catalogue
  PATCH  /reserve-ingenieurs/mon-dossier                       enregistrer une etape (brouillon) ou corriger le dossier inscrit
  POST   /reserve-ingenieurs/mon-dossier/pieces                joindre une piece (multipart : file, slot ; PDF, 10 Mo)
  GET    /reserve-ingenieurs/mon-dossier/pieces/<id>           consulter sa piece (journalise)
  DELETE /reserve-ingenieurs/mon-dossier/pieces/<id>
  POST   /reserve-ingenieurs/mon-dossier/soumettre             soumettre : statut « Inscrit », accuse de reception
  GET    /reserve-ingenieurs/mon-dossier/export                exporter ses donnees (JSON)
  POST   /reserve-ingenieurs/mon-dossier/suppression           demander la suppression de ses donnees
Administration (`reserve-ingenieurs:review`, ADMIN ; circuit de verification complet le 15 janvier 2027) :
  GET    /admin/reserve-ingenieurs/dossiers                    liste paginee des dossiers soumis
  GET    /admin/reserve-ingenieurs/dossiers/<id>               dossier (lecture journalisee)
  GET    /admin/reserve-ingenieurs/dossiers/<id>/pieces/<pid>  piece dechiffree (lecture journalisee)
  GET    /admin/reserve-ingenieurs/pme                         fiches PME (compteur de recommandations, exclusions)
  POST   /admin/reserve-ingenieurs/pme/exclusion               exclure une PME ou lever l'exclusion (motif)
"""

import json

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.internal_access import InternalApiView
from core.openapi import api_doc, doc_serializer, envelope
from core.serialization import to_json_value
from core.validators import validate
from core.views import ApiView
from documents.programme_api import _file
from reserve_ingenieurs import catalog as cat
from reserve_ingenieurs import services
from reserve_ingenieurs.models import EngineerStatus

TAG = "Réserve des ingénieurs (ingénieur)"
TAG_ADMIN = "Réserve des ingénieurs (administration)"
APPLY = "reserve-ingenieurs:apply"
REVIEW = "reserve-ingenieurs:review"

PIECE_ID = OpenApiParameter("piece_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la pièce.")
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant du dossier.")
BINARY = {(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Pièce déchiffrée (PDF).")}

# --- Documentation des reponses ------------------------------------------------------------------------------------------

Piece = doc_serializer(
    "ReserveIngenieurPiece",
    {
        "id": serializers.UUIDField(),
        "slot": serializers.ChoiceField(choices=list(cat.SLOTS)),
        "slotLabel": serializers.CharField(),
        "originalName": serializers.CharField(),
        "mimeType": serializers.CharField(),
        "sizeBytes": serializers.IntegerField(),
        "scanStatus": serializers.CharField(),
        "createdAt": serializers.DateTimeField(),
    },
)
Issue = doc_serializer(
    "ReserveIngenieurIssue", {"field": serializers.CharField(), "step": serializers.IntegerField(), "message": serializers.CharField()}
)
Step = doc_serializer(
    "ReserveIngenieurStep", {"step": serializers.IntegerField(), "label": serializers.CharField(), "complete": serializers.BooleanField()}
)
PathStep = doc_serializer(
    "ReserveIngenieurPathStep",
    {
        "status": serializers.ChoiceField(choices=EngineerStatus.values),
        "label": serializers.CharField(),
        "reached": serializers.BooleanField(),
        "current": serializers.BooleanField(),
    },
)
History = doc_serializer(
    "ReserveIngenieurStatusChange",
    {
        "fromStatus": serializers.ChoiceField(choices=EngineerStatus.values),
        "toStatus": serializers.ChoiceField(choices=EngineerStatus.values),
        "toStatusLabel": serializers.CharField(),
        "reason": serializers.CharField(),
        "changedBy": serializers.CharField(required=False, help_text="Administration seulement."),
        "createdAt": serializers.DateTimeField(),
    },
)
RecommendationState = doc_serializer(
    "ReserveIngenieurRecommendationState",
    {
        "state": serializers.ChoiceField(choices=["A_COMPLETER", "BROUILLON", "EN_ATTENTE", "CONFIRMEE", "NON_CONFIRMEE"]),
        "label": serializers.CharField(),
        "companyName": serializers.CharField(),
        "letterUploaded": serializers.BooleanField(),
    },
)


def _dossier_fields() -> dict:
    return {
        "id": serializers.UUIDField(),
        "status": serializers.ChoiceField(choices=EngineerStatus.values),
        "statusLabel": serializers.CharField(),
        "editable": serializers.BooleanField(help_text="L'ingénieur peut encore corriger son dossier (Brouillon ou Inscrit)."),
        "reference": serializers.CharField(allow_null=True, help_text="Numéro de dossier (RIT-000001), attribué à la soumission."),
        "canal": serializers.CharField(help_text="Canal d'arrivée (?canal= des QR codes), premier canal reçu."),
        "answers": serializers.JSONField(
            help_text=(
                "Réponses de la fiche FE-GCL-INGENIEUR-2026 par nom de champ (clés jamais converties) ; `horodatage` : moment où "
                "chaque case (consentement, déclarations, engagements) a été cochée, et `engagement_signe`."
            )
        ),
        "pieces": Piece(many=True),
        "issues": Issue(many=True, help_text="Ce qui reste à compléter ou empêche la soumission (vide : prêt)."),
        "steps": Step(many=True),
        "path": PathStep(many=True, help_text="Parcours Inscrit, Vérifié, Qualifié, Mobilisable, En mission, Référent."),
        "nextStep": serializers.CharField(),
        "recommendation": RecommendationState(),
        "history": History(many=True),
        "submittedAt": serializers.DateTimeField(allow_null=True),
        "updatedAt": serializers.DateTimeField(),
    }


Dossier = doc_serializer("ReserveIngenieurDossier", _dossier_fields())
Overview = doc_serializer(
    "ReserveIngenieurOverview",
    {
        "account": doc_serializer(
            "ReserveIngenieurAccount", {"fullName": serializers.CharField(), "email": serializers.CharField(), "phone": serializers.CharField()}
        )(),
        "window": serializers.JSONField(help_text="Ouverture des inscriptions (30 novembre 2026) et première vague."),
        "catalog": serializers.JSONField(help_text="Listes de la fiche, rubriques de pièces, format et taille admis, textes à signer."),
        "dossier": Dossier(allow_null=True),
        "deletionRequest": serializers.JSONField(allow_null=True, help_text="Demande de suppression en cours, le cas échéant."),
    },
)
AdminItem = doc_serializer(
    "ReserveIngenieurAdminItem",
    {
        "id": serializers.UUIDField(),
        "reference": serializers.CharField(),
        "status": serializers.ChoiceField(choices=EngineerStatus.values),
        "statusLabel": serializers.CharField(),
        "fullName": serializers.CharField(),
        "sex": serializers.CharField(),
        "province": serializers.CharField(),
        "sectors": serializers.ListField(child=serializers.CharField()),
        "sectorLabels": serializers.ListField(child=serializers.CharField()),
        "diplomaLevel": serializers.CharField(),
        "pmeName": serializers.CharField(),
        "pmeExcluded": serializers.BooleanField(),
        "recommendationState": serializers.CharField(),
        "piecesCount": serializers.IntegerField(),
        "canal": serializers.CharField(),
        "submittedAt": serializers.DateTimeField(),
    },
)
AdminList = doc_serializer(
    "ReserveIngenieurAdminList",
    {
        "counts": serializers.JSONField(help_text="Brouillons, dossiers soumis, effectifs par statut."),
        "statuses": serializers.JSONField(),
        "page": serializers.IntegerField(),
        "pageSize": serializers.IntegerField(),
        "pages": serializers.IntegerField(),
        "total": serializers.IntegerField(),
        "items": AdminItem(many=True),
    },
)
AdminDetail = doc_serializer(
    "ReserveIngenieurAdminDetail",
    {
        **_dossier_fields(),
        "accountEmail": serializers.CharField(),
        "accountName": serializers.CharField(),
        "statusReason": serializers.CharField(),
        "pme": serializers.JSONField(allow_null=True, help_text="Fiche PME : compteur de recommandations, exclusion, confirmation, alertes."),
        "dataRequests": serializers.JSONField(),
    },
)
Pme = doc_serializer(
    "ReserveIngenieurPme",
    {
        "id": serializers.UUIDField(),
        "name": serializers.CharField(),
        "rccm": serializers.CharField(),
        "idNat": serializers.CharField(),
        "taxNumber": serializers.CharField(),
        "recommendationsCount": serializers.IntegerField(),
        "excluded": serializers.BooleanField(),
        "excludedReason": serializers.CharField(),
        "excludedAt": serializers.DateTimeField(allow_null=True),
    },
)
PmeList = doc_serializer(
    "ReserveIngenieurPmeList",
    {"page": serializers.IntegerField(), "pages": serializers.IntegerField(), "total": serializers.IntegerField(), "items": Pme(many=True)},
)


class ReserveIngenieurDraftInput(serializers.Serializer):
    answers = serializers.JSONField(
        required=False,
        help_text='Réponses modifiées, par nom de champ (clés jamais converties) ; null ou "" efface une réponse. Contrôle strict (400).',
    )
    canal = serializers.CharField(
        max_length=40, required=False, allow_blank=True, help_text="Canal d'arrivée (?canal=) ; le premier est conservé."
    )


PieceForm = doc_serializer(
    "ReserveIngenieurPieceForm",
    {
        "file": serializers.FileField(help_text="PDF uniquement (type réel vérifié sur le contenu), 10 Mo au plus."),
        "slot": serializers.ChoiceField(choices=list(cat.SLOTS)),
    },
)


class ReserveIngenieurDeletionInput(serializers.Serializer):
    message = serializers.CharField(max_length=2000, required=False, allow_blank=True)


class ReserveIngenieurExclusionInput(serializers.Serializer):
    rccm = serializers.CharField(max_length=60)
    raison_sociale = serializers.CharField(
        max_length=200, required=False, allow_blank=True, help_text="Requise si la PME n'est pas encore connue."
    )
    exclue = serializers.BooleanField(help_text="Vrai : exclure ; faux : lever l'exclusion.")
    motif = serializers.CharField(max_length=2000)


# --- Ingenieur ----------------------------------------------------------------------------------------------------------


class EngineerView(ApiView):
    required_permission = APPLY


class OverviewView(EngineerView):
    @api_doc(
        tag=TAG,
        operation_id="reserveIngenieurOverview",
        summary="Mon dossier de la Réserve",
        description=f"`{APPLY}`. Tableau de bord : statut et étapes restantes, pièces, état de la recommandation de la PME, catalogue.",
        responses={200: envelope(Overview)},
    )
    def get(self, request):
        return Response({"data": services.overview(self.auth.user_id)})

    @api_doc(
        tag=TAG,
        operation_id="reserveIngenieurSaveDraft",
        summary="Enregistrer une étape",
        description=(
            f"`{APPLY}`. Crée le brouillon au premier appel (un dossier par compte) ; seuls les champs envoyés changent. Dossier "
            "Inscrit : correction journalisée, le dossier doit rester complet (400 DOSSIER_A_COMPLETER) ; PME exclue : 409 "
            "PME_EXCLUE. Après le début de la vérification : 409 DOSSIER_NON_MODIFIABLE."
        ),
        request=ReserveIngenieurDraftInput,
        responses={200: envelope(Overview)},
        errors_=(409,),
    )
    def patch(self, request):
        data = validate(ReserveIngenieurDraftInput, request.data)
        return Response({"data": services.save_draft(self.auth.user_id, data)})


class PiecesView(EngineerView):
    @api_doc(
        tag=TAG,
        operation_id="reserveIngenieurAttachPiece",
        summary="Joindre une pièce",
        description=(
            f"`{APPLY}`. Multipart `file`, `slot`. PDF uniquement (400 sinon), 10 Mo au plus (413 avec un message explicite) ; "
            "pièce neutralisée, chiffrée et analysée par l'antivirus, confidentielle. 3 fichiers au plus par rubrique."
        ),
        request={"multipart/form-data": PieceForm},
        responses={200: envelope(Overview)},
        errors_=(409, 413),
    )
    def post(self, request):
        return Response({"data": services.attach_piece(self.auth.user_id, str(request.data.get("slot") or ""), request.FILES.get("file"))})


class PieceDetailView(EngineerView):
    @api_doc(
        tag=TAG,
        operation_id="reserveIngenieurOwnPiece",
        summary="Consulter ma pièce",
        description=f"`{APPLY}`. Contenu déchiffré de sa propre pièce ; lecture journalisée.",
        parameters=[PIECE_ID],
        responses=BINARY,
        errors_=(404,),
    )
    def get(self, request, piece_id):
        data, mime, name = services.own_piece(self.auth.user_id, piece_id)
        return _file(data, mime, name)

    @api_doc(
        tag=TAG,
        operation_id="reserveIngenieurDetachPiece",
        summary="Retirer une pièce",
        description=f"`{APPLY}`. Journalisé. Dossier Inscrit : refusé (400) si le retrait le rendrait incomplet.",
        parameters=[PIECE_ID],
        request=None,
        responses={200: envelope(Overview)},
        errors_=(404, 409),
    )
    def delete(self, request, piece_id):
        return Response({"data": services.detach_piece(self.auth.user_id, piece_id)})


class SubmitView(EngineerView):
    @api_doc(
        tag=TAG,
        operation_id="reserveIngenieurSubmit",
        summary="Soumettre mon dossier",
        description=(
            f"`{APPLY}`. Contrôle des champs, des formats (RCCM, numéros de la PME), des pièces (lettre de la PME obligatoire), "
            "de l'engagement signé, du consentement et des déclarations (400 DOSSIER_A_COMPLETER, `error.details.issues`) ; PME "
            "exclue : 409 PME_EXCLUE ; avant le 30 novembre 2026 : 409 INSCRIPTIONS_PAS_ENCORE_OUVERTES. Statut « Inscrit », "
            "numéro RIT-000001, fiche PME créée ou rattachée (même RCCM), accusé de réception par courriel et dans la plateforme."
        ),
        request=None,
        responses={200: envelope(Overview)},
        errors_=(404, 409),
    )
    def post(self, request):
        return Response({"data": services.submit(self.auth.user_id)})


class ExportView(EngineerView):
    @api_doc(
        tag=TAG,
        operation_id="reserveIngenieurExport",
        summary="Exporter mes données",
        description=f"`{APPLY}`. Fichier JSON : compte, réponses, pièces (métadonnées), historique des statuts, demandes. Journalisé.",
        responses={(200, "application/json"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier JSON en pièce jointe.")},
    )
    def get(self, request):
        content = json.dumps(services.export_own(self.auth.user_id), default=to_json_value, ensure_ascii=False, indent=2).encode("utf-8")
        response = HttpResponse(content, content_type="application/json; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="mes-donnees-reserve-ingenieurs.json"'
        response["Cache-Control"] = "no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response


class DeletionView(EngineerView):
    @api_doc(
        tag=TAG,
        operation_id="reserveIngenieurDeletionRequest",
        summary="Demander la suppression de mes données",
        description=(
            f"`{APPLY}`. Demande enregistrée et transmise à protection.donnees@generationcontenulocal.cd ; traitée sous réserve "
            "des obligations légales (politique GCL-PDS-2026-01). 409 si une demande est déjà en cours."
        ),
        request=ReserveIngenieurDeletionInput,
        responses={200: envelope(Overview)},
        errors_=(409,),
    )
    def post(self, request):
        data = validate(ReserveIngenieurDeletionInput, request.data)
        return Response({"data": services.request_deletion(self.auth.user_id, data.get("message") or "")})


# --- Administration ---------------------------------------------------------------------------------------------------------


class AdminView(InternalApiView):
    required_permission = REVIEW


class AdminListView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="reserveIngenieurAdminList",
        summary="Dossiers soumis",
        description=f"`{REVIEW}`. Dossiers soumis (jamais les brouillons), du plus récent au plus ancien, 50 par page (100 au plus).",
        parameters=[
            OpenApiParameter("statut", OpenApiTypes.STR, enum=list(services.TEAM_STATUSES), description="Statut (chapitre 4)."),
            OpenApiParameter("province", OpenApiTypes.STR, description="Province de résidence (libellé exact)."),
            OpenApiParameter("secteur", OpenApiTypes.STR, enum=list(cat.SECTEURS), description="Secteur de compétence."),
            OpenApiParameter("q", OpenApiTypes.STR, description="Numéro de dossier exact, nom du candidat ou de la PME."),
            OpenApiParameter("page", OpenApiTypes.INT, description="Page (1 par défaut)."),
            OpenApiParameter("page_size", OpenApiTypes.INT, description="Lignes par page (50 par défaut, 100 au plus)."),
        ],
        responses={200: envelope(AdminList)},
    )
    def get(self, request):
        return Response({"data": services.admin_list(request.query_params)})


class AdminDetailView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="reserveIngenieurAdminDetail",
        summary="Dossier d'un ingénieur",
        description=f"`{REVIEW}`. Réponses, pièces, recommandation et fiche PME, historique des statuts. Lecture journalisée.",
        parameters=[ID],
        responses={200: envelope(AdminDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.admin_detail(self.auth, id)})


class AdminPieceView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="reserveIngenieurAdminPiece",
        summary="Pièce d'un dossier",
        description=f"`{REVIEW}`. Contenu déchiffré (pièce analysée par l'antivirus) ; chaque lecture est journalisée.",
        parameters=[ID, PIECE_ID],
        responses=BINARY,
        errors_=(404,),
    )
    def get(self, request, id, piece_id):
        data, mime, name = services.admin_piece(self.auth, id, piece_id)
        return _file(data, mime, name)


class AdminPmeListView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="reserveIngenieurAdminPmes",
        summary="Fiches PME",
        description=f"`{REVIEW}`. Fiches PME uniques (RCCM), compteur de recommandations, exclusions ; 50 par page.",
        parameters=[
            OpenApiParameter("q", OpenApiTypes.STR, description="Raison sociale ou RCCM."),
            OpenApiParameter("exclues", OpenApiTypes.STR, enum=["1"], description="1 : PME exclues seulement."),
            OpenApiParameter("page", OpenApiTypes.INT, description="Page."),
        ],
        responses={200: envelope(PmeList)},
    )
    def get(self, request):
        return Response({"data": services.admin_pmes(request.query_params)})


class AdminPmeExclusionView(AdminView):
    @api_doc(
        tag=TAG_ADMIN,
        operation_id="reserveIngenieurAdminPmeExclusion",
        summary="Exclure une PME",
        description=(
            f"`{REVIEW}`. Marque une PME « exclue » (recommandation fausse ou de complaisance) ou lève l'exclusion, avec motif ; "
            "fiche créée si le RCCM n'est pas encore connu. Les nouvelles recommandations d'une PME exclue sont bloquées. Journalisé."
        ),
        request=ReserveIngenieurExclusionInput,
        responses={200: envelope(Pme)},
    )
    def post(self, request):
        data = validate(ReserveIngenieurExclusionInput, request.data)
        return Response({"data": services.admin_set_exclusion(self.auth, data)})
