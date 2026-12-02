"""
Organisation des jurys : regles metier (dossier v3.1, Partie C, section 3).

Parcours d'une session : planification (date, lieu ou visioconference, grille de la session) ;
composition par college, verifiee (juries.rules) ; inscription des dossiers prets (dossiers de suivi
du Memoire-projet pour le Jury Special, candidatures pour la selection, participants pour le Bootcamp
NMVF) ; convocations et accuses de reception ; engagement de confidentialite et declaration de conflit
d'interets de chaque membre avant tout acces aux dossiers, avec retrait automatique du membre du
dossier concerne ; notes individuelles en ligne ; deliberation (une decision par dossier, quorum) ;
proces-verbal fige (empreinte SHA-256) signe electroniquement par les membres, jamais par celui qui
l'a prepare ; publication des decisions (le Jury Special les inscrit dans le suivi du Memoire-projet
et dans « Mes documents officiels » de l'etudiant) ; suivi de la certification par le cabinet
independant.

Chaque ecriture est faite dans une transaction, laisse une trace dans le journal d'audit chaine, et
verifie la relation de l'appelant avec la session (juries.access).
"""

import datetime
import hashlib
import json
from decimal import ROUND_HALF_UP, Decimal

from django.db import IntegrityError, transaction
from django.db.models import Max
from django.utils import timezone

from accounts.models import User, UserRoleAssignment
from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from juries import access, rules
from juries.models import (
    Acknowledgement,
    Certification,
    CertificationEvent,
    CertificationStatus,
    College,
    ConfidentialityUndertaking,
    ConflictDeclaration,
    Convocation,
    Decision,
    DecisionOutcome,
    Evaluation,
    EvaluationGrid,
    JurySession,
    Member,
    Minutes,
    MinutesSignature,
    Recusal,
    ResultTarget,
    Score,
    SessionDossier,
    SessionKind,
    SessionMode,
    SessionStatus,
)
from notifications.services import enqueue_notification

S = SessionStatus
K = SessionKind
CENT = Decimal("0.01")
PREFIX = {K.JURY_SPECIAL: "JS", K.SELECTION_CANDIDATURES: "SC", K.BOOTCAMP_NMVF: "BC"}
EDITABLE = (S.PLANIFIEE, S.CONVOQUEE, S.EN_EVALUATION)
DOSSIERS_OPEN = (S.PLANIFIEE, S.CONVOQUEE)
SIGNED = (S.PV_SIGNE, S.PUBLIEE)
FINAL_CERTIFICATION = (CertificationStatus.CERTIFIE, CertificationStatus.CERTIFIE_RESERVES, CertificationStatus.REFUSE)
SELECTABLE_APPLICATIONS = ("SUBMITTED", "UNDER_REVIEW", "VALIDATED")


# --- Outils -----------------------------------------------------------------------------------------------------


def today() -> datetime.date:
    return timezone.localdate()


def _audit(auth_or_id, action: str, resource_type: str, resource_id, before=None, after=None) -> None:
    user_id = auth_or_id.user_id if isinstance(auth_or_id, AuthContext) else auth_or_id
    write_audit_log(user_id=user_id, action=action, resource_type=resource_type, resource_id=resource_id, before=before, after=after)


def _reason(value: str | None, message: str) -> str:
    text = (value or "").strip()
    if len(text) < rules.MIN_REASON:
        raise ValidationError(message)
    return text


def canonical_hash(payload: dict) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _when(value: datetime.datetime | None) -> str:
    return timezone.localtime(value).strftime("%d/%m/%Y à %H:%M") if value else "-"


def _where(session: JurySession) -> str:
    if session.mode == SessionMode.VISIO:
        return f"visioconférence ({session.video_link})" if session.video_link else "visioconférence"
    return session.place or "lieu à préciser"


def officer_ids() -> list:
    return list(UserRoleAssignment.objects.filter(role="JURY_OFFICER", user__status="ACTIVE").values_list("user_id", flat=True).distinct())


def _notify(user_ids, type_: str, title: str, body: str, metadata: dict | None = None) -> None:
    for user_id in dict.fromkeys(u for u in user_ids if u):
        enqueue_notification(user_id=user_id, type=type_, channel=NotificationChannel.EMAIL, title=title, body=body, metadata=metadata or {})


def _meta(session: JurySession, **extra) -> dict:
    return {"kind": "JURY_SESSION", "sessionId": str(session.id), **{k: str(v) for k, v in extra.items()}}


def active_members(session: JurySession) -> list[Member]:
    return list(session.members.filter(withdrawn_at__isnull=True).select_related("user"))


def active_grid(kind: str) -> EvaluationGrid:
    grid = EvaluationGrid.objects.filter(kind=kind, is_active=True).order_by("-version").first()
    if grid is None:
        raise ConflictError("Aucune grille d'évaluation active pour ce type de jury.")
    return grid


def _next_reference(kind: str) -> str:
    year = timezone.localdate().year
    prefix = f"{PREFIX[SessionKind(kind)]}-{year}-"
    taken = JurySession.objects.filter(reference__startswith=prefix).values_list("reference", flat=True)
    numbers = [int(r.rsplit("-", 1)[1]) for r in taken if r.rsplit("-", 1)[1].isdigit()]
    return f"{prefix}{(max(numbers) if numbers else 0) + 1:03d}"


# --- Sessions ---------------------------------------------------------------------------------------------------

