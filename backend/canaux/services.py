"""
Compteur des visites arrivees par ?canal= (voir `canaux.models`) et statistiques de l'administration.

Codes de la note GCL-SITE-2026-11-RIT (chapitres 1.1 et 2.2). Un code bien forme mais inconnu est compte quand meme
(nouveau document, nouveau support) et signale « non répertorié » : il suffit alors de l'ajouter a `CANAUX`.
"""

import re
from zoneinfo import ZoneInfo

from django.db import IntegrityError, transaction
from django.db.models import F, Sum
from django.utils import timezone

from canaux.models import CanalPage, CanalVisit
from core.errors import ValidationError

KINSHASA = ZoneInfo("Africa/Kinshasa")
CANAL_FORMAT = re.compile(r"^[A-Z0-9_-]{1,16}$")

# Code -> (document qui porte le QR code, page visee par le QR code).
CANAUX: dict[str, tuple[str, str]] = {
    # Reserve des ingenieurs du transfert technologique (chapitre 1.1) : QR codes vers /reserve-ingenieurs.
    "NC-RIT": ("Note de cadrage de la Réserve (GCL-RIT-2026-01)", CanalPage.RESERVE_INGENIEURS),
    "AP-RIT": ("Appel à candidatures de la Réserve (GCL-RIT-2026-02)", CanalPage.RESERVE_INGENIEURS),
    "LT-RIT": ("Modèle de lettre de recommandation de la PME (GCL-RIT-2026-03)", CanalPage.RESERVE_INGENIEURS),
    "DEV-RIT": ("Note au développeur GCL-SITE-2026-11-RIT (code de test)", CanalPage.RESERVE_INGENIEURS),
    # Guichet Brevets Cle en Main (chapitre 2.2) : QR codes vers /guichet-brevets.
    "PB-FR": ("Pack Bienvenue (GCL-GBC-2026-01), français", CanalPage.GUICHET_BREVETS),
    "PBC-FR": ("Pack Bienvenue, version courte, français", CanalPage.GUICHET_BREVETS),
    "PB-EN": ("Welcome Pack (GCL-GBC-2026-01-EN), anglais", CanalPage.GUICHET_BREVETS),
    "PBC-EN": ("Welcome Pack, version courte, anglais", CanalPage.GUICHET_BREVETS),
    "SY-AR": ("Synthèse du Pack Bienvenue en arabe", CanalPage.GUICHET_BREVETS),
    "SY-ZH": ("Synthèse du Pack Bienvenue en chinois", CanalPage.GUICHET_BREVETS),
    "TT-FR": ("Le transfert de technologie expliqué (GCL-GBC-2026-04)", CanalPage.GUICHET_BREVETS),
}


def normalize_canal(value) -> str | None:
    text = str(value or "").strip().upper()
    return text if CANAL_FORMAT.match(text) else None


def record_visit(canal: str, page: str) -> dict:
    """Ajoute une visite au compteur du canal, de la page et du jour (heure de Kinshasa) ; aucune donnee personnelle."""
    code = normalize_canal(canal)
    if not code:
        raise ValidationError("Canal invalide.")
    if page not in CanalPage.values:
        raise ValidationError("Page inconnue.")
    day = timezone.now().astimezone(KINSHASA).date()
    for _ in range(2):
        if CanalVisit.objects.filter(canal=code, page=page, day=day).update(count=F("count") + 1):
            break
        try:
            with transaction.atomic():
                CanalVisit.objects.create(canal=code, page=page, day=day, count=1)
            break
        except IntegrityError:
            continue  # creation concurrente : la ligne existe desormais, on l'incremente
    return {"canal": code, "known": code in CANAUX}


def canal_stats() -> list[dict]:
    """Par canal : document d'origine, page visee, visites totales et par page (les canaux de la note toujours presents)."""
    stats: dict[str, dict] = {}

    def row(code: str) -> dict:
        if code not in stats:
            label, target = CANAUX.get(code, ("Canal non répertorié", ""))
            stats[code] = {
                "canal": code,
                "label": label,
                "known": code in CANAUX,
                "targetPage": str(target),
                "visits": 0,
                "visitsByPage": {p: 0 for p in CanalPage.values},
                # Dossiers de la Reserve des ingenieurs arrives par ce canal (premier canal recu, `EngineerDossier.canal`) :
                # commences (brouillons compris) et soumis.
                "engineerDossiers": 0,
                "engineerSubmitted": 0,
            }
        return stats[code]

    for code in CANAUX:
        row(code)
    for item in CanalVisit.objects.values("canal", "page").annotate(total=Sum("count")):
        entry = row(item["canal"])
        entry["visits"] += item["total"]
        entry["visitsByPage"][item["page"]] = entry["visitsByPage"].get(item["page"], 0) + item["total"]
    from django.db.models import Count, Q

    from reserve_ingenieurs.models import EngineerDossier, EngineerStatus

    dossiers = (
        EngineerDossier.objects.exclude(canal="")
        .values("canal")
        .annotate(total=Count("id"), submitted=Count("id", filter=~Q(status=EngineerStatus.DRAFT)))
    )
    for item in dossiers:
        entry = row(item["canal"])
        entry["engineerDossiers"] = item["total"]
        entry["engineerSubmitted"] = item["submitted"]
    order = list(CANAUX)
    return sorted(stats.values(), key=lambda s: (not s["known"], order.index(s["canal"]) if s["known"] else 0, -s["visits"], s["canal"]))
