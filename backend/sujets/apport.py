"""
Engagement de l'apport de l'Incubateur (GCL-SPEC-VAL-2026-01 §3 et §7.5 ; GCL-SPEC-DASH-2026-01 §5 ; GCL-VAL-CDC-2026-01
§2.2 ; plan d'integration §5.5 ; decision Q9 du 8 novembre 2026).

Regles appliquees ici, et seulement ici :

1. « Dans la limite des ressources de l'exercice » : la plateforme ne promet JAMAIS un financement au-dela de
   l'enveloppe. Le passage « Validé » -> « Financé et ouvert » (OUVERT) n'a lieu que par `confirmer` ou `servir_file`,
   sous VERROU DE LIGNE sur l'exercice ouvert (`select_for_update`) : deux confirmations concurrentes sont
   serialisees, la seconde relit le disponible apres la premiere et ne peut pas le depasser.
2. Aucun exercice ouvert (enveloppe non saisie par l'administrateur, Q9) : aucun financement possible (409
   `ENVELOPPE_NON_SAISIE`) ; l'engagement reste « proposé ».
3. Enveloppe atteinte : le sujet passe a « ouverture prévue sur l'exercice suivant » (OUVERTURE_PROGRAMMEE) et
   l'engagement entre dans la file d'attente, classee par date de validation. Un sujet valide plus tard ne passe pas
   devant (priorite de la file), sauf s'il a un cofinancement enregistre (« ouvert plus tôt »).
4. Pas de double comptage avec le module `finance` : l'engagement est une RESERVATION, pas une depense, et aucun
   module financier n'est modifie. Les tranches des suivis du sujet restent payees par le circuit existant
   (suivi -> `finance.create_payment_request` -> paiement) ; lues ici en lecture seule (depenses `FOLLOWUP_TRANCHE`
   payees), elles CONSOMMENT la reservation du sujet sans s'y ajouter. Seul un depassement de la reservation
   (paye > reserve) reduit en plus le disponible. Si l'exercice est rattache a une ligne budgetaire, les depenses de
   cette ligne qui ne sont PAS des tranches de sujets (« dépenses hors sujets ») sont aussi deduites :
       disponible = enveloppe - somme(max(reserve, paye) des engagements confirmes) - depenses hors sujets.
5. Annulation : l'engagement annule libere son montant ; un engagement confirme ne s'annule que tant que le sujet
   est ouvert, sans candidature deposee ni dossier de suivi (le sujet redevient « Validé »).

Droits : l'enveloppe est saisie par l'administrateur (`sujet:manage`, Q9) ; les engagements sont confirmes, cofinances,
annules par la gestion financiere (`sujet:commit-apport`) ou l'administrateur. Le comite technique ne finance pas.
Chaque action : une ligne `MouvementApport` (ajout seul) et une entree du journal d'audit `sujet.apport.*`.
"""

from __future__ import annotations

import datetime
import uuid
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone

from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType
from core.errors import CodedError, ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.serialization import to_json_value
from sujets import access, workflow
from sujets.models import (
    ApportEngagement,
    EngagementStatut,
    Exercice,
    MouvementApport,
    MouvementNature,
    Sujet,
    SujetHistorique,
    SujetStatut,
)

ZERO = Decimal("0")
CENT = Decimal("0.01")
MENTION = (
    "L'apport de l'Incubateur est engagé dans la limite des ressources de l'exercice ; la plateforme ne promet jamais "
    "un financement au-delà de cette limite."
)
STATUTS_FINANCABLES = (SujetStatut.VALIDE, SujetStatut.VALIDE_PROGRAMME, SujetStatut.OUVERTURE_PROGRAMMEE)
ORIGINE_TRANCHE = "FOLLOWUP_TRANCHE"


# --- Droits ---------------------------------------------------------------------------------------------------------------


def can_manage_enveloppe(auth: AuthContext | None) -> bool:
    """Saisie de l'enveloppe de l'exercice : administrateur seulement (decision Q9)."""
    return access.has(auth, access.MANAGE)


def can_commit(auth: AuthContext | None) -> bool:
    """Confirmation, cofinancement, annulation d'un engagement : gestion financiere ou administration."""
    return access.has(auth, access.COMMIT_APPORT) or access.has(auth, access.MANAGE)


def can_read(auth: AuthContext | None) -> bool:
    return access.is_staff(auth) or access.has(auth, access.COMMIT_APPORT)


