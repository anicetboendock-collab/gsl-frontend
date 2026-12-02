"""
Recalcul par la plateforme (specification GCL-CLS-2026-01-DEV, section 8), derriere une interface et un reglage.

La plateforme ne lit jamais les resultats calcules du fichier depose. Elle procede par reinjection :
1. elle part du modele enregistre de la meme version d'outil ;
2. elle y recopie UNIQUEMENT les valeurs des cellules deverrouillees du modele, lues dans le fichier depose (aucune
   formule du fichier depose n'est reprise ni executee) ;
3. elle recalcule le classeur avec son propre moteur, dans un processus separe avec delai d'attente ;
4. elle lit les resultats (valeurs des cellules a formule) et les enregistre (`Recalcul`) ;
5. elle les compare aux valeurs affichees dans le fichier depose : chaque ecart est consigne comme « Resultat affiche
   different du resultat recalcule ».

Moteurs (`CLASSEURS_MOTEUR_RECALCUL`) :
- `aucun` (defaut) : aucun moteur installe sur le serveur ; la version est enregistree, le recalcul est consigne
  « Moteur de recalcul non installe » et aucun resultat officiel n'est produit ;
- `libreoffice` : LibreOffice Calc sans interface (`soffice --headless --convert-to xlsx`, chemin
  `CLASSEURS_SOFFICE`), profil jetable, delai `CLASSEURS_RECALCUL_DELAI_S`. LibreOffice retire la protection de la
  structure et ramene « _identite » a l'etat masque : `generation.retablir_reglages_workbook` les retablit.
"""

from __future__ import annotations

import io
import math
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Protocol

from django.conf import settings

from classeurs import gcl_emp, generation


class MoteurIndisponible(RuntimeError):
    pass


class MoteurRecalcul(Protocol):
    nom: str

    def disponible(self) -> bool: ...

    def recalculer(self, classeur: bytes) -> bytes:
        """Classeur .xlsx dont les valeurs en cache des formules ont ete recalculees par le moteur."""
        ...


class AucunMoteur:
    nom = "aucun"

    def disponible(self) -> bool:
        return False

    def recalculer(self, classeur: bytes) -> bytes:
        raise MoteurIndisponible("Aucun moteur de recalcul n'est installé sur le serveur.")


class LibreOffice:
    nom = "libreoffice"

    def __init__(self, executable: str, delai_s: int):
        self.executable, self.delai_s = executable, delai_s

    def disponible(self) -> bool:
        return bool(shutil.which(self.executable))

    def recalculer(self, classeur: bytes) -> bytes:
        if not self.disponible():
            raise MoteurIndisponible(f"LibreOffice introuvable ({self.executable}).")
        with tempfile.TemporaryDirectory(prefix="gcl-recalcul-") as dossier:
            racine = Path(dossier)
            (racine / "entree").mkdir()
            (racine / "sortie").mkdir()
            source = racine / "entree" / "classeur.xlsx"
            source.write_bytes(classeur)
            commande = [
                shutil.which(self.executable),
                f"-env:UserInstallation=file://{racine / 'profil'}",
                "--headless",
                "--norestore",
                "--nolockcheck",
                "--convert-to",
                "xlsx:Calc MS Excel 2007 XML",
                "--outdir",
                str(racine / "sortie"),
                str(source),
            ]
            try:
                subprocess.run(  # noqa: S603 - commande fixe, fichier dans un dossier temporaire prive
                    commande,
                    capture_output=True,
                    timeout=self.delai_s,
                    check=True,
                    env={"HOME": str(racine), "PATH": "/usr/bin:/bin:/usr/local/bin", "LANG": "C.UTF-8"},
                    cwd=str(racine),
                )
            except (subprocess.TimeoutExpired, subprocess.CalledProcessError) as exc:
                raise MoteurIndisponible("Le recalcul par LibreOffice a échoué ou dépassé le délai.") from exc
            sortie = racine / "sortie" / "classeur.xlsx"
            if not sortie.exists():
                raise MoteurIndisponible("LibreOffice n'a produit aucun fichier.")
            return retablir(sortie.read_bytes())


