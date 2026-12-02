"""
Etats « Porté », « En cours », « Soutenu / clôturé » calcules depuis les modules existants (GCL-SPEC-DASH-2026-01 §5 ;
GCL-SPEC-VAL-2026-01 §3 ; plan d'integration §5.6).

- Candidature retenue (`Application.status = VALIDATED`, `sujet` renseigne) ou dossier de suivi ouvert : ATTRIBUE (Porté).
- Dossier de suivi du memoire-projet en cours (statut EN_COURS, SUSPENDU ou au-dela) : EN_COURS.
- Issue publiee par le Jury Special (proces-verbal signe puis publie : `FollowUp.outcome`) ou dossier TERMINE : TERMINE.

Lecture seule des modules `applications`, `followup` et `juries` : leurs comportements ne changent pas. Seul ajout :
un dossier de suivi ouvert depuis une candidature sur un sujet recoit la reference `FollowUp.sujet` (colonne masquee
de son contrat JSON) par une mise a jour ciblee, sans signal. Le sujet n'avance que vers l'avant, une etape a la fois
(une ligne d'historique et une entree d'audit par etape, via `sujets.workflow.transition`) ; un sujet non finance
(ni OUVERT ni au-dela) n'est jamais touche. Appele apres validation des transactions (recepteurs de
`sujets/apport_models.py`) et par la tache periodique `sujets.tasks.rapprocher` (rattrapage).
"""

from __future__ import annotations

import logging

from django.db import transaction
from django.db.models import Q

from sujets import workflow
from sujets.models import Sujet, SujetStatut

logger = logging.getLogger("sujets")

ORDRE = [SujetStatut.OUVERT, SujetStatut.ATTRIBUE, SujetStatut.EN_COURS, SujetStatut.TERMINE]
MOTIFS = {
    SujetStatut.ATTRIBUE: "Lauréat ou porteur retenu (candidature validée ou dossier de suivi ouvert).",
    SujetStatut.EN_COURS: "Mémoire-projet engagé : dossier de suivi en cours.",
    SujetStatut.TERMINE: "Soutenance et procès-verbal du Jury Spécial (ou dossier de suivi terminé).",
}
SUIVI_EN_COURS = ("EN_COURS", "SUSPENDU", "TERMINE")


def _suivis(sujet: Sujet):
    from followup.models import FollowUp

    return FollowUp.objects.filter(Q(sujet=sujet) | Q(application__sujet=sujet))


def statut_attendu(sujet: Sujet) -> str | None:
    from applications.models import Application

    suivis = list(_suivis(sujet).values("status", "outcome"))
    if any(s["outcome"] or s["status"] == "TERMINE" for s in suivis):
        return SujetStatut.TERMINE
    if any(s["status"] in SUIVI_EN_COURS for s in suivis):
        return SujetStatut.EN_COURS
    if suivis or Application.objects.filter(sujet=sujet, status="VALIDATED").exists():
        return SujetStatut.ATTRIBUE
    return None


def synchroniser(sujet_id) -> str | None:
    """Fait avancer le sujet jusqu'a l'etat attendu ; renvoie le statut final (None si rien a faire)."""
    with transaction.atomic():
        code = Sujet.objects.filter(id=sujet_id).values_list("code", flat=True).first()
        if code is None:
            return None
        sujet = workflow.lock(code)
        cible = statut_attendu(sujet)
        if cible is None or sujet.statut not in ORDRE:
            if cible is not None:
                logger.warning("sujets.sync_followup.sujet_non_finance", extra={"sujet": sujet.code, "statut": sujet.statut})
            return None
        while ORDRE.index(sujet.statut) < ORDRE.index(cible):
            suivant = ORDRE[ORDRE.index(sujet.statut) + 1]
            workflow.transition(sujet, suivant, motif=MOTIFS[suivant], details={"source": "suivi"})
        return sujet.statut


def depuis_suivi(follow_up_id) -> str | None:
    """Dossier de suivi enregistre : reference du sujet reprise de la candidature, puis synchronisation."""
    from followup.models import FollowUp

    row = FollowUp.objects.filter(id=follow_up_id).values("sujet_id", "application__sujet_id").first()
    if row is None:
        return None
    sujet_id = row["sujet_id"] or row["application__sujet_id"]
    if sujet_id is None:
        return None
    if row["sujet_id"] is None:
        FollowUp.objects.filter(id=follow_up_id, sujet__isnull=True).update(sujet_id=sujet_id)
    return synchroniser(sujet_id)


def rapprocher_tous() -> int:
    """Rattrapage : tous les sujets finances ayant une candidature retenue ou un dossier de suivi ; renvoie le nombre de
    sujets dont l'etat a avance."""
    from applications.models import Application
    from followup.models import FollowUp

    ids = set(Application.objects.filter(sujet__isnull=False, status="VALIDATED").values_list("sujet_id", flat=True))
    ids |= set(FollowUp.objects.filter(sujet__isnull=False).values_list("sujet_id", flat=True))
    ids |= set(FollowUp.objects.filter(application__sujet__isnull=False).values_list("application__sujet_id", flat=True))
    avant = dict(Sujet.objects.filter(id__in=ids).values_list("id", "statut"))
    for follow_up_id in FollowUp.objects.filter(sujet__isnull=True, application__sujet__isnull=False).values_list("id", flat=True):
        depuis_suivi(follow_up_id)
    for sujet_id in Sujet.objects.filter(id__in=ids, statut__in=ORDRE[:-1]).values_list("id", flat=True):
        synchroniser(sujet_id)
    apres = dict(Sujet.objects.filter(id__in=ids).values_list("id", "statut"))
    return sum(1 for k, v in apres.items() if avant.get(k) != v)
