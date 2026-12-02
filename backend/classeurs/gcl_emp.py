"""
Empreintes et analyse des classeurs du Programme (algorithme GCL-EMP-1, specification GCL-CLS-2026-01-DEV, section 6).

Module AUTONOME (aucun import de Django ni du projet) : il est execute tel quel dans un processus isole
(`python -I gcl_emp.py --analyse`, fichier sur l'entree standard, JSON sur la sortie standard) avec des limites de
temps et de memoire (voir `classeurs.analyse`). Les fichiers deposes sont des donnees non fiables : aucune formule
n'est executee, openpyxl lit seulement le texte des formules et les valeurs mises en cache.

`empreintes` et `cellules` reproduisent a l'identique le code de reference de l'annexe A (gcl_empreinte.py) : le
test `classeurs/tests/test_empreintes.py` verifie les empreintes attendues du classeur pilote (structure
7c7b8fef...d2, donnees b042673f...f0). Ne modifier aucune regle de normalisation sans nouvelle version de l'algorithme.
"""

from __future__ import annotations

import datetime
import hashlib
import io
import json
import re
import sys
import unicodedata

ALGORITHME = "GCL-EMP-1"
EXCLUES = {"Contrôle", "_identite"}
FEUILLE_IDENTITE = "_identite"
FEUILLE_CONTROLE = "Contrôle"


# --- Normalisation (annexe A, a l'identique) ------------------------------------------------------------------------


def _norm_formule(f: str) -> str:
    """Forme canonique d'une formule : sans guillemets simples autour des noms de feuilles, sans espaces et en
    majuscules hors des chaines de caracteres, sans prefixe _xlfn."""
    parts = re.split(r'("(?:[^"]|"")*")', f)
    out = []
    for i, p in enumerate(parts):
        if i % 2 == 1:
            out.append(p)
        else:
            p = re.sub(r"'((?:[^']|'')+)'!", lambda m: m.group(1).replace("''", "'") + "!", p)
            p = p.replace("_xlfn.", "")
            out.append(re.sub(r"\s+", "", p).upper())
    return "".join(out)


def norm(v) -> str:
    if isinstance(v, str) and v.startswith("="):
        return unicodedata.normalize("NFC", _norm_formule(v))
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, int | float):
        f = float(v)
        return str(int(f)) if f.is_integer() else format(f, ".15g")
    if isinstance(v, datetime.datetime | datetime.date):
        return v.isoformat()
    return unicodedata.normalize("NFC", str(v))


def _vide(value) -> bool:
    return value is None or (isinstance(value, str) and value == "")


def empreintes(wb) -> tuple[str, str]:
    """(empreinte de structure, empreinte des donnees), SHA-256 en hexadecimal (annexe A)."""
    s, d = hashlib.sha256(), hashlib.sha256()
    feuilles = [ws for ws in wb.worksheets if ws.title not in EXCLUES]
    s.update(("FEUILLES|" + "|".join(ws.title for ws in feuilles) + "\n").encode())
    for ws in feuilles:
        for row in ws.iter_rows():
            for c in row:
                if _vide(c.value):
                    continue
                ligne = f"{ws.title}!{c.coordinate}={norm(c.value)}\n".encode()
                (s if c.protection.locked else d).update(ligne)
    return s.hexdigest(), d.hexdigest()


def cellules(wb) -> dict[tuple[str, str], tuple[bool, str]]:
    """{(feuille, cellule): (verrouillee, valeur normalisee)} pour la comparaison cellule par cellule (annexe A)."""
    out = {}
    for ws in wb.worksheets:
        if ws.title in EXCLUES:
            continue
        for row in ws.iter_rows():
            for c in row:
                if _vide(c.value):
                    continue
                out[(ws.title, c.coordinate)] = (c.protection.locked, norm(c.value))
    return out


# --- Analyse complete d'un fichier (processus isole) ----------------------------------------------------------------