def retablir(classeur: bytes) -> bytes:
    """Apres LibreOffice : protection de la structure et « _identite » tres masquee retablies dans xl/workbook.xml."""
    infos, parties = generation._lire(classeur)
    parties["xl/workbook.xml"] = generation.retablir_reglages_workbook(parties["xl/workbook.xml"].decode("utf-8")).encode("utf-8")
    return generation._ecrire(infos, parties)


def moteur() -> MoteurRecalcul:
    if settings.CLASSEURS_MOTEUR_RECALCUL == "libreoffice":
        return LibreOffice(settings.CLASSEURS_SOFFICE, int(settings.CLASSEURS_RECALCUL_DELAI_S))
    return AucunMoteur()


# --- Reinjection ---------------------------------------------------------------------------------------------------


def _valeur(saisie: dict):
    import datetime

    t, v = saisie.get("t"), saisie.get("v")
    if t == "dt":
        return datetime.datetime.fromisoformat(v)
    if t == "d":
        return datetime.date.fromisoformat(v)
    if t == "tm":
        return datetime.time.fromisoformat(v)
    if t == "s" and isinstance(v, str) and v[:1] in ("=",):
        return "'" + v  # jamais de formule reprise du fichier depose
    return v


def reinjecter(modele: bytes, saisies: dict, deverrouillees: dict) -> bytes:
    """
    Modele + valeurs saisies : chaque cellule deverrouillee DU MODELE recoit la valeur lue dans le fichier depose (ou
    est videe) ; aucune autre cellule n'est touchee. Le fichier produit n'a plus de valeurs en cache : il doit passer
    par le moteur de recalcul.
    """
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(modele))
    for feuille, coords in deverrouillees.items():
        if feuille not in wb.sheetnames:
            continue
        ws = wb[feuille]
        for coord in coords:
            saisie = saisies.get(f"{feuille}!{coord}")
            ws[coord].value = _valeur(saisie) if saisie else None
    sortie = io.BytesIO()
    wb.save(sortie)
    return sortie.getvalue()


def _egal(a: str | None, b: str | None) -> bool:
    if a == b:
        return True
    try:
        x, y = float(a), float(b)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return False
    return math.isclose(x, y, rel_tol=1e-9, abs_tol=1e-9)


def ecarts_resultats(affiches: dict, recalcules: dict) -> list[dict]:
    """Cellules a formule dont la valeur affichee dans le fichier depose differe de la valeur recalculee."""
    ecarts = []
    for cle, recalcule in recalcules.items():
        affiche = affiches.get(cle)
        if not _egal(affiche, recalcule):
            feuille, coord = gcl_emp.separer(cle)
            ecarts.append(
                {
                    "nature": "RESULTAT",
                    "message": "Résultat affiché différent du résultat recalculé",
                    "feuille": feuille,
                    "cellule": coord,
                    "affiche": affiche,
                    "recalcule": recalcule,
                }
            )
    return ecarts


def recalculer(modele: bytes, saisies: dict, deverrouillees: dict, affiches: dict, moteur_: MoteurRecalcul | None = None) -> dict:
    """Reinjection, recalcul, lecture des resultats et comparaison aux valeurs affichees (etapes 1 a 5)."""
    m = moteur_ or moteur()
    if not m.disponible():
        raise MoteurIndisponible("Aucun moteur de recalcul n'est installé sur le serveur.")
    recalcule = m.recalculer(reinjecter(modele, saisies, deverrouillees))
    analyse = gcl_emp.analyser(recalcule)
    resultats = analyse["valeurs_affichees"]
    return {"moteur": m.nom, "resultats": resultats, "ecarts": ecarts_resultats(affiches, resultats)}