def parse_uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        return None


def _assert(ok: bool, message: str) -> None:
    if not ok:
        raise ForbiddenError(message)


# --- Montants -------------------------------------------------------------------------------------------------------------


def montant(value, field: str = "montant", *, minimum: Decimal = ZERO) -> Decimal:
    try:
        amount = Decimal(str(value)).quantize(CENT, rounding=ROUND_HALF_UP)
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise ValidationError(f"Le {field} doit être un nombre.") from exc
    if amount < minimum or amount > Decimal("1000000000"):
        raise ValidationError(f"Le {field} est hors des bornes admises.")
    return amount


def _d(value) -> str:
    return str(Decimal(value).quantize(CENT))


# --- Rapprochement en lecture avec le suivi et la finance ------------------------------------------------------------------


def _livrables_des_sujets(sujet_ids=None) -> dict:
    """Livrables (tranches) des dossiers de suivi rattaches a un sujet : {livrable_id: sujet_id}."""
    from followup.models import Deliverable

    qs = Deliverable.objects.filter(Q(follow_up__sujet__isnull=False) | Q(follow_up__application__sujet__isnull=False))
    if sujet_ids is not None:
        ids = list(sujet_ids)
        qs = qs.filter(Q(follow_up__sujet_id__in=ids) | Q(follow_up__application__sujet_id__in=ids))
    out = {}
    for did, s1, s2 in qs.values_list("id", "follow_up__sujet_id", "follow_up__application__sujet_id"):
        out[did] = s1 or s2
    return out


def consommation_par_sujet(sujet_ids) -> dict:
    """Tranches PAYEES (depenses `FOLLOWUP_TRANCHE` du circuit de la depense, contre-valeur USD) par sujet."""
    from finance.models import Expense, ExpenseStatus

    livrables = _livrables_des_sujets(sujet_ids)
    totals: dict = {}
    if not livrables:
        return totals
    rows = Expense.objects.filter(origin=ORIGINE_TRANCHE, origin_id__in=list(livrables), status=ExpenseStatus.PAYEE).values_list(
        "origin_id", "amount_usd"
    )
    for origin_id, amount in rows:
        sujet_id = livrables.get(origin_id)
        totals[sujet_id] = totals.get(sujet_id, ZERO) + Decimal(amount)
    return totals


def depenses_hors_sujets(exercice: Exercice) -> Decimal:
    """Depenses de la ligne budgetaire de l'exercice qui ne sont pas des tranches de sujets (lecture seule)."""
    if not exercice.budget_line_id:
        return ZERO
    from finance.models import CONSUMING_STATUSES, Expense

    qs = Expense.objects.filter(budget_line_id=exercice.budget_line_id, status__in=CONSUMING_STATUSES, committed_at__year=exercice.annee)
    livrables = list(_livrables_des_sujets())
    if livrables:
        qs = qs.exclude(origin=ORIGINE_TRANCHE, origin_id__in=livrables)
    return Decimal(qs.aggregate(n=Sum("amount_usd"))["n"] or 0)


def situation(exercice: Exercice) -> dict:
    """Etat de l'enveloppe : engage, consomme, depassements, depenses hors sujets, disponible, file d'attente."""
    confirmes = list(exercice.engagements.filter(statut=EngagementStatut.CONFIRME).values_list("sujet_id", "montant"))
    conso = consommation_par_sujet([s for s, _ in confirmes])
    engage = sum((Decimal(m) for _, m in confirmes), ZERO)
    consomme = sum((min(conso.get(s, ZERO), Decimal(m)) for s, m in confirmes), ZERO)
    depassement = sum((max(conso.get(s, ZERO) - Decimal(m), ZERO) for s, m in confirmes), ZERO)
    hors = depenses_hors_sujets(exercice)
    enveloppe = Decimal(exercice.enveloppe_usd)
    disponible = enveloppe - engage - depassement - hors
    file = ApportEngagement.objects.filter(statut=EngagementStatut.EN_FILE)
    proposes = ApportEngagement.objects.filter(statut=EngagementStatut.PROPOSE)
    return {
        "exercice_id": str(exercice.id),
        "annee": exercice.annee,
        "ouvert": exercice.ouvert,
        "enveloppe_usd": _d(enveloppe),
        "engage_usd": _d(engage),
        "engagements_confirmes": len(confirmes),
        "consomme_usd": _d(consomme),
        "reserve_non_consommee_usd": _d(engage - consomme),
        "depassements_usd": _d(depassement),
        "depenses_hors_sujets_usd": _d(hors),
        "disponible_usd": _d(disponible),
        "_disponible": disponible,
        "file_attente": file.count(),
        "file_attente_usd": _d(file.aggregate(n=Sum("montant"))["n"] or 0),
        "proposes": proposes.count(),
        "proposes_usd": _d(proposes.aggregate(n=Sum("montant"))["n"] or 0),
        "mention": MENTION,
    }