def _valeur_json(v):
    """Valeur saisie conservee avec son type (reinjection dans le modele, section 8)."""
    if isinstance(v, bool):
        return {"t": "b", "v": v}
    if isinstance(v, int | float):
        return {"t": "n", "v": v}
    if isinstance(v, datetime.datetime):
        return {"t": "dt", "v": v.isoformat()}
    if isinstance(v, datetime.date):
        return {"t": "d", "v": v.isoformat()}
    if isinstance(v, datetime.time):
        return {"t": "tm", "v": v.isoformat()}
    return {"t": "s", "v": str(v)}


def analyser(data: bytes, *, avec_deverrouillees: bool = False) -> dict:
    """
    Lit un classeur (.xlsx) et renvoie tout ce dont la plateforme a besoin, sans executer aucune formule :
    feuilles, identite (`_identite`), empreintes GCL-EMP-1, cellules normalisees, valeurs affichees des formules
    (cache du fichier), saisies typees ; `avec_deverrouillees` : coordonnees de TOUTES les cellules deverrouillees
    (vides comprises), pour l'enregistrement d'un modele.
    """
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(data))
    structure, donnees = empreintes(wb)
    identite = None
    if FEUILLE_IDENTITE in wb.sheetnames:
        identite = {}
        for row in wb[FEUILLE_IDENTITE].iter_rows(max_col=2):
            cle, valeur = row[0].value, row[1].value if len(row) > 1 else None
            if isinstance(cle, str) and cle.strip():
                identite[cle.strip()] = None if valeur is None else norm(valeur)
    cells = {}
    saisies = {}
    formules = []
    deverrouillees: dict[str, list[str]] = {}
    for ws in wb.worksheets:
        if ws.title in EXCLUES:
            continue
        for row in ws.iter_rows():
            for c in row:
                locked = bool(c.protection.locked)
                if avec_deverrouillees and not locked:
                    deverrouillees.setdefault(ws.title, []).append(c.coordinate)
                if _vide(c.value):
                    continue
                cle = f"{ws.title}!{c.coordinate}"
                est_formule = isinstance(c.value, str) and c.value.startswith("=")
                texte = isinstance(c.value, str) and not est_formule
                cells[cle] = [1 if locked else 0, norm(c.value), 1 if texte else 0]
                if est_formule:
                    formules.append((ws.title, c.coordinate, locked))
                elif not locked:
                    saisies[cle] = _valeur_json(c.value)
    affichees = {}
    if formules:
        wv = load_workbook(io.BytesIO(data), data_only=True)
        for feuille, coord, locked in formules:
            valeur = wv[feuille][coord].value
            affichees[f"{feuille}!{coord}"] = None if _vide(valeur) else norm(valeur)
            if not locked and not _vide(valeur):
                # Formule tapee dans une cellule de saisie : seule sa valeur est reprise, jamais la formule.
                saisies[f"{feuille}!{coord}"] = _valeur_json(valeur)
    resultat = {
        "algorithme": ALGORITHME,
        "feuilles": wb.sheetnames,
        "etats": {ws.title: ws.sheet_state for ws in wb.worksheets},
        "identite": identite,
        "empreinte_structure": structure,
        "empreinte_donnees": donnees,
        "cellules": cells,
        "saisies": saisies,
        "valeurs_affichees": affichees,
    }
    if avec_deverrouillees:
        resultat["deverrouillees"] = deverrouillees
    return resultat


# --- Comparaison cellule par cellule (annexe B, section 7.3) --------------------------------------------------------

_COORD = re.compile(r"^([A-Z]+)(\d+)$")


def _col_index(lettres: str) -> int:
    n = 0
    for ch in lettres:
        n = n * 26 + (ord(ch) - 64)
    return n


def separer(cle: str) -> tuple[str, str]:
    feuille, _, coord = cle.rpartition("!")
    return feuille, coord


def position(coord: str) -> tuple[int, int]:
    m = _COORD.match(coord)
    return (int(m.group(2)), _col_index(m.group(1))) if m else (0, 0)


def libelles(cells: dict) -> dict:
    """Index des textes par feuille pour retrouver les en-tetes : {feuille: {(ligne, colonne): (verrouille, texte)}}."""
    index: dict[str, dict] = {}
    for cle, (locked, valeur, texte) in cells.items():
        if not texte:
            continue
        feuille, coord = separer(cle)
        index.setdefault(feuille, {})[position(coord)] = (bool(locked), valeur)
    return index


