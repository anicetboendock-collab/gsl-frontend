"""Calculettes (section 3) : chaque formule vérifiée sur les chiffres exacts de l'exemple de la section 6."""

import copy

import pytest

from dcl_assistant import formulas, questionnaire
from dcl_assistant.locales import t
from dcl_assistant.tests.conftest import FIXTURE

PARAMS = {"montant_min_usd": 10000, "montant_max_usd": 25000, "taux_cdf_usd": None, "ecart_prix_pct": 30, "arrondi_fonds_roulement": 100}
TEMPLATES = questionnaire.calc_templates()


def run(answers, **params):
    return formulas.compute(questionnaire.formula_inputs(answers), {**PARAMS, **params}, TEMPLATES)


@pytest.fixture
def answers():
    return copy.deepcopy(FIXTURE["answers"])


def test_cout_de_revient_marge_et_taux(answers):
    p = run(answers)["produits"][0]
    assert (p["cout_revient"], p["prix_vente"], p["marge"]) == (7, 13, 6)
    assert p["taux_marge"] == pytest.approx(46.15)
    assert p["phrase"] == "Sur chaque pièce moyenne vendu à 13 USD, il vous reste 6 USD pour payer vos charges et vous rémunérer."


def test_besoin_total_et_montant_demande_de_l_exemple(answers, expected):
    r = run(answers)
    # 3 600 + 1 400 + 800 + 600 + 1 500 + 2 500 + 1 000 + 2 000 = 13 400 USD ; 13 400 − 1 400 (apport) = 12 000 USD
    assert r["besoin"]["total"] == expected["besoin_total"] == 13400
    assert r["besoin"]["materiel"] == 7900 and r["besoin"]["stock"] == 2500 and r["besoin"]["frais"] == 1000
    assert r["besoin"]["fonds_roulement"] == 2000
    assert r["besoin"]["apport"] == 1400
    assert r["besoin"]["montant_demande"] == expected["montant_demande"] == 12000
    assert r["fourchette"]["statut"] == expected["fourchette"] == "DANS_FOURCHETTE"


def test_seuil_et_resultats_mensuels_de_l_exemple(answers, expected):
    r = run(answers)
    assert r["charges_fixes"] == expected["charges_fixes"] == 1500  # 300 + 200 + 720 + 80 + 200
    assert r["seuil_unites"] == expected["seuil_unites"] == 250  # 1 500 ÷ 6
    assert r["resultat_mensuel_debut"] == expected["resultat_mensuel_debut"] == 300  # 300 × 6 − 1 500
    assert r["resultat_mensuel_6_mois"] == expected["resultat_mensuel_6_mois"] == 1200  # 450 × 6 − 1 500
    assert r["phrase_seuil"].replace(" ", " ") == expected["phrase_seuil"]
    assert r["premier_mois_couverture"] == 1


def test_plan_de_tresorerie_et_compte_d_exploitation(answers):
    r = run(answers)
    m1, m7, m24 = r["tresorerie"][0], r["tresorerie"][6], r["tresorerie"][23]
    # Encaissements = ventes × prix ; décaissements = achats de matières + charges fixes ; mois 1 : fonds de roulement.
    assert (m1["encaissements"], m1["decaissements"], m1["tresorerie_fin"]) == (3900, 3600, 2300)
    assert (m7["encaissements"], m7["decaissements"], m7["tresorerie_fin"]) == (5850, 4650, 5000)
    assert m24["tresorerie_fin"] == 2000 + 6 * 300 + 18 * 1200
    assert not r["mois_negatifs"] and not r["alertes"]
    statement = {row["mois"]: row for row in r["compte_exploitation"]}
    assert statement[1] == {
        "mois": 1,
        "ventes": 3900,
        "achats": 2100,
        "marge_brute": 1800,
        "charges_fixes": 1500,
        "dont_remuneration": 200,
        "resultat": 300,
    }
    assert statement[12]["resultat"] == statement[24]["resultat"] == 1200


def test_fonds_de_roulement_propose_au_moins_un_mois_de_charges(answers):
    answers.pop("fonds_roulement")
    r = run(answers)
    # Aucun déficit : au moins un mois de charges fixes (1 500), arrondi au-dessus.
    assert r["besoin"]["fonds_roulement_propose"] == 1500
    assert r["besoin"]["fonds_roulement"] == 1500 and not r["besoin"]["fonds_roulement_modifie"]
    assert r["besoin"]["total"] == 12900


def test_fonds_de_roulement_propose_couvre_les_deficits(answers):
    answers.pop("fonds_roulement")
    answers["produits"][0]["ventes_debut"] = 100  # résultat : 100 × 6 − 1 500 = −900 par mois pendant 6 mois
    r = run(answers)
    assert r["besoin"]["fonds_roulement_propose"] == 5400  # 6 × 900
    assert all(row["tresorerie_fin"] >= 0 for row in r["tresorerie"])
    assert r["premier_mois_couverture"] == 7
    assert r["phrase_seuil"].endswith("au début : votre projet couvre ses charges à partir du mois 7.")