SESSION_FIELDS = ("title", "scheduled_at", "ends_at", "mode", "place", "video_link", "notes")


def _check_schedule(data: dict) -> None:
    scheduled, ends = data.get("scheduled_at"), data.get("ends_at")
    if scheduled and ends and ends <= scheduled:
        raise ValidationError("La fin de la session doit suivre son début.")


def create_session(auth: AuthContext, data: dict) -> JurySession:
    _check_schedule(data)
    with transaction.atomic():
        for _ in range(3):
            try:
                with transaction.atomic():
                    session = JurySession.objects.create(
                        reference=_next_reference(data["kind"]),
                        kind=data["kind"],
                        grid=active_grid(data["kind"]),
                        created_by_id=auth.user_id,
                        **{f: data[f] for f in SESSION_FIELDS if data.get(f) is not None},
                    )
                break
            except IntegrityError:  # reference prise par une creation concurrente
                continue
        else:  # pragma: no cover - trois collisions successives
            raise ConflictError("Création concurrente : réessayez.")
        _audit(auth, "juries.session_created", "JurySession", session.id, after={"reference": session.reference, "kind": session.kind})
    return session


def update_session(auth: AuthContext, session_id, data: dict) -> JurySession:
    with transaction.atomic():
        session = access.get_session(session_id, lock=True)
        if session.status not in EDITABLE:
            raise ConflictError("La session ne peut plus être modifiée.")
        merged = {f: data.get(f, getattr(session, f)) for f in ("scheduled_at", "ends_at")}
        _check_schedule(merged)
        before = {f: str(getattr(session, f)) for f in SESSION_FIELDS if f in data}
        replanned = any(f in data and data[f] != getattr(session, f) for f in ("scheduled_at", "mode", "place", "video_link"))
        for field in SESSION_FIELDS:
            if field in data:
                setattr(session, field, data[field] if data[field] is not None else ("" if field != "ends_at" else None))
        session.save()
        _audit(auth, "juries.session_updated", "JurySession", session.id, before=before, after={f: str(data[f]) for f in data})
        if replanned and session.convocations.exists():
            _convoke(auth, session, active_members(session), replanned=True)
    return session


def cancel_session(auth: AuthContext, session_id, reason: str | None) -> JurySession:
    reason = _reason(reason, "Motivez l'annulation de la session (5 caractères au moins).")
    with transaction.atomic():
        session = access.get_session(session_id, lock=True)
        if session.status in (*SIGNED, S.ANNULEE, S.PV_EN_SIGNATURE):
            raise ConflictError("Une session dont le procès-verbal est préparé ne peut plus être annulée.")
        before = session.status
        session.status = S.ANNULEE
        session.cancelled_reason = reason
        session.save(update_fields=["status", "cancelled_reason", "updated_at"])
        _audit(auth, "juries.session_cancelled", "JurySession", session.id, before={"status": before}, after={"reason": reason})
        if session.convocations.exists():
            _notify(
                [m.user_id for m in active_members(session)],
                NotificationType.STATUS_CHANGED,
                "Session de jury annulée",
                f"La session « {session.title} » du {_when(session.scheduled_at)} est annulée : {reason}",
                _meta(session),
            )
    return session


def open_evaluation(auth: AuthContext, session_id) -> JurySession:
    with transaction.atomic():
        session = access.get_session(session_id, lock=True)
        if session.status != S.CONVOQUEE:
            raise ConflictError("L'évaluation s'ouvre après l'envoi des convocations.")
        report = rules.check_composition(session.kind, active_members(session))
        if not report["complete"]:
            raise ConflictError("Composition incomplète : " + " ; ".join(report["issues"]) + ".")
        session.status = S.EN_EVALUATION
        session.save(update_fields=["status", "updated_at"])
        _audit(auth, "juries.evaluation_opened", "JurySession", session.id, after={"status": session.status})
        _notify(
            [m.user_id for m in active_members(session)],
            NotificationType.STATUS_CHANGED,
            "Évaluation ouverte",
            f"La grille d'évaluation de la session « {session.title} » est ouverte : vous pouvez noter les dossiers.",
            _meta(session),
        )
    return session


# --- Composition --------------------------------------------------------------------------------------------------


def _direct_link_ids(dossier: SessionDossier) -> set:
    """Comptes directement lies a un dossier (candidat, directeur de memoire, tuteur) : retrait automatique."""
    ids = set()
    if dossier.follow_up_id:
        f = dossier.follow_up
        ids |= {f.scholar_id, f.supervisor_id, f.tutor_id}
    if dossier.application_id:
        ids.add(dossier.application.user_id)
    if dossier.participant_id:
        ids.add(dossier.participant_id)
    return {str(i) for i in ids if i}


def _auto_recuse(member: Member, dossier: SessionDossier) -> Recusal | None:
    if str(member.user_id) not in _direct_link_ids(dossier):
        return None
    recusal, created = Recusal.objects.get_or_create(
        member=member, dossier=dossier, defaults={"reason": "Lien direct avec le dossier (candidat, encadrement ou tutorat)."}
    )
    if created:
        _audit(member.added_by_id, "juries.recusal", "Recusal", recusal.id, after={"memberId": str(member.id), "dossierId": str(dossier.id)})
    return recusal


