"""
Designation du responsable religieux par ses fideles, Prix du Bon Berger (TDR du Prix, section 5.3 ; note
GCL-SITE-2026-11-COR, rubrique 4.3, encadre « Regle du Programme ») :

- seuls les fideles confirmes par leur communaute (rattachement `FideleEglise` actif, demande validee, non annule
  pour fraude) designent ;
- une seule designation par fidele et par edition (contrainte en base) ;
- seul le responsable religieux (role PASTEUR actif) de la communaute qui a confirme le fidele est propose ;
- les trois reponses sont obligatoires (questions reprises mot pour mot du TDR, section 5.3) ;
- confidentialite : reponses chiffrees ; le fidele ne relit pas ses reponses une fois envoyees ; le responsable ne voit,
  apres la cloture seulement, que le nombre de designations recues ; le Comite du Prix lit les temoignages sans
  leur auteur ;
- cloture automatique le 30 juillet 2027 a 23 h 59, heure de Kinshasa, controlee par le serveur.
"""

import datetime

from django.db import IntegrityError, transaction
from django.db.models import Count
from django.utils import timezone

from core.audit import write_audit_log
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from dcl.calendar import KINSHASA
from dcl.enums import RoleEglise, StatutDemande, Tradition
from dcl.models import DesignationBonBerger, EgliseRole, FideleEglise, PrixEdition
from dcl.services.common import dec, eglise_resume, enc, j

EDITION_OUVERTE = 2027
# Le formulaire se ferme le 30 juillet 2027 a 23 h 59, heure de Kinshasa : refuse a partir de cet instant.
CLOTURES = {2027: datetime.datetime(2027, 7, 30, 23, 59, tzinfo=KINSHASA)}
QUESTIONS = (
    "Votre responsable religieux vous a-t-il encouragé à vous inscrire et à entreprendre ? Comment ?",
    "A-t-il organisé ou relayé le rendez-vous mensuel du Contenu Local et la levée de fonds ?",
    "Qu’est-ce qui a changé dans votre vie ou dans votre activité grâce à son engagement ?",
)
REPONSE_MAX = 2000

NON_CONFIRME = "Seuls les fidèles confirmés par leur communauté peuvent désigner leur responsable religieux."
DEJA = "Vous avez déjà désigné votre responsable religieux pour cette édition. Chaque fidèle ne désigne qu'une fois."
CLOSE = "Les désignations pour le Prix du Bon Berger 2027 sont closes depuis le 30 juillet 2027 à 23 h 59 (heure de Kinshasa)."
SANS_RESPONSABLE = "Votre communauté n'a pas encore de responsable religieux enregistré sur la plateforme."


def _now():
    return timezone.now()


def cloture(edition: int = EDITION_OUVERTE) -> datetime.datetime:
    return CLOTURES[edition]


def is_open(edition: int = EDITION_OUVERTE, moment=None) -> bool:
    return edition in CLOTURES and (moment or _now()) < CLOTURES[edition]


def confirmed_membership(user_id) -> FideleEglise | None:
    """Rattachement qui fait du fidele un « fidele confirme par sa communaute » (comme pour le classement du Prix)."""
    return (
        FideleEglise.objects.filter(user_id=user_id, jusqu_au__isnull=True, annule_fraude=False, demande__statut=StatutDemande.RECOMMANDE)
        .select_related("eglise")
        .first()
    )


def _responsables(membre: FideleEglise, user_id) -> list[EgliseRole]:
    return list(
        EgliseRole.objects.filter(eglise=membre.eglise, role=RoleEglise.PASTEUR, revoque_le__isnull=True)
        .exclude(user_id=user_id)
        .select_related("user")
        .order_by("depuis")
    )


def _edition_row(edition: int) -> PrixEdition:
    row = PrixEdition.objects.filter(edition=edition).first()
    if row is None:
        raise NotFoundError("Édition inconnue.")
    return row


def state(user_id) -> dict:
    """Ce que voit le fidele : eligibilite, responsable propose, questions, et s'il a deja designe (jamais ses reponses)."""
    edition = EDITION_OUVERTE
    done = DesignationBonBerger.objects.filter(edition_id=edition, fidele_id=user_id).first()
    membre = confirmed_membership(user_id)
    responsables = _responsables(membre, user_id) if membre else []
    if done:
        motif = DEJA
    elif not is_open(edition):
        motif = CLOSE
    elif membre is None:
        motif = NON_CONFIRME
    elif not responsables:
        motif = SANS_RESPONSABLE
    else:
        motif = None
    return {
        "edition": edition,
        "ouverte": is_open(edition),
        "cloture": j(cloture(edition)),
        "questions": list(QUESTIONS),
        "peut_designer": motif is None,
        "motif": motif,
        "deja_designe": done is not None,
        "designee_le": j(done.designee_le) if done else None,
        "eglise": eglise_resume(membre.eglise) if membre else None,
        "responsables": [{"id": j(r.user_id), "nom": r.user.full_name} for r in responsables] if not done else [],
    }


