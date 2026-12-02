"""
Recette T1 (specification GCL-CLS-2026-01-DEV, section 12) : l'implementation de la plateforme (algorithme GCL-EMP-1) donne
EXACTEMENT les empreintes attendues du classeur pilote (section 6), dans le processus et en processus isole.
"""

import io
import zipfile

import pytest
from django.test import override_settings
from openpyxl import load_workbook

from classeurs import analyse, gcl_emp, generation
from classeurs.tests.conftest import DONNEES_PILOTE, STRUCTURE_PILOTE, modifier


def test_t1_empreintes_du_classeur_pilote(pilote):
    structure, donnees = gcl_emp.empreintes(load_workbook(io.BytesIO(pilote)))
    assert structure == STRUCTURE_PILOTE
    assert donnees == DONNEES_PILOTE


@override_settings(CLASSEURS_ANALYSE_ISOLEE=True)
def test_t1_empreintes_en_processus_isole(pilote):
    resultat = analyse.analyser(pilote, avec_deverrouillees=True)
    assert resultat["empreinte_structure"] == STRUCTURE_PILOTE
    assert resultat["empreinte_donnees"] == DONNEES_PILOTE
    assert resultat["identite"]["id_exemplaire"] == "GCL-CLS-DTI-2026-01-MODELE"
    assert resultat["etats"]["_identite"] == "veryHidden"
    assert "Nomenclature" in resultat["deverrouillees"]
    # Les valeurs calculees en cache du pilote (LibreOffice) sont lues sans executer de formule.
    assert resultat["valeurs_affichees"]["Gamme!H8"] == "6.4"


@override_settings(CLASSEURS_ANALYSE_ISOLEE=False)
def test_t1_empreintes_dans_le_processus(pilote):
    resultat = analyse.analyser(pilote)
    assert (resultat["empreinte_structure"], resultat["empreinte_donnees"]) == (STRUCTURE_PILOTE, DONNEES_PILOTE)


def test_exemple_de_l_annexe_b(pilote):
    """Formule et prix modifies : 1 ecart STRUCTURE (Gamme!H8) et 1 ecart DONNEE (Nomenclature!M11 38 -> 30)."""

    def operation(wb):
        wb["Gamme"]["H8"].value = "=G8"
        wb["Nomenclature"]["M11"].value = 30

    avant = gcl_emp.analyser(pilote)
    apres = gcl_emp.analyser(modifier(pilote, operation))
    assert apres["empreinte_structure"] != STRUCTURE_PILOTE
    ecarts = gcl_emp.comparer(avant["cellules"], apres["cellules"], ordre=avant["feuilles"])
    assert [(e["nature"], e["feuille"], e["cellule"], e["avant"], e["apres"]) for e in ecarts] == [
        ("DONNEE", "Nomenclature", "M11", "38", "30"),
        ("STRUCTURE", "Gamme", "H8", '=IF(G8="","",G8+N(F8)/PARAMÈTRES!$B$5)', "=G8"),
    ]
    assert ecarts[0]["libelle_colonne"]  # en-tete du tableau lu au-dessus de la cellule
    assert ecarts[0]["libelle_ligne"]


def test_reecriture_openpyxl_ne_change_pas_les_empreintes(pilote):
    """Un enregistrement par une autre application (openpyxl ici) ne modifie ni la structure ni les donnees."""
    resultat = gcl_emp.analyser(modifier(pilote, lambda wb: None))
    assert (resultat["empreinte_structure"], resultat["empreinte_donnees"]) == (STRUCTURE_PILOTE, DONNEES_PILOTE)


@pytest.mark.parametrize(
    "formule,attendue",
    [
        ("='Plan de contrôle'!A1 + 1", "=PLANDECONTRÔLE!A1+1"),
        ('=_xlfn.IFERROR(a1, "x y")', '=IFERROR(A1,"x y")'),
        ("='L''atelier'!B2", "=L'ATELIER!B2"),
    ],
)
def test_normalisation_des_formules(formule, attendue):
    assert gcl_emp.norm(formule) == attendue


def test_normalisation_des_valeurs():
    import datetime

    assert gcl_emp.norm(3.0) == "3"
    assert gcl_emp.norm(0.1 + 0.2) == "0.3"
    assert gcl_emp.norm(True) == "TRUE"
    assert gcl_emp.norm(datetime.date(2026, 11, 12)) == "2026-11-12"
    assert gcl_emp.norm("é") == "é"


def test_retablir_reglages_workbook_apres_libreoffice():
    """LibreOffice retire la protection de la structure et ramene « _identite » a l'etat masque : les deux sont retablis."""
    xml = (
        '<workbook><fileVersion appName="Calc"/><workbookPr date1904="false"/><bookViews/>'
        '<sheets><sheet name="Lisez-moi" sheetId="1" state="visible" r:id="rId3"/>'
        '<sheet name="_identite" sheetId="13" state="hidden" r:id="rId15"/></sheets></workbook>'
    )
    corrige = generation.retablir_reglages_workbook(xml)
    assert '<sheet name="_identite" sheetId="13" r:id="rId15" state="veryHidden"/>' in corrige
    assert '<workbookPr date1904="false"/><workbookProtection lockStructure="1"/>' in corrige
    assert corrige.count("state=") == 2


def test_maquette_du_pilote(pilote):
    assert generation.lire_maquette(pilote) == {
        "id_exemplaire": "B4",
        "outil": "B5",
        "version_outil": "B6",
        "type": "B7",
        "delivre_le": "B8",
        "titulaire": "B9",
        "empreinte_structure": "B10",
        "empreinte_donnees": "B11",
        "url_verification": "B12",
    }


def _ajouter_partie(content: bytes, nom: str, donnees: bytes = b"x") -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(content)) as src, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as dst:
        for info in src.infolist():
            dst.writestr(info, src.read(info.filename))
        dst.writestr(nom, donnees)
    return out.getvalue()


@pytest.mark.parametrize(
    "nom_partie,code",
    [("xl/vbaProject.bin", "CLASSEUR_MACRO"), ("xl/externalLinks/externalLink1.xml", "CLASSEUR_LIEN_EXTERNE")],
)
def test_t9_macros_et_liens_externes_refuses(pilote, nom_partie, code):
    with pytest.raises(analyse.FichierRefuse) as erreur:
        analyse.controler_fichier(_ajouter_partie(pilote, nom_partie), "classeur.xlsx")
    assert erreur.value.code == code


def test_t9_extension_xlsm_refusee(pilote):
    with pytest.raises(analyse.FichierRefuse):
        analyse.controler_fichier(pilote, "classeur.xlsm")


def test_taille_maximale_parametree(pilote, settings):
    from core.errors import PayloadTooLargeError

    settings.CLASSEURS_TAILLE_MAX_MO = 0
    with pytest.raises(PayloadTooLargeError):
        analyse.controler_fichier(pilote, "classeur.xlsx")