def add_member(auth: AuthContext, session_id, data: dict) -> Member:
    college = data["college"]
    has_vote = data.get("has_vote")
    if has_vote is None:
        has_vote = rules.DEFAULT_VOTE[College(college)]
    if college in rules.ALWAYS_VOTING and not has_vote:
        raise ValidationError("Le représentant de l'entreprise partenaire dispose d'une voix délibérative.")
    with transaction.atomic():
        session = access.get_session(session_id, lock=True)
        if session.status not in EDITABLE:
            raise ConflictError("La composition ne peut plus être modifiée.")
        user = User.objects.filter(id=data["user_id"], status="ACTIVE").first()
        if user is None:
            raise NotFoundError("Utilisateur introuvable ou inactif.")
        existing = session.members.filter(user=user).first()
        if existing and existing.withdrawn_at is None:
            raise ConflictError("Cette personne est déjà membre de la session.")
        if existing:  # membre retire puis reintegre
            member = existing
            member.withdrawn_at, member.withdrawn_reason = None, ""
            member.college, member.has_vote = college, has_vote
            member.organisation = data.get("organisation", member.organisation)
            member.is_president = data.get("is_president", False)
            member.save()
        else:
            member = Member.objects.create(
                session=session,
                user=user,
                college=college,
                has_vote=has_vote,
                organisation=data.get("organisation", ""),
                is_president=data.get("is_president", False),
                added_by_id=auth.user_id,
            )
        if member.is_president:
            session.members.exclude(id=member.id).update(is_president=False)
        for dossier in session.dossiers.select_related("follow_up", "application"):
            _auto_recuse(member, dossier)
        _audit(
            auth, "juries.member_added", "Member", member.id, after={"sessionId": str(session.id), "userId": str(user.id), "college": college}
        )
        if session.status != S.PLANIFIEE and session.convocations.exists():
            _convoke(auth, session, [member])
    return member


def update_member(auth: AuthContext, member_id, data: dict) -> Member:
    with transaction.atomic():
        member = Member.objects.select_for_update().select_related("session").filter(id=access._pk(member_id)).first()
        if member is None or member.withdrawn_at is not None:
            raise NotFoundError("Membre introuvable.")
        if member.session.status not in EDITABLE:
            raise ConflictError("La composition ne peut plus être modifiée.")
        before = {"college": member.college, "hasVote": member.has_vote}
        for field in ("college", "has_vote", "organisation", "is_president"):
            if field in data:
                setattr(member, field, data[field])
        if member.college in rules.ALWAYS_VOTING and not member.has_vote:
            raise ValidationError("Le représentant de l'entreprise partenaire dispose d'une voix délibérative.")
        member.save()
        if member.is_president:
            member.session.members.exclude(id=member.id).update(is_president=False)
        _audit(auth, "juries.member_updated", "Member", member.id, before=before, after={"college": member.college, "hasVote": member.has_vote})
    return member


def remove_member(auth: AuthContext, member_id, reason: str | None) -> None:
    with transaction.atomic():
        member = Member.objects.select_for_update().select_related("session").filter(id=access._pk(member_id)).first()
        if member is None or member.withdrawn_at is not None:
            raise NotFoundError("Membre introuvable.")
        if member.session.status not in EDITABLE:
            raise ConflictError("La composition ne peut plus être modifiée.")
        if not member.convocations.exists():
            _audit(auth, "juries.member_removed", "Member", member.id, before={"userId": str(member.user_id)})
            member.delete()
            return
        member.withdrawn_reason = _reason(reason, "Motivez le retrait d'un membre déjà convoqué (5 caractères au moins).")
        member.withdrawn_at = timezone.now()
        member.is_president = False
        member.save()
        _audit(auth, "juries.member_withdrawn", "Member", member.id, after={"reason": member.withdrawn_reason})


# --- Dossiers ----------------------------------------------------------------------------------------------------


def available_follow_ups():
    """Dossiers du Memoire-projet prets pour le Jury Special, ou liberes (session annulee, dossier retire)."""
    from followup import outcomes
    from followup.models import FollowUp

    ready = list(outcomes.jury_ready_follow_ups())
    ready_ids = {f.id for f in ready}
    stale = []
    for follow_up in FollowUp.objects.exclude(jury_session_ref="").filter(outcome="").select_related("scholar", "guichet"):
        if follow_up.id in ready_ids:
            continue
        pk = access._pk(follow_up.jury_session_ref)
        session = JurySession.objects.filter(id=pk).first() if pk else None
        if session is None or session.status == S.ANNULEE or not session.dossiers.filter(follow_up=follow_up).exists():
            stale.append(follow_up)
    return ready + stale


def available_applications():
    from applications.models import Application

    return (
        Application.objects.filter(status__in=SELECTABLE_APPLICATIONS)
        .exclude(jury_dossiers__session__status__in=[s for s in S.values if s != S.ANNULEE])
        .select_related("user", "guichet", "problem")
        .order_by("-submitted_at")[:200]
    )


def _final_version_document(follow_up):
    from followup.models import DeliverableType, DeliverableVersion

    version = (
        DeliverableVersion.objects.filter(
            deliverable__follow_up=follow_up, deliverable__type__in=[DeliverableType.MEMOIRE, DeliverableType.LIVRABLE_TECHNIQUE]
        )
        .select_related("document")
        .order_by("-deposited_at")
        .first()
    )
    return version.document if version and version.document.is_usable else None


