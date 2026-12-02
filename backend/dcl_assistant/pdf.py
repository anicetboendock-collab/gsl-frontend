"""
PDF du plan d'affaires simplifié (2 pages), de la fiche financière et du plan de trésorerie sur 24 mois en annexe.

reportlab et police DejaVu Sans des calculateurs TCO (comme les documents officiels). Couleurs : celles du logo
seulement (bleu #0050B8, jaune #F0C000, rouge #B80000 pour le signal de trésorerie négative). Le PDF est régénéré
à la demande à partir de l'enregistrement figé (réponses et calculs), dont l'empreinte figure en pied de page.
Le nom de l'accompagnateur n'y figure jamais (section 7 : « son nom figure dans le dossier, pas sur le plan »).
"""

from __future__ import annotations

import io
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from dcl_assistant.plan import reference as plan_reference
from tco.pdf import FONT, FONT_BOLD, _register_fonts

BLUE = colors.HexColor("#0050B8")
BLUE_TINT = colors.HexColor("#EEF4FC")
YELLOW = colors.HexColor("#F0C000")
YELLOW_TINT = colors.HexColor("#FFFBE6")
RED = colors.HexColor("#B80000")
RED_TINT = colors.HexColor("#FFF0F0")
INK = colors.HexColor("#1C1C1C")
MUTED = colors.HexColor("#555555")
LINE = colors.HexColor("#D6E5F8")
PAGE_W, PAGE_H = A4
MARGIN = 14 * mm
WIDTH = PAGE_W - 2 * MARGIN


def _styles() -> dict:
    base = ParagraphStyle("base", fontName=FONT, fontSize=8.2, leading=10.6, textColor=INK)
    return {
        "base": base,
        "title": ParagraphStyle("title", parent=base, fontName=FONT_BOLD, fontSize=12.5, leading=15, textColor=BLUE),
        "meta": ParagraphStyle("meta", parent=base, fontSize=8, textColor=MUTED),
        "h": ParagraphStyle("h", parent=base, fontName=FONT_BOLD, fontSize=9.4, leading=12, textColor=BLUE, spaceBefore=4, spaceAfter=1.5),
        "cell": ParagraphStyle("cell", parent=base, fontSize=7.6, leading=9.6),
        "head": ParagraphStyle("head", parent=base, fontName=FONT_BOLD, fontSize=7.4, leading=9.4, textColor=colors.white),
        "note": ParagraphStyle("note", parent=base, fontSize=7, leading=9, textColor=MUTED),
        "banner": ParagraphStyle("banner", parent=base, fontName=FONT_BOLD, fontSize=8.5, textColor=RED),
    }


def _p(text, style, bold_label: str | None = None) -> Paragraph:
    body = escape(str(text if text is not None else ""))
    if bold_label:
        body = f"<b>{escape(bold_label)} :</b> {body}"
    return Paragraph(body, style)


def _table(columns, rows, st, widths=None, negatives=None) -> Table:
    data = [[_p(c, st["head"]) for c in columns]] + [[_p(c, st["cell"]) for c in row] for row in rows]
    table = Table(data, colWidths=widths or [WIDTH / len(columns)] * len(columns), repeatRows=1)
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), BLUE),
        ("LINEBELOW", (0, 1), (-1, -1), 0.3, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
    ]
    for index in negatives or []:
        style += [("BACKGROUND", (0, index + 1), (-1, index + 1), RED_TINT), ("TEXTCOLOR", (0, index + 1), (-1, index + 1), RED)]
    table.setStyle(TableStyle(style))
    return table


def _boxed(flowables, background, border) -> Table:
    t = Table([[flowables]], colWidths=[WIDTH])
    t.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), background),
                ("LINEBEFORE", (0, 0), (0, -1), 2.5, border),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    return t


