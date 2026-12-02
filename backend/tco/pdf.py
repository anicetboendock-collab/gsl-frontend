"""
Rapport PDF d'une version TCO (reportlab) : en-tete de tracabilite (empreinte complete,
signataire, version des parametres, taux de change), blocs du rapport rendus de facon
generique (les memes que ceux du front), hypotheses, QR code de verification, pagination.

Police DejaVu Sans embarquee (`tco/fonts`) : elle couvre les indices, Σ, ≤, −, ⚠...
"""

import io
import math
from functools import lru_cache
from pathlib import Path
from xml.sax.saxutils import escape

import qrcode
from django.core.exceptions import ObjectDoesNotExist
from django.utils import timezone
from reportlab.graphics.shapes import Drawing, Line, PolyLine, Rect, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from tco import engine
from tco.engine.finance import fin_note
from tco.engine.jsnum import fmt, nf, nf1, usd
from tco.exports import INDICATIVE_DETAIL, INDICATIVE_NOTICE, INDICATIVE_NOTICE_FULL, TOOL_VERSION  # noqa: F401  (reexport)
from tco.models import DossierStatus, RateSource, TcoVersion

FONT, FONT_BOLD = "DejaVuSans", "DejaVuSans-Bold"
FONT_DIR = Path(__file__).resolve().parent / "fonts"
PALETTE = {
    "navy": "#1F3864",
    "navy-2": "#2F5597",
    "copper": "#B4652F",
    "copper-2": "#D9965F",
    "copper-3": "#EBC29B",
    "malachite": "#2E7D5B",
    "alert": "#C00000",
    "violet": "#6B4E9C",
    "slate": "#5D6D7E",
    "blue": "#2E74B5",
}
INK, MUTED, LINE_COLOR, CHIP = colors.HexColor("#1B2433"), colors.HexColor("#5B6678"), colors.HexColor("#D5DBE4"), colors.HexColor("#E8EDF5")
TONES = {"ok": PALETTE["malachite"], "ko": PALETTE["alert"], "neutral": PALETTE["navy"]}
PAGE_W, PAGE_H = A4
MARGIN = 18 * mm
WIDTH = PAGE_W - 2 * MARGIN
DISCLAIMER = (
    "Outil méthodologique privé du Programme Génération Contenu Local. Les résultats dépendent entièrement des hypothèses saisies et ne "
    "constituent ni une attestation de conformité ni un avis juridique, fiscal ou financier. Les paramètres de référence (fourchettes "
    "f1 à f10 et r1 à r4, seuil IVP, coefficient de bonification, retenue sur prestataire non-résident) restent à confirmer juridiquement."
)


@lru_cache(maxsize=1)
def _register_fonts() -> None:
    pdfmetrics.registerFont(TTFont(FONT, str(FONT_DIR / "DejaVuSans.ttf")))
    pdfmetrics.registerFont(TTFont(FONT_BOLD, str(FONT_DIR / "DejaVuSans-Bold.ttf")))
    pdfmetrics.registerFontFamily(FONT, normal=FONT, bold=FONT_BOLD, italic=FONT, boldItalic=FONT_BOLD)


def color(token: str | None, default: str = "navy"):
    return colors.HexColor(PALETTE.get(token or default, PALETTE[default]))


def _styles() -> dict:
    base = ParagraphStyle("base", fontName=FONT, fontSize=9, leading=12.5, textColor=INK)
    return {
        "base": base,
        "brand": ParagraphStyle("brand", parent=base, fontSize=8, textColor=MUTED, leading=10),
        "title": ParagraphStyle("title", parent=base, fontName=FONT_BOLD, fontSize=16, leading=20, textColor=color("navy")),
        "subtitle": ParagraphStyle("subtitle", parent=base, fontSize=11, leading=14, textColor=MUTED),
        "h1": ParagraphStyle("h1", parent=base, fontName=FONT_BOLD, fontSize=13, leading=17, spaceBefore=4, spaceAfter=4),
        "h2": ParagraphStyle(
            "h2", parent=base, fontName=FONT_BOLD, fontSize=11, leading=14, spaceBefore=8, spaceAfter=4, textColor=color("navy")
        ),
        "verdict": ParagraphStyle("verdict", parent=base, fontName=FONT_BOLD, fontSize=11.5, leading=15),
        "formula": ParagraphStyle("formula", parent=base, fontSize=9.5, leading=13),
        "note": ParagraphStyle("note", parent=base, fontSize=7.8, leading=10.5, textColor=MUTED),
        "cell": ParagraphStyle("cell", parent=base, fontSize=8, leading=10.5),
        "cell_bold": ParagraphStyle("cell_bold", parent=base, fontName=FONT_BOLD, fontSize=8, leading=10.5),
        "head": ParagraphStyle("head", parent=base, fontName=FONT_BOLD, fontSize=8, leading=10.5, textColor=colors.white),
        "kpi_value": ParagraphStyle("kpi_value", parent=base, fontName=FONT_BOLD, fontSize=11, leading=14),
        "mono": ParagraphStyle("mono", parent=base, fontSize=7.6, leading=10),
        "bullet": ParagraphStyle("bullet", parent=base, leftIndent=11, bulletIndent=1, spaceAfter=1.5),
    }


