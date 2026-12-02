"""
Lecture des releves bancaires et Mobile Money (E3 : « import des releves CSV, Excel ou format
bancaire standard »). Colonnes reconnues (en-tetes insensibles a la casse et aux accents) :

- `date` (ou `date_operation`, `date_valeur`) ;
- `libelle` (ou `description`, `designation`) ;
- `montant` signe, ou `credit` et `debit` separes ;
- `reference` (ou `ref`, `numero`, `transaction_id`) ; `devise` facultative (devise du compte).

Le format bancaire standard (CAMT.053, MT940) sera ajoute quand les banques retenues seront connues
(Partie E §9) ; la structure `StatementLine` ne change pas.
"""

from finance.accounting.file_import import parse_date, parse_decimal, read_rows
from finance.money import cents

DATE_KEYS = ("date", "date_operation", "date_valeur")
LABEL_KEYS = ("libelle", "description", "designation")
REF_KEYS = ("reference", "ref", "numero", "transaction_id")


def _first(row: dict, keys) -> str:
    for key in keys:
        value = row.get(key)
        if value not in (None, ""):
            return value
    return ""


def parse_statement(data: bytes, filename: str, default_currency: str) -> tuple[list[dict], list[str]]:
    rows, errors = [], []
    for number, row in enumerate(read_rows(data, filename), start=2):
        try:
            if row.get("montant") not in (None, ""):
                amount = parse_decimal(row["montant"])
            elif row.get("credit") not in (None, "") or row.get("debit") not in (None, ""):
                credit = parse_decimal(row.get("credit") or 0)
                debit = parse_decimal(row.get("debit") or 0)
                amount = credit - debit
            else:
                raise ValueError("montant absent")
            currency = str(row.get("devise") or default_currency).strip().upper()
            if currency not in ("USD", "CDF"):
                raise ValueError(f"devise non prise en charge « {currency} »")
            label = str(_first(row, LABEL_KEYS)).strip()
            if not label:
                raise ValueError("libellé absent")
            rows.append(
                {
                    "date": parse_date(_first(row, DATE_KEYS)),
                    "label": label[:240],
                    "amount": cents(amount),
                    "currency": currency,
                    "reference": str(_first(row, REF_KEYS)).strip()[:120],
                }
            )
        except ValueError as exc:
            errors.append(f"Ligne {number} : {exc}.")
    if not rows and not errors:
        errors.append("Le fichier ne contient aucune ligne.")
    return rows, errors
