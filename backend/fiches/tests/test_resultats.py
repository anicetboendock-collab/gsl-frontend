"""Resultats du Programme : aucun chiffre invente, methode et limites toujours publiees, aucun montant, cache."""

import json

import pytest

from fiches import resultats

pytestmark = pytest.mark.django_db
URL = "/api/v1/fiches/resultats"


@pytest.mark.parametrize("enabled", [True, False])
def test_empty_database_publishes_no_invented_figure(client, settings, enabled):
    settings.SUJETS_ENABLED = enabled
    response = client.get(URL)
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["periode"] and data["perimetre"]
    assert len(data["indicateurs"]) == 10
    for indicator in data["indicateurs"]:
        assert indicator["valeur"] is None, indicator
        assert indicator["statut"] in ("EN_CONSTITUTION", "A_VENIR")
        assert indicator["message"] in ("Données en cours de constitution.", "Publication à venir.")
        assert len(indicator["methode"]) > 40 and indicator["limites"] and indicator["source"]
        assert all(d["valeur"] is None for d in indicator["details"])
    by_key = {i["cle"]: i for i in data["indicateurs"]}
    assert by_key["valeur_achats"]["statut"] == "A_VENIR"
    text = json.dumps(data, ensure_ascii=False)
    assert "USD" not in text and "$" not in text and "CDF" not in text


def test_counts_real_data_and_excludes_the_sensitive_guichet(client, settings, guichets, make_published_problem, make_sujet, confirm_by_buyer):
    settings.SUJETS_ENABLED = True
    make_published_problem(guichets["GCL-MVCS"])
    make_published_problem(guichets["GCL-DSEC"], title="Besoin non publié")
    sujet = make_sujet(guichets["GCL-MVCS"], statut="VALIDE")
    confirm_by_buyer(sujet)
    data = client.get(URL).json()["data"]
    besoins = next(i for i in data["indicateurs"] if i["cle"] == "besoins")
    assert besoins["statut"] == "PUBLIE" and besoins["valeur"] == 2
    details = {d["label"]: d["valeur"] for d in besoins["details"]}
    assert details["Problématiques publiées par des donneurs d'ordre"] == 1
    assert details["dont sujets confirmés par un acheteur (validation vérifiée)"] == 1


def test_results_are_cached(client, settings, guichets, make_published_problem):
    settings.SUJETS_ENABLED = False
    first = client.get(URL).json()["data"]
    make_published_problem(guichets["GCL-MVCS"])
    assert client.get(URL).json()["data"] == first
    resultats.clear_cache()
    besoins = next(i for i in client.get(URL).json()["data"]["indicateurs"] if i["cle"] == "besoins")
    assert besoins["valeur"] == 1