def _p(text, style, tone: str | None = None) -> Paragraph:
    content = escape(str(text if text is not None else ""))
    if tone in TONES:
        content = f'<font color="{TONES[tone]}">{content}</font>'
    return Paragraph(content, style)


def format_value(value, unit: str | None) -> str:
    if value is None:
        return "-"
    if isinstance(value, str):
        return value
    unit = unit or ""
    if unit == "USD":
        return usd(value)
    if unit == "h":
        return f"{nf1(value)} h"
    text = fmt(value, 2)
    return f"{text} {unit}".strip()


# --- Blocs du rapport --------------------------------------------------------------------------------


def _boxed(flowable, background, border=None) -> Table:
    t = Table([[flowable]], colWidths=[WIDTH])
    style = [
        ("BACKGROUND", (0, 0), (-1, -1), background),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]
    if border is not None:
        style.append(("LINEBEFORE", (0, 0), (0, -1), 3, border))
    t.setStyle(TableStyle(style))
    return t


def render_block(block: dict, st: dict) -> list:
    kind = block.get("type")
    if kind == "heading":
        return [_p(block["text"], st["h2"])]
    if kind == "verdict":
        tone = block.get("tone", "neutral")
        return [
            _boxed(_p(block["text"], st["verdict"], tone), colors.HexColor("#F4F6F9"), colors.HexColor(TONES.get(tone, TONES["neutral"]))),
            Spacer(1, 4),
        ]
    if kind == "paragraph":
        return [_p(block["text"], st["base"], block.get("tone")), Spacer(1, 4)]
    if kind == "formula":
        return [_boxed(_p(block["text"], st["formula"]), CHIP), Spacer(1, 4)]
    if kind == "note":
        return [_p(block["text"], st["note"]), Spacer(1, 3)]
    if kind == "list":
        return [Paragraph(escape(str(item)), st["bullet"], bulletText="•") for item in block.get("items", [])] + [Spacer(1, 4)]
    if kind == "kpis":
        return [_kpis(block.get("items", []), st), Spacer(1, 6)]
    if kind == "table":
        return [_table(block.get("columns", []), block.get("rows", []), st), Spacer(1, 6)]
    if kind == "stacked-bars":
        return _stacked_bars(block, st)
    if kind == "line-chart":
        return _line_chart(block, st)
    if kind == "gauge":
        return _gauge(block, st)
    return []


