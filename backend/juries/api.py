"""
Routes /api/v1/suivi-jurys/* (responsable du suivi-evaluation et des jurys, administration) et
/api/v1/jurys/* (membres d'un jury : acces par appartenance a la session, jamais par permission).

Toutes heritent de `InternalApiView` : double authentification obligatoire pour les roles internes
(403 MFA_REQUIRED) ; sans effet pour les membres de jury qui n'ont pas de role interne.
"""

from django.db.models import Q
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from accounts.models import User
from core.audit import write_audit_log
from core.errors import NotFoundError, ValidationError
from core.internal_access import InternalApiView
from core.openapi import api_doc, envelope
from core.permissions import AUTHENTICATED
from core.storage import retrieve_decrypted_document
from core.validators import validate
from documents.programme_api import _file
from juries import access, indicators, pdf, presenters, reports, services
from juries import schemas as s
from juries.models import (
    ActivityReport,
    CertificationStatus,
    College,
    DecisionOutcome,
    EvaluationGrid,
    JurySession,
    Minutes,
    SessionKind,
    SessionMode,
    SessionStatus,
)
from juries.schemas import choice

# Membres d'une session : tout compte designe, quel que soit son role ; l'appartenance a la session est verifiee
# par access.get_membership / access.get_member_dossier (404 sinon).
_JURY_MEMBER = AUTHENTICATED
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
FILE_RESPONSE = {(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier PDF.")}
BINARY_RESPONSE = {(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier.")}

SUGGESTED_COLLEGE = {
    "PROFESSOR": College.REFERENT_SCIENTIFIQUE,
    "RESEARCHER": College.REFERENT_SCIENTIFIQUE,
    "RESEARCH_CENTER": College.REFERENT_SCIENTIFIQUE,
    "COMPANY": College.ENTREPRISE_PARTENAIRE,
    "INVESTOR": College.INVESTISSEUR,
    "REGULATOR": College.REGULATEUR,
    "ADMIN": College.PROGRAMME,
    "JURY_OFFICER": College.PROGRAMME,
    "FOLLOWUP_OFFICER": College.PROGRAMME,
    "PME_OFFICER": College.PROGRAMME,
}


# --- Entrees ------------------------------------------------------------------------------------------------------


class JurySessionCreateInput(serializers.Serializer):
    kind = choice(SessionKind.values)
    title = serializers.CharField(max_length=220)
    scheduled_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField(required=False, allow_null=True)
    mode = choice(SessionMode.values, required=False)
    place = serializers.CharField(max_length=300, required=False, allow_blank=True)
    video_link = serializers.URLField(max_length=500, required=False, allow_blank=True)
    notes = serializers.CharField(max_length=5000, required=False, allow_blank=True)


class JurySessionUpdateInput(serializers.Serializer):
    title = serializers.CharField(max_length=220, required=False)
    scheduled_at = serializers.DateTimeField(required=False)
    ends_at = serializers.DateTimeField(required=False, allow_null=True)
    mode = choice(SessionMode.values, required=False)
    place = serializers.CharField(max_length=300, required=False, allow_blank=True)
    video_link = serializers.URLField(max_length=500, required=False, allow_blank=True)
    notes = serializers.CharField(max_length=5000, required=False, allow_blank=True)


class JurySessionStatusInput(serializers.Serializer):
    action = choice(["OUVRIR_EVALUATION", "ANNULER"])
    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, help_text="Obligatoire pour annuler.")


class JuryMemberInput(serializers.Serializer):
    user_id = serializers.UUIDField()
    college = choice(College.values)
    has_vote = serializers.BooleanField(required=False, allow_null=True, help_text="Defaut selon le college ; toujours vrai pour l'entreprise.")
    organisation = serializers.CharField(max_length=200, required=False, allow_blank=True)
    is_president = serializers.BooleanField(required=False)


class JuryMemberUpdateInput(serializers.Serializer):
    college = choice(College.values, required=False)
    has_vote = serializers.BooleanField(required=False)
    organisation = serializers.CharField(max_length=200, required=False, allow_blank=True)
    is_president = serializers.BooleanField(required=False)


class JuryReasonInput(serializers.Serializer):
    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True)


class JuryDossierInput(serializers.Serializer):
    follow_up_id = serializers.UUIDField(required=False, help_text="Jury Special : dossier de suivi pret.")
    application_id = serializers.UUIDField(required=False, help_text="Selection : candidature soumise.")
    participant_id = serializers.UUIDField(required=False, help_text="Bootcamp NMVF : compte du participant (facultatif).")
    title = serializers.CharField(max_length=300, required=False, allow_blank=True, help_text="Bootcamp NMVF : libelle libre.")
    summary = serializers.CharField(max_length=5000, required=False, allow_blank=True)


class JuryDecisionInput(serializers.Serializer):
    outcome = choice(DecisionOutcome.values)
    motivation = serializers.CharField(max_length=5000)
    votes_for = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    votes_against = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    abstentions = serializers.IntegerField(min_value=0, required=False, allow_null=True)


class JuryCertificationInput(serializers.Serializer):
    firm = serializers.CharField(max_length=200, required=False)
    status = choice(CertificationStatus.values, required=False)
    due_date = serializers.DateField(required=False)
    comment = serializers.CharField(max_length=3000, required=False, allow_blank=True)
    report_document_id = serializers.UUIDField(required=False, allow_null=True, help_text="Rapport du cabinet televerse par POST /documents.")


class JuryCriterionInput(serializers.Serializer):
    code = serializers.CharField(max_length=40)
    label = serializers.CharField(max_length=120)
    max = serializers.IntegerField()


class JuryGridInput(serializers.Serializer):
    kind = choice(SessionKind.values)
    criteria = JuryCriterionInput(many=True)
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)


class MeTargetItemInput(serializers.Serializer):
    indicator = choice(sorted(indicators.INDICATOR_CODES))
    target = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0)
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)


