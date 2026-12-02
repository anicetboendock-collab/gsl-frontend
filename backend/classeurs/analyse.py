"""
Controle du fichier depose (section 7.1, controle 1) et analyse en processus isole (section 8, encadre « Securite »).

1. Format .xlsx seulement, taille de `CLASSEURS_TAILLE_MAX_MO` au plus (10 Mo par defaut, point a valider).
2. Archive saine : nombre d'entrees, taille decompressee totale et taux de compression bornes (archives piegees).
3. Aucune macro (vbaProject.bin, feuilles macro, type de contenu « macroEnabled », controles ActiveX, objets OLE).
4. Aucun lien externe (parties xl/externalLinks, relations externes autres que des liens hypertexte).

L'analyse (lecture par openpyxl, empreintes, cellules) s'execute ensuite dans un processus Python separe
(`python -I classeurs/gcl_emp.py --analyse`), avec une limite de memoire (RLIMIT_AS) et de temps processeur
(RLIMIT_CPU) et un delai d'attente : un fichier piege ne peut ni bloquer ni epuiser le serveur web. L'isolement
reseau (aucun acces) releve du deploiement : voir le compte rendu (systemd `PrivateNetwork=yes` ou equivalent).
Avec `CLASSEURS_ANALYSE_ISOLEE=False` (tests unitaires), l'analyse s'execute dans le processus courant.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
import zipfile
from io import BytesIO
from pathlib import Path

from django.conf import settings

from classeurs import gcl_emp
from core.errors import CodedError, PayloadTooLargeError, ValidationError

SCRIPT = Path(gcl_emp.__file__).resolve()
MAX_ENTREES = 2000
MAX_DECOMPRESSE = 150 * 1024 * 1024
MAX_TAUX = 200
_MACRO = re.compile(r"(vbaProject\.bin|/macrosheets/|/activeX/|/embeddings/.*\.bin$|vbaData\.xml)", re.IGNORECASE)
_RELATION_EXTERNE = re.compile(r"<Relationship\b[^>]*\bTargetMode\s*=\s*\"External\"[^>]*>", re.IGNORECASE)


class FichierRefuse(CodedError):
    def __init__(self, message: str, code: str = "CLASSEUR_FICHIER_REFUSE"):
        super().__init__(400, code, message)


def taille_max_octets() -> int:
    return int(settings.CLASSEURS_TAILLE_MAX_MO) * 1024 * 1024


def controler_fichier(data: bytes, nom: str) -> None:
    """Controle 1 de la section 7.1 : refus de tout fichier qui n'est pas un .xlsx sain, sans macro ni lien externe."""
    if len(data) > taille_max_octets():
        raise PayloadTooLargeError(f"Fichier trop volumineux : {settings.CLASSEURS_TAILLE_MAX_MO} Mo au plus.")
    if not nom.lower().endswith(".xlsx"):
        raise FichierRefuse("Seuls les classeurs au format .xlsx sont acceptés (les fichiers .xlsm, .xls ou .xlsb sont refusés).")
    try:
        archive = zipfile.ZipFile(BytesIO(data))
        entrees = archive.infolist()
    except (zipfile.BadZipFile, ValueError) as exc:
        raise FichierRefuse("Fichier illisible : ce n'est pas un classeur .xlsx valide.") from exc
    if len(entrees) > MAX_ENTREES:
        raise FichierRefuse("Classeur refusé : structure du fichier anormale.")
    total = 0
    for entree in entrees:
        total += entree.file_size
        if entree.compress_size and entree.file_size / entree.compress_size > MAX_TAUX and entree.file_size > 1024 * 1024:
            raise FichierRefuse("Classeur refusé : structure du fichier anormale.")
        if _MACRO.search(entree.filename):
            raise FichierRefuse("Classeur refusé : il contient des macros ou des objets actifs.", "CLASSEUR_MACRO")
        if entree.filename.lower().startswith("xl/externallinks/"):
            raise FichierRefuse("Classeur refusé : il contient des liens vers d'autres fichiers.", "CLASSEUR_LIEN_EXTERNE")
    if total > MAX_DECOMPRESSE:
        raise FichierRefuse("Classeur refusé : structure du fichier anormale.")
    noms = {e.filename for e in entrees}
    if "[Content_Types].xml" not in noms or "xl/workbook.xml" not in noms:
        raise FichierRefuse("Fichier illisible : ce n'est pas un classeur .xlsx valide.")
    types = archive.read("[Content_Types].xml").decode("utf-8", "replace")
    if "macroEnabled" in types or "vbaProject" in types:
        raise FichierRefuse("Classeur refusé : il contient des macros ou des objets actifs.", "CLASSEUR_MACRO")
    for nom_entree in noms:
        if not nom_entree.endswith(".rels"):
            continue
        for relation in _RELATION_EXTERNE.findall(archive.read(nom_entree).decode("utf-8", "replace")):
            if "/hyperlink" not in relation:
                raise FichierRefuse("Classeur refusé : il contient des liens vers d'autres fichiers.", "CLASSEUR_LIEN_EXTERNE")


def analyser(data: bytes, *, avec_deverrouillees: bool = False) -> dict:
    """Analyse GCL-EMP-1 du fichier, en processus isole selon `CLASSEURS_ANALYSE_ISOLEE`."""
    if not settings.CLASSEURS_ANALYSE_ISOLEE:
        try:
            return gcl_emp.analyser(data, avec_deverrouillees=avec_deverrouillees)
        except Exception as exc:  # noqa: BLE001 - fichier non fiable : aucune trace exposee
            raise ValidationError("Classeur illisible : le fichier est endommagé ou n'est pas un classeur Excel.") from exc
    # Les limites (memoire, temps processeur) sont posees par le script lui-meme avant toute lecture du fichier.
    commande = [
        sys.executable,
        "-I",
        str(SCRIPT),
        "--analyse",
        f"--memoire-mo={int(settings.CLASSEURS_ANALYSE_MEMOIRE_MO)}",
        f"--cpu-s={int(settings.CLASSEURS_ANALYSE_DELAI_S)}",
    ] + (["--deverrouillees"] if avec_deverrouillees else [])
    try:
        fini = subprocess.run(  # noqa: S603 - commande fixe, aucun argument venant de l'utilisateur
            commande,
            input=data,
            capture_output=True,
            timeout=int(settings.CLASSEURS_ANALYSE_DELAI_S) + 5,
            env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"},
            cwd="/",
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise ValidationError("Classeur refusé : son analyse a dépassé le délai autorisé.") from exc
    try:
        resultat = json.loads(fini.stdout.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        resultat = None
    if fini.returncode != 0 or not isinstance(resultat, dict) or "erreur" in resultat:
        raise ValidationError("Classeur illisible : le fichier est endommagé ou n'est pas un classeur Excel.")
    return resultat
