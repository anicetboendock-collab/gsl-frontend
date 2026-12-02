"""Referentiel unique des domaines etendu (plan d'integration §3.3) et lecture de `profil_candidats`."""

import json

from matching import domains as dom
from sujets import profil
from sujets.services import DEFAULT_FILE

HISTORICAL = (
    "ENERGIE",
    "ENVIRONNEMENT",
    "AGRICULTURE",
    "TECHNOLOGIE",
    "INGENIERIE_MINES",
    "INFORMATIQUE",
    "AGRONOMIE",
    "CHIMIE_ENVIRONNEMENT",
    "GESTION_FINANCE",
    "GENIE_CIVIL",
    "SANTE",
    "BIOTECHNOLOGIES",
    "TOURISME_HOTELLERIE",
    "DESIGN_ARCHITECTURE",
    "SPORT",
    "SCIENCES_SOCIALES",
    "DEFENSE_SECURITE",
)


def _sujets():
    return json.loads(DEFAULT_FILE.read_text(encoding="utf-8"))["sujets"]


def test_existing_codes_keep_their_order_and_new_domains_come_last():
    assert dom.CODES[: len(HISTORICAL)] == HISTORICAL
    assert dom.CODES[len(HISTORICAL) :] == ("TEXTILE_CUIR", "LOGISTIQUE_TRANSPORT", "SCIENCES_FONDAMENTALES")
    choices = [code for code, _ in dom.fiche_choices()]
    assert choices[: len(dom.LEGACY_CODES)] == list(dom.LEGACY_CODES) and choices[-3:] == list(dom.CODES[-3:])
    assert "CHIMIE_ENVIRONNEMENT" in dom.RELATED["TEXTILE_CUIR"]


def test_new_keywords_are_recognised():
    assert dom.infer("économie, gestion") == ["GESTION_FINANCE"]
    assert "SCIENCES_SOCIALES" in dom.infer("géographie, communication ou lettres")
    assert "TECHNOLOGIE" in dom.infer("mécatronique") and "GENIE_CIVIL" in dom.infer("urbanisme")
    assert dom.infer("génie textile") == ["TEXTILE_CUIR"] and "SCIENCES_FONDAMENTALES" in dom.infer("mathématiques, physique")


def test_every_subject_has_a_domain_from_its_disciplines_alone():
    assert all(dom.infer(", ".join(profil.disciplines(x["profil_candidats"]))) for x in _sujets())


def test_filiere_tables_cover_the_13_filieres_and_all_guichets():
    filieres = {dom.filiere_from_label(x["filiere"]) for x in _sujets() if x["filiere"]}
    assert filieres == set(dom.FILIERES) == set(dom.FILIERE_DOMAINS) and len(filieres) == 13
    assert all(code in dom.CODES for codes in dom.FILIERE_DOMAINS.values() for code in codes)
    assert dom.guichets_for_secteur("MINES") == ["GCL-MVCS"] and len(dom.guichets_for_secteur(None)) == 12
    assert set(dom.SECTEUR_GUICHETS["AUTRE"]) == set(dom.GUICHET_DOMAINS)


def test_profil_parser_reads_the_six_level_formulations():
    forms = {}
    for x in _sujets():
        parsed = profil.parse(x["profil_candidats"])
        forms[tuple(parsed.niveaux_admis)] = forms.get(tuple(parsed.niveaux_admis), 0) + 1
        assert parsed.disciplines
    assert forms == {
        ("M1", "M2", "ING5", "DOCTORANT"): 237,
        ("M2", "ING5", "DOCTORANT", "CHERCHEUR"): 130,
        ("M2", "ING5", "DOCTORANT", "POSTDOC"): 46,
        ("M2", "DOCTORANT", "POSTDOC"): 38,
        ("M1", "M2", "ING5"): 13,
    }
    parsed = profil.parse("disciplines : génie civil (matériaux), chimie ou physique ; niveau : master 2, doctorant ou post-doctorant ; âge.")
    assert parsed.disciplines == ["génie civil (matériaux)", "chimie", "physique"]
    assert parsed.niveaux_admis == ["M2", "DOCTORANT", "POSTDOC"]
