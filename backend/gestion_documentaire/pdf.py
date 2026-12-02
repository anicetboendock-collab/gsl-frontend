"""
Copies diffusées des PDF du module Documents (note GCL-SITE-2026-11-DOC, chapitres 7.2 et 8).

Bibliothèques : pypdf (lecture, fusion de calques, chiffrement des droits d'impression) et reportlab (dessin des
calques : filigranes, QR code produit par `qrcode`), déjà utilisées par les documents officiels de la plateforme.

Le fichier déposé n'est jamais modifié : chaque filigrane et le QR code de vérification sont ajoutés À LA VOLÉE sur
une copie, au moment de la diffusion. L'empreinte SHA-256 enregistrée au dépôt reste celle du fichier déposé (et le
code du QR code en est tiré) ; elle ne change donc jamais.
"""

import datetime
import io
import secrets
from urllib.parse import quote

import qrcode
from django.conf import settings
from django.utils import timezone
from pypdf import PdfReader, PdfWriter
from pypdf.constants import UserAccessPermissions
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from core.errors import ValidationError

FILIGRANE_PROJET = "PROJET, non adopté"
# Texte extrait conservé pour la recherche (au-delà, le début du document suffit à la recherche plein texte).
TEXTE_MAX = 400_000


def _fonts() -> tuple[str, str]:
    from tco.pdf import FONT, FONT_BOLD, _register_fonts

    _register_fonts()
    return FONT, FONT_BOLD


def analyser(data: bytes) -> tuple[int, str]:
    """Nombre de pages et texte extrait (recherche). Lève ValidationError si le PDF est illisible."""
    try:
        reader = PdfReader(io.BytesIO(data))
        pages = len(reader.pages)
    except Exception as exc:  # noqa: BLE001 - PDF corrompu ou chiffré : refus explicite du dépôt
        raise ValidationError("PDF illisible ou protégé par un mot de passe.") from exc
    morceaux: list[str] = []
    total = 0
    for page in reader.pages:
        try:
            texte = page.extract_text() or ""
        except Exception:  # noqa: BLE001,S112 - une page sans texte exploitable n'empêche pas le dépôt
            continue
        morceaux.append(texte)
        total += len(texte)
        if total > TEXTE_MAX:
            break
    return pages, "\n".join(morceaux)[:TEXTE_MAX]


def url_verification(reference: str, numero: str, code: str) -> str:
    base = settings.APP_URL.rstrip("/")
    return f"{base}/verifier/{quote(reference, safe='')}/{quote(numero, safe='')}/{code}"


def horodatage(moment: datetime.datetime | None = None) -> str:
    moment = timezone.localtime(moment or timezone.now())
    return moment.strftime("%d/%m/%Y à %H:%M")


def _calque(largeur: float, hauteur: float, dessiner) -> PdfReader:
    buffer = io.BytesIO()
    c = canvas.Canvas(buffer, pagesize=(largeur, hauteur))
    dessiner(c, largeur, hauteur)
    c.save()
    buffer.seek(0)
    return PdfReader(buffer)


def _diagonale(texte: str, *, taille: float, gris: float, alpha: float, repeter: bool):
    font, font_bold = _fonts()

    def dessiner(c, largeur, hauteur):
        c.saveState()
        c.setFillColor(colors.Color(gris, gris, gris, alpha=alpha))
        c.translate(largeur / 2, hauteur / 2)
        c.rotate(45)
        if repeter:
            c.setFont(font, taille)
            pas_y = taille * 4
            pas_x = c.stringWidth(texte, font, taille) + taille * 3
            etendue = (largeur**2 + hauteur**2) ** 0.5
            y = -etendue / 2
            ligne = 0
            while y < etendue / 2:
                x = -etendue / 2 - (pas_x / 2 if ligne % 2 else 0)
                while x < etendue / 2:
                    c.drawString(x, y, texte)
                    x += pas_x
                y += pas_y
                ligne += 1
        else:
            c.setFont(font_bold, taille)
            c.drawCentredString(0, -taille / 3, texte)
        c.restoreState()

    return dessiner


