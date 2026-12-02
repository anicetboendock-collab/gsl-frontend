"""
Routes des agents KYU : /kyu/webauthn/*, /kyu/revue/*, /kyu/supervision/*, /kyu/tableau-de-bord, /kyu/admin/*.

Chaque route de revue verifie, dans l'ordre : permission RBAC du role, absence du role
ADMIN, approbation du role par un autre superviseur (403 KYU_AGENT_NOT_APPROVED), cle
WebAuthn enregistree (403 WEBAUTHN_ENROLLMENT_REQUIRED) et presentee dans la session
(403 WEBAUTHN_REQUIRED).
"""

from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.errors import CodedError, ValidationError
from core.openapi import Message, api_doc, envelope
from core.storage import retrieve_decrypted_document
from core.validators import LowerEmailField, validate
from core.views import ApiView
from kyu import admin_services, agents, exclusions, media, params, review, webauthn_auth
from kyu import schemas as s
from kyu.enums import (
    AppealDecision,
    CounterDecision,
    GridPoint,
    GridVerdict,
    PieceKind,
    RejectReason,
    ReviewDecision,
)
from kyu.models import KyuDossier

DOSSIER_ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant du dossier KYU.")


def _state(d: KyuDossier) -> dict:
    d.refresh_from_db()
    return {"id": str(d.id), "reference": d.reference, "status": d.status, "locked_until": d.locked_until, "proposal": d.proposal or None}


class ReviewerView(ApiView):
    required_permission = "kyu:review"
    kyu_gate_exempt = True
    supervisor_only = False

    def reviewer(self) -> agents.Reviewer:
        return agents.require_reviewer(self.auth, supervisor=self.supervisor_only)


class SupervisorView(ReviewerView):
    required_permission = "kyu:supervise"
    supervisor_only = True


# --- WebAuthn (KYU-SEC-05) -------------------------------------------------------------------------


class WebAuthnBase(ApiView):
    required_permission = "kyu:review"

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if self.auth and self.auth.is_admin():
            raise CodedError(403, "KYU_ACCESS_DENIED", "L'administrateur n'a pas accès au KYU.")


class KyuCredentialInput(serializers.Serializer):
    credential = serializers.CharField(
        max_length=20000, help_text="`JSON.stringify(PublicKeyCredential)` (champs en base64url), transmis en chaîne pour rester intact."
    )
    name = serializers.CharField(max_length=80, required=False, allow_blank=True)


class WebAuthnRegisterOptionsView(WebAuthnBase):
    @api_doc(
        tag=s.TAG_KYU_WEBAUTHN,
        operation_id="kyuWebauthnRegisterOptions",
        summary="Options d'enregistrement d'une clé de sécurité",
        description=(
            "Première clé : après connexion. Clé supplémentaire : session déjà vérifiée par clé (403 WEBAUTHN_REQUIRED). Avec "
            "KYU_WEBAUTHN_CROSS_PLATFORM_ONLY (défaut), seules les clés physiques sont demandées. Aucun corps."
        ),
        request=None,
        responses={200: envelope(s.WebAuthnOptions)},
    )
    def post(self, request):
        return Response({"data": {"public_key": webauthn_auth.registration_options(self.auth)}})


class WebAuthnRegisterView(WebAuthnBase):
    @api_doc(
        tag=s.TAG_KYU_WEBAUTHN,
        operation_id="kyuWebauthnRegister",
        summary="Enregistrer une clé de sécurité",
        description="Vérifie la réponse de `navigator.credentials.create()` (400 WEBAUTHN_INVALID). Tracé au journal d'audit.",
        request=KyuCredentialInput,
        responses={201: OpenApiResponse(envelope(s.WebAuthnKey), description="Clé enregistrée.")},
    )
    def post(self, request):
        data = validate(KyuCredentialInput, request.data)
        record = webauthn_auth.register_credential(self.auth, data["credential"], data.get("name") or "")
        return Response({"data": next(k for k in webauthn_auth.list_credentials(self.auth.user_id) if k["id"] == str(record.id))}, status=201)