def public_situation(exercice: Exercice) -> dict:
    data = situation(exercice)
    data.pop("_disponible")
    return data


# --- Exercice (administrateur) ----------------------------------------------------------------------------------------------


def exercice_ouvert(*, lock: bool = False) -> Exercice | None:
    qs = Exercice.objects.filter(ouvert=True)
    if lock:
        qs = qs.select_for_update()
    return qs.first()


def _mouvement(nature: str, *, exercice=None, engagement=None, montant_=None, avant=None, apres=None, motif="", acteur_id=None):
    return MouvementApport.objects.create(
        exercice=exercice,
        engagement=engagement,
        nature=nature,
        montant=montant_,
        avant=avant or {},
        apres=apres or {},
        motif=motif,
        acteur_id=acteur_id,
    )


def _budget_line(budget_line_id):
    if not budget_line_id:
        return None
    from finance.models import BudgetLine

    pk = parse_uuid(budget_line_id)
    line = BudgetLine.objects.select_related("dispositif").filter(id=pk).first() if pk else None
    if line is None:
        raise NotFoundError("Ligne budgétaire introuvable.")
    if line.dispositif.code != "MEMOIRE_PROJET":
        raise ValidationError("La ligne budgétaire de l'enveloppe doit relever du dispositif « Mémoire-projet d'entreprise ».")
    return line


def exercice_dict(exercice: Exercice) -> dict:
    line = exercice.budget_line
    return {
        "id": str(exercice.id),
        "annee": exercice.annee,
        "enveloppe_usd": _d(exercice.enveloppe_usd),
        "ouvert": exercice.ouvert,
        "notes": exercice.notes,
        "budget_line": {"id": str(line.id), "code": line.code, "label": line.label} if line else None,
        "cree_le": to_json_value(exercice.cree_le),
        "modifie_le": to_json_value(exercice.modifie_le),
        "cloture_le": to_json_value(exercice.cloture_le) if exercice.cloture_le else None,
        "situation": public_situation(exercice),
    }


def ouvrir_exercice(auth: AuthContext, *, annee: int, enveloppe_usd, budget_line_id=None, notes: str = "") -> Exercice:
    _assert(can_manage_enveloppe(auth), "La saisie de l'enveloppe de l'exercice est réservée à l'administrateur.")
    enveloppe = montant(enveloppe_usd, "montant de l'enveloppe", minimum=CENT)
    line = _budget_line(budget_line_id)
    with transaction.atomic():
        if Exercice.objects.select_for_update().filter(ouvert=True).exists():
            raise ConflictError("Un exercice est déjà ouvert : clôturez-le avant d'ouvrir le suivant.")
        if Exercice.objects.filter(annee=annee).exists():
            raise ConflictError(f"L'exercice {annee} existe déjà.")
        exercice = Exercice.objects.create(
            annee=annee, enveloppe_usd=enveloppe, budget_line=line, notes=notes, cree_par_id=auth.user_id, modifie_par_id=auth.user_id
        )
        apres = {"annee": annee, "enveloppe_usd": _d(enveloppe), "budget_line": str(line.id) if line else None}
        _mouvement(MouvementNature.EXERCICE_OUVERT, exercice=exercice, montant_=enveloppe, apres=apres, acteur_id=auth.user_id)
        write_audit_log(
            action="sujet.apport.exercice_open", resource_type="sujet_exercice", resource_id=exercice.id, user_id=auth.user_id, after=apres
        )
    return exercice


