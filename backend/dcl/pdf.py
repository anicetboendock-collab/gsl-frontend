"""
PDF generes par le module (fiche-projet, lettre de recommandation, modeles pre-remplis du kit, recu de don).

Pied de page de tout PDF (07_Kit, §4) : « Génération Contenu Local est une initiative portée par
l'Incubateur Génération Contenu Local. » et +243 82 999 0005.
"""

import io
import textwrap

import qrcode
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

FOOTER = "Génération Contenu Local est une initiative portée par l'Incubateur Génération Contenu Local. Tél. +243 82 999 0005"
PRIMARY = HexColor("#1c2d9c")
HEADING_SPACE_BEFORE = 12  # points au-dessus d'un intertitre « ## »


def _qr_image(url: str) -> ImageReader:
    image = qrcode.make(url)
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    buffer.seek(0)
    return ImageReader(buffer)


def render(title: str, lines: list[str], *, subtitle: str = "", qr_url: str | None = None, qr_label: str = "") -> bytes:
    """Document A4 sobre : titre, lignes (les lignes « ## » sont des intertitres), QR code facultatif, pied de page."""
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    pdf.setTitle(title)
    width, height = A4

    def footer():
        pdf.setFont("Helvetica", 8)
        pdf.setFillColor(HexColor("#555555"))
        pdf.drawString(40, 28, FOOTER)
        pdf.setFillColor(HexColor("#000000"))

    def header():
        pdf.setFillColor(PRIMARY)
        pdf.rect(0, height - 70, width, 70, fill=1, stroke=0)
        pdf.setFillColor(HexColor("#FFFFFF"))
        pdf.setFont("Helvetica-Bold", 15)
        pdf.drawString(40, height - 40, title[:80])
        if subtitle:
            pdf.setFont("Helvetica", 10)
            pdf.drawString(40, height - 58, subtitle[:110])
        pdf.setFillColor(HexColor("#000000"))

    header()
    y = height - 100
    if qr_url:
        pdf.drawImage(_qr_image(qr_url), width - 150, height - 200, 110, 110)
        if qr_label:
            pdf.setFont("Helvetica", 7)
            pdf.drawString(width - 150, height - 208, qr_label[:40])
    first = True
    for raw in lines:
        heading = raw.startswith("## ")
        text = raw[3:] if heading else raw
        if heading and not first:
            # Intertitre detache du texte qui precede (sans quoi il colle a la ligne du dessus).
            y -= HEADING_SPACE_BEFORE
        first = False
        wrapped = textwrap.wrap(text, 70 if qr_url and y > height - 220 else 95) or [""]
        for part in wrapped:
            if y < 60:
                footer()
                pdf.showPage()
                y = height - 50
            pdf.setFont("Helvetica-Bold" if heading else "Helvetica", 12 if heading else 10)
            pdf.drawString(40, y, part)
            y -= 18 if heading else 14
        if heading:
            y -= 4
    footer()
    pdf.showPage()
    pdf.save()
    return buffer.getvalue()


def markdown_lines(md: str) -> list[str]:
    """Markdown simplifie en lignes : titres -> intertitres, puces conservees, emphase retiree."""
    out = []
    for line in (md or "").splitlines():
        stripped = line.strip()
        if stripped.startswith("#"):
            out.append("## " + stripped.lstrip("#").strip())
        else:
            out.append(stripped.replace("**", "").replace("__", ""))
    return out
