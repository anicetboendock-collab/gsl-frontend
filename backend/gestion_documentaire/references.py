"""
Contrôle des références documentaires (note GCL-SITE-2026-11-DOC, chapitre 5.2 ; politique d'archivage GCL-ARC-2026-01,
chapitre 4). Une référence est validée sur l'un des formats de la politique ET sur l'expression indicative de la note.
"""

import re

from core.errors import ValidationError

INDICATIVE = re.compile(r"^GCL[-/][A-Z0-9]+([-/][A-Z0-9]+)*$")
_ANNEE = r"20\d{2}"

FORMATS: tuple[tuple[str, re.Pattern], ...] = (
    # GCL-[CODE]-[AAAA]-[NN] (documents de référence, référentiels, appels d'offres GCL-AO-AAAA-NN) et
    # GCL-[CODE]-[ANNÉE VISÉE]-[NN] (plans annuels) ; avec un objet : GCL-PROC-[OBJET]-…, GCL-CH-[OBJET]-…,
    # et les codes composés du registre (GCL-MP-AFC-2026-01, GCL-COM-CRI-2026-01, GCL-REF-MPE-2026-01).
    ("GCL-[CODE]-[AAAA]-[NN]", re.compile(rf"^GCL-[A-Z]{{2,6}}(-[A-Z0-9]{{2,12}})?-{_ANNEE}-\d{{2}}$")),
    ("GCL-SITE-[AAAA]-[MM]-[OBJET]", re.compile(rf"^GCL-SITE-{_ANNEE}-(0[1-9]|1[0-2])-[A-Z0-9]{{2,12}}$")),
    ("GCL-AC-[OBJET]-[AAAA]", re.compile(rf"^GCL-AC-[A-Z0-9]{{2,20}}-{_ANNEE}$")),
    ("GCL/[INSTANCE]/PV/[AAAA]/[NN]", re.compile(rf"^GCL/[A-Z]{{2,6}}/PV/{_ANNEE}/\d{{2}}$")),
    ("GCL/CA/DEL/[AAAA]/[NN]", re.compile(rf"^GCL/CA/DEL/{_ANNEE}/\d{{2}}$")),
    ("GCL/[ÉMETTEUR]/[AAAA]/[NNN]", re.compile(rf"^GCL/[A-Z]{{2,6}}/{_ANNEE}/\d{{3}}$")),
)
DELIBERATION = re.compile(rf"^GCL/[A-Z]{{2,6}}/(DEL|PV)/{_ANNEE}/\d{{2}}$")
VERSION = re.compile(r"^(\d{1,2})\.(\d{1,2})$")
VERSION_SANS_NUMERO = "Projet"


def normaliser(valeur: str) -> str:
    """Casse et espaces indifférents ; tirets typographiques ramenés au tiret simple."""
    texte = (valeur or "").strip().upper()
    texte = re.sub(r"[‐-―−]", "-", texte)
    return re.sub(r"\s+", "", texte)


def format_de(reference: str) -> str | None:
    if not INDICATIVE.match(reference):
        return None
    return next((nom for nom, motif in FORMATS if motif.match(reference)), None)


def valider_reference(valeur: str) -> str:
    reference = normaliser(valeur)
    if format_de(reference) is None:
        raise ValidationError("Référence non conforme à la politique d'archivage (formats : " + " ; ".join(nom for nom, _ in FORMATS) + ").")
    return reference


def ordre_version(numero: str) -> int:
    """Clé de tri d'un numéro X.Y (« Projet » : 0). Lève ValidationError pour tout autre format."""
    if numero == VERSION_SANS_NUMERO:
        return 0
    match = VERSION.match(numero or "")
    if not match:
        raise ValidationError("Numéro de version attendu au format X.Y (ou « Projet » pour un document sans numéro).")
    return int(match.group(1)) * 1000 + int(match.group(2))


def normaliser_version(valeur: str) -> str:
    texte = (valeur or "").strip()
    if texte.lower() == "projet":
        return VERSION_SANS_NUMERO
    if re.fullmatch(r"\d{1,2}", texte):
        return f"{texte}.0"
    return texte