def modifier_exercice(auth: AuthContext, exercice_id, *, enveloppe_usd=None, budget_line_id=..., notes=None, motif: str = "") -> Exercice:
    _assert(can_manage_enveloppe(auth), "La saisie de l'enveloppe de l'exercice est réservée à l'administrateur.")
    with transaction.atomic():
        exercice = Exercice.objects.select_for_update().filter(id=exercice_id).first()
        if exercice is None:
            raise NotFoundError("Exercice introuvable.")
        if not exercice.ouvert:
            raise ConflictError("Cet exercice est clôturé.")
        avant = {"enveloppe_usd": _d(exercice.enveloppe_usd), "budget_line": str(exercice.budget_line_id) if exercice.budget_line_id else None}
        if enveloppe_usd is not None:
            nouvelle = montant(enveloppe_usd, "montant de l'enveloppe", minimum=CENT)
            if nouvelle != exercice.enveloppe_usd and len((motif or "").strip()) < 5:
                raise ValidationError("Motivez la modification de l'enveloppe (5 caractères au moins).")
            exercice.enveloppe_usd = nouvelle
        if budget_line_id is not ...:
            exercice.budget_line = _budget_line(budget_line_id)
        if notes is not None:
            exercice.notes = notes
        # Jamais en dessous de ce qui est deja reserve ou depense : aucun engagement confirme ne devient une promesse
        # au-dela des ressources de l'exercice.
        if situation(exercice)["_disponible"] < 0:
            raise CodedError(
                409,
                "ENVELOPPE_INSUFFISANTE",
                "L'enveloppe ne peut pas être inférieure aux apports déjà engagés et aux dépenses de la ligne.",
            )
        exercice.modifie_par_id = auth.user_id
        exercice.save()
        apres = {"enveloppe_usd": _d(exercice.enveloppe_usd), "budget_line": str(exercice.budget_line_id) if exercice.budget_line_id else None}
        if apres != avant:
            _mouvement(
                MouvementNature.ENVELOPPE_MODIFIEE,
                exercice=exercice,
                montant_=exercice.enveloppe_usd,
                avant=avant,
                apres=apres,
                motif=motif,
                acteur_id=auth.user_id,
            )
        write_audit_log(
            action="sujet.apport.exercice_update",
            resource_type="sujet_exercice",
            resource_id=exercice.id,
            user_id=auth.user_id,
            before=avant,
            after={**apres, "motif": motif},
        )
    return exercice


def cloturer_exercice(auth: AuthContext, exercice_id, *, motif: str = "") -> Exercice:
    _assert(can_manage_enveloppe(auth), "La clôture de l'exercice est réservée à l'administrateur.")
    with transaction.atomic():
        exercice = Exercice.objects.select_for_update().filter(id=exercice_id).first()
        if exercice is None:
            raise NotFoundError("Exercice introuvable.")
        if not exercice.ouvert:
            raise ConflictError("Cet exercice est déjà clôturé.")
        exercice.ouvert = False
        exercice.cloture_le = timezone.now()
        exercice.modifie_par_id = auth.user_id
        exercice.save()
        _mouvement(MouvementNature.EXERCICE_CLOTURE, exercice=exercice, motif=motif, acteur_id=auth.user_id)
        write_audit_log(
            action="sujet.apport.exercice_close",
            resource_type="sujet_exercice",
            resource_id=exercice.id,
            user_id=auth.user_id,
            before={"ouvert": True},
            after={"ouvert": False, "motif": motif},
        )
    return exercice


# --- Engagements -----------------------------------------------------------------------------------------------------------


def engagement_actif(sujet) -> ApportEngagement | None:
    return ApportEngagement.objects.filter(sujet=sujet).exclude(statut=EngagementStatut.ANNULE).first()


def _date_validation(sujet: Sujet) -> datetime.datetime:
    row = (
        SujetHistorique.objects.filter(sujet=sujet, vers_statut__in=[SujetStatut.VALIDE, SujetStatut.VALIDE_PROGRAMME])
        .order_by("-cree_le")
        .values_list("cree_le", flat=True)
        .first()
    )
    return row or timezone.now()


def _snapshot(e: ApportEngagement) -> dict:
    return {
        "sujet": e.sujet.code,
        "statut": e.statut,
        "apport_usd": _d(e.apport_usd),
        "cofinancement_usd": _d(e.cofinancement_usd),
        "montant": _d(e.montant),
        "exercice": e.exercice.annee if e.exercice_id else None,
    }


def _audit(action: str, e: ApportEngagement, acteur_id, before=None, after=None) -> None:
    write_audit_log(
        action=f"sujet.apport.{action}",
        resource_type="sujet_engagement",
        resource_id=e.id,
        user_id=acteur_id,
        before=before,
        after=after or _snapshot(e),
    )