def add_dossier(auth: AuthContext, session_id, data: dict) -> SessionDossier:
    from followup import outcomes

    with transaction.atomic():
        session = access.get_session(session_id, lock=True)
        if session.status not in DOSSIERS_OPEN:
            raise ConflictError("Les dossiers se modifient avant l'ouverture de l'évaluation.")
        order = (session.dossiers.aggregate(m=Max("order"))["m"] or 0) + 1
        fields: dict = {"session": session, "order": order, "added_by_id": auth.user_id, "summary": data.get("summary", "")}
        if session.kind == K.JURY_SPECIAL:
            pk = access._pk(data.get("follow_up_id"))
            follow_up = next((f for f in available_follow_ups() if f.id == pk), None) if pk else None
            if follow_up is None:
                raise ConflictError("Ce dossier de suivi n'est pas prêt pour le Jury Spécial (livrable final validé requis).")
            fields.update(
                follow_up=follow_up,
                title=follow_up.project_title,
                candidate_name=follow_up.scholar.full_name,
                summary=fields["summary"] or follow_up.technical_objective,
                document=_final_version_document(follow_up),
            )
        elif session.kind == K.SELECTION_CANDIDATURES:
            pk = access._pk(data.get("application_id"))
            application = next((a for a in available_applications() if a.id == pk), None) if pk else None
            if application is None:
                raise ConflictError("Candidature introuvable, non soumise ou déjà inscrite à une session.")
            title = f"{application.guichet.code} · " + (application.problem.title if application.problem_id else "Candidature libre")
            fields.update(application=application, title=title[:300], candidate_name=application.user.full_name)
        else:
            participant = None
            if data.get("participant_id"):
                participant = User.objects.filter(id=data["participant_id"]).first()
                if participant is None:
                    raise NotFoundError("Participant introuvable.")
            title = (data.get("title") or "").strip() or (participant.full_name if participant else "")
            if not title:
                raise ValidationError("Indiquez le participant ou le libellé du dossier.")
            fields.update(participant=participant, title=title[:300], candidate_name=participant.full_name if participant else title[:200])
        try:
            with transaction.atomic():
                dossier = SessionDossier.objects.create(**fields)
        except IntegrityError as exc:
            raise ConflictError("Ce dossier est déjà inscrit à la session.") from exc
        if dossier.follow_up_id:
            outcomes.mark_jury_scheduled(
                dossier.follow_up_id, session_ref=str(session.id), actor_id=auth.user_id, scheduled_for=session.scheduled_at
            )
        for member in active_members(session):
            _auto_recuse(member, dossier)
        _audit(auth, "juries.dossier_added", "SessionDossier", dossier.id, after={"sessionId": str(session.id), "title": dossier.title})
    return dossier


def remove_dossier(auth: AuthContext, dossier_id) -> None:
    with transaction.atomic():
        dossier = access.get_dossier(dossier_id, lock=True)
        if dossier.session.status not in DOSSIERS_OPEN:
            raise ConflictError("Les dossiers se modifient avant l'ouverture de l'évaluation.")
        if dossier.conflict_declarations.exists() or dossier.recusals.exists():
            raise ConflictError("Des déclarations portent déjà sur ce dossier : il ne peut plus être retiré.")
        _audit(auth, "juries.dossier_removed", "SessionDossier", dossier.id, before={"title": dossier.title})
        dossier.delete()


# --- Convocations et prealables des membres --------------------------------------------------------------------------


def _convoke(auth: AuthContext, session: JurySession, members, *, replanned: bool = False) -> int:
    sent = 0
    where = _where(session)
    for member in members:
        last = member.convocations.order_by("-number").first()
        if last and not replanned:
            continue
        Convocation.objects.create(
            session=session,
            member=member,
            number=(last.number + 1) if last else 1,
            scheduled_at=session.scheduled_at,
            mode=session.mode,
            place=session.video_link if session.mode == SessionMode.VISIO else session.place,
            sent_by_id=auth.user_id,
        )
        sent += 1
        title = "Nouvelle convocation (session replanifiée)" if replanned else "Convocation à une session de jury"
        _notify(
            [member.user_id],
            NotificationType.STATUS_CHANGED,
            title,
            f"Vous êtes convoqué(e) à la session « {session.title} » ({SessionKind(session.kind).label}) le "
            f"{_when(session.scheduled_at)}, {where}. Accusez réception, signez l'engagement de confidentialité et déclarez "
            "vos éventuels conflits d'intérêts depuis votre espace jury avant d'accéder aux dossiers.",
            _meta(session),
        )
    if sent:
        _audit(auth, "juries.convocations_sent", "JurySession", session.id, after={"count": sent, "replanned": replanned})
    return sent


def send_convocations(auth: AuthContext, session_id) -> int:
    with transaction.atomic():
        session = access.get_session(session_id, lock=True)
        if session.status not in DOSSIERS_OPEN + (S.EN_EVALUATION,):
            raise ConflictError("Les convocations ne peuvent plus être envoyées.")
        members = active_members(session)
        report = rules.check_composition(session.kind, members)
        if not report["complete"]:
            raise ConflictError("Composition incomplète : " + " ; ".join(report["issues"]) + ".")
        if not session.dossiers.exists():
            raise ConflictError("Inscrivez au moins un dossier avant de convoquer le jury.")
        if session.mode == SessionMode.VISIO and not session.video_link:
            raise ConflictError("Indiquez le lien de visioconférence avant de convoquer le jury.")
        if session.mode == SessionMode.PRESENTIEL and not session.place:
            raise ConflictError("Indiquez le lieu de la session avant de convoquer le jury.")
        sent = _convoke(auth, session, members)
        if session.status == S.PLANIFIEE:
            session.status = S.CONVOQUEE
            session.save(update_fields=["status", "updated_at"])
    return sent