def _bas_de_page(texte: str):
    font, _ = _fonts()

    def dessiner(c, largeur, hauteur):
        c.saveState()
        c.setFont(font, 7.5)
        largeur_texte = c.stringWidth(texte, font, 7.5)
        c.setFillColor(colors.Color(1, 1, 1, alpha=0.85))
        c.rect((largeur - largeur_texte) / 2 - 4, 4 * mm - 2.5, largeur_texte + 8, 10, fill=1, stroke=0)
        c.setFillColor(colors.Color(0.55, 0.05, 0.05))
        c.drawCentredString(largeur / 2, 4 * mm, texte)
        c.restoreState()

    return dessiner


def _qr(url: str, legende: str):
    font, _ = _fonts()

    def dessiner(c, largeur, hauteur):
        image = io.BytesIO()
        qrcode.make(url, border=1).save(image, format="PNG")
        image.seek(0)
        cote = 16 * mm
        x, y = largeur - cote - 6 * mm, 9 * mm
        c.saveState()
        c.setFillColor(colors.white)
        c.rect(x - 1.5, y - 7, cote + 3, cote + 8.5, fill=1, stroke=0)
        c.drawImage(ImageReader(image), x, y, width=cote, height=cote)
        c.setFont(font, 5)
        c.setFillColor(colors.Color(0.2, 0.2, 0.2))
        c.drawCentredString(x + cote / 2, y - 5, legende)
        c.restoreState()

    return dessiner


def copie_diffusee(
    data: bytes,
    *,
    projet: bool = False,
    qr_url: str | None = None,
    qr_legende: str = "",
    bas_de_page: str | None = None,
    diagonale_nominative: str | None = None,
    sans_impression: bool = False,
) -> bytes:
    """
    Copie filigranée du PDF déposé : « PROJET, non adopté » en diagonale sur chaque page (statut projet), QR code de
    vérification en bas de la première page (statuts projet et adopté), mention nominative en bas de chaque page
    (confidentiel téléchargé) ou répétée en diagonale (strictement confidentiel, lecture à l'écran). `sans_impression` :
    copie chiffrée dont les droits interdisent l'impression, la copie et la modification.
    """
    reader = PdfReader(io.BytesIO(data))
    writer = PdfWriter()
    for index, page in enumerate(reader.pages):
        page.transfer_rotation_to_content()
        largeur, hauteur = float(page.mediabox.width), float(page.mediabox.height)
        calques = []
        if projet:
            calques.append(_diagonale(FILIGRANE_PROJET, taille=min(largeur, hauteur) / 9, gris=0.6, alpha=0.28, repeter=False))
        if diagonale_nominative:
            calques.append(_diagonale(diagonale_nominative, taille=11, gris=0.45, alpha=0.22, repeter=True))
        if bas_de_page:
            calques.append(_bas_de_page(bas_de_page))
        if qr_url and index == 0:
            calques.append(_qr(qr_url, qr_legende))
        for dessiner in calques:
            overlay = _calque(largeur, hauteur, dessiner).pages[0]
            # Décalage de la boîte de page (mediabox qui ne commence pas à l'origine).
            if float(page.mediabox.left) or float(page.mediabox.bottom):
                from pypdf import Transformation

                page.merge_transformed_page(overlay, Transformation().translate(float(page.mediabox.left), float(page.mediabox.bottom)))
            else:
                page.merge_page(overlay)
        writer.add_page(page)
    if sans_impression:
        interdits = UserAccessPermissions.PRINT | UserAccessPermissions.PRINT_TO_REPRESENTATION | UserAccessPermissions.EXTRACT
        interdits |= UserAccessPermissions.MODIFY | UserAccessPermissions.ASSEMBLE_DOC | UserAccessPermissions.EXTRACT_TEXT_AND_GRAPHICS
        permissions = UserAccessPermissions.all() & ~interdits
        writer.encrypt(user_password="", owner_password=secrets.token_urlsafe(24), permissions_flag=permissions, algorithm="AES-256")
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()