class WebAuthnAuthOptionsView(WebAuthnBase):
    @api_doc(
        tag=s.TAG_KYU_WEBAUTHN,
        operation_id="kyuWebauthnAuthOptions",
        summary="Options de présentation de la clé",
        description="403 WEBAUTHN_ENROLLMENT_REQUIRED si aucune clé n'est enregistrée. Aucun corps.",
        request=None,
        responses={200: envelope(s.WebAuthnOptions)},
    )
    def post(self, request):
        return Response({"data": {"public_key": webauthn_auth.authentication_options(self.auth)}})


class WebAuthnAuthView(WebAuthnBase):
    @api_doc(
        tag=s.TAG_KYU_WEBAUTHN,
        operation_id="kyuWebauthnAuthenticate",
        summary="Présenter la clé de sécurité",
        description=(
            "Vérifie l'assertion ; la session courante est alors habilitée aux routes de revue "
            "pendant KYU_WEBAUTHN_SESSION_HOURS (12 h)."
        ),
        request=KyuCredentialInput,
        responses={200: envelope(s.WebAuthnVerified)},
    )
    def post(self, request):
        data = validate(KyuCredentialInput, request.data)
        return Response({"data": webauthn_auth.authenticate(self.auth, data["credential"])})


class WebAuthnKeysView(WebAuthnBase):
    @api_doc(
        tag=s.TAG_KYU_WEBAUTHN,
        operation_id="kyuWebauthnKeys",
        summary="Mes clés de sécurité",
        responses={200: envelope(s.WebAuthnKey, many=True)},
    )
    def get(self, request):
        return Response({"data": webauthn_auth.list_credentials(self.auth.user_id)})


# --- Revue -------------------------------------------------------------------------------------------------


class QueueView(ReviewerView):
    @api_doc(
        tag=s.TAG_KYU_REVIEW,
        operation_id="kyuReviewQueue",
        summary="État de la file (compteurs)",
        description="KYU-REV-03 : aucun dossier ne peut être choisi ; seulement des compteurs et le dossier déjà verrouillé.",
        responses={200: envelope(s.QueueOverview)},
    )
    def get(self, request):
        return Response({"data": review.queue_overview(self.reviewer())})


class TakeNextView(ReviewerView):
    @api_doc(
        tag=s.TAG_KYU_REVIEW,
        operation_id="kyuReviewTakeNext",
        summary="Prendre le dossier suivant (T3)",
        description=(
            "Dossiers en escalade d'abord, puis échéance SLA la plus proche ; un superviseur reçoit d'abord sa file (alertes "
            "exclusion, dépassements). Verrouille le dossier DUREE_VERROU (prolongé par chaque action). Renvoie le dossier déjà "
            "verrouillé s'il y en a un ; `data` nul si la file est vide. Aucun corps."
        ),
        request=None,
        responses={200: envelope(s.ReviewerDossier)},
    )
    def post(self, request):
        reviewer = self.reviewer()
        d = review.take_next(reviewer)
        return Response({"data": review.reviewer_view(d, reviewer) if d else None})


class ReviewDossierView(ReviewerView):
    @api_doc(
        tag=s.TAG_KYU_REVIEW,
        operation_id="kyuReviewDossier",
        summary="Détail d'un dossier",
        description="Détenteur du verrou ou superviseur (403 KYU_LOCK_REQUIRED / KYU_ACCESS_DENIED). Alertes en tête. Consultation tracée.",
        parameters=[DOSSIER_ID],
        responses={200: envelope(s.ReviewerDossier)},
        errors_=(404,),
    )
    def get(self, request, id):
        reviewer = self.reviewer()
        return Response({"data": review.reviewer_view(review.get_for_reviewer(reviewer, id), reviewer)})