def designate(user_id, responsable_id, reponses: list[str]) -> dict:
    edition = EDITION_OUVERTE
    if not is_open(edition):
        raise ForbiddenError(CLOSE)
    reponses = [str(r or "").strip() for r in (reponses or [])]
    if len(reponses) != len(QUESTIONS) or not all(reponses):
        raise ValidationError("Les trois réponses sont obligatoires.")
    if any(len(r) > REPONSE_MAX for r in reponses):
        raise ValidationError(f"Chaque réponse compte {REPONSE_MAX} caractères au plus.")
    with transaction.atomic():
        membre = confirmed_membership(user_id)
        if membre is None:
            raise ForbiddenError(NON_CONFIRME)
        if DesignationBonBerger.objects.filter(edition_id=edition, fidele_id=user_id).exists():
            raise ConflictError(DEJA)
        responsables = {str(r.user_id): r for r in _responsables(membre, user_id)}
        if not responsables:
            raise ForbiddenError(SANS_RESPONSABLE)
        # Seul le responsable de la communaute qui a confirme le fidele peut etre designe.
        if str(responsable_id) not in responsables:
            raise ValidationError("Vous ne pouvez désigner que le responsable religieux de la communauté qui vous a confirmé.")
        try:
            with transaction.atomic():
                row = DesignationBonBerger.objects.create(
                    edition=_edition_row(edition),
                    fidele_id=user_id,
                    membre=membre,
                    eglise=membre.eglise,
                    responsable_id=responsables[str(responsable_id)].user_id,
                    reponse_1_chiffree=enc(reponses[0]),
                    reponse_2_chiffree=enc(reponses[1]),
                    reponse_3_chiffree=enc(reponses[2]),
                )
        except IntegrityError as exc:  # double envoi concurrent : la contrainte d'unicite tranche
            raise ConflictError(DEJA) from exc
        # Journal : le fait de designer, jamais le contenu ni le responsable designe (confidentialite).
        write_audit_log(user_id=user_id, action="dcl.prix_designation", resource_type="DesignationBonBerger", resource_id=row.id)
    return state(user_id)


def count_for_responsable(eglise, roles: set[str], user_id, moment=None) -> dict | None:
    """Tableau de bord de la communaute : le responsable religieux seul, et seulement apres la cloture, voit le nombre."""
    if RoleEglise.PASTEUR not in roles:
        return None
    edition = EDITION_OUVERTE
    if is_open(edition, moment):
        return {"edition": edition, "cloture": j(cloture(edition)), "visible": False, "nombre": None}
    nombre = DesignationBonBerger.objects.filter(edition_id=edition, eglise=eglise, responsable_id=user_id).count()
    return {"edition": edition, "cloture": j(cloture(edition)), "visible": True, "nombre": nombre}


def testimonies(edition: int, tradition: str | None, actor_id) -> dict:
    """Comite du Prix : temoignages par communaute et par responsable, sans l'identite de leurs auteurs."""
    rule = _edition_row(edition)
    qs = DesignationBonBerger.objects.filter(edition=rule).select_related("eglise", "responsable")
    if tradition:
        qs = qs.filter(eglise__tradition=tradition)
    groups: dict[tuple, dict] = {}
    for d in qs.order_by("eglise__nom", "designee_le"):
        key = (d.eglise_id, d.responsable_id)
        group = groups.setdefault(
            key,
            {"eglise": eglise_resume(d.eglise), "responsable": d.responsable.full_name, "nombre": 0, "temoignages": []},
        )
        group["nombre"] += 1
        group["temoignages"].append(
            {
                "designee_le": j(d.designee_le),
                "reponses": [
                    {"question": QUESTIONS[0], "reponse": dec(d.reponse_1_chiffree)},
                    {"question": QUESTIONS[1], "reponse": dec(d.reponse_2_chiffree)},
                    {"question": QUESTIONS[2], "reponse": dec(d.reponse_3_chiffree)},
                ],
            }
        )
    confirmes = {
        r["eglise_id"]: r["n"]
        for r in FideleEglise.objects.filter(
            eglise_id__in={k[0] for k in groups}, jusqu_au__isnull=True, annule_fraude=False, demande__statut=StatutDemande.RECOMMANDE
        )
        .values("eglise_id")
        .annotate(n=Count("id"))
    }
    for (eglise_id, _), group in groups.items():
        group["fideles_confirmes"] = confirmes.get(eglise_id, 0)
    # Lecture de donnees confidentielles : journalisee (qui, quelle edition, quel volet).
    write_audit_log(
        user_id=actor_id,
        action="dcl.prix_temoignages_read",
        resource_type="DesignationBonBerger",
        after={"edition": edition, "tradition": tradition or "TOUS"},
    )
    return {
        "edition": rule.edition,
        "cloture": j(cloture(rule.edition)) if rule.edition in CLOTURES else None,
        "ouverte": is_open(rule.edition),
        "questions": list(QUESTIONS),
        "tradition": tradition,
        "sous_entree": Tradition(tradition).label if tradition else None,
        "communautes": list(groups.values()),
    }