def acknowledge(auth: AuthContext, session_id) -> Acknowledgement:
    with transaction.atomic():
        session, member = access.get_membership(auth, session_id)
        convocation = access.latest_convocation(member)
        existing = Acknowledgement.objects.filter(convocation=convocation).first()
        if existing:
            return existing
        ack = Acknowledgement.objects.create(convocation=convocation, member=member)
        _audit(auth, "juries.convocation_acknowledged", "Convocation", convocation.id, after={"number": convocation.number})
    return ack


def accept_confidentiality(auth: AuthContext, session_id, text_hash: str | None = None) -> ConfidentialityUndertaking:
    with transaction.atomic():
        session, member = access.get_membership(auth, session_id)
        if not access.is_acknowledged(member):
            raise ConflictError("Accusez d'abord réception de votre convocation.")
        if text_hash and text_hash != rules.CONFIDENTIALITY_HASH:
            raise ConflictError("Le texte de l'engagement a changé : rechargez la page.")
        existing = ConfidentialityUndertaking.objects.filter(member=member).first()
        if existing:
            return existing
        undertaking = ConfidentialityUndertaking.objects.create(
            member=member, text_version=rules.CONFIDENTIALITY_VERSION, text_hash=rules.CONFIDENTIALITY_HASH
        )
        _audit(auth, "juries.confidentiality_signed", "Member", member.id, after={"version": rules.CONFIDENTIALITY_VERSION})
    return undertaking


def declare_conflicts(auth: AuthContext, session_id, conflicts: list[dict]) -> list[Recusal]:
    """
    Declaration d'ensemble sur les dossiers de la session (a sa date) et conflits declares dossier par
    dossier : chaque conflit retire aussitot le membre de l'evaluation du dossier (ajout seul).
    """
    with transaction.atomic():
        session, member = access.get_membership(auth, session_id, lock=True)
        if session.status not in (S.CONVOQUEE, S.EN_EVALUATION):
            raise ConflictError("Les déclarations se font entre la convocation et la préparation du procès-verbal.")
        if not access.is_acknowledged(member):
            raise ConflictError("Accusez d'abord réception de votre convocation.")
        dossiers = {d.id: d for d in session.dossiers.all()}
        wanted = {}
        for item in conflicts:
            pk = access._pk(item.get("dossier_id"))
            if pk not in dossiers:
                raise ValidationError("Dossier inconnu dans la déclaration.")
            wanted[pk] = _reason(item.get("nature"), "Précisez la nature de chaque conflit déclaré (5 caractères au moins).")
        ConflictDeclaration.objects.create(session=session, member=member, has_conflict=bool(wanted))
        recusals = []
        already = access.recused_dossier_ids(member)
        for pk, nature in wanted.items():
            declaration = ConflictDeclaration.objects.create(
                session=session, member=member, dossier=dossiers[pk], has_conflict=True, nature=nature
            )
            if pk in already:
                continue
            recusal = Recusal.objects.create(member=member, dossier=dossiers[pk], declaration=declaration, reason="Conflit d'intérêts déclaré.")
            recusals.append(recusal)
            _audit(auth, "juries.recusal", "Recusal", recusal.id, after={"memberId": str(member.id), "dossierId": str(pk)})
        _audit(auth, "juries.conflicts_declared", "Member", member.id, after={"conflicts": [str(pk) for pk in wanted]})
        if recusals:
            _notify(
                officer_ids(),
                NotificationType.STATUS_CHANGED,
                "Conflit d'intérêts déclaré",
                f"{member.user.full_name} a déclaré un conflit d'intérêts sur {len(recusals)} dossier(s) de la session "
                f"« {session.title} » et en est retiré(e) de l'évaluation.",
                _meta(session),
            )
    return recusals


# --- Notes et deliberation ------------------------------------------------------------------------------------------


def evaluation_total(scores: dict, criteria: list[dict]) -> Decimal:
    points = sum(Decimal(scores[c["code"]]) for c in criteria)
    maximum = sum(Decimal(c["max"]) for c in criteria)
    return (points * 20 / maximum).quantize(CENT, rounding=ROUND_HALF_UP) if maximum else Decimal("0")


def submit_scores(auth: AuthContext, dossier_id, scores: dict, comment: str = "") -> Evaluation:
    with transaction.atomic():
        dossier, member = access.get_member_dossier(auth, dossier_id)
        session = dossier.session
        access.assert_dossier_access(member, dossier)
        if session.status != S.EN_EVALUATION:
            raise ConflictError("La grille d'évaluation n'est pas ouverte pour cette session.")
        if not member.has_vote:
            raise ForbiddenError("Seuls les membres avec voix délibérative notent les dossiers.")
        if hasattr(dossier, "decision"):
            raise ConflictError("La délibération sur ce dossier est close.")
        criteria = session.grid.criteria
        codes = {c["code"] for c in criteria}
        if set(scores) != codes:
            raise ValidationError("Notez chaque critère de la grille, et seulement ceux-là.")
        for c in criteria:
            value = scores[c["code"]]
            if not isinstance(value, int) or value < 0 or value > int(c["max"]):
                raise ValidationError(f"Note invalide pour « {c['label']} » (0 à {c['max']}).")
        try:
            with transaction.atomic():
                evaluation = Evaluation.objects.create(
                    member=member,
                    dossier=dossier,
                    grid_version=session.grid.version,
                    total=evaluation_total(scores, criteria),
                    comment=(comment or "").strip(),
                )
        except IntegrityError as exc:
            raise ConflictError("Vous avez déjà noté ce dossier (les notes ne se modifient pas).") from exc
        Score.objects.bulk_create(
            [
                Score(evaluation=evaluation, member=member, dossier=dossier, criterion=c["code"], value=scores[c["code"]], max=int(c["max"]))
                for c in criteria
            ]
        )
        _audit(
            auth, "juries.scores_submitted", "Evaluation", evaluation.id, after={"dossierId": str(dossier.id), "total": str(evaluation.total)}
        )
    return evaluation