class LockView(ReviewerView):
    @api_doc(
        tag=s.TAG_KYU_REVIEW,
        operation_id="kyuReviewLockRenew",
        summary="Prolonger le verrou",
        parameters=[DOSSIER_ID],
        request=None,
        responses={200: envelope(s.DossierState)},
        errors_=(404,),
    )
    def post(self, request, id):
        return Response({"data": _state(review.renew_lock(self.reviewer(), id))})

    @api_doc(
        tag=s.TAG_KYU_REVIEW,
        operation_id="kyuReviewLockRelease",
        summary="Rendre le dossier à la file (T4)",
        parameters=[DOSSIER_ID],
        responses={200: Message},
        errors_=(404,),
    )
    def delete(self, request, id):
        review.release_lock(self.reviewer(), id)
        return Response({"message": "Dossier rendu à la file."})


class KyuConflictInput(serializers.Serializer):
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True)


class ConflictView(ReviewerView):
    @api_doc(
        tag=s.TAG_KYU_REVIEW,
        operation_id="kyuReviewDeclareConflict",
        summary="Se déclarer en conflit d'intérêts (KYU-ACT-02)",
        description="Le dossier revient dans la file (T4) et devient définitivement inaccessible à l'agent.",
        parameters=[DOSSIER_ID],
        request=KyuConflictInput,
        responses={200: Message},
        errors_=(404,),
    )
    def post(self, request, id):
        review.declare_conflict(self.reviewer(), id, validate(KyuConflictInput, request.data).get("reason") or "")
        return Response({"message": "Conflit d'intérêts enregistré."})


class KyuGridInput(serializers.Serializer):
    verdict = serializers.ChoiceField(choices=GridVerdict.values)
    comment = serializers.CharField(max_length=2000, required=False, allow_blank=True, help_text="Obligatoire si NON_CONFORME.")


class GridView(ReviewerView):
    @api_doc(
        tag=s.TAG_KYU_REVIEW,
        operation_id="kyuReviewGridPoint",
        summary="Renseigner un point de la grille (G1 à G8)",
        description="KYU-REV-06 : Conforme ou Non conforme ; commentaire obligatoire si Non conforme. Chaque point est tracé.",
        parameters=[DOSSIER_ID, OpenApiParameter("point", str, OpenApiParameter.PATH, enum=GridPoint.values, description="Point de grille.")],
        request=KyuGridInput,
        responses={200: envelope(s.GridEntry)},
        errors_=(404,),
    )
    def put(self, request, id, point):
        if point not in GridPoint.values:
            raise ValidationError("Point de grille inconnu.")
        data = validate(KyuGridInput, request.data)
        entry = review.set_grid_point(self.reviewer(), id, point, data["verdict"], data.get("comment") or "")
        return Response({"data": {"point": entry.point, "verdict": entry.verdict, "comment": entry.comment, "updated_at": entry.updated_at}})


class KyuAlertReviewInput(serializers.Serializer):
    comment = serializers.CharField(min_length=5, max_length=2000)
    dismissed = serializers.BooleanField(help_text="Vrai : alerte jugée sans objet (« levée »).")


class AlertReviewView(ReviewerView):
    @api_doc(
        tag=s.TAG_KYU_REVIEW,
        operation_id="kyuReviewAlert",
        summary="Examiner et commenter une alerte (G8)",
        parameters=[DOSSIER_ID, OpenApiParameter("alert_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de l'alerte.")],
        request=KyuAlertReviewInput,
        responses={200: Message},
        errors_=(404,),
    )
    def post(self, request, id, alert_id):
        data = validate(KyuAlertReviewInput, request.data)
        review.review_alert(self.reviewer(), id, alert_id, data["comment"], data["dismissed"])
        return Response({"message": "Alerte examinée."})


class KyuDecisionInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=ReviewDecision.values)
    reason_code = serializers.ChoiceField(choices=RejectReason.values, required=False, help_text="Rejet : motif codé (KYU-REV-07).")
    comment = serializers.CharField(max_length=4000, required=False, allow_blank=True)
    is_fraud = serializers.BooleanField(required=False, help_text="Rejet pour fraude : inscription sur la liste d'exclusion à la confirmation.")
    pieces = serializers.ListField(child=serializers.ChoiceField(choices=PieceKind.values), required=False, max_length=7)