class MeTargetsInput(serializers.Serializer):
    period = serializers.RegexField(r"^\d{4}$", help_text="Annee (AAAA).")
    targets = MeTargetItemInput(many=True)


class MeReportInput(serializers.Serializer):
    period_start = serializers.DateField()
    period_end = serializers.DateField()


class JuryConfidentialityInput(serializers.Serializer):
    text_hash = serializers.CharField(max_length=64, required=False, allow_blank=True, help_text="Empreinte du texte lu (controle).")


class JuryConflictItemInput(serializers.Serializer):
    dossier_id = serializers.UUIDField()
    nature = serializers.CharField(max_length=2000)


class JuryConflictsInput(serializers.Serializer):
    conflicts = JuryConflictItemInput(many=True, help_text="Vide : aucun conflit d'interets sur les dossiers de la session.")
    attestation = serializers.BooleanField(help_text="Le membre atteste l'exactitude de sa declaration (obligatoire).")


class JuryScoreItemInput(serializers.Serializer):
    criterion = serializers.CharField(max_length=40, help_text="Code du critere de la grille.")
    value = serializers.IntegerField(min_value=0)


class JuryScoresInput(serializers.Serializer):
    scores = JuryScoreItemInput(many=True, help_text="Une note par critere de la grille de la session.")
    comment = serializers.CharField(max_length=5000, required=False, allow_blank=True)


class JurySignInput(serializers.Serializer):
    content_hash = serializers.CharField(max_length=64, help_text="Empreinte SHA-256 du proces-verbal lu et signe.")


def _detail(session_id) -> dict:
    return presenters.session_detail(access.get_session(session_id))


def _member_detail(auth, session_id) -> dict:
    session, member = access.get_membership(auth, session_id)
    return presenters.member_session_detail(session, member)