def libelle_colonne(index: dict, feuille: str, coord: str) -> str | None:
    """En-tete du tableau : premier libelle verrouille au-dessus de la cellule, dans la meme colonne."""
    ligne, col = position(coord)
    textes = index.get(feuille, {})
    for r in range(ligne - 1, 0, -1):
        trouve = textes.get((r, col))
        if trouve and trouve[0]:
            return trouve[1][:120]
    return None


def libelle_ligne(index: dict, feuille: str, coord: str) -> str | None:
    """Libelle de la ligne : premier libelle verrouille a gauche, sinon le plus long texte saisi a gauche."""
    ligne, col = position(coord)
    textes = index.get(feuille, {})
    saisis = []
    for c in range(1, col):
        trouve = textes.get((ligne, c))
        if not trouve:
            continue
        if trouve[0]:
            return trouve[1][:120]
        saisis.append(trouve[1])
    return max(saisis, key=len)[:120] if saisis else None


def comparer(avant: dict, apres: dict, *, deverrouillees_modele: dict | None = None, ordre: list | None = None) -> list[dict]:
    """
    Ecarts entre deux jeux de cellules (`analyser()["cellules"]`). Nature STRUCTURE si la cellule est verrouillee
    d'un cote ou de l'autre (annexe B) ou verrouillee dans le modele enregistre (une cellule deverrouillee par un
    outil externe puis remplie reste une modification de structure) ; DONNEE sinon.
    """
    libres = {f: set(coords) for f, coords in (deverrouillees_modele or {}).items()} if deverrouillees_modele is not None else None
    index_avant, index_apres = libelles(avant), libelles(apres)
    rang = {f: i for i, f in enumerate(ordre or [])}
    ecarts = []
    for cle in set(avant) | set(apres):
        a, b = avant.get(cle), apres.get(cle)
        if a is not None and b is not None and a[0] == b[0] and a[1] == b[1]:
            continue
        feuille, coord = separer(cle)
        verrou = bool((a or b)[0]) or bool(b and b[0])
        if libres is not None and coord not in libres.get(feuille, ()):
            verrou = True
        ecarts.append(
            {
                "nature": "STRUCTURE" if verrou else "DONNEE",
                "feuille": feuille,
                "cellule": coord,
                "libelle_ligne": libelle_ligne(index_avant, feuille, coord) or libelle_ligne(index_apres, feuille, coord),
                "libelle_colonne": libelle_colonne(index_avant, feuille, coord) or libelle_colonne(index_apres, feuille, coord),
                "avant": a[1] if a else None,
                "apres": b[1] if b else None,
            }
        )
    ecarts.sort(key=lambda e: (rang.get(e["feuille"], len(rang)), e["feuille"], position(e["cellule"])))
    return ecarts


def _limiter(argv: list[str]) -> None:
    """Limites du processus isole : memoire adressable et temps processeur (protection contre les archives piegees)."""
    import resource

    options = dict(a[2:].split("=", 1) for a in argv if a.startswith("--") and "=" in a)
    reglages = ((resource.RLIMIT_AS, int(options.get("memoire-mo", "0")) * 1024 * 1024), (resource.RLIMIT_CPU, int(options.get("cpu-s", "0"))))
    for limite, valeur in reglages:
        if valeur <= 0:
            continue
        try:
            resource.setrlimit(limite, (valeur, valeur))
        except (ValueError, OSError):
            pass  # macOS : RLIMIT_AS non pris en charge ; le delai d'attente du processus parent reste applique


def _principal() -> int:
    if "--analyse" not in sys.argv:
        print("usage : python -I gcl_emp.py --analyse [--deverrouillees] [--memoire-mo=N] [--cpu-s=N] < classeur.xlsx", file=sys.stderr)
        return 2
    _limiter(sys.argv[1:])
    data = sys.stdin.buffer.read()
    try:
        resultat = analyser(data, avec_deverrouillees="--deverrouillees" in sys.argv)
    except Exception as exc:  # noqa: BLE001 - fichier illisible : message court, jamais de trace
        sys.stdout.write(json.dumps({"erreur": type(exc).__name__}))
        return 1
    sys.stdout.write(json.dumps(resultat, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(_principal())
