"""
Arithmetique et mise en forme alignees sur les prototypes JavaScript.

Les prototypes calculent en doubles IEEE-754 (comme les flottants Python) et
affichent avec `Intl.NumberFormat("fr-FR")`. On reproduit ici :
- `n()` : conversion tolerante d'une saisie (virgule decimale, texte illisible -> 0) ;
- les operations qui, en JavaScript, ne levent jamais d'erreur (division par zero,
  puissance hors domaine) : elles rendent Infinity ou NaN au lieu d'une exception ;
- `Math.round` (arrondi vers +infini sur les demis) ;
- le format francais : separateur de milliers U+202F, virgule decimale, arrondi
  « au plus proche, demis eloignes de zero » applique a l'ecriture decimale la plus
  courte du double (comportement d'ICU), signe « - » conserve pour -0.
"""

import math
import re
from decimal import ROUND_HALF_UP, Context, Decimal

NNBSP = " "
_DECIMAL_CONTEXT = Context(prec=400)
_FLOAT_PREFIX = re.compile(r"[+-]?(?:Infinity|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)")


def n(value) -> float:
    """`parseFloat(String(v).replace(",", "."))`, puis 0 si le resultat n'est pas fini."""
    if isinstance(value, bool) or value is None:
        return 0.0
    if isinstance(value, int | float):
        x = float(value)
        return x if math.isfinite(x) else 0.0
    if isinstance(value, list):
        # String([5]) == "5" ; String([1,2]) == "1,2" -> 1.2 ; on reste simple : premier element seul.
        value = ",".join(str(v) for v in value)
    text = str(value).replace(",", ".", 1).lstrip()
    match = _FLOAT_PREFIX.match(text)
    if not match:
        return 0.0
    try:
        x = float(match.group(0).replace("Infinity", "inf"))
    except ValueError:  # pragma: no cover - l'expression reguliere ne laisse passer que des nombres
        return 0.0
    return x if math.isfinite(x) else 0.0


def div(a: float, b: float) -> float:
    """Division IEEE-754 (a / 0 -> +/-Infinity, 0 / 0 -> NaN), comme en JavaScript."""
    try:
        return a / b
    except ZeroDivisionError:
        if a == 0 or math.isnan(a):
            return math.nan
        return math.copysign(math.inf, a) * math.copysign(1.0, b)


def pw(base: float, exp: float) -> float:
    """`Math.pow` : jamais d'exception (domaine -> NaN, depassement -> Infinity)."""
    try:
        return math.pow(base, exp)
    except ZeroDivisionError:
        return math.inf
    except ValueError:
        if base == 0 and exp < 0:
            return math.inf
        return math.nan
    except OverflowError:
        if base < 0 and float(exp).is_integer() and int(exp) % 2:
            return -math.inf
        return math.inf


def log2(x: float) -> float:
    if x > 0:
        return math.log2(x)
    if x == 0:
        return -math.inf
    return math.nan


def jmax(*values: float) -> float:
    """`Math.max` : NaN si une valeur est NaN, -Infinity sans argument."""
    if not values:
        return -math.inf
    if any(isinstance(v, float) and math.isnan(v) for v in values):
        return math.nan
    return max(values)


def jmin(*values: float) -> float:
    if not values:
        return math.inf
    if any(isinstance(v, float) and math.isnan(v) for v in values):
        return math.nan
    return min(values)


def jround(x: float) -> float:
    """`Math.round` : demis arrondis vers +infini ; -0 conserve pour ]-0,5 ; 0[."""
    if not math.isfinite(x):
        return x
    floor = math.floor(x)
    result = float(floor + 1 if x - floor >= 0.5 else floor)
    if result == 0 and (x < 0 or math.copysign(1.0, x) < 0):
        return -0.0
    return result


def jceil(x: float) -> float:
    if not math.isfinite(x):
        return x
    result = float(math.ceil(x))
    if result == 0 and x < 0:
        return -0.0
    return result


def finite_or_none(x):
    """Valeur exportable en JSON strict : les infinis et NaN deviennent null."""
    if isinstance(x, float) and not math.isfinite(x):
        return None
    return x


def js_str(x) -> str:
    """Conversion implicite d'un nombre en texte dans un gabarit JavaScript (`${x}`)."""
    if isinstance(x, str):
        return x
    if isinstance(x, bool):
        return "true" if x else "false"
    x = float(x)
    if math.isnan(x):
        return "NaN"
    if math.isinf(x):
        return "Infinity" if x > 0 else "-Infinity"
    if x.is_integer() and abs(x) < 1e21:
        return str(int(x))
    text = repr(x)
    if "e" in text:
        mantissa, exponent = text.split("e")
        sign = "-" if exponent.startswith("-") else "+"
        text = f"{mantissa}e{sign}{exponent.lstrip('+-').lstrip('0') or '0'}"
    return text


def fmt(x: float, max_frac: int = 0, min_frac: int = 0) -> str:
    """`new Intl.NumberFormat("fr-FR", {minimumFractionDigits, maximumFractionDigits}).format(x)`."""
    x = float(x)
    if math.isnan(x):
        return "NaN"
    negative = x < 0 or (x == 0 and math.copysign(1.0, x) < 0)
    if math.isinf(x):
        return ("-" if negative else "") + "∞"
    quantum = Decimal(1).scaleb(-max_frac)
    value = Decimal(repr(abs(x))).quantize(quantum, rounding=ROUND_HALF_UP, context=_DECIMAL_CONTEXT)
    text = format(value, "f")
    integer, _, fraction = text.partition(".")
    fraction = fraction.rstrip("0")
    if len(fraction) < min_frac:
        fraction = fraction + "0" * (min_frac - len(fraction))
    groups = []
    while len(integer) > 3:
        groups.insert(0, integer[-3:])
        integer = integer[:-3]
    groups.insert(0, integer)
    out = NNBSP.join(groups)
    if fraction:
        out += "," + fraction
    return ("-" if negative else "") + out


def nf(x: float) -> str:
    return fmt(x, 0)


def nf1(x: float) -> str:
    return fmt(x, 1)


def nf2(x: float) -> str:
    """Deux decimales imposees (`minimumFractionDigits: 2`)."""
    return fmt(x, 2, 2)


def usd(x: float) -> str:
    return nf(jround(x)) + " USD"


def kusd_short(x: float) -> str:
    """Prototype « donneur d'ordre », onglet Equipement : M USD a deux decimales au plus, sinon k USD."""
    if abs(x) >= 1e6:
        return fmt(div(x, 1e6), 2) + " M USD"
    return nf(jround(div(x, 1000))) + " k USD"


def kusd_fixed(x: float) -> str:
    """Prototype MPME, onglet Equipement : M USD a deux decimales imposees, sinon k USD."""
    if abs(x) >= 1e6:
        return nf2(div(x, 1e6)) + " M USD"
    return nf(jround(div(x, 1000))) + " k USD"


def kusd(x: float) -> str:
    """Onglets MPME importatrice et etudiants : M USD, k USD au-dela de 10 000, USD sinon."""
    if abs(x) >= 1e6:
        return nf2(div(x, 1e6)) + " M USD"
    if abs(x) >= 1e4:
        return nf(jround(div(x, 1000))) + " k USD"
    return usd(x)


def num_out(x: float):
    """Nombre tel que JSON.stringify l'ecrirait : entier si la valeur est entiere."""
    if isinstance(x, float) and math.isfinite(x) and x.is_integer() and abs(x) < 2**53:
        return int(x)
    return x