def build_pdf(document: dict, *, plan_id: str, version: int, content_hash: str, draft: bool) -> bytes:
    _register_fonts()
    st = _styles()
    buffer = io.BytesIO()
    footer = document["footer"]

    def on_page(canvas, doc):
        canvas.saveState()
        canvas.setFillColor(BLUE)
        canvas.rect(0, PAGE_H - 7 * mm, PAGE_W, 7 * mm, fill=1, stroke=0)
        canvas.setFillColor(YELLOW)
        canvas.rect(0, PAGE_H - 8 * mm, PAGE_W, 1 * mm, fill=1, stroke=0)
        canvas.setFillColor(colors.white)
        canvas.setFont(FONT_BOLD, 7.5)
        canvas.drawString(MARGIN, PAGE_H - 4.8 * mm, "Génération Contenu Local · Foi et Prospérité · Assistant plan d’affaires")
        canvas.drawRightString(PAGE_W - MARGIN, PAGE_H - 4.8 * mm, f"Plan {plan_reference(plan_id)} · version {version}")
        canvas.setFont(FONT, 6.3)
        canvas.setFillColor(MUTED)
        text = canvas.beginText(MARGIN, 12 * mm)
        line = ""
        for word in footer.split(" "):
            if canvas.stringWidth(f"{line} {word}", FONT, 6.3) > WIDTH:
                text.textLine(line)
                line = word
            else:
                line = f"{line} {word}".strip()
        text.textLine(line)
        canvas.drawText(text)
        mark = "BROUILLON : plan non finalisé" if draft else f"Empreinte {content_hash[:16]}"
        canvas.drawString(MARGIN, 6 * mm, mark)
        canvas.drawRightString(PAGE_W - MARGIN, 6 * mm, f"Page {doc.page}")
        canvas.restoreState()

    template = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=MARGIN,
        rightMargin=MARGIN,
        topMargin=12 * mm,
        bottomMargin=20 * mm,
        title=f"Plan d’affaires simplifié : {document['header']['project']}",
        author=document["header"]["owner"],
        subject="Plan d’affaires simplifié : Foi et Prospérité",
        creator="Plateforme GCL",
    )
    h = document["header"]
    story: list = []
    if draft:
        story += [_p("BROUILLON : ce plan n’est pas encore finalisé.", st["banner"]), Spacer(1, 2)]
    story += [
        _p(h["title"], st["title"]),
        _p(" · ".join(x for x in (h["project"], h["owner"], h["community"], h["city"], h["date"]) if x), st["meta"]),
        Spacer(1, 3),
    ]
    for section in document["sections"]:
        block = [_p(section["title"], st["h"])]
        if section.get("table"):
            cols = section["table"]["columns"]
            widths = None
            if section["number"] == 8:
                widths = [WIDTH * 0.38, WIDTH * 0.62]
            elif section["number"] == 4:
                widths = [WIDTH * 0.28, WIDTH * 0.15, WIDTH * 0.15, WIDTH * 0.14, WIDTH * 0.28]
            block.append(_table(cols, section["table"]["rows"], st, widths))
        lines = [_p(text, st["base"], label) for label, text in section.get("lines") or []]
        if section.get("highlight_contribution") and lines:
            block += [Spacer(1, 2), _boxed(lines[:1], YELLOW_TINT, YELLOW)] + lines[1:]
        else:
            block += lines
        story.append(KeepTogether(block))
    # Fiche financière
    fiche = document["fiche"]
    story += [PageBreak(), _p(fiche["title"], st["title"]), Spacer(1, 3)]
    story += [
        _p(fiche["s51"]["title"], st["h"]),
        _table(fiche["s51"]["columns"], fiche["s51"]["rows"], st, [WIDTH * 0.3, WIDTH * 0.5, WIDTH * 0.2]),
    ]
    story += [_p(fiche["s52"]["title"], st["h"]), _table(fiche["s52"]["columns"], fiche["s52"]["rows"], st, [WIDTH * 0.28] + [WIDTH * 0.18] * 4)]
    extract = fiche["s53"]["extract"]
    story += [
        _p(fiche["s53"]["title"], st["h"]),
        _table(fiche["s53"]["columns"], [c["cells"] for c in extract], st, negatives=[i for i, c in enumerate(extract) if c["negative"]]),
        Spacer(1, 2),
        _p(fiche["s53"]["note"], st["note"]),
    ]
    # Annexe : 24 mois
    rows = fiche["s53"]["rows"]
    story += [
        PageBreak(),
        _p("Annexe : plan de trésorerie sur 24 mois", st["title"]),
        Spacer(1, 3),
        _table(fiche["s53"]["columns"], [c["cells"] for c in rows], st, negatives=[i for i, c in enumerate(rows) if c["negative"]]),
        Spacer(1, 2),
        _p(fiche["s53"]["note"], st["note"]),
    ]
    template.build(story, onFirstPage=on_page, onLaterPages=on_page)
    return buffer.getvalue()


def filename(document: dict, version: int) -> str:
    import re
    import unicodedata

    name = unicodedata.normalize("NFKD", document["header"]["project"] or "plan")
    name = re.sub(r"[^A-Za-z0-9]+", "_", "".join(c for c in name if not unicodedata.combining(c))).strip("_")[:50] or "plan"
    return f"Plan_affaires_{name}_v{version}.pdf"
