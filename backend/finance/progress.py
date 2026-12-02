"""
Avancement des dispositifs et resultats pour l'espace partenaire (E6, lignes 3 a 5 du tableau) :
UNIQUEMENT des compteurs agreges, jamais de nom, de montant individuel ni de donnee personnelle
d'etudiant, d'encadreur ou de dirigeant de MPME (Partie E, E10 et recette §8).

Chaque source est lue de facon defensive : un module absent ou en cours d'evolution donne
`available: false` au lieu de faire echouer le tableau de bord. L'alimentation automatique complete
(E10) releve du lot 3.
"""

import logging

logger = logging.getLogger("finance")


def _guard(fn):
    def wrapper(*args, **kwargs):
        try:
            return {"available": True, **fn(*args, **kwargs)}
        except Exception:  # module voisin indisponible : l'indicateur est simplement absent
            logger.warning("Indicateur d'avancement indisponible : %s", fn.__name__, exc_info=True)
            return {"available": False}

    return wrapper


@_guard
def research(guichet_ids=None) -> dict:
    from django.db.models import Count

    from followup.models import Deliverable, FollowUp

    follow_ups = FollowUp.objects.exclude(status="EN_PREPARATION")
    if guichet_ids:
        follow_ups = follow_ups.filter(guichet_id__in=guichet_ids)
    by_status = {row["status"]: row["n"] for row in follow_ups.values("status").annotate(n=Count("id"))}
    deliverables = Deliverable.objects.filter(follow_up__in=follow_ups)
    return {
        "scope": "guichets" if guichet_ids else "programme",
        "projects": sum(by_status.values()),
        "by_status": by_status,
        "deliverables_planned": deliverables.count(),
        "deliverables_validated": deliverables.filter(status="VALIDE").count(),
        "completed": by_status.get("TERMINE", 0),
    }


@_guard
def pme() -> dict:
    from arbitrage.models import EvaluatedEntity, Evaluation

    smes = EvaluatedEntity.objects.filter(kind="SME")
    latest: dict = {}
    for evaluation in Evaluation.objects.filter(entity__in=smes).exclude(classification="").order_by("entity_id", "created_at"):
        latest[evaluation.entity_id] = evaluation.classification
    classes: dict = {}
    for value in latest.values():
        classes[value] = classes.get(value, 0) + 1
    return {"scope": "programme", "accompanied": smes.count(), "diagnosed": len(latest), "by_class": classes}


@_guard
def results() -> dict:
    from django.db.models import Sum

    from projects.models import SME

    return {
        "companies_created": SME.objects.count(),
        "jobs": SME.objects.aggregate(s=Sum("employees_count"))["s"] or 0,
        # Contrats de sous-traitance : pas encore saisis sur la plateforme (Parcours MPME, lot 3).
        "subcontracts_signed": None,
    }


def for_conventions(conventions) -> dict:
    from finance.models import FinanceProject

    guichets = list(
        FinanceProject.objects.filter(budget_lines__convention__in=conventions, guichet__isnull=False)
        .values_list("guichet_id", flat=True)
        .distinct()
    )
    return {"research": research(guichets or None), "pme": pme(), "results": results()}