class DecisionView(ReviewerView):
    @api_doc(
        tag=s.TAG_KYU_REVIEW,
        operation_id="kyuReviewDecision",
        summary="Décider : valider, rejeter ou demander un complément",
        description=(
            "VALIDATE : grille entièrement conforme, alertes toutes levées, université vérifiée ; sans alerte -> VALIDATED (T8), "
            "avec alerte ou instruit par un superviseur -> À contre-valider (T9). REJECT : au moins un point non conforme, motif "
            "codé et commentaire -> À contre-valider (T9). REQUEST_COMPLEMENT : `pieces` listées, au plus MAX_COMPLEMENTS (T5, "
            "chronomètre suspendu). Codes : KYU_GRID_INCOMPLETE, KYU_ALERTS_UNREVIEWED, KYU_TRANSITION_FORBIDDEN (409)."
        ),
        parameters=[DOSSIER_ID],
        request=KyuDecisionInput,
        responses={200: envelope(s.DossierState)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": _state(review.decide(self.reviewer(), id, dict(validate(KyuDecisionInput, request.data))))})


class KyuRegistrarContactInput(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    role = serializers.CharField(max_length=120, required=False, allow_blank=True)
    email = serializers.EmailField(required=False)
    phone = serializers.CharField(max_length=30, required=False)


class KyuUniversityDecisionInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["CONFIRM", "REJECT"])
    source = serializers.CharField(
        min_length=5,
        max_length=1000,
        help_text=(
            "Source indépendante utilisée (liste officielle des établissements agréés, contact de "
            "l'administration...), jamais les coordonnées fournies par le demandeur."
        ),
    )
    registrar_contacts = KyuRegistrarContactInput(
        many=True, required=False, help_text="Contacts de la scolarité obtenus de la source indépendante (UNI-06)."
    )


class UniversityDecisionView(ReviewerView):
    @api_doc(
        tag=s.TAG_KYU_REVIEW,
        operation_id="kyuReviewUniversity",
        summary="Confirmer ou infirmer une fiche université nouvelle",
        description=(
            "KYU-UNI-03/04 : source indépendante notée. Confirmée -> VERIFIED (sélectionnable) "
            "; infirmée -> REJECTED et G7 non conforme."
        ),
        parameters=[DOSSIER_ID],
        request=KyuUniversityDecisionInput,
        responses={200: envelope(s.AdminUniversity)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        from core.serialization import model_dict

        university = review.decide_university(self.reviewer(), id, dict(validate(KyuUniversityDecisionInput, request.data)))
        return Response({"data": model_dict(university, exclude=("normalized_name",))})


class PieceRenderView(ReviewerView):
    @api_doc(
        tag=s.TAG_KYU_REVIEW,
        operation_id="kyuReviewPieceContent",
        summary="Afficher une pièce (filigranée) ou la vidéo",
        description=(
            "KYU-SEC-06/07/08 : images re-rendues en JPEG avec filigrane (nom du vérificateur + horodatage) ; PDF rendus page par "
            "page (`page`, en-tête `X-Page-Count`) ; vidéo diffusée telle quelle (filigrane à superposer par le front), avec "
            "prise en charge de `Range`. Toujours `Cache-Control: no-store`, `Content-Disposition: inline`. Chaque consultation "
            "est tracée avec le nom du vérificateur. 503 KYU_PDF_RENDER_UNAVAILABLE si poppler-utils manque sur le serveur."
        ),
        parameters=[
            DOSSIER_ID,
            OpenApiParameter("piece_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la pièce."),
            OpenApiParameter("page", int, required=False, description="PDF : page à rendre, à partir de 1."),
        ],
        responses={
            (200, "image/jpeg"): OpenApiResponse(OpenApiTypes.BINARY, description="Image ou page filigranée."),
            (206, "video/mp4"): OpenApiResponse(OpenApiTypes.BINARY, description="Plage de la vidéo (MP4 ou WebM)."),
        },
        errors_=(404, 409),
    )
    def get(self, request, id, piece_id):
        reviewer = self.reviewer()
        d, piece = review.piece_for_reviewer(reviewer, id, piece_id)
        data = retrieve_decrypted_document(piece.storage_key)
        if piece.kind == PieceKind.VIDEO:
            return self._video(request, reviewer, d, piece, data)
        page = None
        if piece.mime_type == "application/pdf":
            count = media.pdf_page_count(data)
            try:
                page = max(1, min(int(request.query_params.get("page") or 1), count))
            except ValueError:
                page = 1
            try:
                image = media.render_pdf_page(data, page)
            except media.PdfRenderUnavailable as exc:
                raise CodedError(503, "KYU_PDF_RENDER_UNAVAILABLE", str(exc)) from exc
        else:
            image, count = data, None
        body = media.watermark_image(image, media.watermark_text(reviewer.user.full_name, timezone.now()))
        review.audit_piece_view(reviewer, d, piece, page)
        response = self._headers(HttpResponse(body, content_type="image/jpeg"))
        if count is not None:
            response["X-Page-Count"] = str(count)
        return response

    def _video(self, request, reviewer, d, piece, data):
        size = len(data)
        start, end, status = 0, size - 1, 200
        header = request.META.get("HTTP_RANGE", "")
        if header.startswith("bytes="):
            try:
                first, _, last = header[6:].split(",")[0].partition("-")
                start = int(first) if first else max(0, size - int(last))
                end = min(int(last), size - 1) if first and last else size - 1
                status = 206
            except ValueError:
                start, end, status = 0, size - 1, 200
        if start == 0:
            review.audit_piece_view(reviewer, d, piece, None)  # une trace par lecture, pas par plage
        response = self._headers(HttpResponse(data[start : end + 1], status=status, content_type=piece.mime_type))
        response["Accept-Ranges"] = "bytes"
        if status == 206:
            response["Content-Range"] = f"bytes {start}-{end}/{size}"
        return response

    @staticmethod
    def _headers(response):
        response["Cache-Control"] = "no-store, private"
        response["Content-Disposition"] = "inline"
        response["X-Content-Type-Options"] = "nosniff"
        return response


# --- Supervision -----------------------------------------------------------------------------------------


class SupervisionQueueView(SupervisorView):
    @api_doc(
        tag=s.TAG_KYU_SUPERVISION,
        operation_id="kyuSupervisionQueue",
        summary="Files du superviseur",
        description="À contre-valider, file superviseur (exclusion, dépassement SLA), escalades, dossiers en revue, recours en attente.",
        responses={200: envelope(s.SupervisionOverview)},
    )
    def get(self, request):
        return Response({"data": review.supervision_overview(self.reviewer())})


class KyuCounterInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=CounterDecision.values)
    comment = serializers.CharField(max_length=4000, required=False, allow_blank=True, help_text="Obligatoire pour RETURN.")


class CounterValidationView(SupervisorView):
    @api_doc(
        tag=s.TAG_KYU_SUPERVISION,
        operation_id="kyuSupervisionCounterValidate",
        summary="Contre-valider (T10, T11) ou renvoyer (T12)",
        description=(
            "Superviseur différent de l'instructeur (403 KYU_SAME_AGENT, KYU-ACT-01). CONFIRM : validation (T10) ou rejet (T11, "
            "liste d'exclusion si fraude). RETURN : retour en revue chez l'instructeur, commentaire obligatoire."
        ),
        parameters=[DOSSIER_ID],
        request=KyuCounterInput,
        responses={200: envelope(s.DossierState)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(KyuCounterInput, request.data)
        return Response({"data": _state(review.counter_validate(self.reviewer(), id, data["decision"], data.get("comment") or ""))})


class KyuReassignInput(serializers.Serializer):
    agent_id = serializers.UUIDField()


class ReassignView(SupervisorView):
    @api_doc(
        tag=s.TAG_KYU_SUPERVISION,
        operation_id="kyuSupervisionReassign",
        summary="Réaffecter un dossier à un agent",
        description=(
            "KYU-REV-03 : dossier soumis ou en revue, agent approuvé sans conflit ; un dossier "
            "de la file superviseur reste à un superviseur."
        ),
        parameters=[DOSSIER_ID],
        request=KyuReassignInput,
        responses={200: envelope(s.DossierState)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": _state(review.reassign(self.reviewer(), id, validate(KyuReassignInput, request.data)["agent_id"]))})


class KyuRevokeInput(serializers.Serializer):
    reason_code = serializers.ChoiceField(choices=RejectReason.values)
    comment = serializers.CharField(min_length=10, max_length=4000)


class RevokeView(SupervisorView):
    @api_doc(
        tag=s.TAG_KYU_SUPERVISION,
        operation_id="kyuSupervisionRevoke",
        summary="Révoquer un dossier validé (T13)",
        description=(
            "Fraude découverte après validation : liste d'exclusion, compte désactivé, toutes "
            "les sessions fermées immédiatement (KYU-ETA-02)."
        ),
        parameters=[DOSSIER_ID],
        request=KyuRevokeInput,
        responses={200: envelope(s.DossierState)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(KyuRevokeInput, request.data)
        return Response({"data": _state(review.revoke(self.reviewer(), id, data["reason_code"], data["comment"]))})


class KyuAppealDecisionInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=AppealDecision.values)
    comment = serializers.CharField(min_length=10, max_length=4000)
    agent_id = serializers.UUIDField(
        required=False, help_text="REOPEN : agent qui reprend le dossier (ni l'instructeur ni le contre-validateur)."
    )


class AppealDecisionView(SupervisorView):
    @api_doc(
        tag=s.TAG_KYU_SUPERVISION,
        operation_id="kyuSupervisionAppeal",
        summary="Trancher un recours",
        description=(
            "MAINTAIN : rejet maintenu. REOPEN : retour en revue (transition T14, ajout) chez un autre "
            "agent. Superviseur ni instructeur ni contre-validateur."
        ),
        parameters=[DOSSIER_ID],
        request=KyuAppealDecisionInput,
        responses={200: envelope(s.DossierState)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(KyuAppealDecisionInput, request.data)
        d = review.decide_appeal(self.reviewer(), id, data["decision"], data["comment"], data.get("agent_id"))
        return Response({"data": _state(d)})


class ExclusionListView(SupervisorView):
    @api_doc(
        tag=s.TAG_KYU_SUPERVISION,
        operation_id="kyuSupervisionExclusions",
        summary="Liste d'exclusion",
        description="Valeurs masquées (le rapprochement se fait sur empreinte HMAC).",
        parameters=[OpenApiParameter("includeRemoved", bool, required=False, description="Inclure les entrées retirées.")],
        responses={200: envelope(s.ExclusionEntry, many=True)},
    )
    def get(self, request):
        self.reviewer()
        return Response({"data": exclusions.list_entries(request.query_params.get("includeRemoved") == "true")})


class KyuReasonInput(serializers.Serializer):
    reason = serializers.CharField(min_length=10, max_length=2000)


class ExclusionRemoveView(SupervisorView):
    @api_doc(
        tag=s.TAG_KYU_SUPERVISION,
        operation_id="kyuSupervisionExclusionRemove",
        summary="Retirer une entrée de la liste d'exclusion (KYU-EXC-02)",
        parameters=[OpenApiParameter("entry_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de l'entrée.")],
        request=KyuReasonInput,
        responses={200: Message},
        errors_=(404, 409),
    )
    def post(self, request, entry_id):
        reviewer = self.reviewer()
        exclusions.remove_entry(entry_id, reviewer.id, validate(KyuReasonInput, request.data)["reason"])
        return Response({"message": "Entrée retirée."})


class AgentsView(SupervisorView):
    @api_doc(
        tag=s.TAG_KYU_SUPERVISION,
        operation_id="kyuSupervisionAgents",
        summary="Agents KYU et approbations",
        responses={200: envelope(s.Agent, many=True)},
    )
    def get(self, request):
        self.reviewer()
        return Response({"data": agents.list_agents()})


class AgentApproveView(SupervisorView):
    @api_doc(
        tag=s.TAG_KYU_SUPERVISION,
        operation_id="kyuSupervisionAgentApprove",
        summary="Approuver l'attribution d'un rôle KYU",
        description=(
            "Par un superviseur approuvé, différent du bénéficiaire ; tracé au journal d'audit. Tant qu'il "
            "n'est pas approuvé, le rôle n'ouvre aucune route de revue."
        ),
        parameters=[
            OpenApiParameter("assignment_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Attribution de rôle (UserRoleAssignment).")
        ],
        request=None,
        responses={200: envelope(s.Agent)},
        errors_=(404, 409),
    )
    def post(self, request, assignment_id):
        return Response({"data": agents.approve_assignment(assignment_id, self.reviewer())})


class DashboardView(ApiView):
    required_permission = "kyu:dashboard"

    @api_doc(
        tag=s.TAG_KYU_SUPERVISION,
        operation_id="kyuDashboard",
        summary="Tableau de bord SLA (KYU-SLA-04)",
        description=(
            "File, délai médian, part traitée dans le SLA, dossiers en dépassement. Superviseurs "
            "et administrateurs ; aucune donnée personnelle."
        ),
        parameters=[OpenApiParameter("jours", int, required=False, description="Fenêtre des décisions prises en compte (défaut 30).")],
        responses={200: envelope(s.Dashboard)},
    )
    def get(self, request):
        if not self.auth.is_admin():
            agents.require_reviewer(self.auth, supervisor=True)
        try:
            days = max(1, min(int(request.query_params.get("jours") or 30), 365))
        except ValueError:
            days = 30
        return Response({"data": review.dashboard(days)})


# --- Administration ----------------------------------------------------------------------------------------


class AdminView(ApiView):
    required_permission = "kyu:configure"


class ParametersView(AdminView):
    @api_doc(
        tag=s.TAG_KYU_ADMIN,
        operation_id="kyuAdminParameters",
        summary="Paramètres du KYU (section 12)",
        responses={200: envelope(s.Parameter, many=True)},
    )
    def get(self, request):
        return Response({"data": params.describe_params()})


class KyuParameterInput(serializers.Serializer):
    value = serializers.JSONField(help_text="Entier, liste (GESTES_VIDEO, TYPES_PIECE, NIVEAUX_TERMINAUX) ou null (durées « À définir »).")


class ParameterView(AdminView):
    @api_doc(
        tag=s.TAG_KYU_ADMIN,
        operation_id="kyuAdminParameterUpdate",
        summary="Modifier un paramètre",
        description="Effet immédiat, sans redéploiement ; ancienne et nouvelle valeur tracées (`kyu.parameter_changed`).",
        parameters=[OpenApiParameter("key", str, OpenApiParameter.PATH, description="Clé, ex. SLA_DECISION.")],
        request=KyuParameterInput,
        responses={200: envelope(s.Parameter)},
        errors_=(404,),
    )
    def patch(self, request, key):
        if "value" not in request.data:
            raise ValidationError("Champ `value` obligatoire.")
        return Response({"data": params.set_param(key, request.data["value"], self.auth.user_id)})


class KyuDivisionInput(serializers.Serializer):
    level = serializers.ChoiceField(choices=["PROVINCE", "VILLE", "TERRITOIRE", "COMMUNE", "SECTEUR", "CHEFFERIE"])
    name = serializers.CharField(min_length=2, max_length=120)
    code = serializers.CharField(max_length=40, required=False, allow_blank=True)
    parent_id = serializers.UUIDField(required=False)


class KyuDivisionUpdateInput(serializers.Serializer):
    name = serializers.CharField(min_length=2, max_length=120, required=False)
    code = serializers.CharField(max_length=40, required=False, allow_blank=True)
    is_active = serializers.BooleanField(required=False)
    to_validate = serializers.BooleanField(required=False)


class AdminDivisionsView(AdminView):
    @api_doc(
        tag=s.TAG_KYU_ADMIN,
        operation_id="kyuAdminDivisions",
        summary="Référentiel administratif (y compris inactif)",
        parameters=[OpenApiParameter("parentId", OpenApiTypes.UUID, required=False, description="Division parente ; sans : provinces.")],
        responses={200: envelope(s.Division, many=True)},
    )
    def get(self, request):
        try:
            return Response({"data": admin_services.list_divisions(request.query_params.get("parentId") or None, include_inactive=True)})
        except Exception:
            return Response({"data": []})

    @api_doc(
        tag=s.TAG_KYU_ADMIN,
        operation_id="kyuAdminDivisionCreate",
        summary="Ajouter une division administrative",
        request=KyuDivisionInput,
        responses={201: OpenApiResponse(envelope(s.Division), description="Division créée.")},
        errors_=(404, 409),
    )
    def post(self, request):
        return Response({"data": admin_services.create_division(dict(validate(KyuDivisionInput, request.data)), self.auth.user_id)}, status=201)


class AdminDivisionView(AdminView):
    @api_doc(
        tag=s.TAG_KYU_ADMIN,
        operation_id="kyuAdminDivisionUpdate",
        summary="Modifier une division administrative",
        parameters=[OpenApiParameter("division_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la division.")],
        request=KyuDivisionUpdateInput,
        responses={200: envelope(s.Division)},
        errors_=(404, 409),
    )
    def patch(self, request, division_id):
        data = dict(validate(KyuDivisionUpdateInput, request.data))
        return Response({"data": admin_services.update_division(division_id, data, self.auth.user_id)})


class KyuAgentInput(serializers.Serializer):
    email = LowerEmailField()
    full_name = serializers.CharField(min_length=3, max_length=200)
    phone = serializers.RegexField(r"^\+?[0-9\s-]{8,20}$", required=False)
    role = serializers.ChoiceField(choices=["KYU_VERIFIER", "KYU_SUPERVISOR"])


class AdminAgentsView(AdminView):
    @api_doc(
        tag=s.TAG_KYU_ADMIN,
        operation_id="kyuAdminAgents",
        summary="Comptes d'agents KYU",
        responses={200: envelope(s.Agent, many=True)},
    )
    def get(self, request):
        return Response({"data": agents.list_agents()})

    @api_doc(
        tag=s.TAG_KYU_ADMIN,
        operation_id="kyuAdminAgentCreate",
        summary="Créer un compte Vérificateur ou Superviseur",
        description=(
            "Compte nominatif (KYU-ACT-03) ; un lien de définition du mot de passe (48 h) est envoyé. Le rôle reste inactif tant "
            "qu'un superviseur approuvé ne l'a pas validé (POST /kyu/supervision/agents/{assignmentId}/approbation)."
        ),
        request=KyuAgentInput,
        responses={201: OpenApiResponse(envelope(s.AgentCreated), description="Compte créé.")},
        errors_=(409,),
    )
    def post(self, request):
        return Response({"data": admin_services.create_agent(dict(validate(KyuAgentInput, request.data)), self.auth.user_id)}, status=201)


class AdminAgentKeysView(AdminView):
    @api_doc(
        tag=s.TAG_KYU_ADMIN,
        operation_id="kyuAdminAgentKeysReset",
        summary="Retirer les clés de sécurité d'un agent (perte de clé)",
        parameters=[OpenApiParameter("user_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de l'agent.")],
        responses={200: Message},
        errors_=(404,),
    )
    def delete(self, request, user_id):
        count = webauthn_auth.reset_credentials(user_id, self.auth.user_id)
        return Response({"message": f"{count} clé(s) retirée(s)."})


class AdminUniversitiesView(AdminView):
    @api_doc(
        tag=s.TAG_KYU_ADMIN,
        operation_id="kyuAdminUniversities",
        summary="Référentiel des universités (tous statuts)",
        description="Modification d'une fiche : PATCH /universites/{id} (KYU-UNI-05, tracée).",
        parameters=[OpenApiParameter("statut", str, required=False, enum=["VERIFIED", "PENDING", "REJECTED"], description="Filtre de statut.")],
        responses={200: envelope(s.AdminUniversity, many=True)},
    )
    def get(self, request):
        status = request.query_params.get("statut")
        return Response({"data": admin_services.list_universities(status if status in ("VERIFIED", "PENDING", "REJECTED") else None)})