def dossier_stats(dossier: SessionDossier, members: list[Member] | None = None) -> dict:
    """
    Evaluations retenues pour un dossier : membres actifs avec voix deliberative non retires. Une
    evaluation d'un membre retire ensuite (conflit declare apres coup) est exclue de la moyenne.
    """
    members = active_members(dossier.session) if members is None else members
    recused = set(Recusal.objects.filter(dossier=dossier).values_list("member_id", flat=True))
    eligible = {m.id for m in members if m.has_vote and m.id not in recused}
    evaluations = list(dossier.evaluations.all())
    counted = [e for e in evaluations if e.member_id in eligible]
    average = (sum(e.total for e in counted) / len(counted)).quantize(CENT, rounding=ROUND_HALF_UP) if counted else None
    return {
        "eligible_voters": len(eligible),
        "evaluations": len(counted),
        "excluded_evaluations": len(evaluations) - len(counted),
        "quorum": rules.quorum(len(eligible)),
        "average": average,
        "recused_member_ids": recused,
    }


def record_decision(auth: AuthContext, dossier_id, data: dict) -> Decision:
    with transaction.atomic():
        dossier = access.get_dossier(dossier_id, lock=True)
        session = access.get_session(dossier.session_id, lock=True)
        if session.status != S.EN_EVALUATION:
            raise ConflictError("La délibération se tient pendant l'évaluation de la session.")
        if data["outcome"] not in rules.OUTCOMES[SessionKind(session.kind)]:
            raise ValidationError("Décision non prévue pour ce type de jury.")
        if hasattr(dossier, "decision"):
            raise ConflictError("La décision sur ce dossier est déjà enregistrée.")
        stats = dossier_stats(dossier)
        if stats["eligible_voters"] == 0:
            raise ConflictError("Aucun membre votant habilité sur ce dossier.")
        if stats["evaluations"] < stats["quorum"]:
            raise ConflictError(f"Quorum non atteint : {stats['evaluations']} évaluation(s) sur {stats['quorum']} requises.")
        decision = Decision.objects.create(
            session=session,
            dossier=dossier,
            outcome=data["outcome"],
            average=stats["average"],
            evaluations_count=stats["evaluations"],
            votes_for=data.get("votes_for"),
            votes_against=data.get("votes_against"),
            abstentions=data.get("abstentions"),
            motivation=_reason(data.get("motivation"), "Motivez la décision du jury (5 caractères au moins)."),
            recorded_by_id=auth.user_id,
        )
        _audit(auth, "juries.decision_recorded", "Decision", decision.id, after={"dossierId": str(dossier.id), "outcome": decision.outcome})
    return decision


# --- Proces-verbal ---------------------------------------------------------------------------------------------------


def required_signers(session: JurySession, minutes: Minutes | None = None) -> list[Member]:
    """Membres actifs appeles a signer le PV, a l'exception de celui qui l'a prepare."""
    preparer = str(minutes.prepared_by_id) if minutes else None
    return [m for m in active_members(session) if str(m.user_id) != preparer]


def minutes_content(session: JurySession, prepared_by: User) -> dict:
    members = active_members(session)
    names = {m.id: m.user.full_name for m in members}
    dossiers = []
    for dossier in session.dossiers.select_related("decision").order_by("order", "created_at"):
        stats = dossier_stats(dossier, members)
        decision = dossier.decision
        dossiers.append(
            {
                "dossierId": str(dossier.id),
                "titre": dossier.title,
                "candidat": dossier.candidate_name,
                "moyenne": str(decision.average) if decision.average is not None else None,
                "evaluations": decision.evaluations_count,
                "retraits": sorted(names[m] for m in stats["recused_member_ids"] if m in names),
                "decision": decision.outcome,
                "decisionLibelle": DecisionOutcome(decision.outcome).label,
                "motivation": decision.motivation,
                "votes": {"pour": decision.votes_for, "contre": decision.votes_against, "abstentions": decision.abstentions},
            }
        )
    return {
        "numero": f"PV-{session.reference}",
        "session": {
            "id": str(session.id),
            "reference": session.reference,
            "type": session.kind,
            "typeLibelle": SessionKind(session.kind).label,
            "titre": session.title,
            "date": session.scheduled_at.isoformat(),
            "modalite": SessionMode(session.mode).label,
            "lieu": _where(session),
        },
        "grille": {"version": session.grid.version, "criteres": session.grid.criteria},
        "membres": [
            {
                "membreId": str(m.id),
                "nom": m.user.full_name,
                "organisation": m.organisation,
                "college": m.college,
                "collegeLibelle": College(m.college).label,
                "voixDeliberative": m.has_vote,
                "president": m.is_president,
            }
            for m in members
        ],
        "dossiers": dossiers,
        "preparePar": prepared_by.full_name,
        "prepareLe": timezone.now().isoformat(),
    }


