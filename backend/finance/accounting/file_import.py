"""
Connecteur par echange de fichiers (mode de repli de la Partie E §5, disponible des maintenant).

Sens logiciel -> plateforme : un export du journal comptable (CSV ou Excel), depose dans
`FINANCE_IMPORT_DIR` (lu par la synchronisation quotidienne) ou televerse par le gestionnaire
financier. Une ligne = une ecriture, avec les quatre axes analytiques. Colonnes (en-tetes
insensibles a la casse et aux accents ; separateur `;` ou `,` ; UTF-8, BOM accepte) :

    id_ecriture ; date ; journal ; compte ; compte_contrepartie ; libelle ; sens ; montant ; devise ;
    taux_bcc ; source ; dispositif_projet ; ligne_budgetaire ; nature ; piece ; statut ; ref_plateforme

`sens` : E (encaissement), D (decaissement) ou A (autre) ; `date` : AAAA-MM-JJ ou JJ/MM/AAAA ;
`montant` : point ou virgule decimale ; `ref_plateforme` : reference DEP-/REC- de l'operation de la
plateforme dont l'ecriture est l'echo (vide pour une ecriture saisie dans le logiciel).

Sens plateforme -> logiciel : chaque operation validee est mise en file (`AccountingPush`, statut
QUEUED) et ecrite dans `FINANCE_EXPORT_DIR` si ce dossier est configure ; le gestionnaire peut aussi
telecharger le fichier des operations a transmettre (GET /finances/comptabilite/export).

Format provisoire, a confirmer dans la note d'integration commune avec Achile.
"""

import csv
import datetime
import hashlib
import io
import unicodedata
from decimal import Decimal, InvalidOperation
from pathlib import Path

from django.conf import settings

from finance.accounting.base import AccountingConnector, ConventionTotals, EntryDTO, Health, OperationDTO, PullResult, PushResult

COLUMNS = [
    "id_ecriture",
    "date",
    "journal",
    "compte",
    "compte_contrepartie",
    "libelle",
    "sens",
    "montant",
    "devise",
    "taux_bcc",
    "source",
    "dispositif_projet",
    "ligne_budgetaire",
    "nature",
    "piece",
    "statut",
    "ref_plateforme",
]
REQUIRED = ("id_ecriture", "date", "compte", "libelle", "sens", "montant", "devise")
DIRECTIONS = {
    "E": "ENCAISSEMENT",
    "ENCAISSEMENT": "ENCAISSEMENT",
    "D": "DECAISSEMENT",
    "DECAISSEMENT": "DECAISSEMENT",
    "A": "AUTRE",
    "AUTRE": "AUTRE",
}
MAX_ROWS = 50_000


def _norm(header: str) -> str:
    text = unicodedata.normalize("NFKD", str(header or "")).encode("ascii", "ignore").decode().strip().lower()
    return text.replace(" ", "_").replace("-", "_")


def parse_decimal(value) -> Decimal:
    if isinstance(value, int | float | Decimal):
        return Decimal(str(value))
    text = str(value or "").strip().replace(" ", "").replace(" ", "")
    if "," in text and "." in text:
        text = text.replace(".", "").replace(",", ".")
    else:
        text = text.replace(",", ".")
    try:
        return Decimal(text)
    except InvalidOperation as exc:
        raise ValueError(f"montant illisible « {value} »") from exc


def parse_date(value) -> datetime.date:
    if isinstance(value, datetime.datetime):
        return value.date()
    if isinstance(value, datetime.date):
        return value
    text = str(value or "").strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"date illisible « {value} »")


def read_rows(data: bytes, filename: str) -> list[dict]:
    """Lignes d'un fichier CSV ou Excel, cles normalisees (en-tetes de la premiere ligne)."""
    if filename.lower().endswith((".xlsx", ".xlsm")):
        from openpyxl import load_workbook

        sheet = load_workbook(io.BytesIO(data), read_only=True, data_only=True).worksheets[0]
        rows = list(sheet.iter_rows(values_only=True))
        if not rows:
            return []
        headers = [_norm(h) for h in rows[0]]
        return [dict(zip(headers, row, strict=False)) for row in rows[1 : MAX_ROWS + 1] if any(c not in (None, "") for c in row)]
    text = data.decode("utf-8-sig", errors="replace")
    sample = text[:2048]
    delimiter = ";" if sample.count(";") >= sample.count(",") else ","
    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    rows = list(reader)
    if not rows:
        return []
    headers = [_norm(h) for h in rows[0]]
    return [dict(zip(headers, row, strict=False)) for row in rows[1 : MAX_ROWS + 1] if any((c or "").strip() for c in row)]


def _text(row: dict, key: str) -> str:
    value = row.get(key)
    return "" if value is None else str(value).strip()