def _premier_en_file_avant(e: ApportEngagement) -> bool:
    """Un sujet valide plus tot attend deja dans la file (priorite par date de validation)."""
    return ApportEngagement.objects.filter(statut=EngagementStatut.EN_FILE, valide_le__lt=e.valide_le).exclude(id=e.id).exists()


def _mettre_en_file(e: ApportEngagement, sujet: Sujet, *, acteur_id, raison: str) -> None:
    before = _snapshot(e)
    if e.statut != EngagementStatut.EN_FILE:
        e.statut = EngagementStatut.EN_FILE
        e.en_file_le = timezone.now()
        e.save(update_fields=["statut", "en_file_le", "updated_at"])
        _mouvement(MouvementNature.MISE_EN_FILE, exercice=e.exercice, engagement=e, montant_=e.montant, motif=raison, acteur_id=acteur_id)
        _audit("queue", e, acteur_id, before=before, after={**_snapshot(e), "motif": raison})
    if sujet.statut in (SujetStatut.VALIDE, SujetStatut.VALIDE_PROGRAMME):
        workflow.transition(
            sujet,
            SujetStatut.OUVERTURE_PROGRAMMEE,
            acteur_id=acteur_id,
            motif=f"{raison} Ouverture prévue en priorité sur l'exercice suivant, ou plus tôt grâce à un cofinancement.",
            details={"engagement": str(e.id), "montant_usd": _d(e.montant)},
        )


def proposer(sujet_or_code, *, acteur_id=None) -> ApportEngagement | None:
    """
    A la validation, la plateforme PROPOSE l'engagement de l'apport du sujet (doc 2 §7.5). Idempotent : un engagement
    actif existant est renvoye tel quel. Si un exercice est ouvert et que l'enveloppe est atteinte (ou que des sujets
    valides plus tot attendent), le sujet passe aussitot a « ouverture prévue sur l'exercice suivant ».
    """
    code = sujet_or_code.code if isinstance(sujet_or_code, Sujet) else sujet_or_code
    with transaction.atomic():
        exercice = exercice_ouvert(lock=True)
        sujet = workflow.lock(code)
        if sujet.statut not in STATUTS_FINANCABLES:
            return None
        existing = engagement_actif(sujet)
        if existing is not None:
            return existing
        apport = Decimal(sujet.apport_usd)
        e = ApportEngagement.objects.create(
            sujet=sujet, exercice=exercice, apport_usd=apport, montant=apport, valide_le=_date_validation(sujet), statut=EngagementStatut.PROPOSE
        )
        _mouvement(MouvementNature.PROPOSITION, exercice=exercice, engagement=e, montant_=e.montant, acteur_id=acteur_id)
        _audit("propose", e, acteur_id)
        if sujet.statut == SujetStatut.OUVERTURE_PROGRAMMEE:
            _mettre_en_file(e, sujet, acteur_id=acteur_id, raison="Sujet déjà en attente d'ouverture.")
        elif exercice is not None:
            if e.montant > situation(exercice)["_disponible"]:
                _mettre_en_file(e, sujet, acteur_id=acteur_id, raison="Enveloppe de l'exercice atteinte.")
            elif _premier_en_file_avant(e):
                _mettre_en_file(e, sujet, acteur_id=acteur_id, raison="Des sujets validés plus tôt attendent leur ouverture.")
        return e


def proposer_auto(sujet_id) -> ApportEngagement | None:
    """Recepteur du journal des etats (apres validation de la transaction)."""
    code = Sujet.objects.filter(id=sujet_id).values_list("code", flat=True).first()
    return proposer(code) if code else None


def proposer_manuel(auth: AuthContext, code: str) -> ApportEngagement:
    _assert(can_commit(auth), "Engagement de l'apport réservé à la gestion financière et à l'administration.")
    sujet = Sujet.objects.filter(code=code).first()
    if sujet is None:
        raise NotFoundError("Sujet introuvable.")
    e = proposer(sujet, acteur_id=auth.user_id)
    if e is None:
        raise ConflictError("Seul un sujet validé peut recevoir un engagement d'apport.")
    return e