def _document_file(auth, document, action: str, resource_type: str, resource_id) -> HttpResponse:
    if document is None or not document.is_usable:
        raise NotFoundError("Document introuvable.")
    data = retrieve_decrypted_document(document.storage_key)
    write_audit_log(user_id=auth.user_id, action=action, resource_type=resource_type, resource_id=resource_id)
    return _file(data, document.mime_type, document.original_name)


def _minutes_file(auth, session) -> HttpResponse:
    minutes = Minutes.objects.filter(session=session).first()
    if minutes is None:
        raise NotFoundError("Procès-verbal introuvable.")
    write_audit_log(user_id=auth.user_id, action="juries.minutes_read", resource_type="Minutes", resource_id=minutes.id)
    return _file(pdf.minutes_pdf(minutes, list(minutes.signatures.all())), "application/pdf", f"{minutes.number}.pdf")


# --- Responsable des jurys ------------------------------------------------------------------------------------------------


class JuryOverviewView(InternalApiView):
    required_permission = "juries:read"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysOverview",
        summary="Vue d'ensemble des jurys",
        description=(
            "`juries:read`. Calendrier des sessions, prochaines sessions, alertes (composition, accuses, conflits, signatures, certification)."
        ),
        responses={200: envelope(s.Overview)},
    )
    def get(self, request):
        sessions = list(JurySession.objects.select_related("grid").order_by("scheduled_at"))
        return Response({"data": presenters.overview(sessions)})


class JurySessionListView(InternalApiView):
    required_permission = {"GET": "juries:read", "POST": "juries:manage"}

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysSessionsList",
        summary="Sessions de jury",
        description="`juries:read`. Filtres : `kind`, `status`.",
        parameters=[
            OpenApiParameter("kind", str, enum=SessionKind.values, description="Type de jury."),
            OpenApiParameter("status", str, enum=SessionStatus.values, description="Statut."),
        ],
        responses={200: envelope(s.SessionItem, many=True)},
    )
    def get(self, request):
        rows = JurySession.objects.order_by("-scheduled_at")
        if request.query_params.get("kind") in SessionKind.values:
            rows = rows.filter(kind=request.query_params["kind"])
        if request.query_params.get("status") in SessionStatus.values:
            rows = rows.filter(status=request.query_params["status"])
        return Response({"data": [presenters.session_item(x) for x in rows[:500]]})

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysSessionsCreate",
        summary="Planifier une session",
        description="`juries:manage`. La session prend la grille active de son type de jury et une reference (JS-, SC-, BC-AAAA-NNN).",
        request=JurySessionCreateInput,
        responses={201: envelope(s.SessionDetail)},
        errors_=(409,),
    )
    def post(self, request):
        data = validate(JurySessionCreateInput, request.data)
        session = services.create_session(self.auth, data)
        return Response({"data": _detail(session.id)}, status=201)