def _kpis(items: list, st: dict) -> Table:
    rows = []
    for item in items:
        rows.append(
            [_p(item.get("label", ""), st["cell"]), _p(format_value(item.get("value"), item.get("unit")), st["kpi_value"], item.get("tone"))]
        )
    t = Table(rows, colWidths=[WIDTH * 0.68, WIDTH * 0.32])
    t.setStyle(
        TableStyle(
            [
                ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE_COLOR),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    return t


def _table(columns: list, rows: list, st: dict) -> Table:
    count = max(len(columns), max((len(r) for r in rows), default=0), 1)
    first = WIDTH * (0.4 if count > 2 else 0.6)
    rest = (WIDTH - first) / max(1, count - 1)
    widths = [first] + [rest] * (count - 1) if count > 1 else [WIDTH]
    data = [[_p(c, st["head"]) for c in columns]] if columns else []
    for row in rows:
        data.append([_p(format_value(c, None) if not isinstance(c, str) else c, st["cell"]) for c in row])
    t = Table(data, colWidths=widths, repeatRows=1 if columns else 0)
    style = [
        ("GRID", (0, 0), (-1, -1), 0.3, LINE_COLOR),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 2.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
    ]
    if columns:
        style.append(("BACKGROUND", (0, 0), (-1, 0), color("navy")))
    t.setStyle(TableStyle(style))
    return t


def _legend(entries: list[tuple[str, object]], width: float) -> Drawing:
    """Legende sur plusieurs lignes : carre de couleur + libelle, retour a la ligne selon la largeur."""
    size, gap, row_h = 7, 10, 11
    x, y, placed = 0.0, 0.0, []
    for label, col in entries:
        w = size + 4 + pdfmetrics.stringWidth(label, FONT, 7)
        if x > 0 and x + w > width:
            x, y = 0.0, y + row_h
        placed.append((x, y, label, col))
        x += w + gap
    height = y + row_h + 2
    d = Drawing(width, height)
    for x, y, label, col in placed:
        top = height - y - size - 1
        d.add(Rect(x, top, size, size, fillColor=col, strokeColor=None))
        d.add(String(x + size + 4, top + 1, label, fontName=FONT, fontSize=7, fillColor=INK))
    return d


def _stacked_bars(block: dict, st: dict) -> list:
    cats = block.get("categories", [])
    series = block.get("series", [])
    if not series:
        return []
    label_w, value_w, bar_h, gap = 110, 70, 16, 10
    bar_w = WIDTH - label_w - value_w
    totals = [sum(max(0.0, float(s.get("values", {}).get(c["key"]) or 0)) for c in cats) for s in series]
    mx = max(totals) or 1.0
    height = len(series) * (bar_h + gap) + 4
    d = Drawing(WIDTH, height)
    for i, s in enumerate(series):
        y = height - (i + 1) * (bar_h + gap)
        d.add(String(0, y + bar_h / 2 - 3, _clip(s.get("label", ""), label_w - 6, 8, bold=True), fontName=FONT_BOLD, fontSize=8, fillColor=INK))
        if s.get("sublabel"):
            d.add(String(0, y - 4, _clip(s["sublabel"], label_w - 6, 6.5), fontName=FONT, fontSize=6.5, fillColor=MUTED))
        x = float(label_w)
        for c in cats:
            v = max(0.0, float(s.get("values", {}).get(c["key"]) or 0))
            w = bar_w * v / mx
            if w > 0:
                d.add(Rect(x, y, w, bar_h, fillColor=color(c.get("color")), strokeColor=None))
                x += w
        total = s.get("total") if s.get("total") is not None else totals[i]
        d.add(String(label_w + bar_w + 6, y + bar_h / 2 - 3, usd(total), fontName=FONT_BOLD, fontSize=7.5, fillColor=INK))
    out = []
    if block.get("title"):
        out.append(_p(block["title"], st["cell_bold"]))
    out += [d, _legend([(c["label"], color(c.get("color"))) for c in cats], WIDTH), Spacer(1, 6)]
    return [KeepTogether(out)]


def _clip(text: str, width: float, size: float, bold: bool = False) -> str:
    font = FONT_BOLD if bold else FONT
    text = str(text)
    if pdfmetrics.stringWidth(text, font, size) <= width:
        return text
    while text and pdfmetrics.stringWidth(text + "…", font, size) > width:
        text = text[:-1]
    return text + "…"


def _nice_step(span: float, count: int = 4) -> float:
    """Pas de graduation « rond » (1, 2, 2,5 ou 5 x 10^n) couvrant `span` en `count` intervalles environ."""
    if span <= 0 or not math.isfinite(span):
        return 1.0
    raw = span / count
    power = 10 ** math.floor(math.log10(raw))
    for factor in (1, 2, 2.5, 5, 10):
        if raw <= factor * power:
            return factor * power
    return 10 * power  # pragma: no cover


def _short(value: float) -> str:
    a = abs(value)
    if a >= 1e6:
        return fmt(value / 1e6, 2) + " M"
    if a >= 1e4:
        return nf(value / 1000) + " k"
    return fmt(value, 2 if a < 10 else 0)


def _line_chart(block: dict, st: dict) -> list:
    lines = [ln for ln in block.get("lines", []) if ln.get("points")]
    pts = [(float(x), float(y)) for ln in lines for x, y in ln["points"] if x is not None and y is not None]
    if not pts:
        return []
    left, right, top, bottom, height = 46, 10, 8, 28, 190
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    x0, x1 = min(xs), max(xs)
    lo, hi = min(ys), max(ys)
    if lo >= 0 and lo < 0.35 * hi:
        lo = 0.0
    if x1 == x0:
        x1 = x0 + 1
    step = _nice_step((hi - lo) or abs(hi) or 1)
    lo, hi = math.floor(lo / step) * step, math.ceil(hi / step) * step
    if hi <= lo:
        hi = lo + step
    y_ticks = [lo + step * k for k in range(int(round((hi - lo) / step)) + 1)]
    integral_x = all(float(x).is_integer() for x in xs) and x1 - x0 <= 15
    x_ticks = [x0 + k for k in range(int(x1 - x0) + 1)] if integral_x else [x0 + (x1 - x0) * k / 5 for k in range(6)]
    pw, ph = WIDTH - left - right, height - top - bottom

    def X(x):
        return left + pw * (x - x0) / (x1 - x0)

    def Y(y):
        return bottom + ph * (y - lo) / (hi - lo)

    d = Drawing(WIDTH, height)
    for band in block.get("bands", []):
        a, b = max(x0, float(band["from"])), min(x1, float(band["to"]))
        if b > a:
            d.add(Rect(X(a), bottom, X(b) - X(a), ph, fillColor=colors.HexColor("#E3F1EA"), strokeColor=None))
            d.add(
                String(
                    X(b) - 4, bottom + ph - 9, band.get("label", ""), fontName=FONT, fontSize=6.5, fillColor=color("malachite"), textAnchor="end"
                )
            )
    for v in y_ticks:
        d.add(Line(left, Y(v), left + pw, Y(v), strokeColor=LINE_COLOR, strokeWidth=0.4))
        d.add(String(left - 4, Y(v) - 2.5, _short(v), fontName=FONT, fontSize=6.5, fillColor=MUTED, textAnchor="end"))
    for v in x_ticks:
        d.add(String(X(v), bottom - 10, _short(v), fontName=FONT, fontSize=6.5, fillColor=MUTED, textAnchor="middle"))
    if block.get("xLabel"):
        d.add(String(left + pw / 2, 2, block["xLabel"], fontName=FONT, fontSize=6.5, fillColor=MUTED, textAnchor="middle"))
    for ln in lines:
        coords = []
        for x, y in ln["points"]:
            if x is None or y is None:
                continue
            coords += [X(float(x)), Y(max(lo, min(hi, float(y))))]
        dash = [4, 3] if ln.get("style") == "dashed" else None
        d.add(PolyLine(coords, strokeColor=color(ln.get("color")), strokeWidth=1.6, strokeDashArray=dash))
    for marker in block.get("markers", []):
        if marker.get("x") is None:
            continue
        mx = float(marker["x"])
        if x0 <= mx <= x1:
            d.add(Line(X(mx), bottom, X(mx), bottom + ph, strokeColor=color("navy"), strokeWidth=0.8))
            d.add(String(X(mx) + 3, bottom + 4, marker.get("label", ""), fontName=FONT_BOLD, fontSize=6.5, fillColor=color("navy")))
    out = [d]
    if block.get("yLabel"):
        out.insert(0, _p(block["yLabel"], st["note"]))
    out += [_legend([(ln["label"], color(ln.get("color"))) for ln in lines], WIDTH), Spacer(1, 6)]
    return [KeepTogether(out)]


def _gauge(block: dict, st: dict) -> list:
    value = float(block.get("value") or 0)
    threshold = float(block.get("threshold") or 0)
    scale = float(block.get("max") or 0) or max(value, threshold, 0.01) * 1.12
    height = 22
    d = Drawing(WIDTH, height)
    d.add(Rect(0, 6, WIDTH, 10, fillColor=CHIP, strokeColor=None))
    x = 0.0
    for seg in block.get("segments", []):
        w = WIDTH * max(0.0, float(seg.get("value") or 0)) / scale
        if w > 0:
            d.add(Rect(x, 6, w, 10, fillColor=color(seg.get("color")), strokeColor=None))
            x += w
    tx = WIDTH * threshold / scale
    d.add(Line(tx, 2, tx, 20, strokeColor=INK, strokeWidth=1.2))
    d.add(String(min(tx + 3, WIDTH - 50), 17, f"seuil {fmt(threshold, 2, 2)}", fontName=FONT, fontSize=6.5, fillColor=INK))
    parts = [_p(block.get("label", ""), st["cell_bold"]), d]
    segs = block.get("segments", [])
    if len(segs) > 1:
        parts.append(_legend([(f"{s['label']} : {fmt(float(s.get('value') or 0), 2, 2)}", color(s.get("color"))) for s in segs], WIDTH))
    parts.append(Spacer(1, 6))
    return [KeepTogether(parts)]


# --- Document ------------------------------------------------------------------------------------------


def render_report(blocks: list, st: dict) -> list:
    """Blocs du rapport ; un titre (et son paragraphe d'introduction) reste sur la page du bloc qui le suit."""
    out: list = []
    for i, block in enumerate(blocks):
        flowables = render_block(block, st)
        intro = block.get("type") == "paragraph" and i > 0 and blocks[i - 1].get("type") == "heading"
        if block.get("type") == "heading" or intro:
            for f in flowables:
                f.keepWithNext = True
        out += flowables
    return out


def _shown(value) -> str:
    if isinstance(value, str):
        return value or "-"
    return fmt(float(value), 6)


def hypotheses_tables(schema: dict, hyp: dict, st: dict) -> list:
    """Une table par section : (parametre, valeur, unite) ou, pour une matrice, une colonne par offre ou par etape."""
    out: list = []
    for section in schema["sections"]:
        path = section["path"]
        title = _p(section["title"], st["cell_bold"])
        title.keepWithNext = True
        out.append(title)
        if section["kind"] == "fields":
            rows = [[f["label"], _shown(hyp[path][f["key"]]), f.get("unit", "")] for f in section["fields"]]
            out += [_table(["Paramètre", "Valeur", "Unité"], rows, st), Spacer(1, 6)]
            continue
        columns = section["columns"]
        rows = []
        for group in section["groups"]:
            for f in group["fields"]:
                rows.append([f["label"], *[_shown(hyp[path][i][f["key"]]) for i in range(len(columns))], f.get("unit", "")])
        out += [_table(["Paramètre", *columns, "Unité"], rows, st), Spacer(1, 6)]
    return out


def _signature(version: TcoVersion):
    try:
        return version.signature
    except ObjectDoesNotExist:
        return None


def _qr(url: str) -> Image:
    buffer = io.BytesIO()
    qrcode.make(url, border=1).save(buffer, format="PNG")
    buffer.seek(0)
    return Image(buffer, width=28 * mm, height=28 * mm)


def build_pdf(version: TcoVersion, params: dict, *, verification_url: str, owner_name: str, total_versions: int) -> bytes:
    _register_fonts()
    st = _styles()
    dossier = version.dossier
    signature = _signature(version)
    buffer = io.BytesIO()
    footer = f"{engine.TOOL_LABELS[dossier.tool]} · {dossier.title[:60]} · version {version.number} · empreinte {version.fingerprint[:16]}…"

    def on_page(canvas, doc):
        canvas.saveState()
        canvas.setFillColor(color("navy"))
        canvas.rect(0, PAGE_H - 9 * mm, PAGE_W, 9 * mm, fill=1, stroke=0)
        canvas.setFillColor(colors.white)
        canvas.setFont(FONT_BOLD, 8)
        canvas.drawString(MARGIN, PAGE_H - 6 * mm, "Génération Contenu Local · Calculateurs TCO")
        canvas.drawRightString(PAGE_W - MARGIN, PAGE_H - 6 * mm, INDICATIVE_NOTICE)
        canvas.setFont(FONT, 7)
        canvas.setFillColor(MUTED)
        canvas.drawString(MARGIN, 10 * mm, footer)
        canvas.drawRightString(PAGE_W - MARGIN, 10 * mm, f"Page {doc.page}")
        canvas.restoreState()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=MARGIN,
        rightMargin=MARGIN,
        topMargin=16 * mm,
        bottomMargin=18 * mm,
        title=f"{engine.TOOL_LABELS[dossier.tool]} : {dossier.title}",
        author=version.author_name,
        subject=f"{engine.TAB_LABELS[dossier.tab]}, version {version.number}",
        creator="Plateforme GCL",
    )
    story: list = [
        _p(engine.TOOL_LABELS[dossier.tool], st["title"]),
        _p(engine.TAB_LABELS[dossier.tab], st["subtitle"]),
        Spacer(1, 4),
        _boxed(_p(f"{INDICATIVE_NOTICE_FULL} {INDICATIVE_DETAIL}", st["cell_bold"]), colors.HexColor("#FFF4E5"), color("copper")),
        Spacer(1, 4),
        _p(dossier.title, st["h1"]),
    ]
    rate = "Aucun (saisie et paiement en USD)"
    if version.exchange_rate_value is not None:
        src = RateSource(version.exchange_rate_source).label if version.exchange_rate_source else "BCC"
        day = version.exchange_rate_date.strftime("%d/%m/%Y") if version.exchange_rate_date else ""
        rate = f"{fmt(float(version.exchange_rate_value), 4)} CDF pour 1 USD, {src}, taux du {day}"
    if signature:
        signed = (
            f"Signée par {signature.signer_name}"
            + (f" ({signature.signer_organisation})" if signature.signer_organisation else "")
            + f" le {timezone.localtime(signature.signed_at).strftime('%d/%m/%Y à %H:%M')}"
        )
    else:
        signed = "Version non signée"
    meta = [
        ("Porteur du dossier", owner_name),
        ("Saisi par", version.author_name + (f", {version.author_organisation}" if version.author_organisation else "")),
        ("Statut du dossier", DossierStatus(dossier.status).label),
        ("Version", f"{version.number} sur {total_versions}"),
        ("Établie le", timezone.localtime(version.created_at).strftime("%d/%m/%Y à %H:%M")),
        ("Signature", signed),
        ("Empreinte SHA-256", version.fingerprint),
        ("Paramètres de référence", f"version {version.params_version}"),
        ("Version de l'outil", f"{TOOL_VERSION} (note méthodologique)"),
        ("Devise de saisie", "Franc congolais (montants convertis en USD pour le calcul)" if version.currency == "CDF" else "Dollar américain"),
        ("Taux de change", rate),
        ("Paramètres financiers", fin_note(engine.normalize_finances(version.finances))),
    ]
    if version.note:
        meta.append(("Note de version", version.note))
    rows = [[_p(k, st["cell_bold"]), _p(v, st["mono"] if k == "Empreinte SHA-256" else st["cell"])] for k, v in meta]
    t = Table(rows, colWidths=[38 * mm, WIDTH - 38 * mm])
    t.setStyle(
        TableStyle(
            [
                ("LINEBELOW", (0, 0), (-1, -1), 0.3, LINE_COLOR),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
            ]
        )
    )
    story += [t, Spacer(1, 8)]
    if not signature:
        story.append(
            _boxed(
                _p("Version non signée : document de travail, sans valeur de soumission au Jury Spécial.", st["cell_bold"], "ko"),
                colors.HexColor("#FBEAEA"),
            )
        )
        story.append(Spacer(1, 6))
    story.append(_p("Résultats", st["h1"]))
    story += render_report(version.results.get("report", []), st)
    story.append(_p("Hypothèses saisies" + (" (montants en CDF)" if version.currency == "CDF" else ""), st["h1"]))
    schema = engine.form_schema(dossier.tool, dossier.tab, params)
    story += hypotheses_tables(schema, engine.normalize(dossier.tool, dossier.tab, version.hypotheses, params), st)

    verify = Table(
        [
            [
                _qr(verification_url),
                [
                    _p("Vérification de l'authenticité", st["cell_bold"]),
                    _p(
                        "Scannez le QR code ou ouvrez l'adresse ci-dessous : la plateforme confirme la version, son empreinte, son "
                        "signataire et le "
                        "statut du dossier.",
                        st["cell"],
                    ),
                    _p(verification_url, st["mono"]),
                ],
            ]
        ],
        colWidths=[32 * mm, WIDTH - 32 * mm],
    )
    verify.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("BOX", (0, 0), (-1, -1), 0.4, LINE_COLOR)]))
    story += [KeepTogether([verify]), Spacer(1, 8), _p(DISCLAIMER, st["note"])]
    doc.build(story, onFirstPage=on_page, onLaterPages=on_page)
    return buffer.getvalue()
