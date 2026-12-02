"""Chaine besoin-capacite d'un guichet : sources, statut de confirmation, repli sans module Sujets, guichet DSEC."""

import pytest

pytestmark = pytest.mark.django_db


def _chain(client, slug):
    response = client.get(f"/api/v1/fiches/guichets/{slug}")
    assert response.status_code == 200, response.content
    return response.json()["data"]


def test_without_sujets_module_only_problems_and_tdr(client, settings, guichets, make_published_problem, make_sujet):
    settings.SUJETS_ENABLED = False
    make_published_problem(guichets["GCL-MVCS"])
    make_sujet(guichets["GCL-MVCS"])
    data = _chain(client, "gcl-mvcs")
    assert data["sujetsActifs"] is False and data["offreLocale"] is None
    assert [b["source"] for b in data["besoins"]["confirmes"]] == ["PROBLEME"]
    assert data["besoins"]["pistes"] == [] and all(b["lien"] is None for b in data["besoins"]["confirmes"])
    assert data["tdr"]["reference"] == "TDR-GCL-MVCS-2026" and data["tdr"]["objectifs"]
    assert {b["confirmation"] for b in data["besoins"]["pistesTdr"]} == {"PISTE"}
    assert data["misAJourLe"]


def test_sujet_is_a_lead_until_a_buyer_validation_is_confirmed(client, settings, guichets, make_sujet, confirm_by_buyer):
    settings.SUJETS_ENABLED = True
    lead = make_sujet(guichets["GCL-MVCS"], code="MPE-MIN-01")
    confirmed = make_sujet(guichets["GCL-MVCS"], code="MPE-MIN-02", statut="VALIDE")
    confirm_by_buyer(confirmed)
    rejected = make_sujet(guichets["GCL-MVCS"], code="MPE-MIN-03", statut="VALIDATION_RECUE")
    confirm_by_buyer(rejected, decision="REJETEE")
    besoins = _chain(client, "gcl-mvcs")["besoins"]
    assert [b["reference"] for b in besoins["confirmes"]] == ["MPE-MIN-02"]
    assert {b["reference"] for b in besoins["pistes"]} == {lead.code, rejected.code}
    assert besoins["confirmes"][0]["confirmationLabel"] == "Besoin confirmé par un acheteur"
    assert besoins["pistes"][0]["confirmationLabel"] == "Piste à confirmer"


def test_local_offer_is_masked_below_three(client, settings, guichets, make_sujet, make_user):
    from sujets.capacite_models import ManifestationCapacite

    settings.SUJETS_ENABLED = True
    sujet = make_sujet(guichets["GCL-MVCS"], statut="OUVERT")
    ManifestationCapacite.objects.create(sujet=sujet, user=make_user("SME"), description="Atelier d'usinage")
    offre = _chain(client, "gcl-mvcs")["offreLocale"]
    assert offre["mpmeDeclarees"] is None and offre["masque"] is True
    for _ in range(2):
        ManifestationCapacite.objects.create(sujet=sujet, user=make_user("SME"), description="Atelier d'usinage")
    assert _chain(client, "gcl-mvcs")["offreLocale"]["mpmeDeclarees"] == 3


def test_responsable_is_shown_as_a_function_only(client, guichets, make_user):
    from sujets.models import ResponsableGuichet

    data = _chain(client, "gcl-mvcs")
    assert data["responsable"]["designe"] is False and "Incubateur" in data["responsable"]["fonction"]
    user = make_user("FOLLOWUP_OFFICER", email="personne@test.cd", full_name="Nom Personnel")
    ResponsableGuichet.objects.create(guichet=guichets["GCL-MVCS"], user=user)
    data = _chain(client, "GCL-MVCS")
    assert data["responsable"]["fonction"] == "Responsable de suivi et validation du guichet GCL-MVCS"
    text = str(data)
    assert "personne@test.cd" not in text and "Nom Personnel" not in text
    assert data["responsable"]["contactPath"].startswith("/signaler-une-fiche?page=/guichets/gcl-mvcs")


def test_dsec_shows_general_information_only(client, settings, guichets, make_sujet):
    settings.SUJETS_ENABLED = True
    make_sujet(guichets["GCL-DSEC"], code="DSEC-TST-01")
    data = _chain(client, "gcl-dsec")
    assert data["besoins"] is None and data["offreLocale"] is None and data["opportunites"] is None
    assert any("non létaux" in d for d in data["gouvernance"]["dispositions"])
    rows = {r["code"]: r for r in client.get("/api/v1/fiches/guichets").json()["data"]}
    assert len(rows) == 12
    assert rows["GCL-DSEC"]["besoinsConfirmes"] is None and rows["GCL-DSEC"]["misAJourLe"]
    assert rows["GCL-MVCS"]["besoinsConfirmes"] == 0


def test_unknown_guichet_is_404(client, guichets):
    assert client.get("/api/v1/fiches/guichets/inconnu").status_code == 404