class JurySessionDetailView(InternalApiView):
    required_permission = {"GET": "juries:read", "PATCH": "juries:manage"}

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysSessionRetrieve",
        summary="Dossier complet d'une session",
        description=(
            "`juries:read`. Composition et sa verification, dossiers, convocations et accuses, conflits, notes individuelles, decisions, "
            "PV et signatures, certification."
        ),
        parameters=[ID],
        responses={200: envelope(s.SessionDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": _detail(id)})

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysSessionUpdate",
        summary="Modifier la planification",
        description=(
            "`juries:manage`. Avant le proces-verbal. Une replanification (date, modalite, lieu, lien) apres convocation envoie une "
            "nouvelle convocation (nouvel accuse requis)."
        ),
        parameters=[ID],
        request=JurySessionUpdateInput,
        responses={200: envelope(s.SessionDetail)},
        errors_=(404, 409),
    )
    def patch(self, request, id):
        data = validate(JurySessionUpdateInput, request.data)
        services.update_session(self.auth, id, data)
        return Response({"data": _detail(id)})


class JurySessionStatusView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysSessionStatus",
        summary="Ouvrir l'évaluation ou annuler",
        description="`juries:manage`. OUVRIR_EVALUATION (apres les convocations, composition complete) ou ANNULER (motif, avant le PV).",
        parameters=[ID],
        request=JurySessionStatusInput,
        responses={200: envelope(s.SessionDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(JurySessionStatusInput, request.data)
        if data["action"] == "OUVRIR_EVALUATION":
            services.open_evaluation(self.auth, id)
        else:
            services.cancel_session(self.auth, id, data.get("reason"))
        return Response({"data": _detail(id)})


class JuryMemberCandidatesView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysMemberCandidates",
        summary="Rechercher une personne à inviter",
        description="`juries:manage`. Comptes actifs par nom ou e-mail (2 caracteres au moins), avec le college suggere par leur role.",
        parameters=[OpenApiParameter("search", str, description="Nom ou e-mail.")],
        responses={200: envelope(s.Candidate, many=True)},
    )
    def get(self, request):
        term = (request.query_params.get("search") or "").strip()
        if len(term) < 2:
            return Response({"data": []})
        users = (
            User.objects.filter(status="ACTIVE")
            .filter(Q(full_name__icontains=term) | Q(email__icontains=term))
            .prefetch_related("roles")
            .order_by("full_name")[:20]
        )
        data = []
        for user in users:
            roles = [r.role for r in user.roles.all()]
            suggested = next((SUGGESTED_COLLEGE[r] for r in roles if r in SUGGESTED_COLLEGE), None)
            data.append({"id": str(user.id), "full_name": user.full_name, "email": user.email, "roles": roles, "suggested_college": suggested})
        return Response({"data": data})


class JurySessionMembersView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysMemberAdd",
        summary="Ajouter un membre",
        description=(
            "`juries:manage`. College, voix deliberative (toujours pour l'entreprise partenaire). Retrait automatique des dossiers "
            "auxquels le membre est directement lie. Convoque aussitot si la session l'est deja."
        ),
        parameters=[ID],
        request=JuryMemberInput,
        responses={201: envelope(s.SessionDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(JuryMemberInput, request.data)
        services.add_member(self.auth, id, data)
        return Response({"data": _detail(id)}, status=201)


class JuryMemberView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysMemberUpdate",
        summary="Modifier un membre",
        description="`juries:manage`. College, voix deliberative, organisation, presidence.",
        parameters=[ID],
        request=JuryMemberUpdateInput,
        responses={200: envelope(s.SessionDetail)},
        errors_=(404, 409),
    )
    def patch(self, request, id):
        data = validate(JuryMemberUpdateInput, request.data)
        member = services.update_member(self.auth, id, data)
        return Response({"data": _detail(member.session_id)})


class JuryMemberWithdrawView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysMemberWithdraw",
        summary="Retirer un membre",
        description=(
            "`juries:manage`. Supprime un membre non convoque ; un membre convoque est retire (motif obligatoire), son historique est conserve."
        ),
        parameters=[ID],
        request=JuryReasonInput,
        responses={200: envelope(s.SessionDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(JuryReasonInput, request.data)
        member = access.get_member_row(id)
        session_id = member.session_id
        services.remove_member(self.auth, id, data.get("reason"))
        return Response({"data": _detail(session_id)})


class JuryAvailableDossiersView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysAvailableDossiers",
        summary="Dossiers prêts à être évalués",
        description=(
            "`juries:manage`. Jury Special : dossiers du Memoire-projet dont le livrable final est valide. Selection : candidatures "
            "soumises non inscrites. Bootcamp NMVF : saisie libre (liste vide)."
        ),
        parameters=[ID],
        responses={200: envelope(s.Available, many=True)},
        errors_=(404,),
    )
    def get(self, request, id):
        session = access.get_session(id)
        if session.kind == SessionKind.JURY_SPECIAL:
            rows = services.available_follow_ups()
        elif session.kind == SessionKind.SELECTION_CANDIDATURES:
            rows = services.available_applications()
        else:
            rows = []
        return Response({"data": [presenters.available_dossier_json(session.kind, r) for r in rows]})


class JurySessionDossiersView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysDossierAdd",
        summary="Inscrire un dossier",
        description=(
            "`juries:manage`. Avant l'ouverture de l'evaluation. Jury Special : le dossier de suivi est marque « Jury Special » dans le "
            "suivi du Memoire-projet."
        ),
        parameters=[ID],
        request=JuryDossierInput,
        responses={201: envelope(s.SessionDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(JuryDossierInput, request.data)
        services.add_dossier(self.auth, id, data)
        return Response({"data": _detail(id)}, status=201)


class JuryDossierView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysDossierRemove",
        summary="Retirer un dossier",
        description="`juries:manage`. Avant l'ouverture de l'evaluation et avant toute declaration portant sur lui.",
        parameters=[ID],
        request=None,
        responses={200: envelope(s.SessionDetail)},
        errors_=(404, 409),
    )
    def delete(self, request, id):
        dossier = access.get_dossier(id)
        session_id = dossier.session_id
        services.remove_dossier(self.auth, id)
        return Response({"data": _detail(session_id)})


class JuryDossierFileView(InternalApiView):
    required_permission = "juries:read"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysDossierFile",
        summary="Pièce d'un dossier",
        description="`juries:read`. Chaque lecture est journalisee.",
        parameters=[ID],
        responses=BINARY_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        dossier = access.get_dossier(id)
        return _document_file(self.auth, dossier.document, "juries.dossier_file_read", "SessionDossier", dossier.id)


class JuryConvocationsView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysConvocations",
        summary="Envoyer les convocations",
        description=(
            "`juries:manage`. Composition complete, au moins un dossier, lieu ou lien renseigne (409 sinon). Convoque les membres qui ne "
            "l'ont pas encore ete."
        ),
        parameters=[ID],
        request=None,
        responses={200: envelope(s.SessionDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        services.send_convocations(self.auth, id)
        return Response({"data": _detail(id)})


class JuryDecisionView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysDecision",
        summary="Enregistrer la délibération sur un dossier",
        description=(
            "`juries:manage`. Pendant l'evaluation ; quorum : la moitie des votants habilites (non retires) ont note. Moyenne calculee sur "
            "ces seules evaluations. Ajout seul."
        ),
        parameters=[ID],
        request=JuryDecisionInput,
        responses={201: envelope(s.SessionDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(JuryDecisionInput, request.data)
        decision = services.record_decision(self.auth, id, data)
        return Response({"data": _detail(decision.session_id)}, status=201)


class JuryMinutesView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysMinutesPrepare",
        summary="Préparer le procès-verbal",
        description=(
            "`juries:manage`. Chaque dossier decide. Contenu fige et empreinte SHA-256 ; signataires : membres actifs sauf celui qui prepare."
        ),
        parameters=[ID],
        request=None,
        responses={201: envelope(s.SessionDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        services.prepare_minutes(self.auth, id)
        return Response({"data": _detail(id)}, status=201)


class JuryMinutesFileView(InternalApiView):
    required_permission = "juries:read"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysMinutesFile",
        summary="Procès-verbal (PDF)",
        description="`juries:read`. Rendu du contenu fige, avec son empreinte et les signatures.",
        parameters=[ID],
        responses=FILE_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        return _minutes_file(self.auth, access.get_session(id))


class JuryPublishView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysPublish",
        summary="Publier les décisions",
        description=(
            "`juries:manage`. Apres la signature du PV par tous. Jury Special : issue inscrite dans le suivi du Memoire-projet "
            "(tableaux de bord de l'etudiant, de l'entreprise partenaire et du responsable du suivi) et decision rangee dans "
            "« Mes documents officiels » de l'etudiant. Autres jurys : candidat ou participant notifie."
        ),
        parameters=[ID],
        request=None,
        responses={200: envelope(s.SessionDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        services.publish(self.auth, id)
        return Response({"data": _detail(id)})


class JuryCertificationView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysCertification",
        summary="Suivre la certification des résultats",
        description=(
            "`juries:manage`. Cabinet, echeance, etat (transmis, en cours, certifie, avec reserves, refuse), rapport du cabinet. "
            "Historique en ajout seul."
        ),
        parameters=[ID],
        request=JuryCertificationInput,
        responses={200: envelope(s.SessionDetail)},
        errors_=(404, 409),
    )
    def put(self, request, id):
        data = validate(JuryCertificationInput, request.data)
        services.update_certification(self.auth, id, data)
        return Response({"data": _detail(id)})


class JuryCertificationReportView(InternalApiView):
    required_permission = "juries:read"

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysCertificationReport",
        summary="Rapport du cabinet",
        description="`juries:read`. Lecture journalisee.",
        parameters=[ID],
        responses=BINARY_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        session = access.get_session(id)
        certification = getattr(session, "certification", None)
        document = certification.report_document if certification else None
        return _document_file(self.auth, document, "juries.certification_report_read", "JurySession", session.id)


class JuryGridView(InternalApiView):
    required_permission = {"GET": "juries:read", "POST": "juries:manage"}

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysGrids",
        summary="Grilles d'évaluation",
        description="`juries:read`. Par type de jury, la plus recente d'abord ; une seule active par type.",
        responses={200: envelope(s.Grid, many=True)},
    )
    def get(self, request):
        return Response({"data": [presenters.grid_json(g) for g in EvaluationGrid.objects.order_by("kind", "-version")]})

    @api_doc(
        tag=s.TAG,
        operation_id="suiviJurysGridPublish",
        summary="Publier une version de grille",
        description="`juries:manage`. 1 a 12 criteres, codes uniques, notes sur 5, 10 ou 20. Les sessions existantes gardent leur version.",
        request=JuryGridInput,
        responses={201: envelope(s.Grid)},
    )
    def post(self, request):
        data = validate(JuryGridInput, request.data)
        grid = services.create_grid(self.auth, data["kind"], [dict(c) for c in data["criteria"]], data.get("note", ""))
        return Response({"data": presenters.grid_json(grid)}, status=201)


# --- Suivi-evaluation consolide ------------------------------------------------------------------------------------------


def _framework(auth, period: str | None) -> dict:
    data = indicators.results_framework(period)
    data["reports"] = [presenters.report_json(r) for r in ActivityReport.objects.select_related("generated_by")[:50]]
    data["can_configure"] = auth.has("me:configure")
    return data


class MeFrameworkView(InternalApiView):
    required_permission = "me:read"

    @api_doc(
        tag=s.TAG_ME,
        operation_id="suiviJurysResultsFramework",
        summary="Cadre de résultats de l'Incubateur",
        description=(
            "`me:read`. Indicateurs consolides du Memoire-projet, du Parcours MPME et des bootcamps compares aux cibles de la periode "
            "(annee, defaut : l'annee en cours) ; cout par resultat a partir des depenses de la Partie E (« donnees financieres non "
            "encore disponibles » sinon) ; rapports d'activite."
        ),
        parameters=[OpenApiParameter("period", str, description="Annee des cibles (AAAA).")],
        responses={200: envelope(s.Framework)},
    )
    def get(self, request):
        period = request.query_params.get("period")
        period = period if period and period.isdigit() and len(period) == 4 else None
        return Response({"data": _framework(self.auth, period)})


class MeTargetsView(InternalApiView):
    required_permission = "me:configure"

    @api_doc(
        tag=s.TAG_ME,
        operation_id="suiviJurysTargets",
        summary="Modifier les cibles",
        description="`me:configure` (administration). Cible par indicateur pour une annee ; chaque modification est journalisee.",
        request=MeTargetsInput,
        responses={200: envelope(s.Framework)},
    )
    def put(self, request):
        data = validate(MeTargetsInput, request.data)
        services.set_targets(self.auth, data["period"], [dict(t) for t in data["targets"]])
        return Response({"data": _framework(self.auth, data["period"])})


class MeReportsView(InternalApiView):
    required_permission = "juries:manage"

    @api_doc(
        tag=s.TAG_ME,
        operation_id="suiviJurysReportGenerate",
        summary="Générer un rapport d'activité",
        description="`juries:manage`. PDF chiffre dans le stockage, avec l'empreinte du fichier et des donnees figees (une annee au plus).",
        request=MeReportInput,
        responses={201: envelope(s.Report)},
    )
    def post(self, request):
        data = validate(MeReportInput, request.data)
        report = reports.generate_report(self.auth, data["period_start"], data["period_end"])
        return Response({"data": presenters.report_json(report)}, status=201)


class MeReportFileView(InternalApiView):
    required_permission = "me:read"

    @api_doc(
        tag=s.TAG_ME,
        operation_id="suiviJurysReportFile",
        summary="Télécharger un rapport d'activité",
        description="`me:read`. Lecture journalisee.",
        parameters=[ID],
        responses=FILE_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        pk = access._pk(id)
        report = ActivityReport.objects.select_related("document").filter(id=pk).first() if pk else None
        if report is None:
            raise NotFoundError("Rapport introuvable.")
        return _document_file(self.auth, report.document, "juries.report_read", "ActivityReport", report.id)


# --- Membres d'un jury ------------------------------------------------------------------------------------------------------


class MyJurySessionsView(InternalApiView):
    required_permission = _JURY_MEMBER

    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="jurysMySessions",
        summary="Mes sessions de jury",
        description="Sessions dont l'appelant est membre actif et convoque.",
        responses={200: envelope(s.SessionItem, many=True)},
    )
    def get(self, request):
        rows = (
            JurySession.objects.filter(
                members__user_id=self.auth.user_id, members__withdrawn_at__isnull=True, members__convocations__isnull=False
            )
            .distinct()
            .order_by("-scheduled_at")
        )
        return Response({"data": [presenters.session_item(x) for x in rows]})


class MyJurySessionView(InternalApiView):
    required_permission = _JURY_MEMBER

    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="jurysMySession",
        summary="Ma session de jury",
        description=(
            "Membre convoque uniquement (404 sinon). Liste des dossiers apres l'engagement de confidentialite ; jamais les notes des "
            "autres membres."
        ),
        parameters=[ID],
        responses={200: envelope(s.MemberSession)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": _member_detail(self.auth, id)})


class MyAcknowledgementView(InternalApiView):
    required_permission = _JURY_MEMBER

    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="jurysAcknowledge",
        summary="Accuser réception de la convocation",
        description="Membre convoque. Idempotent ; une nouvelle convocation (replanification) demande un nouvel accuse.",
        parameters=[ID],
        request=None,
        responses={200: envelope(s.MemberSession)},
        errors_=(404,),
    )
    def post(self, request, id):
        services.acknowledge(self.auth, id)
        return Response({"data": _member_detail(self.auth, id)})


class MyConfidentialityView(InternalApiView):
    required_permission = _JURY_MEMBER

    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="jurysConfidentiality",
        summary="Signer l'engagement de confidentialité",
        description="Membre ayant accuse reception. Texte, version et empreinte figes. Prealable a l'acces aux dossiers.",
        parameters=[ID],
        request=JuryConfidentialityInput,
        responses={200: envelope(s.MemberSession)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(JuryConfidentialityInput, request.data)
        services.accept_confidentiality(self.auth, id, data.get("text_hash"))
        return Response({"data": _member_detail(self.auth, id)})


class MyConflictsView(InternalApiView):
    required_permission = _JURY_MEMBER

    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="jurysConflicts",
        summary="Déclarer mes conflits d'intérêts",
        description=(
            "Obligatoire avant l'acces aux dossiers. Declaration d'ensemble sur les dossiers de la session et conflits dossier par "
            "dossier : chaque conflit retire automatiquement le membre de l'evaluation de ce dossier. Ajout seul."
        ),
        parameters=[ID],
        request=JuryConflictsInput,
        responses={200: envelope(s.MemberSession)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(JuryConflictsInput, request.data)
        if not data["attestation"]:
            raise ValidationError("Attestez l'exactitude de votre déclaration.")
        services.declare_conflicts(self.auth, id, [dict(c) for c in data["conflicts"]])
        return Response({"data": _member_detail(self.auth, id)})


class MyDossierView(InternalApiView):
    required_permission = _JURY_MEMBER

    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="jurysDossier",
        summary="Consulter un dossier",
        description=(
            "Membre de la session (404 sinon), apres accuse, engagement de confidentialite et declaration couvrant ce dossier ; "
            "403 ACKNOWLEDGEMENT_REQUIRED, CONFIDENTIALITY_REQUIRED, COI_DECLARATION_REQUIRED ou RECUSED sinon. Lecture journalisee."
        ),
        parameters=[ID],
        responses={200: envelope(s.MemberDossier)},
        errors_=(403, 404),
    )
    def get(self, request, id):
        dossier, member = access.get_member_dossier(self.auth, id)
        access.assert_dossier_access(member, dossier)
        write_audit_log(user_id=self.auth.user_id, action="juries.dossier_viewed", resource_type="SessionDossier", resource_id=dossier.id)
        return Response({"data": presenters.member_dossier_detail(dossier, member)})


class MyDossierFileView(InternalApiView):
    required_permission = _JURY_MEMBER

    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="jurysDossierFile",
        summary="Pièce d'un dossier",
        description="Memes prealables que la consultation du dossier. Lecture journalisee.",
        parameters=[ID],
        responses=BINARY_RESPONSE,
        errors_=(403, 404),
    )
    def get(self, request, id):
        dossier, member = access.get_member_dossier(self.auth, id)
        access.assert_dossier_access(member, dossier)
        return _document_file(self.auth, dossier.document, "juries.dossier_file_read", "SessionDossier", dossier.id)


class MyScoresView(InternalApiView):
    required_permission = _JURY_MEMBER

    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="jurysScores",
        summary="Noter un dossier",
        description=(
            "Membre avec voix deliberative, prealables remplis, non retire du dossier (403 RECUSED), evaluation ouverte et dossier "
            "non encore decide (409). Une note par critere ; definitive (ajout seul)."
        ),
        parameters=[ID],
        request=JuryScoresInput,
        responses={201: envelope(s.MemberDossier)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(JuryScoresInput, request.data)
        scores = {item["criterion"]: item["value"] for item in data["scores"]}
        if len(scores) != len(data["scores"]):
            raise ValidationError("Un critère est noté deux fois.")
        services.submit_scores(self.auth, id, scores, data.get("comment", ""))
        dossier, member = access.get_member_dossier(self.auth, id)
        return Response({"data": presenters.member_dossier_detail(dossier, member)}, status=201)


class MySignatureView(InternalApiView):
    required_permission = _JURY_MEMBER

    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="jurysMinutesSign",
        summary="Signer le procès-verbal",
        description=(
            "Membre appele a signer ; jamais la personne qui a prepare le PV (403). L'empreinte transmise doit etre celle du PV (409 sinon)."
        ),
        parameters=[ID],
        request=JurySignInput,
        responses={200: envelope(s.MemberSession)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(JurySignInput, request.data)
        services.sign_minutes(self.auth, id, data["content_hash"])
        return Response({"data": _member_detail(self.auth, id)})


class MyMinutesFileView(InternalApiView):
    required_permission = _JURY_MEMBER

    @api_doc(
        tag=s.TAG_MEMBER,
        operation_id="jurysMinutesFile",
        summary="Procès-verbal (PDF)",
        description="Membre de la session.",
        parameters=[ID],
        responses=FILE_RESPONSE,
        errors_=(404,),
    )
    def get(self, request, id):
        session, _member = access.get_membership(self.auth, id)
        return _minutes_file(self.auth, session)