def parse_entries(data: bytes, filename: str) -> tuple[list[EntryDTO], list[str]]:
    entries: list[EntryDTO] = []
    errors: list[str] = []
    rows = read_rows(data, filename)
    if rows and (missing := [c for c in REQUIRED if c not in rows[0]]):
        return [], [f"Colonnes obligatoires absentes : {', '.join(missing)}."]
    for number, row in enumerate(rows, start=2):
        try:
            direction = DIRECTIONS.get(_text(row, "sens").upper())
            if direction is None:
                raise ValueError(f"sens inconnu « {_text(row, 'sens')} » (E, D ou A)")
            currency = _text(row, "devise").upper()
            if currency not in ("USD", "CDF"):
                raise ValueError(f"devise non prise en charge « {currency} »")
            rate = _text(row, "taux_bcc")
            entries.append(
                EntryDTO(
                    external_id=_text(row, "id_ecriture"),
                    entry_date=parse_date(row.get("date")),
                    journal_code=_text(row, "journal"),
                    account_code=_text(row, "compte"),
                    counterpart_account_code=_text(row, "compte_contrepartie"),
                    label=_text(row, "libelle")[:240],
                    direction=direction,
                    amount=parse_decimal(row.get("montant")),
                    currency=currency,
                    rate_value=parse_decimal(rate) if rate else None,
                    source_code=_text(row, "source"),
                    project_code=_text(row, "dispositif_projet"),
                    budget_line_code=_text(row, "ligne_budgetaire"),
                    nature_code=_text(row, "nature"),
                    piece_reference=_text(row, "piece"),
                    status_label=_text(row, "statut"),
                    platform_ref=_text(row, "ref_plateforme"),
                    raw={k: ("" if v is None else str(v)) for k, v in row.items() if k},
                )
            )
            if not entries[-1].external_id:
                entries.pop()
                raise ValueError("identifiant d'écriture vide")
        except ValueError as exc:
            errors.append(f"Ligne {number} : {exc}.")
    return entries, errors


def operation_csv(operations: list[dict]) -> bytes:
    """Fichier plateforme -> logiciel : memes colonnes que l'import, `ref_plateforme` renseignee."""
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";", lineterminator="\r\n")
    writer.writerow(COLUMNS)
    for op in operations:
        sens = {"ENCAISSEMENT": "E", "DECAISSEMENT": "D"}.get(op.get("direction", ""), "A")
        writer.writerow(
            [
                op.get("reference"),
                op.get("operation_date"),
                "",
                op.get("account_code", ""),
                "",
                op.get("label", ""),
                sens,
                op.get("amount"),
                op.get("currency"),
                op.get("rate_value"),
                op.get("source_code", ""),
                op.get("project_code", ""),
                op.get("budget_line_code", ""),
                op.get("nature_code", ""),
                ",".join(p.get("sha256", "")[:16] for p in op.get("pieces", [])),
                op.get("object_type", ""),
                op.get("reference"),
            ]
        )
    return ("﻿" + buffer.getvalue()).encode("utf-8")


class LedgerTotalsMixin:
    """Totaux tels que le logiciel les connait : toutes les ecritures recues de lui (echos compris)."""

    code = ""

    def fetch_totals(self, as_of: datetime.date) -> list[ConventionTotals]:
        from django.db.models import Sum

        from finance.models import AccountingEntry

        rows = (
            AccountingEntry.objects.filter(connector=self.code, convention__isnull=False, entry_date__lte=as_of)
            .values("convention__analytic_code", "convention__currency", "direction")
            .annotate(total=Sum("amount_convention"))
        )
        totals: dict[str, ConventionTotals] = {}
        for row in rows:
            code = row["convention__analytic_code"]
            current = totals.setdefault(code, ConventionTotals(code, row["convention__currency"], Decimal("0"), Decimal("0")))
            if row["direction"] == "ENCAISSEMENT":
                current.received += row["total"] or 0
            elif row["direction"] == "DECAISSEMENT":
                current.disbursed += row["total"] or 0
        return list(totals.values())


class FileImportConnector(LedgerTotalsMixin, AccountingConnector):
    code = "file"
    label = "Échange de fichiers (CSV ou Excel)"
    supports_realtime_push = False

    def __init__(self, import_dir: str | None = None, export_dir: str | None = None):
        self.import_dir = import_dir if import_dir is not None else getattr(settings, "FINANCE_IMPORT_DIR", "")
        self.export_dir = export_dir if export_dir is not None else getattr(settings, "FINANCE_EXPORT_DIR", "")

    def pull(self, cursor: str) -> PullResult:
        from finance.models import AccountingImportFile

        result = PullResult(next_cursor=cursor)
        if not self.import_dir:
            return result
        folder = Path(self.import_dir)
        if not folder.is_dir():
            result.errors.append(f"Dossier d'import introuvable : {folder}.")
            return result
        known = set(AccountingImportFile.objects.filter(connector=self.code).values_list("sha256", flat=True))
        for path in sorted(p for p in folder.iterdir() if p.suffix.lower() in (".csv", ".xlsx")):
            data = path.read_bytes()
            digest = hashlib.sha256(data).hexdigest()
            if digest in known:
                continue
            entries, errors = parse_entries(data, path.name)
            result.entries.extend(entries)
            result.errors.extend(f"{path.name} : {e}" for e in errors)
            result.files.append({"sha256": digest, "filename": path.name, "row_count": len(entries), "errors": errors})
            result.next_cursor = path.name
        return result

    def push(self, operation: OperationDTO) -> PushResult:
        if self.export_dir:
            folder = Path(self.export_dir)
            try:
                folder.mkdir(parents=True, exist_ok=True)
                (folder / f"{operation.reference}-{operation.object_type.lower()}-{operation.object_id[:8]}.csv").write_bytes(
                    operation_csv([operation.as_payload()])
                )
            except OSError as exc:
                return PushResult("FAILED", error=f"Écriture du fichier impossible : {exc}")
        return PushResult("QUEUED", external_id="")

    def health(self) -> Health:
        details = {"importDir": bool(self.import_dir), "exportDir": bool(self.export_dir)}
        if self.import_dir and not Path(self.import_dir).is_dir():
            return Health(False, "Dossier d'import des fichiers comptables introuvable.", details)
        return Health(True, "Échange de fichiers : import du journal comptable et file des opérations à transmettre.", details)
