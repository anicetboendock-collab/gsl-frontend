"""
Fabrication d'un exemplaire numerote a partir du modele enregistre (specification GCL-CLS-2026-01-DEV, section 5.2).

Le fichier n'est PAS reecrit par openpyxl : un classeur ecrit par une bibliotheque perd les valeurs calculees des
formules (encadre « Attention au recalcul apres generation »). L'exemplaire est obtenu en modifiant directement les
parties XML du modele, toutes les autres parties etant recopiees octet pour octet (valeurs en cache, styles, listes
de validation, mise en page) :

- feuille « _identite » (tres masquee) : cles en colonne A, valeurs en colonne B (chaines en ligne) ;
- feuille « Controle » : identifiant, outil, version, type, date, titulaire (nom en clair), empreintes, adresse ;
- images de la feuille « Controle » : QR code de l'adresse de verification et code-barres Code 128 de l'identifiant ;
- protection de chaque feuille et de la structure du classeur par un mot de passe aleatoire propre a l'exemplaire
  (hachage SHA-512, 100 000 tours, comme Excel) ; seuls la selection des cellules et le redimensionnement des lignes et
  des colonnes restent permis ;
- `xl/workbook.xml` : protection de la structure et etat tres masque de « _identite » (`retablir_reglages_workbook`,
  a appliquer aussi apres tout recalcul par LibreOffice, qui retire ces deux reglages).

Les feuilles « Controle » et « _identite » sont exclues des empreintes : l'empreinte de structure de l'exemplaire est
celle du modele et l'empreinte des donnees a la delivrance celle des saisies du modele (verifie apres fabrication).
"""

from __future__ import annotations

import base64
import hashlib
import io
import os
import posixpath
import re
import struct
import unicodedata
import zipfile
from dataclasses import dataclass
from pathlib import Path
from xml.etree import ElementTree
from xml.sax.saxutils import escape

from classeurs.gcl_emp import ALGORITHME, FEUILLE_CONTROLE, FEUILLE_IDENTITE

NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS_PKG = "http://schemas.openxmlformats.org/package/2006/relationships"
NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main"
NS_XDR = "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing"
TOURS = 100_000
FONT = Path(__file__).resolve().parent.parent / "tco" / "fonts" / "DejaVuSans.ttf"

# Cles de la feuille « _identite » (section 4), dans l'ordre.
CLES_IDENTITE = (
    "id_exemplaire",
    "outil",
    "version_outil",
    "type",
    "delivre_le",
    "titulaire",
    "empreinte_structure",
    "empreinte_donnees",
    "algorithme",
    "url_verification",
)
# Libelles de la colonne A de la feuille « Controle » (maquette du classeur pilote) -> cle.
_LIBELLES_CONTROLE = (
    ("identifiant", "id_exemplaire"),
    ("outil", "outil"),
    ("version", "version_outil"),
    ("type", "type"),
    ("delivre", "delivre_le"),
    ("titulaire", "titulaire"),
    ("empreinte de structure", "empreinte_structure"),
    ("empreinte des donnees", "empreinte_donnees"),
    ("verification", "url_verification"),
)


class MaquetteNonConforme(ValueError):
    """Le modele ne suit pas la maquette du classeur pilote (feuilles « Controle » et « _identite »)."""


@dataclass(frozen=True)
class Identite:
    id_exemplaire: str
    outil: str
    version_outil: str
    type: str
    delivre_le: str
    titulaire: str
    empreinte_structure: str
    empreinte_donnees: str
    url_verification: str
    algorithme: str = f"{ALGORITHME} (SHA-256)"


@dataclass(frozen=True)
class AffichageControle:
    """Textes affiches en clair dans la feuille « Controle » (le titulaire y figure par son nom)."""

    outil: str
    version: str
    type: str
    delivre_le: str
    titulaire: str


# --- Lecture de l'archive ---------------------------------------------------------------------------------------------


