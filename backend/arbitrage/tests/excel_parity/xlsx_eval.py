"""
Mini-evaluateur de formules Excel, limite a ce qu'utilisent les classeurs de reference.

Il sert a produire les valeurs attendues des tests de parite : les formules sont
lues telles quelles dans le classeur (openpyxl, `data_only=False`) et evaluees
ici, sans etre retraduites a la main. Fonctions prises en charge : SUM, IF, INDEX,
SUMPRODUCT, ROW, OR, AND, NOT, ROUND ; operateurs + - * / & = <> < <= > >= ;
references A1, $A$1, plages A1:B2 ; chaines "..." (guillemets doubles echappes).

Avant toute generation, `generate.py` verifie que cet evaluateur restitue a
l'identique les valeurs en cache du classeur pour ses donnees d'exemple.
"""
import re
from decimal import ROUND_HALF_UP, Decimal

from openpyxl.utils import column_index_from_string, get_column_letter

TOKEN = re.compile(
    r"""\s*(?:
    (?P<str>"(?:[^"]|"")*")
  | (?P<range>\$?[A-Z]{1,3}\$?\d+:\$?[A-Z]{1,3}\$?\d+)
  | (?P<func>[A-Z][A-Z0-9.]*)\(
  | (?P<ref>\$?[A-Z]{1,3}\$?\d+)
  | (?P<num>\d+(?:\.\d+)?)
  | (?P<op><=|>=|<>|[-+*/&=<>(),])
    )""",
    re.VERBOSE,
)
CELL = re.compile(r"\$?([A-Z]{1,3})\$?(\d+)")


def _tokens(formula: str) -> list[tuple[str, str]]:
    out, pos = [], 0
    while pos < len(formula):
        if formula[pos:].strip() == "":
            break
        m = TOKEN.match(formula, pos)
        if not m:
            raise ValueError(f"Formule non prise en charge a la position {pos} : {formula!r}")
        kind = m.lastgroup
        out.append((kind, m.group(kind)))
        pos = m.end()
    return out


def _cell(ref: str) -> tuple[int, int]:
    col, row = CELL.fullmatch(ref).groups()
    return column_index_from_string(col), int(row)


class Range:
    def __init__(self, text: str):
        a, b = text.split(":")
        (c1, r1), (c2, r2) = _cell(a), _cell(b)
        self.cells = [(c, r) for r in range(r1, r2 + 1) for c in range(c1, c2 + 1)]


def _num(v):
    return v if isinstance(v, Decimal) else Decimal(str(v))


def _text(v) -> str:
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, Decimal):
        v = v.normalize()
        return format(v, "f")
    return "" if v is None else str(v)


class Workbook:
    """Valeurs saisies (`inputs`, par coordonnee) prioritaires sur celles du classeur."""

    def __init__(self, ws, inputs: dict[str, object] | None = None):
        self.ws = ws
        self.inputs = {k: _num(v) for k, v in (inputs or {}).items()}
        self.cache: dict[str, object] = {}

    def value(self, coord: str):
        coord = coord.replace("$", "")
        if coord in self.inputs:
            return self.inputs[coord]
        if coord in self.cache:
            return self.cache[coord]
        raw = self.ws[coord].value
        if isinstance(raw, str) and raw.startswith("="):
            result = self.evaluate(raw[1:])
        elif isinstance(raw, bool) or raw is None or isinstance(raw, str):
            result = raw
        else:
            result = _num(raw)
        self.cache[coord] = result
        return result

    def _range_values(self, rng: Range) -> list:
        return [self.value(f"{get_column_letter(c)}{r}") for c, r in rng.cells]

    # --- Analyse syntaxique (descente recursive) ----------------------------------------

    def evaluate(self, formula: str):
        # Reentrant : une reference vers une autre cellule a formule l'evalue a son tour.
        saved = getattr(self, "toks", None), getattr(self, "i", 0)
        self.toks = _tokens(formula)
        self.i = 0
        try:
            result = self._compare()
            if self.i != len(self.toks):
                raise ValueError(f"Jeton inattendu {self.toks[self.i]} dans {formula!r}")
            return result
        finally:
            self.toks, self.i = saved

    def _peek(self):
        return self.toks[self.i] if self.i < len(self.toks) else (None, None)

    def _eat(self, value=None):
        tok = self._peek()
        if value is not None and tok[1] != value:
            raise ValueError(f"Attendu {value!r}, obtenu {tok!r}")
        self.i += 1
        return tok

    def _compare(self):
        left = self._concat()
        while self._peek()[1] in ("=", "<>", "<", "<=", ">", ">="):
            op = self._eat()[1]
            right = self._concat()
            a, b = (_num(left), _num(right)) if not (isinstance(left, str) or isinstance(right, str)) else (left, right)
            left = {"=": a == b, "<>": a != b, "<": a < b, "<=": a <= b, ">": a > b, ">=": a >= b}[op]
        return left

    def _concat(self):
        left = self._additive()
        while self._peek()[1] == "&":
            self._eat()
            left = _text(left) + _text(self._additive())
        return left

    def _additive(self):
        left = self._term()
        while self._peek()[1] in ("+", "-"):
            op = self._eat()[1]
            right = self._term()
            left = _num(left) + _num(right) if op == "+" else _num(left) - _num(right)
        return left

    def _term(self):
        left = self._unary()
        while self._peek()[1] in ("*", "/"):
            op = self._eat()[1]
            right = self._unary()
            left = _num(left) * _num(right) if op == "*" else _num(left) / _num(right)
        return left

    def _unary(self):
        if self._peek()[1] == "-":
            self._eat()
            return -_num(self._unary())
        return self._primary()

    def _primary(self):
        kind, text = self._eat()
        if kind == "num":
            return Decimal(text)
        if kind == "str":
            return text[1:-1].replace('""', '"')
        if kind == "ref":
            return self.value(text)
        if kind == "range":
            return Range(text)
        if kind == "op" and text == "(":
            v = self._compare()
            self._eat(")")
            return v
        if kind == "func":
            return self._call(text)
        raise ValueError(f"Jeton inattendu {(kind, text)!r}")

    def _args(self) -> list:
        args = []
        if self._peek()[1] == ")":
            self._eat()
            return args
        while True:
            args.append(self._compare())
            if self._eat()[1] == ")":
                return args

    def _call(self, name: str):
        if name == "IF":  # evaluation paresseuse inutile ici : aucun effet de bord
            args = self._args()
            cond = args[0]
            return args[1] if cond else (args[2] if len(args) > 2 else False)
        args = self._args()
        if name == "SUM":
            total = Decimal("0")
            for a in args:
                values = self._range_values(a) if isinstance(a, Range) else [a]
                total += sum((_num(v) for v in values if isinstance(v, Decimal)), Decimal("0"))
            return total
        if name == "INDEX":
            values = self._range_values(args[0])
            return values[int(_num(args[1])) - 1]
        if name == "ROW":
            rows = sorted({r for _, r in args[0].cells}) if isinstance(args[0], Range) else None
            return rows
        if name == "SUMPRODUCT":
            values, rows = self._range_values(args[0]), args[1]
            return sum((_num(v) * r for v, r in zip(values, rows, strict=True) if isinstance(v, Decimal)), Decimal("0"))
        if name == "OR":
            return any(bool(a) for a in args)
        if name == "AND":
            return all(bool(a) for a in args)
        if name == "NOT":
            return not bool(args[0])
        if name == "ROUND":
            digits = int(_num(args[1]))
            return _num(args[0]).quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_UP)
        raise ValueError(f"Fonction non prise en charge : {name}")
