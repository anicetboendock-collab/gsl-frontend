"""
Etape actuelle et prochaine action des tableaux de bord (dashboards.welcome) une fois un dossier
de suivi ouvert : boursier (« projet en cours — livrable 2 sur 4 »), encadreur et centre
(« 2 livrables à évaluer »).
"""

from followup.models import DeliverableStatus, FollowUp, FollowUpStatus

D = DeliverableStatus
MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]
WHAT = {
    "PLAN_RECHERCHE": "votre plan de recherche",
    "RAPPORT_MI_PARCOURS": "votre rapport à mi-parcours",
    "MEMOIRE": "votre mémoire",
    "LIVRABLE_TECHNIQUE": "votre livrable technique",
}


def day_month(day) -> str:
    return f"{day.day}{'er' if day.day == 1 else ''} {MONTHS[day.month - 1]}"


def _what(deliverable) -> str:
    return WHAT.get(deliverable.type, f"le livrable « {deliverable.title} »")


def scholar_step(user, base: str):
    """(etape, action, lien, libelle) du boursier, ou None s'il n'a pas de dossier ouvert."""
    follow_up = (
        FollowUp.objects.filter(
            scholar_id=user.id, status__in=[FollowUpStatus.CONVENTION_SIGNEE, FollowUpStatus.EN_COURS, FollowUpStatus.SUSPENDU]
        )
        .order_by("-created_at")
        .first()
    )
    if follow_up is None:
        return None
    href, label = f"{base}/suivi", "Mon projet et ma bourse"
    deliverables = list(follow_up.deliverables.order_by("order", "due_date"))
    total = len(deliverables)
    if follow_up.status == FollowUpStatus.SUSPENDU:
        return ("votre projet est suspendu", "prendre contact avec l'équipe du Programme", href, label)

    def position(d) -> str:
        return f"livrable {deliverables.index(d) + 1} sur {total}"

    correction = next((d for d in deliverables if d.status == D.A_CORRIGER), None)
    if correction:
        return (
            f"projet en cours, {position(correction)} à corriger",
            f"déposer la version corrigée de {_what(correction)} avant le {day_month(correction.due_date)}",
            href,
            label,
        )
    upcoming = next((d for d in sorted(deliverables, key=lambda d: (d.due_date, d.order)) if d.status == D.A_VENIR), None)
    if upcoming:
        # Etat reel du plan (« 1 livrable validé sur 4, livrable 2 en évaluation ») ; l'action vise le prochain depot.
        validated = sum(1 for d in deliverables if d.status == D.VALIDE)
        progress = (
            f"aucun livrable validé sur {total}"
            if validated == 0
            else f"{validated} livrable{'s' if validated > 1 else ''} validé{'s' if validated > 1 else ''} sur {total}"
        )
        in_review = [str(deliverables.index(d) + 1) for d in deliverables if d.status in (D.DEPOSE, D.EN_EVALUATION)]
        if in_review:
            progress += f", livrable{'s' if len(in_review) > 1 else ''} {' et '.join(in_review)} en évaluation"
        return (
            f"projet en cours, {progress}",
            f"déposer {_what(upcoming)} avant le {day_month(upcoming.due_date)}",
            href,
            label,
        )
    reviewing = next((d for d in deliverables if d.status in (D.DEPOSE, D.EN_EVALUATION)), None)
    if reviewing:
        return (f"projet en cours, {position(reviewing)} en évaluation", "suivre son évaluation", href, label)
    return ("tous vos livrables ont été évalués", "suivre la clôture de votre projet", href, label)


def _to_review(filters, role: str) -> int:
    from followup.models import Deliverable

    rows = Deliverable.objects.filter(
        follow_up__status__in=[FollowUpStatus.CONVENTION_SIGNEE, FollowUpStatus.EN_COURS],
        status__in=[D.DEPOSE, D.EN_EVALUATION],
        **filters,
    )
    count = 0
    for deliverable in rows:
        version = deliverable.versions.order_by("-number").first()
        if version and not version.opinions.filter(role=role).exists():
            count += 1
    return count


def supervisor_to_review(user) -> int:
    return _to_review({"follow_up__supervisor_id": user.id}, "ENCADREUR")


def center_to_review(center) -> int:
    return _to_review({"follow_up__research_center_id": center.id}, "CENTRE")


def to_review_sentence(count: int) -> str:
    return f"{count} livrable{'s' if count > 1 else ''} à évaluer"