def _lock_engagement(engagement_id) -> ApportEngagement:
    pk = parse_uuid(engagement_id)
    e = ApportEngagement.objects.select_for_update(of=("self",)).select_related("sujet", "exercice").filter(id=pk).first() if pk else None
    if e is None:
        raise NotFoundError("Engagement introuvable.")
    return e


def _notifier_valideurs(sujet: Sujet, date_limite: datetime.date) -> None:
    """« Sujet financé et ouvert » : le valideur est prevenu (doc 2 §8) ; MPME et liste d'attente : Lot 2b."""
    from notifications.services import enqueue_notification
    from sujets.capacite import MESSAGE_OUVERT, date_fr, titre
    from sujets.models import AVIS_POSITIFS, Validation

    body = MESSAGE_OUVERT.format(code=sujet.code, titre=titre(sujet), date=date_fr(date_limite))
    users = set(Validation.objects.filter(sujet=sujet, avis__in=AVIS_POSITIFS).values_list("user_id", flat=True))
    for user_id in users:
        enqueue_notification(
            user_id=user_id,
            type=NotificationType.SUJET_OUVERT,
            channel=NotificationChannel.EMAIL,
            title=f"Sujet financé et ouvert : {sujet.code}",
            body=body,
            metadata={"kind": "sujet_ouvert", "sujet": sujet.code, "role": "valideur"},
        )


def _confirmer(e: ApportEngagement, exercice: Exercice, sujet: Sujet, *, acteur_id) -> None:
    from sujets.capacite import date_limite

    before = _snapshot(e)
    e.statut = EngagementStatut.CONFIRME
    e.exercice = exercice
    e.confirme_par_id = acteur_id
    e.confirme_le = timezone.now()
    e.date_limite_candidature = date_limite()
    e.save(update_fields=["statut", "exercice", "confirme_par", "confirme_le", "date_limite_candidature", "updated_at"])
    _mouvement(MouvementNature.CONFIRMATION, exercice=exercice, engagement=e, montant_=e.montant, acteur_id=acteur_id)
    _audit("confirm", e, acteur_id, before=before, after={**_snapshot(e), "date_limite_candidature": e.date_limite_candidature.isoformat()})
    # Ouverture : le journal des etats declenche la notification du Lot 2b (MPME capables, liste d'attente).
    workflow.transition(
        sujet,
        SujetStatut.OUVERT,
        acteur_id=acteur_id,
        motif=(
            f"Apport de {_d(e.montant)} USD engagé sur l'exercice {exercice.annee}, dans la limite des ressources de l'exercice. "
            f"Candidatures reçues jusqu'au {e.date_limite_candidature.isoformat()}."
        ),
        details={"engagement": str(e.id), "montant_usd": _d(e.montant), "date_limite_candidature": e.date_limite_candidature.isoformat()},
    )
    _notifier_valideurs(sujet, e.date_limite_candidature)


def confirmer(auth: AuthContext, engagement_id) -> tuple[ApportEngagement, str]:
    """
    Confirmation par la gestion financiere : OUVERT si le montant tient dans le disponible de l'exercice (et qu'aucun
    sujet valide plus tot n'attend, sauf cofinancement) ; sinon mise en file et « ouverture prévue ». Renvoie
    (engagement, resultat) ou resultat vaut CONFIRME, EN_FILE_ENVELOPPE ou EN_FILE_PRIORITE.
    """
    _assert(can_commit(auth), "Engagement de l'apport réservé à la gestion financière et à l'administration.")
    with transaction.atomic():
        exercice = exercice_ouvert(lock=True)
        if exercice is None:
            raise CodedError(
                409,
                "ENVELOPPE_NON_SAISIE",
                "Aucun financement n'est possible tant que l'enveloppe de l'exercice n'est pas saisie par l'administrateur.",
            )
        e = _lock_engagement(engagement_id)
        if e.statut not in (EngagementStatut.PROPOSE, EngagementStatut.EN_FILE):
            raise ConflictError("Cet engagement n'est plus à confirmer.")
        sujet = workflow.lock(e.sujet.code)
        if sujet.statut not in STATUTS_FINANCABLES:
            raise ConflictError("Seul un sujet validé peut être financé et ouvert.")
        if e.montant > situation(exercice)["_disponible"]:
            _mettre_en_file(e, sujet, acteur_id=auth.user_id, raison="Enveloppe de l'exercice atteinte.")
            return e, "EN_FILE_ENVELOPPE"
        if e.cofinancement_usd <= 0 and _premier_en_file_avant(e):
            _mettre_en_file(e, sujet, acteur_id=auth.user_id, raison="Des sujets validés plus tôt attendent leur ouverture.")
            return e, "EN_FILE_PRIORITE"
        _confirmer(e, exercice, sujet, acteur_id=auth.user_id)
        return e, "CONFIRME"


