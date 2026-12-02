"""
Modeles Word D1 et D2 (dossier des contenus, Partie D), extraits des fichiers Word valides par la
direction (`docs/contenus/documents-valides/09_Sur_demande_et_tableau_de_bord/` depuis le 1er novembre
2026 ; pack developpeur v3.1 auparavant).

Les modeles sont « publies tels quels, sans le bandeau interne » : on conserve le paquet Word
fourni (styles, numerotation, en-tete et pied de page aux couleurs du Programme), mais le corps
du document ne garde que les elements de la fiche, du titre du modele a sa derniere ligne, sans
la ligne cuivre interne « MODELE D1 — A TELECHARGER SUR LA PLATEFORME » (ni, pour une source
plus ancienne tiree du dossier complet, le bandeau bleu de reperage).

Le corps est decoupe au niveau des elements de premier rang (paragraphes, tableaux) par un
analyseur de balises : le XML d'origine est recopie octet pour octet, sans reserialisation
(les prefixes d'espaces de noms, indispensables a Word, sont ainsi preserves).

Regeneration : `python manage.py generate_document_templates`.
"""

import html
import re
import zipfile
from dataclasses import dataclass
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "templates_officiels"
# Fichiers Word des modeles valides (documents valides du dossier v7.5, « Sur demande et tableau de bord » :
# D1 mis a jour pour le parcours de 24 mois, la grille TRL et le DTI ; D2 inchange depuis le pack v3.1).
SOURCE_DIR = BASE_DIR.parent.parent / "docs" / "contenus" / "documents-valides" / "09_Sur_demande_et_tableau_de_bord"

# Date fixe des entrees de l'archive : une regeneration sans changement de source produit le meme fichier.
ZIP_DATE = (2026, 10, 16, 0, 0, 0)


@dataclass(frozen=True)
class Template:
    code: str
    title: str
    filename: str
    # Premier paragraphe conserve (titre du modele) et premier element exclu (repere de la fiche suivante).
    first_text: str
    stop_text: str | None
    # Fichier Word source (dans SOURCE_DIR).
    source_name: str = ""

    @property
    def source(self) -> Path:
        return SOURCE_DIR / self.source_name


TEMPLATES = {
    "D1": Template(
        "D1",
        "Modèle de plan de recherche (D1)",
        "GCL_Modele_D1_Plan_de_recherche.docx",
        "Plan de recherche du mémoire-projet d'entreprise",
        None,
        "Modele_D1_Plan_de_recherche_GCL.docx",
    ),
    "D2": Template(
        "D2",
        "Modèle de convention d'accueil laboratoire (D2)",
        "GCL_Modele_D2_Convention_accueil_laboratoire.docx",
        "Convention d'accueil d'un étudiant-chercheur en",
        None,
        "Modele_D2_Convention_accueil_laboratoire_GCL.docx",
    ),
}

DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

_TAG = re.compile(r"<(/?)(w:[A-Za-z]+)\b[^>]*?(/?)>")
_TEXT = re.compile(r"<w:t(?: [^>]*)?>([^<]*)</w:t>")
# Signets et commentaires : leurs bornes peuvent tomber hors de l'extrait ; on les retire.
_DROP = re.compile(r"<w:(?:bookmarkStart|bookmarkEnd|commentRangeStart|commentRangeEnd)\b[^>]*/>")


def split_body(xml: str) -> tuple[str, list[tuple[str, str]], str]:
    """(prefixe jusqu'a <w:body>, elements de premier rang [(nom, xml)], suffixe depuis </w:body>)."""
    start = xml.index("<w:body>") + len("<w:body>")
    end = xml.rindex("</w:body>")
    body = xml[start:end]
    items: list[tuple[str, str]] = []
    depth, begin, name = 0, 0, ""
    for match in _TAG.finditer(body):
        closing, tag, selfclose = match.group(1), match.group(2), match.group(3)
        if depth == 0:
            if closing:
                continue
            begin, name = match.start(), tag
            if selfclose:
                items.append((name, body[begin : match.end()]))
            else:
                depth = 1
            continue
        if tag == name:
            if closing:
                depth -= 1
            elif not selfclose:
                depth += 1
            if depth == 0:
                items.append((name, body[begin : match.end()]))
    return xml[:start], items, xml[end:]


def text_of(fragment: str) -> str:
    return html.unescape("".join(_TEXT.findall(fragment)))


def extract_body(items: list[tuple[str, str]], template: Template) -> list[str]:
    first = next((i for i, (_, x) in enumerate(items) if text_of(x).strip().startswith(template.first_text)), None)
    if first is None:
        raise ValueError(f"Debut du modele {template.code} introuvable dans le document source.")
    stop = len(items)
    for i in range(first + 1, len(items)):
        name, fragment = items[i]
        if name == "w:sectPr" or (template.stop_text and template.stop_text in text_of(fragment)):
            stop = i
            break
    kept = [_DROP.sub("", fragment) for _, fragment in items[first:stop]]
    if any("MODÈLE D" in text_of(x) and "TÉLÉCHARGER" in text_of(x) for x in kept):
        raise ValueError("La ligne interne « MODÈLE … À TÉLÉCHARGER » ne doit pas figurer dans le modèle publié.")
    return kept


def _core_properties(xml: str, title: str) -> str:
    xml = re.sub(r"<dc:title>[^<]*</dc:title>", f"<dc:title>{html.escape(title)}</dc:title>", xml)
    xml = re.sub(r"<dc:creator>[^<]*</dc:creator>", "<dc:creator>Incubateur Génération Contenu Local</dc:creator>", xml)
    xml = re.sub(r"<cp:lastModifiedBy>[^<]*</cp:lastModifiedBy>", "<cp:lastModifiedBy>Plateforme GCL</cp:lastModifiedBy>", xml)
    return xml


def build(template: Template, source: Path | None = None) -> bytes:
    import io

    with zipfile.ZipFile(source or template.source) as archive:
        document = archive.read("word/document.xml").decode("utf-8")
        prefix, items, suffix = split_body(document)
        section = next((x for name, x in reversed(items) if name == "w:sectPr"), "")
        body = "".join(extract_body(items, template)) + section
        out = io.BytesIO()
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as target:
            for info in archive.infolist():
                data = archive.read(info.filename)
                if info.filename == "word/document.xml":
                    data = (prefix + body + suffix).encode("utf-8")
                elif info.filename == "docProps/core.xml":
                    data = _core_properties(data.decode("utf-8"), template.title).encode("utf-8")
                entry = zipfile.ZipInfo(info.filename, date_time=ZIP_DATE)
                entry.compress_type = zipfile.ZIP_DEFLATED
                target.writestr(entry, data)
    return out.getvalue()


def generate(output_dir: Path = OUTPUT_DIR, source_dir: Path | None = None) -> list[Path]:
    output_dir.mkdir(parents=True, exist_ok=True)
    written = []
    for template in TEMPLATES.values():
        path = output_dir / template.filename
        path.write_bytes(build(template, (source_dir / template.source_name) if source_dir else None))
        written.append(path)
    return written


def template_path(code: str) -> Path | None:
    template = TEMPLATES.get(code)
    if template is None:
        return None
    path = OUTPUT_DIR / template.filename
    return path if path.exists() else None