def prepare_minutes(auth: AuthContext, session_id) -> Minutes:
    with transaction.atomic():
        session = access.get_session(session_id, lock=True)
        if session.status != S.EN_EVALUATION:
            raise ConflictError("Le procès-verbal se prépare à l'issue de la délibération.")
        dossiers = list(session.dossiers.all())
        if not dossiers:
            raise ConflictError("Aucun dossier dans la session.")
        undecided = [d.title for d in dossiers if not Decision.objects.filter(dossier=d).exists()]
        if undecided:
            raise ConflictError(f"{len(undecided)} dossier(s) sans décision : délibérez sur chaque dossier avant le procès-verbal.")
        preparer = User.objects.get(id=auth.user_id)
        if not [m for m in active_members(session) if str(m.user_id) != str(preparer.id)]:
            raise ConflictError("Aucun membre ne peut signer ce procès-verbal.")
        content = minutes_content(session, preparer)
        minutes = Minutes.objects.create(
            session=session, number=content["numero"], content=content, content_hash=canonical_hash(content), prepared_by=preparer
        )
        session.status = S.PV_EN_SIGNATURE
        session.save(update_fields=["status", "updated_at"])
        _audit(auth, "juries.minutes_prepared", "Minutes", minutes.id, after={"hash": minutes.content_hash})
        _notify(
            [m.user_id for m in required_signers(session, minutes)],
            NotificationType.STATUS_CHANGED,
            "Procès-verbal à signer",
            f"Le procès-verbal {minutes.number} de la session « {session.title} » est prêt : relisez-le et signez-le "
            "électroniquement depuis votre espace jury.",
            _meta(session),
        )
    return minutes


def sign_minutes(auth: AuthContext, session_id, content_hash: str) -> MinutesSignature:
    with transaction.atomic():
        session, member = access.get_membership(auth, session_id, lock=True)
        minutes = Minutes.objects.filter(session=session).first()
        if minutes is None or session.status != S.PV_EN_SIGNATURE:
            raise ConflictError("Aucun procès-verbal en signature pour cette session.")
        if str(minutes.prepared_by_id) == str(auth.user_id):
            raise ForbiddenError("Vous avez préparé ce procès-verbal : vous ne pouvez pas le signer.")
        if (content_hash or "").strip().lower() != minutes.content_hash:
            raise ConflictError("L'empreinte signée ne correspond pas au procès-verbal : rechargez-le avant de signer.")
        try:
            with transaction.atomic():
                signature = MinutesSignature.objects.create(
                    minutes=minutes, member=member, signer_id=auth.user_id, signer_name=member.user.full_name, signed_hash=minutes.content_hash
                )
        except IntegrityError as exc:
            raise ConflictError("Vous avez déjà signé ce procès-verbal.") from exc
        _audit(auth, "juries.minutes_signed", "Minutes", minutes.id, after={"memberId": str(member.id), "hash": minutes.content_hash})
        signed = set(minutes.signatures.values_list("member_id", flat=True))
        if all(m.id in signed for m in required_signers(session, minutes)):
            session.status = S.PV_SIGNE
            session.save(update_fields=["status", "updated_at"])
            certification = Certification.objects.create(
                session=session, firm=rules.certification_firm(), due_date=rules.default_certification_due(today())
            )
            CertificationEvent.objects.create(certification=certification, status=certification.status, comment="Procès-verbal signé.")
            _audit(None, "juries.minutes_completed", "Minutes", minutes.id, after={"signatures": len(signed)})
            _notify(
                officer_ids(),
                NotificationType.STATUS_CHANGED,
                "Procès-verbal signé",
                f"Tous les membres ont signé le procès-verbal {minutes.number} : les décisions peuvent être publiées.",
                _meta(session),
            )
    return signature


# --- Publication -----------------------------------------------------------------------------------------------------


def _issue_decision_document(decision_id) -> None:
    from documents import official
    from documents.models import OfficialDocument, OfficialDocumentKind

    decision = Decision.objects.select_related("dossier__follow_up__scholar", "session").get(id=decision_id)
    follow_up = decision.dossier.follow_up
    kind = OfficialDocumentKind.DECISION_JURY
    if OfficialDocument.objects.filter(kind=kind, source_type="JuryDecision", source_id=str(decision.id)).exists():
        return
    session = decision.session
    try:
        official.issue(
            holder=follow_up.scholar,
            kind=kind,
            title="Décision du Jury Spécial",
            object=(
                f"Le Jury Spécial réuni le {timezone.localtime(session.scheduled_at).strftime('%d/%m/%Y')} (session {session.reference}) "
                f"a décidé, pour le projet « {follow_up.project_title} » : {DecisionOutcome(decision.outcome).label.lower()}. "
                f"Procès-verbal {session.minutes.number}, empreinte SHA-256 {session.minutes.content_hash}."
            ),
            source_type="JuryDecision",
            source_id=str(decision.id),
            metadata={"sessionId": str(session.id), "followUpId": str(follow_up.id), "outcome": decision.outcome},
            issued_by_id=session.published_by_id,
        )
    except IntegrityError:  # emission concurrente
        return