def servir_file(auth: AuthContext) -> list[ApportEngagement]:
    """Ouvre les sujets de la file par ordre de validation, tant que le disponible le permet (arret au premier qui ne tient pas)."""
    _assert(can_commit(auth), "Engagement de l'apport réservé à la gestion financière et à l'administration.")
    ouverts = []
    with transaction.atomic():
        exercice = exercice_ouvert(lock=True)
        if exercice is None:
            raise CodedError(
                409,
                "ENVELOPPE_NON_SAISIE",
                "Aucun financement n'est possible tant que l'enveloppe de l'exercice n'est pas saisie par l'administrateur.",
            )
        disponible = situation(exercice)["_disponible"]
        file = list(ApportEngagement.objects.select_for_update().filter(statut=EngagementStatut.EN_FILE).order_by("valide_le", "propose_le"))
        for e in file:
            if e.montant > disponible:
                break
            sujet = workflow.lock(e.sujet.code)
            if sujet.statut not in STATUTS_FINANCABLES:
                continue
            _confirmer(e, exercice, sujet, acteur_id=auth.user_id)
            disponible -= e.montant
            ouverts.append(e)
    return ouverts


def cofinancer(auth: AuthContext, engagement_id, *, montant_usd, source: str, partner_id=None) -> ApportEngagement:
    """Cofinancement enregistre : la part couverte n'est pas imputee sur l'enveloppe (« ouvert plus tôt »)."""
    _assert(can_commit(auth), "Engagement de l'apport réservé à la gestion financière et à l'administration.")
    cofi = montant(montant_usd, "montant du cofinancement")
    source = (source or "").strip()
    if cofi > 0 and len(source) < 2:
        raise ValidationError("Indiquez le cofinanceur.")
    partner = None
    if partner_id:
        from finance.models import Partner

        pk = parse_uuid(partner_id)
        partner = Partner.objects.filter(id=pk).first() if pk else None
        if partner is None:
            raise NotFoundError("Partenaire introuvable.")
    with transaction.atomic():
        e = _lock_engagement(engagement_id)
        if e.statut not in (EngagementStatut.PROPOSE, EngagementStatut.EN_FILE):
            raise ConflictError("Le cofinancement s'enregistre avant la confirmation de l'engagement.")
        if cofi > e.apport_usd:
            raise ValidationError("Le cofinancement ne peut pas dépasser l'apport du sujet.")
        before = _snapshot(e)
        e.cofinancement_usd = cofi
        e.cofinancement_source = source[:200]
        e.cofinancement_partner = partner
        e.montant = e.apport_usd - cofi
        e.save(update_fields=["cofinancement_usd", "cofinancement_source", "cofinancement_partner", "montant", "updated_at"])
        _mouvement(
            MouvementNature.COFINANCEMENT,
            exercice=e.exercice,
            engagement=e,
            montant_=cofi,
            avant=before,
            apres=_snapshot(e),
            motif=source,
            acteur_id=auth.user_id,
        )
        _audit("cofinance", e, auth.user_id, before=before, after={**_snapshot(e), "source": source})
    return e