def _sans_accents(texte: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", texte) if unicodedata.category(c) != "Mn").lower()


def _lire(data: bytes) -> tuple[list[zipfile.ZipInfo], dict[str, bytes]]:
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        infos = archive.infolist()
        return infos, {i.filename: archive.read(i.filename) for i in infos}


def _ecrire(infos: list[zipfile.ZipInfo], parties: dict[str, bytes]) -> bytes:
    sortie = io.BytesIO()
    with zipfile.ZipFile(sortie, "w", zipfile.ZIP_DEFLATED) as archive:
        for info in infos:
            nouvelle = zipfile.ZipInfo(info.filename, date_time=info.date_time)
            nouvelle.compress_type = zipfile.ZIP_DEFLATED
            nouvelle.external_attr = info.external_attr
            archive.writestr(nouvelle, parties[info.filename])
    return sortie.getvalue()


def _cible(base: str, cible: str) -> str:
    if cible.startswith("/"):
        return cible.lstrip("/")
    return posixpath.normpath(posixpath.join(posixpath.dirname(base), cible))


def _rels(parties: dict[str, bytes], partie: str) -> dict[str, str]:
    chemin = posixpath.join(posixpath.dirname(partie), "_rels", posixpath.basename(partie) + ".rels")
    if chemin not in parties:
        return {}
    racine = ElementTree.fromstring(parties[chemin])  # noqa: S314 - modele depose par l administration ou fichier produit par la plateforme ; expat borne les expansions
    return {r.get("Id"): _cible(partie, r.get("Target")) for r in racine.findall(f"{{{NS_PKG}}}Relationship")}


def feuilles(parties: dict[str, bytes]) -> dict[str, str]:
    """{nom de feuille: partie XML}, dans l'ordre du classeur."""
    racine = ElementTree.fromstring(parties["xl/workbook.xml"])  # noqa: S314 - modele depose par l administration ou fichier produit par la plateforme ; expat borne les expansions
    rels = _rels(parties, "xl/workbook.xml")
    out = {}
    for sheet in racine.iter(f"{{{NS_MAIN}}}sheet"):
        out[sheet.get("name")] = rels.get(sheet.get(f"{{{NS_REL}}}id"), "")
    return out


def _chaines_partagees(parties: dict[str, bytes]) -> list[str]:
    if "xl/sharedStrings.xml" not in parties:
        return []
    racine = ElementTree.fromstring(parties["xl/sharedStrings.xml"])  # noqa: S314 - modele depose par l administration ou fichier produit par la plateforme ; expat borne les expansions
    return ["".join(t.text or "" for t in si.iter(f"{{{NS_MAIN}}}t")) for si in racine.findall(f"{{{NS_MAIN}}}si")]


def _textes_colonne_a(xml: bytes, chaines: list[str]) -> dict[int, str]:
    racine = ElementTree.fromstring(xml)  # noqa: S314 - modele depose par l administration ou fichier produit par la plateforme ; expat borne les expansions
    out = {}
    for c in racine.iter(f"{{{NS_MAIN}}}c"):
        m = re.fullmatch(r"A(\d+)", c.get("r") or "")
        if not m:
            continue
        texte = None
        if c.get("t") == "s":
            v = c.find(f"{{{NS_MAIN}}}v")
            texte = chaines[int(v.text)] if v is not None and v.text and v.text.isdigit() and int(v.text) < len(chaines) else None
        elif c.get("t") == "inlineStr":
            texte = "".join(t.text or "" for t in c.iter(f"{{{NS_MAIN}}}t"))
        if texte:
            out[int(m.group(1))] = texte
    return out


def lire_maquette(data: bytes) -> dict[str, str]:
    """
    Verifie la maquette d'un modele (enregistrement, section 4) et renvoie {cle: cellule de la feuille « Controle »}.
    Exige : « Controle » en deuxieme position, « _identite » presente et tres masquee, les cles de la section 4 en
    colonne A de « _identite », un libelle par cle en colonne A de « Controle », deux images (QR code, code-barres).
    """
    try:
        _, parties = _lire(data)
        noms = feuilles(parties)
    except (zipfile.BadZipFile, KeyError, ElementTree.ParseError) as exc:
        raise MaquetteNonConforme("Fichier illisible : ce n'est pas un classeur .xlsx valide.") from exc
    ordre = list(noms)
    if len(ordre) < 2 or ordre[1] != FEUILLE_CONTROLE:
        raise MaquetteNonConforme("La feuille « Contrôle » doit être la deuxième feuille du classeur.")
    if FEUILLE_IDENTITE not in noms:
        raise MaquetteNonConforme("La feuille « _identite » est absente.")
    workbook = parties["xl/workbook.xml"].decode("utf-8")
    if not re.search(r'<sheet\b[^>]*name="_identite"[^>]*state="veryHidden"', workbook):
        raise MaquetteNonConforme("La feuille « _identite » doit être très masquée (veryHidden).")
    chaines = _chaines_partagees(parties)
    cles = {_sans_accents(t).strip() for t in _textes_colonne_a(parties[noms[FEUILLE_IDENTITE]], chaines).values()}
    manquantes = [c for c in CLES_IDENTITE if c not in cles]
    if manquantes:
        raise MaquetteNonConforme(f"Clés absentes de la feuille « _identite » : {', '.join(manquantes)}.")
    maquette: dict[str, str] = {}
    for ligne, libelle in sorted(_textes_colonne_a(parties[noms[FEUILLE_CONTROLE]], chaines).items()):
        normalise = _sans_accents(libelle)
        for motif, cle in _LIBELLES_CONTROLE:
            if cle not in maquette and normalise.startswith(motif):
                maquette[cle] = f"B{ligne}"
                break
    manquantes = [cle for _, cle in _LIBELLES_CONTROLE if cle not in maquette]
    if manquantes:
        raise MaquetteNonConforme(f"Libellés absents de la feuille « Contrôle » : {', '.join(manquantes)}.")
    xml = parties[noms[FEUILLE_CONTROLE]].decode("utf-8")
    for cellule in maquette.values():
        if not re.search(rf'<c r="{cellule}"[\s>/]', xml):
            raise MaquetteNonConforme(f"Cellule {cellule} absente de la feuille « Contrôle ».")
    if len(_images_controle(parties, noms)) < 2:
        raise MaquetteNonConforme("La feuille « Contrôle » doit porter deux images (QR code et code-barres).")
    return maquette


# --- QR code et code-barres --------------------------------------------------------------------------------------------


def qr_png(url: str, cote: int = 600) -> bytes:
    import qrcode
    from qrcode.constants import ERROR_CORRECT_M

    qr = qrcode.QRCode(error_correction=ERROR_CORRECT_M, border=2, box_size=10)
    qr.add_data(url)
    qr.make(fit=True)
    image = qr.make_image(fill_color="black", back_color="white").get_image().convert("RGB")
    image = image.resize((cote, cote), resample=0)
    sortie = io.BytesIO()
    image.save(sortie, format="PNG")
    return sortie.getvalue()


def code128_png(valeur: str, largeur: int = 1040, hauteur: int = 250) -> bytes:
    """Code-barres Code 128 (jeu B, calcule par reportlab) dessine en PNG, avec le texte en clair dessous."""
    from PIL import Image, ImageDraw, ImageFont
    from reportlab.graphics.barcode.code128 import Code128

    code = Code128(valeur)
    code.validate()
    code.encode()
    code.decompose()
    modules = [(ch.isupper(), ord(ch.lower()) - ord("a") + 1) for ch in code.decomposed]
    total = sum(w for _, w in modules) + 20  # zones de silence de 10 modules
    module = max(1, largeur // total)
    image = Image.new("RGB", (total * module, hauteur), "white")
    dessin = ImageDraw.Draw(image)
    x = 10 * module
    barres = int(hauteur * 0.72)
    for barre, w in modules:
        if barre:
            dessin.rectangle([x, 8, x + w * module - 1, barres], fill="black")
        x += w * module
    try:
        police = ImageFont.truetype(str(FONT), size=max(12, hauteur // 8))
    except OSError:
        police = ImageFont.load_default()
    boite = dessin.textbbox((0, 0), valeur, font=police)
    dessin.text(((image.width - (boite[2] - boite[0])) / 2, barres + 6), valeur, fill="black", font=police)
    sortie = io.BytesIO()
    image.save(sortie, format="PNG")
    return sortie.getvalue()


def _images_controle(parties: dict[str, bytes], noms: dict[str, str]) -> list[tuple[str, float]]:
    """[(partie image, rapport largeur/hauteur)] des images de la feuille « Controle », dans l'ordre du dessin."""
    partie = noms.get(FEUILLE_CONTROLE)
    if not partie:
        return []
    images = []
    for dessin in _rels(parties, partie).values():
        if "/drawings/" not in dessin or dessin not in parties:
            continue
        rels = _rels(parties, dessin)
        racine = ElementTree.fromstring(parties[dessin])  # noqa: S314 - modele depose par l administration ou fichier produit par la plateforme ; expat borne les expansions
        for pic in racine.iter(f"{{{NS_XDR}}}pic"):
            blip = pic.find(f".//{{{NS_A}}}blip")
            ext = pic.find(f".//{{{NS_A}}}ext")
            cible = rels.get(blip.get(f"{{{NS_REL}}}embed")) if blip is not None else None
            if cible and cible in parties:
                ratio = int(ext.get("cx")) / max(1, int(ext.get("cy"))) if ext is not None else 1.0
                images.append((cible, ratio))
    return images


# --- Protection --------------------------------------------------------------------------------------------------------


def hacher_mot_de_passe(mot_de_passe: str, sel: bytes | None = None, tours: int = TOURS) -> tuple[str, str]:
    """Hachage de protection Excel (ECMA-376, SHA-512 iteratif) : (hashValue, saltValue) en base64."""
    sel = sel or os.urandom(16)
    h = hashlib.sha512(sel + mot_de_passe.encode("utf-16-le")).digest()
    for i in range(tours):
        h = hashlib.sha512(h + struct.pack("<I", i)).digest()
    return base64.b64encode(h).decode(), base64.b64encode(sel).decode()


def _protection_feuille(hachage: str, sel: str) -> str:
    # Valeur 1 = action interdite ; formatColumns/formatRows a 0 : redimensionnement permis ; selection permise.
    return (
        f'<sheetProtection algorithmName="SHA-512" hashValue="{hachage}" saltValue="{sel}" spinCount="{TOURS}" '
        'sheet="1" objects="1" scenarios="1" formatColumns="0" formatRows="0" selectLockedCells="0" selectUnlockedCells="0"/>'
    )


def _proteger_feuille(xml: str, element: str) -> str:
    if re.search(r"<sheetProtection\b[^>]*/>", xml):
        return re.sub(r"<sheetProtection\b[^>]*/>", lambda _m: element, xml, count=1)
    m = re.search(r"</sheetData>(\s*<sheetCalcPr\b[^>]*/>)?", xml) or re.search(r"<sheetData\s*/>", xml)
    if not m:
        raise MaquetteNonConforme("Feuille sans données : protection impossible.")
    return xml[: m.end()] + element + xml[m.end() :]


def retablir_reglages_workbook(xml: str, hachage: str | None = None, sel: str | None = None) -> str:
    """
    Retablit dans `xl/workbook.xml` la protection de la structure et l'etat tres masque de « _identite »
    (encadre « Attention au recalcul apres generation » : LibreOffice retire les deux). Sans hachage, la protection
    existante est conservee si elle verrouille deja la structure, sinon une protection sans mot de passe est posee.
    """

    def _tres_masquee(m: re.Match) -> str:
        balise = re.sub(r'\s+state="[^"]*"', "", m.group(1))
        return f'{balise} state="veryHidden"{m.group(2)}'

    xml = re.sub(r'(<sheet\b[^>]*?name="_identite"[^>]*?)(\s*/?>)', _tres_masquee, xml, count=1)
    if hachage and sel:
        element = (
            f'<workbookProtection workbookAlgorithmName="SHA-512" workbookHashValue="{hachage}" workbookSaltValue="{sel}" '
            f'workbookSpinCount="{TOURS}" lockStructure="1"/>'
        )
    else:
        existante = re.search(r"<workbookProtection\b[^>]*/>", xml)
        element = existante.group(0) if existante and 'lockStructure="1"' in existante.group(0) else '<workbookProtection lockStructure="1"/>'
    if re.search(r"<workbookProtection\b[^>]*/>", xml):
        return re.sub(r"<workbookProtection\b[^>]*/>", lambda _m: element, xml, count=1)
    m = re.search(r"<workbookPr\b[^>]*/>", xml) or re.search(r"<fileSharing\b[^>]*/>", xml) or re.search(r"<fileVersion\b[^>]*/>", xml)
    if m:
        return xml[: m.end()] + element + xml[m.end() :]
    return re.sub(r"(<bookViews\b)", lambda mm: element + mm.group(1), xml, count=1)


# --- Cellules ----------------------------------------------------------------------------------------------------------


def _cellule_texte(coord: str, style: str | None, texte: str) -> str:
    s = f' s="{style}"' if style else ""
    return f'<c r="{coord}"{s} t="inlineStr"><is><t xml:space="preserve">{escape(texte)}</t></is></c>'


def _remplacer_cellule(xml: str, coord: str, texte: str) -> str:
    motif = re.compile(rf'<c r="{coord}"(?P<attrs>[^>]*?)(?:/>|>.*?</c>)', re.DOTALL)
    m = motif.search(xml)
    if not m:
        raise MaquetteNonConforme(f"Cellule {coord} absente.")
    style = re.search(r'\bs="(\d+)"', m.group("attrs"))
    return xml[: m.start()] + _cellule_texte(coord, style.group(1) if style else None, texte) + xml[m.end() :]


def _reecrire_identite(xml: str, identite: Identite) -> str:
    lignes = []
    for i, cle in enumerate(CLES_IDENTITE, start=1):
        valeur = getattr(identite, cle)
        lignes.append(f'<row r="{i}">{_cellule_texte(f"A{i}", None, cle)}{_cellule_texte(f"B{i}", None, valeur)}</row>')
    donnees = "<sheetData>" + "".join(lignes) + "</sheetData>"
    xml = re.sub(r"<sheetData\s*/>|<sheetData>.*?</sheetData>", lambda _m: donnees, xml, count=1, flags=re.DOTALL)
    return re.sub(r'<dimension ref="[^"]*"/>', f'<dimension ref="A1:B{len(CLES_IDENTITE)}"/>', xml, count=1)


# --- Fabrication -------------------------------------------------------------------------------------------------------


def fabriquer(
    modele: bytes,
    *,
    maquette: dict[str, str],
    identite: Identite,
    affichage: AffichageControle,
    mot_de_passe: str,
) -> bytes:
    """Exemplaire numerote : modele + identite + QR code + code-barres + protection propre a l'exemplaire."""
    infos, parties = _lire(modele)
    noms = feuilles(parties)
    hachage, sel = hacher_mot_de_passe(mot_de_passe)
    protection = _protection_feuille(hachage, sel)

    controle = parties[noms[FEUILLE_CONTROLE]].decode("utf-8")
    textes = {
        "id_exemplaire": identite.id_exemplaire,
        "outil": affichage.outil,
        "version_outil": affichage.version,
        "type": affichage.type,
        "delivre_le": affichage.delivre_le,
        "titulaire": affichage.titulaire,
        "empreinte_structure": identite.empreinte_structure,
        "empreinte_donnees": identite.empreinte_donnees,
        "url_verification": identite.url_verification,
    }
    for cle, cellule in maquette.items():
        controle = _remplacer_cellule(controle, cellule, textes[cle])
    parties[noms[FEUILLE_CONTROLE]] = controle.encode("utf-8")

    partie_identite = noms[FEUILLE_IDENTITE]
    parties[partie_identite] = _reecrire_identite(parties[partie_identite].decode("utf-8"), identite).encode("utf-8")

    images = _images_controle(parties, noms)
    if len(images) < 2:
        raise MaquetteNonConforme("La feuille « Contrôle » doit porter deux images (QR code et code-barres).")
    images.sort(key=lambda im: abs(im[1] - 1.0))  # le plus carre : QR code ; l'autre : code-barres
    parties[images[0][0]] = qr_png(identite.url_verification)
    ratio = images[1][1] or 4.0
    parties[images[1][0]] = code128_png(identite.id_exemplaire, largeur=1040, hauteur=max(120, int(1040 / ratio)))

    for partie in noms.values():
        parties[partie] = _proteger_feuille(parties[partie].decode("utf-8"), protection).encode("utf-8")
    parties["xl/workbook.xml"] = retablir_reglages_workbook(parties["xl/workbook.xml"].decode("utf-8"), hachage, sel).encode("utf-8")
    return _ecrire(infos, parties)


def etat_workbook(data: bytes) -> dict:
    """Reglages de `xl/workbook.xml` controles apres fabrication : structure protegee, « _identite » tres masquee."""
    _, parties = _lire(data)
    xml = parties["xl/workbook.xml"].decode("utf-8")
    protection = re.search(r"<workbookProtection\b[^>]*/>", xml)
    return {
        "structure_protegee": bool(protection and 'lockStructure="1"' in protection.group(0)),
        "identite_tres_masquee": bool(re.search(r'<sheet\b[^>]*name="_identite"[^>]*state="veryHidden"', xml)),
    }
