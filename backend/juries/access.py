"""
Controle d'acces aux sessions de jury (API-07 anti-BOLA).

- Responsable des jurys et administration (`juries:manage` / `juries:read`) : toutes les sessions,
  par les routes /suivi-jurys (double authentification obligatoire pour le role interne).
- Membre d'un jury : uniquement les sessions dont il est membre actif ET pour lesquelles il a recu
  une convocation, par les routes /jurys ; 404 sinon (la session n'existe pas pour lui).

Acces d'un membre au contenu d'un dossier, dans l'ordre : accuse de reception de la convocation,
engagement de confidentialite, declaration de conflit d'interets couvrant ce dossier, absence de
retrait (conflit declare ou lien direct). Chaque manque repond 403 avec un code stable.
"""

from core.errors import CodedError, NotFoundError
from core.permissions import AuthContext
from juries.models import JurySession, Member, SessionDossier

NOT_FOUND = "Session de jury introuvable."
DOSSIER_NOT_FOUND = "Dossier introuvable."

ACK_REQUIRED = "ACKNOWLEDGEMENT_REQUIRED"
CONFIDENTIALITY_REQUIRED = "CONFIDENTIALITY_REQUIRED"
COI_REQUIRED = "COI_DECLARATION_REQUIRED"
RECUSED = "RECUSED"


def _pk(value):
    from applications.services import parse_uuid

    return parse_uuid(value)


def get_session(session_id, *, lock: bool = False) -> JurySession:
    pk = _pk(session_id)
    queryset = JurySession.objects.select_related("grid", "created_by", "published_by")
    if lock:
        queryset = queryset.select_for_update(of=("self",))
    session = queryset.filter(id=pk).first() if pk else None
    if session is None:
        raise NotFoundError(NOT_FOUND)
    return session


def get_dossier(dossier_id, *, lock: bool = False) -> SessionDossier:
    pk = _pk(dossier_id)
    queryset = SessionDossier.objects.select_related("session__grid", "follow_up", "application", "participant", "document")
    if lock:
        queryset = queryset.select_for_update(of=("self",))
    dossier = queryset.filter(id=pk).first() if pk else None
    if dossier is None:
        raise NotFoundError(DOSSIER_NOT_FOUND)
    return dossier


def get_member_row(member_id) -> Member:
    pk = _pk(member_id)
    member = Member.objects.filter(id=pk).first() if pk else None
    if member is None:
        raise NotFoundError("Membre introuvable.")
    return member


def membership(auth: AuthContext, session: JurySession) -> Member | None:
    """Membre actif et convoque de la session, sinon None."""
    return (
        Member.objects.select_related("user", "session")
        .filter(session=session, user_id=auth.user_id, withdrawn_at__isnull=True, convocations__isnull=False)
        .distinct()
        .first()
    )


def get_membership(auth: AuthContext, session_id, *, lock: bool = False) -> tuple[JurySession, Member]:
    session = get_session(session_id, lock=lock)
    member = membership(auth, session)
    if member is None:
        raise NotFoundError(NOT_FOUND)
    return session, member


def get_member_dossier(auth: AuthContext, dossier_id) -> tuple[SessionDossier, Member]:
    dossier = get_dossier(dossier_id)
    member = membership(auth, dossier.session)
    if member is None:
        raise NotFoundError(DOSSIER_NOT_FOUND)
    return dossier, member


# --- Etat des prealables du membre ------------------------------------------------------------------------------


def latest_convocation(member: Member):
    return member.convocations.order_by("-number").first()


def is_acknowledged(member: Member) -> bool:
    convocation = latest_convocation(member)
    return convocation is not None and hasattr(convocation, "acknowledgement")


def has_confidentiality(member: Member) -> bool:
    return hasattr(member, "confidentiality")


def covered_dossier_ids(member: Member, dossiers=None) -> set:
    """
    Dossiers couverts par une declaration du membre : declaration d'ensemble posterieure a l'inscription du
    dossier, ou declaration propre a ce dossier. Un dossier ajoute ensuite demande une nouvelle declaration.
    """
    declarations = list(member.conflict_declarations.all())
    dossiers = list(member.session.dossiers.all()) if dossiers is None else dossiers
    global_dates = [d.declared_at for d in declarations if d.dossier_id is None]
    specific = {d.dossier_id for d in declarations if d.dossier_id is not None}
    latest = max(global_dates) if global_dates else None
    return {d.id for d in dossiers if d.id in specific or (latest is not None and latest >= d.created_at)}


def recused_dossier_ids(member: Member) -> set:
    return set(member.recusals.values_list("dossier_id", flat=True))


def assert_dossier_access(member: Member, dossier: SessionDossier) -> None:
    if not is_acknowledged(member):
        raise CodedError(403, ACK_REQUIRED, "Accusez d'abord réception de votre convocation.")
    if not has_confidentiality(member):
        raise CodedError(403, CONFIDENTIALITY_REQUIRED, "Signez d'abord l'engagement de confidentialité de la session.")
    if dossier.id not in covered_dossier_ids(member):
        raise CodedError(403, COI_REQUIRED, "Déclarez d'abord vos éventuels conflits d'intérêts sur les dossiers de la session.")
    if dossier.id in recused_dossier_ids(member):
        raise CodedError(403, RECUSED, "Vous êtes retiré(e) de l'évaluation de ce dossier (conflit d'intérêts).")