def publish(auth: AuthContext, session_id) -> JurySession:
    from documents import official
    from followup import outcomes

    with transaction.atomic():
        session = access.get_session(session_id, lock=True)
        if session.status != S.PV_SIGNE:
            raise ConflictError("Les décisions se publient une fois le procès-verbal signé par tous les membres.")
        session.status = S.PUBLIEE
        session.published_at = timezone.now()
        session.published_by_id = auth.user_id
        session.save(update_fields=["status", "published_at", "published_by", "updated_at"])
        decisions = list(Decision.objects.filter(session=session).select_related("dossier__application", "dossier__participant"))
        for decision in decisions:
            dossier = decision.dossier
            label = DecisionOutcome(decision.outcome).label
            if dossier.follow_up_id:
                outcomes.record_outcome(
                    dossier.follow_up_id,
                    outcome=decision.outcome,
                    actor_id=auth.user_id,
                    session_ref=str(session.id),
                    decided_at=decision.created_at,
                )
                pk = decision.id
                transaction.on_commit(lambda pk=pk: official.safely(_issue_decision_document, pk))
            else:
                recipient = dossier.application.user_id if dossier.application_id else dossier.participant_id
                _notify(
                    [recipient],
                    NotificationType.STATUS_CHANGED,
                    f"Décision du jury : {SessionKind(session.kind).label}",
                    f"Le jury de la session « {session.title} » a rendu sa décision sur « {dossier.title} » : {label.lower()}.",
                    _meta(session, dossierId=dossier.id),
                )
        _audit(auth, "juries.decisions_published", "JurySession", session.id, after={"decisions": len(decisions)})
    return session


# --- Certification -----------------------------------------------------------------------------------------------------


def update_certification(auth: AuthContext, session_id, data: dict) -> Certification:
    from documents.models import Document

    with transaction.atomic():
        session = access.get_session(session_id, lock=True)
        if session.status not in SIGNED:
            raise ConflictError("La certification suit la signature du procès-verbal.")
        certification = Certification.objects.select_for_update().get(session=session)
        before = {"status": certification.status, "dueDate": str(certification.due_date)}
        if certification.status in FINAL_CERTIFICATION and data.get("status", certification.status) != certification.status:
            raise ConflictError("La certification est close.")
        for field in ("firm", "due_date", "comment"):
            if data.get(field) is not None:
                setattr(certification, field, data[field])
        status = data.get("status")
        now = timezone.now()
        if status and status != certification.status:
            certification.status = status
            if status in (CertificationStatus.TRANSMIS, CertificationStatus.EN_COURS) and certification.transmitted_at is None:
                certification.transmitted_at = now
            if status in FINAL_CERTIFICATION:
                certification.certified_at = now
        if data.get("report_document_id"):
            document = Document.objects.filter(id=data["report_document_id"], owner_id=auth.user_id).first()
            if document is None or not document.is_usable:
                raise NotFoundError("Rapport du cabinet introuvable (téléversez-le d'abord).")
            certification.report_document = document
        certification.updated_by_id = auth.user_id
        certification.save()
        CertificationEvent.objects.create(
            certification=certification, status=certification.status, comment=(data.get("comment") or "").strip(), actor_id=auth.user_id
        )
        _audit(auth, "juries.certification_updated", "Certification", certification.id, before=before, after={"status": certification.status})
    return certification


# --- Grilles et cibles ---------------------------------------------------------------------------------------------------


def create_grid(auth: AuthContext, kind: str, criteria: list[dict], note: str = "") -> EvaluationGrid:
    if not 1 <= len(criteria) <= 12:
        raise ValidationError("La grille compte de 1 à 12 critères.")
    codes = [c["code"].strip() for c in criteria]
    if len(set(codes)) != len(codes) or not all(codes):
        raise ValidationError("Chaque critère a un code unique.")
    if any(int(c["max"]) not in (5, 10, 20) for c in criteria):
        raise ValidationError("Chaque critère est noté sur 5, 10 ou 20.")
    with transaction.atomic():
        version = (EvaluationGrid.objects.filter(kind=kind).aggregate(m=Max("version"))["m"] or 0) + 1
        EvaluationGrid.objects.filter(kind=kind, is_active=True).update(is_active=False)
        grid = EvaluationGrid.objects.create(
            kind=kind,
            version=version,
            criteria=[{"code": c["code"].strip(), "label": c["label"].strip(), "max": int(c["max"])} for c in criteria],
            note=note,
            is_active=True,
            created_by_id=auth.user_id,
        )
        _audit(auth, "juries.grid_published", "EvaluationGrid", grid.id, after={"kind": kind, "version": version})
    return grid


def set_targets(auth: AuthContext, period: str, targets: list[dict]) -> list[ResultTarget]:
    from juries.indicators import INDICATOR_CODES

    rows = []
    with transaction.atomic():
        for item in targets:
            if item["indicator"] not in INDICATOR_CODES:
                raise ValidationError(f"Indicateur inconnu : {item['indicator']}.")
            target = Decimal(str(item["target"]))
            if target < 0:
                raise ValidationError("Une cible ne peut pas être négative.")
            row = ResultTarget.objects.filter(indicator=item["indicator"], period=period).first()
            before = str(row.target) if row else None
            if row is None:
                row = ResultTarget(indicator=item["indicator"], period=period)
            row.target, row.note, row.updated_by_id = target, item.get("note", ""), auth.user_id
            row.save()
            rows.append(row)
            _audit(
                auth,
                "juries.target_set",
                "ResultTarget",
                row.id,
                before={"target": before},
                after={"indicator": row.indicator, "period": period, "target": str(target)},
            )
    return rows
