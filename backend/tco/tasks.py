"""
Mise a jour automatique du taux de change BCC (desactivee par defaut).

La Banque Centrale du Congo ne publie pas d'API documentee : on ne « scrape » pas a
l'aveugle. La tache ne fait rien tant que `TCO_BCC_RATE_URL` n'est pas configure.
Une fois une source fiable identifiee, renseigner :
- `TCO_BCC_RATE_URL` : adresse du document a lire (HTTPS) ;
- `TCO_BCC_RATE_PARSER` : chemin pointe d'une fonction `parse(body: str) -> (date, Decimal)`
  qui extrait la date de publication et le taux (CDF pour 1 USD) ; par defaut
  `tco.tasks.parse_json_rate` lit un JSON `{"date": "AAAA-MM-JJ", "rate": 2850.5}`.
En cas d'echec (reseau, format, valeur aberrante), l'erreur est journalisee et le dernier
taux saisi par l'administration reste en vigueur.
"""

import datetime
import json
import logging
import urllib.request
from decimal import Decimal, InvalidOperation

from celery import shared_task
from django.conf import settings
from django.utils.module_loading import import_string

from tco.models import ExchangeRate, RateSource
from tco.services import record_rate

logger = logging.getLogger("tco")
TIMEOUT_SECONDS = 15
# Garde-fou : un taux hors de cette plage est rejete (erreur d'extraction probable).
PLAUSIBLE_RANGE = (Decimal("100"), Decimal("100000"))


def parse_json_rate(body: str) -> tuple[datetime.date, Decimal]:
    data = json.loads(body)
    return datetime.date.fromisoformat(str(data["date"])), Decimal(str(data["rate"]))


def fetch_body(url: str) -> str:
    if not url.lower().startswith("https://"):
        raise ValueError("TCO_BCC_RATE_URL doit etre une adresse HTTPS.")
    request = urllib.request.Request(url, headers={"User-Agent": "GCL-TCO/1.0"})  # noqa: S310 - schema HTTPS verifie ci-dessus
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:  # noqa: S310
        return response.read(1_000_000).decode("utf-8", errors="replace")


@shared_task(name="tco.tasks.refresh_bcc_rate")
def refresh_bcc_rate() -> str:
    url = getattr(settings, "TCO_BCC_RATE_URL", "")
    if not url:
        return "disabled"
    try:
        parser = import_string(getattr(settings, "TCO_BCC_RATE_PARSER", "") or "tco.tasks.parse_json_rate")
        day, rate = parser(fetch_body(url))
        if not (PLAUSIBLE_RANGE[0] <= rate <= PLAUSIBLE_RANGE[1]):
            raise ValueError(f"taux hors plage plausible : {rate}")
    except (OSError, ValueError, KeyError, TypeError, InvalidOperation, ImportError) as exc:
        logger.warning("Mise a jour du taux BCC impossible, dernier taux conserve : %s", exc)
        return "failed"
    if ExchangeRate.objects.filter(date=day, source=RateSource.BCC_AUTO).exists():
        return "unchanged"
    record_rate(date=day, rate=rate, source=RateSource.BCC_AUTO, note=f"Source : {url}"[:300])
    return "recorded"
