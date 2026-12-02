"""
Devises et contre-valeurs (Partie E §4) : le montant reste dans sa devise d'origine (USD ou CDF) ;
le taux indicatif BCC du jour de l'operation (referentiel `tco_exchange_rates`, CDF pour 1 USD) est
conserve avec elle, et les contre-valeurs sont arrondies au centime une fois pour toutes.
"""

import datetime
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from core.errors import ValidationError
from tco.models import ExchangeRate

CENT = Decimal("0.01")
ZERO = Decimal("0.00")


def cents(value) -> Decimal:
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class RateSnapshot:
    rate_id: object
    value: Decimal
    date: datetime.date
    source: str


def rate_of_the_day(day: datetime.date) -> RateSnapshot:
    """Taux BCC du jour de l'operation, a defaut le dernier connu avant ce jour (jamais un taux posterieur)."""
    rate = ExchangeRate.objects.filter(date__lte=day).order_by("-date", "-created_at").first()
    if rate is None:
        raise ValidationError(
            "Aucun taux indicatif BCC n'est enregistré à cette date : saisissez d'abord le taux du jour "
            "(Calculateurs TCO > Taux de change), il est conservé avec chaque opération."
        )
    return RateSnapshot(rate.id, Decimal(rate.rate), rate.date, rate.source)


def convert(amount: Decimal, from_currency: str, to_currency: str, rate: Decimal) -> Decimal:
    if from_currency == to_currency:
        return cents(amount)
    if from_currency == "USD" and to_currency == "CDF":
        return cents(Decimal(amount) * rate)
    if from_currency == "CDF" and to_currency == "USD":
        return cents(Decimal(amount) / rate)
    raise ValidationError(f"Devise non prise en charge : {from_currency} vers {to_currency}.")


def rate_fields(amount: Decimal, currency: str, convention_currency: str, day: datetime.date) -> dict:
    """Champs de `RateFields` prets a enregistrer."""
    snapshot = rate_of_the_day(day)
    return {
        "amount": cents(amount),
        "currency": currency,
        "rate_id": snapshot.rate_id,
        "rate_value": snapshot.value,
        "rate_date": snapshot.date,
        "amount_usd": convert(amount, currency, "USD", snapshot.value),
        "amount_cdf": convert(amount, currency, "CDF", snapshot.value),
        "amount_convention": convert(amount, currency, convention_currency, snapshot.value),
    }


def money(value) -> str:
    """Montant serialise au centime (« 1250.00 ») : les totaux affiches concordent au centime."""
    return format(cents(value or 0), "f")