def test_tresorerie_negative_signalee_avec_proposition(answers):
    answers["produits"][0]["ventes_debut"] = 100
    answers["fonds_roulement"] = 1000
    r = run(answers)
    assert r["mois_negatifs"][0] == 2  # 1 000 − 900 = 100 puis −800
    alert = r["alertes"][0]
    assert alert["code"] == "TRESORERIE_NEGATIVE" and alert["mois"] == 2
    assert r["fonds_roulement_conseille"] == 5400
    assert "augmenter le fonds de roulement à 5 400 USD" in alert["text"]
    assert any(row["negatif"] for row in r["tresorerie"])


def test_fourchette_en_dessous_et_au_dessus(answers):
    answers["materiel"] = [{"libelle": "Machine", "montant": 1000}]
    low = run(answers)
    assert low["besoin"]["montant_demande"] == 1000 + 2500 + 1000 + 2000 - 1400
    assert low["fourchette"]["statut"] == "EN_DESSOUS"
    answers["materiel"] = [{"libelle": "Machines", "montant": 40000}]
    assert run(answers)["fourchette"]["statut"] == "AU_DESSUS"
    # Bornes fixées par GCL (paramètres)
    assert run(answers, montant_max_usd=50000)["fourchette"]["statut"] == "DANS_FOURCHETTE"


def test_bornes_exactes_incluses(answers):
    answers["materiel"] = [{"libelle": "Machines", "montant": 10000 - 2500 - 1000 - 2000 + 1400}]
    assert run(answers)["besoin"]["montant_demande"] == 10000
    assert run(answers)["fourchette"]["statut"] == "DANS_FOURCHETTE"
    answers["materiel"][0]["montant"] += 15000
    assert run(answers)["besoin"]["montant_demande"] == 25000
    assert run(answers)["fourchette"]["statut"] == "DANS_FOURCHETTE"


def test_plan_en_cdf_au_taux_du_jour(answers):
    answers["devise"] = "CDF"
    for key in ("materiel", "stock", "frais"):
        for line in answers[key]:
            line["montant"] *= 2800
    answers["fonds_roulement"] *= 2800
    answers["apport_montant"] *= 2800
    assert run(answers)["fourchette"]["statut"] == "TAUX_MANQUANT"
    r = run(answers, taux_cdf_usd=2800, arrondi_fonds_roulement=100000)
    assert r["fourchette"]["montant_demande_usd"] == 12000
    assert r["fourchette"]["statut"] == "DANS_FOURCHETTE"
    assert r["fourchette"]["bornes_devise"] == {"min": 28_000_000, "max": 70_000_000}


def test_aucun_apport_exige(answers):
    answers.pop("apport_montant")
    r = run(answers)
    assert r["besoin"]["apport"] == 0 and r["besoin"]["montant_demande"] == 13400


def test_alertes_de_prix(answers):
    answers["produits"][0]["prix_vente"] = 6
    alerts = {a["code"] for a in run(answers)["produits"][0]["alertes"]}
    assert alerts == {"PRIX_SOUS_COUT", "PRIX_CONCURRENTS"}  # 6 < 7 ; |6 − 14| ÷ 14 = 57 %
    answers["produits"][0]["prix_vente"] = 13  # 7 % des 14 USD des concurrents : pas d'alerte
    assert run(answers)["produits"][0]["alertes"] == []


def test_saisonnalite_declaree(answers):
    answers["saison_varie"] = True
    answers["date_demarrage"] = "2027-08-01"
    answers["saison_coefficients"] = {"9": 200}  # rentrée scolaire : deux fois plus de ventes en septembre
    r = run(answers)
    assert r["tresorerie"][1]["encaissements"] == 2 * 3900  # mois 2 = septembre
    assert r["tresorerie"][0]["encaissements"] == 3900


def test_marge_moyenne_ponderee_plusieurs_produits(answers):
    answers["produits"].append(
        {"nom": "Broderie de logo", "unite": "Logo", "couts": [{"libelle": "Fil", "montant": 1}], "prix_vente": 3, "ventes_debut": 100}
    )
    r = run(answers)
    assert r["marge_moyenne"] == pytest.approx((6 * 300 + 2 * 100) / 400, abs=0.01)
    assert r["seuil_unites"] == 300  # 1 500 ÷ 5
    assert "300 unités par mois" in r["phrase_seuil"].replace(" ", " ")


def test_mise_en_forme():
    assert formulas.fmt_number(13400) == "13 400"
    assert formulas.fmt_number(1234567.5) == "1 234 567,5"
    assert formulas.fmt_number(-12.345) == "-12,35"
    assert formulas.ceil_safe(1.1 / 0.1) == 11
    assert formulas.plural("Pièce", 250) == "pièces"
    assert formulas.plural("Contrat mensuel", 2) == "contrats mensuels"
    assert formulas.plural("Tête de bétail", 3) == "têtes de bétail"
    assert formulas.plural("plateau d’œufs", 3) == "plateaux d’œufs"


def test_textes_verbatim():
    assert t("q.phrase_projet.help") == (
        "Ex. : « Ouvrir un atelier de couture qui fabrique des uniformes pour les écoles et les entreprises de Lubumbashi. »"
    )
    assert t("plan.s6") == "6. Mon besoin de financement"
    assert t("q.apport.help") == "Aucun apport n’est exigé. Si vous en avez un, même petit, c’est un atout pour votre projet."
