"""
Exports Excel (openpyxl) et PDF (reportlab, police DejaVu de `tco/fonts`) de l'espace partenaire.
Ils reprennent EXACTEMENT le contenu du tableau de bord (meme dictionnaire, memes chaines au
centime) : seul le niveau d'acces de la convention determine les feuilles et sections presentes.
"""

import hashlib
import io
from decimal import Decimal
from xml.sax.saxutils import escape

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from tco.pdf import FONT, FONT_BOLD, _register_fonts

NAVY = "1F3864"
METRICS = [
    ("received", "Fonds reçus"),
    ("committed", "Fonds engagés (validés)"),
    ("disbursed", "Fonds décaissés"),
    ("balance", "Solde disponible"),
]
LINE_COLUMNS = [
    ("code", "Ligne"),
    ("label", "Libellé"),
    ("rubrique", "Rubrique"),
    ("planned", "Prévu"),
    ("committed", "Engagé"),
    ("disbursed", "Réalisé"),
    ("execution_rate", "Exécution %"),
]
RUBRIQUE_COLUMNS = [
    ("label", "Rubrique"),
    ("planned", "Prévu"),
    ("committed", "Engagé"),
    ("disbursed", "Réalisé"),
    ("execution_rate", "Exécution %"),
]
MONTH_COLUMNS = [("month", "Mois"), ("received", "Reçu"), ("committed", "Engagé"), ("disbursed", "Décaissé")]
OP_COLUMNS = [
    ("date", "Date"),
    ("kind", "Type"),
    ("reference", "Référence"),
    ("label", "Libellé"),
    ("line", "Ligne"),
    ("project", "Projet"),
    ("nature", "Nature"),
    ("amount_convention", "Montant"),
    ("status", "Statut"),
]


def _num(value):
    try:
        return float(Decimal(value)) if value not in (None, "") else None
    except Exception:
        return value


def _title(data: dict) -> str:
    c = data["convention"]
    return f"Réseau de transparence : {c['reference']} ({c['partner']['name']})"


def _subtitle(data: dict) -> str:
    c = data["convention"]
    upd = data.get("last_update") or "-"
    f = data.get("filters") or {}
    period = f"du {f.get('from') or 'début'} au {f.get('to') or 'ce jour'}"
    return (
        f"{c['access_level_label']} · montants en {c['currency']} · période {period} · "
        f"dernière mise à jour {upd} · généré le {data['generated_at']}"
    )


def _sheet(wb, title, columns, rows):
    ws = wb.create_sheet(title[:31])
    ws.append([label for _, label in columns])
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor=NAVY)
    for row in rows:
        values = []
        for key, _ in columns:
            value = row.get(key)
            if isinstance(value, dict):
                value = value.get("code") or value.get("name")
            values.append(_num(value) if key in ("planned", "committed", "disbursed", "received", "amount_convention", "available") else value)
        ws.append(values)
    for col in ws.columns:
        ws.column_dimensions[col[0].column_letter].width = max(12, min(48, max(len(str(c.value or "")) for c in col) + 2))
    return ws


def to_xlsx(data: dict) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Synthèse"
    ws.append([_title(data)])
    ws["A1"].font = Font(bold=True, size=14, color=NAVY)
    ws.append([_subtitle(data)])
    ws["A2"].alignment = Alignment(wrap_text=True)
    ws.append([])
    for key, label in METRICS:
        ws.append([label, _num(data["summary"].get(key))])
    ws.append(["Budget prévu", _num(data["summary"].get("budget"))])
    ws.append(["Taux d'exécution (%)", _num(data["summary"].get("execution_rate"))])
    ws.column_dimensions["A"].width = 34
    ws.column_dimensions["B"].width = 18
    _sheet(wb, "Budget par rubrique", RUBRIQUE_COLUMNS, data["rubriques"])
    if data["level"] >= 2:
        _sheet(wb, "Détail par ligne", LINE_COLUMNS, data["lines"])
        _sheet(wb, "Par projet", RUBRIQUE_COLUMNS, data["projects"])
        _sheet(wb, "Par mois", MONTH_COLUMNS, data["monthly"])
        _sheet(wb, "Opérations", OP_COLUMNS, data["operations"]["rows"])
    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def _table(columns, rows, widths=None):
    style = ParagraphStyle("cell", fontName=FONT, fontSize=7.5, leading=9)
    head = ParagraphStyle("head", parent=style, fontName=FONT_BOLD, textColor=colors.white)
    body = [[Paragraph(escape(label), head) for _, label in columns]]
    for row in rows:
        cells = []
        for key, _ in columns:
            value = row.get(key)
            if isinstance(value, dict):
                value = value.get("code") or value.get("name")
            cells.append(Paragraph(escape("" if value is None else str(value)), style))
        body.append(cells)
    table = Table(body, colWidths=widths, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#" + NAVY)),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#D5DBE4")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    return table


def to_pdf(data: dict) -> bytes:
    _register_fonts()
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=landscape(A4), leftMargin=14 * mm, rightMargin=14 * mm, topMargin=14 * mm, bottomMargin=14 * mm)
    h1 = ParagraphStyle("h1", fontName=FONT_BOLD, fontSize=14, leading=18, textColor=colors.HexColor("#" + NAVY))
    h2 = ParagraphStyle("h2", fontName=FONT_BOLD, fontSize=11, leading=14, spaceBefore=8, spaceAfter=4, textColor=colors.HexColor("#" + NAVY))
    small = ParagraphStyle("small", fontName=FONT, fontSize=8, leading=10, textColor=colors.HexColor("#5B6678"))
    story = [Paragraph(escape(_title(data)), h1), Paragraph(escape(_subtitle(data)), small), Spacer(1, 6)]
    story.append(
        _table([("label", "Indicateur"), ("value", "Montant")], [{"label": label, "value": data["summary"].get(key)} for key, label in METRICS])
    )
    story += [Paragraph("Budget prévu et réalisé par rubrique", h2), _table(RUBRIQUE_COLUMNS, data["rubriques"])]
    if data["level"] >= 2:
        story += [Paragraph("Détail par ligne budgétaire", h2), _table(LINE_COLUMNS, data["lines"])]
        story += [Paragraph("Par mois", h2), _table(MONTH_COLUMNS, data["monthly"])]
        story += [
            Paragraph("Liste des opérations (sans pièces ; rémunérations individuelles agrégées)", h2),
            _table(OP_COLUMNS, data["operations"]["rows"]),
        ]
    story += [
        Spacer(1, 8),
        Paragraph(
            "Aucune donnée personnelle détaillée : bourses, indemnités et rémunérations sont présentées de façon agrégée (protocole "
            "PTF-GCL-2026, article 7).",
            small,
        ),
    ]
    doc.build(story)
    return buffer.getvalue()


def fingerprint(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()