def annuler(auth: AuthContext, engagement_id, *, motif: str) -> ApportEngagement:
    """Annulation : le montant est libere. Un engagement confirme : seulement avant toute candidature et tout suivi."""
    _assert(can_commit(auth), "Engagement de l'apport réservé à la gestion financière et à l'administration.")
    motif = (motif or "").strip()
    if len(motif) < 5:
        raise ValidationError("Motivez l'annulation (5 caractères au moins).")
    with transaction.atomic():
        exercice_ouvert(lock=True)
        e = _lock_engagement(engagement_id)
        if e.statut == EngagementStatut.ANNULE:
            raise ConflictError("Cet engagement est déjà annulé.")
        sujet = workflow.lock(e.sujet.code)
        before = _snapshot(e)
        if e.statut == EngagementStatut.CONFIRME:
            from applications.models import Application
            from core.enums import ApplicationStatus
            from followup.models import FollowUp

            if sujet.statut != SujetStatut.OUVERT:
                raise ConflictError("Le sujet est déjà porté : l'engagement ne peut plus être annulé.")
            if Application.objects.filter(sujet=sujet).exclude(status__in=[ApplicationStatus.DRAFT, ApplicationStatus.REJECTED]).exists():
                raise ConflictError("Des candidatures sont déposées sur ce sujet : l'engagement ne peut plus être annulé.")
            if FollowUp.objects.filter(Q(sujet=sujet) | Q(application__sujet=sujet)).exists():
                raise ConflictError("Un dossier de suivi existe pour ce sujet : l'engagement ne peut plus être annulé.")
        statut_initial = e.statut
        e.statut = EngagementStatut.ANNULE
        e.annule_par_id = auth.user_id
        e.annule_le = timezone.now()
        e.motif_annulation = motif
        e.save(update_fields=["statut", "annule_par", "annule_le", "motif_annulation", "updated_at"])
        _mouvement(MouvementNature.ANNULATION, exercice=e.exercice, engagement=e, montant_=e.montant, motif=motif, acteur_id=auth.user_id)
        _audit("cancel", e, auth.user_id, before=before, after={**_snapshot(e), "motif": motif})
        if statut_initial == EngagementStatut.CONFIRME:
            from sujets.comite import est_valide_programme

            retour = SujetStatut.VALIDE_PROGRAMME if est_valide_programme(sujet) else SujetStatut.VALIDE
            workflow.transition(
                sujet,
                retour,
                acteur_id=auth.user_id,
                motif=f"Engagement de l'apport annulé, montant libéré : {motif}",
                details={"engagement": str(e.id), "montant_libere_usd": _d(e.montant)},
            )
    return e


# --- Lecture --------------------------------------------------------------------------------------------------------------


def engagement_dict(e: ApportEngagement, conso: dict | None = None) -> dict:
    sujet = e.sujet
    paye = (conso if conso is not None else consommation_par_sujet([sujet.id])).get(sujet.id, ZERO)
    return {
        "id": str(e.id),
        "sujet": {
            "code": sujet.code,
            "titre": sujet.version_courante.titre if sujet.version_courante_id else "",
            "statut": sujet.statut,
            "statut_label": SujetStatut(sujet.statut).label,
            "niveau": sujet.niveau,
            "guichet_code": sujet.guichet_code,
        },
        "statut": e.statut,
        "statut_label": EngagementStatut(e.statut).label,
        "exercice": e.exercice.annee if e.exercice_id else None,
        "apport_usd": _d(e.apport_usd),
        "cofinancement_usd": _d(e.cofinancement_usd),
        "cofinancement_source": e.cofinancement_source,
        "montant_usd": _d(e.montant),
        "paye_usd": _d(paye),
        "reste_reserve_usd": _d(max(Decimal(e.montant) - paye, ZERO)) if e.statut == EngagementStatut.CONFIRME else "0.00",
        "valide_le": to_json_value(e.valide_le),
        "propose_le": to_json_value(e.propose_le),
        "en_file_le": to_json_value(e.en_file_le) if e.en_file_le else None,
        "confirme_le": to_json_value(e.confirme_le) if e.confirme_le else None,
        "annule_le": to_json_value(e.annule_le) if e.annule_le else None,
        "motif_annulation": e.motif_annulation,
        "date_limite_candidature": e.date_limite_candidature.isoformat() if e.date_limite_candidature else None,
    }


def engagements(statut: str | None = None) -> list[dict]:
    qs = ApportEngagement.objects.select_related("sujet__version_courante", "exercice")
    if statut:
        qs = qs.filter(statut=statut)
    rows = list(qs.order_by("valide_le", "propose_le")[:1000])
    conso = consommation_par_sujet([e.sujet_id for e in rows])
    return [engagement_dict(e, conso) for e in rows]


def tableau(auth: AuthContext) -> dict:
    _assert(can_read(auth), "Réservé à l'Incubateur.")
    exercice = exercice_ouvert()
    return {
        "exercice": exercice_dict(exercice) if exercice else None,
        "enveloppe_saisie": exercice is not None,
        "mention": MENTION,
        "peut_saisir_enveloppe": can_manage_enveloppe(auth),
        "peut_engager": can_commit(auth),
        "file_attente": engagements(EngagementStatut.EN_FILE),
        "proposes": engagements(EngagementStatut.PROPOSE),
    }
