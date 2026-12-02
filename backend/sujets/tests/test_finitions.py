"""
Finitions du module Sujets : offres d'appui lues par le responsable de suivi (`GET /admin/sujets-suivi/appuis`),
libelles du questionnaire de validation dans les referentiels, filtres « statut » et « échéance » du catalogue public.
"""

import datetime

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from sujets.apport_models import ApportEngagement, EngagementStatut, Exercice
from sujets.models import ResponsableGuichet, Sujet, SujetStatut
from sujets.routage_models import NatureAppui, PropositionAppui, StatutAppui

pytestmark = pytest.mark.django_db
API = "/api/v1"
URL = f"{API}/admin/sujets-suivi/appuis"


def _offre(make_user, code: str, nature=NatureAppui.ENCADRER, statut=StatutAppui.ACTIVE, role="PROFESSOR", **extra):
    return PropositionAppui.objects.create(sujet=Sujet.objects.get(code=code), user=make_user(role), nature=nature, statut=statut, **extra)


# --- Offres d'appui ----------------------------------------------------------------------------------------------------


def test_admin_lit_toutes_les_offres_en_cours(catalogue, as_role, make_user):
    _offre(make_user, "MPE-MIN-01", message="Disponible dès janvier")
    _offre(make_user, "MPE-BOI-02", nature=NatureAppui.CONTRIBUER, role="PARTNER", contributions=["DONNEES"])
    _offre(make_user, "MPE-MIN-01", statut=StatutAppui.RETIREE)
    admin, _ = as_role("ADMIN")
    data = admin.get(URL).json()["data"]
    assert data["total"] == 2
    item = next(i for i in data["items"] if i["sujet"]["code"] == "MPE-MIN-01")
    assert item["natureLabel"] == "Se propose comme encadreur" and item["message"] == "Disponible dès janvier"
    assert item["acteur"]["email"] and item["sujet"]["guichet"] == "GCL-MVCS"
    contrib = next(i for i in data["items"] if i["nature"] == "CONTRIBUER")
    assert contrib["contributions"] == [{"value": "DONNEES", "label": "Données"}]
    # Filtres : sujet, nature, offres retirees comprises.
    assert admin.get(URL, {"sujet": "MPE-MIN-01"}).json()["data"]["total"] == 1
    assert admin.get(URL, {"sujet": "MPE-MIN-01", "statutAppui": "TOUS"}).json()["data"]["total"] == 2
    assert admin.get(URL, {"nature": "CONTRIBUER"}).json()["data"]["total"] == 1


def test_responsable_de_suivi_limite_a_ses_guichets(catalogue, guichets, make_user, login):
    _offre(make_user, "MPE-MIN-01")
    _offre(make_user, "MPE-BOI-02")
    officer = make_user("FOLLOWUP_OFFICER")
    ResponsableGuichet.objects.create(guichet=guichets["GCL-MVCS"], user=officer)
    client = login(officer, APIClient())
    data = client.get(URL).json()["data"]
    codes = {i["sujet"]["code"] for i in data["items"]}
    mvcs = set(Sujet.objects.filter(guichet__code="GCL-MVCS").values_list("code", flat=True))
    assert "MPE-MIN-01" in codes and codes <= mvcs
    assert Sujet.objects.get(code="MPE-BOI-02").guichet.code != "GCL-MVCS"
    assert client.get(URL, {"sujet": "MPE-BOI-02"}).json()["data"]["total"] == 0


@pytest.mark.parametrize("role", ["PROFESSOR", "PARTNER", "STUDENT", "COMPANY", "RESEARCH_CENTER"])
def test_offres_refusees_hors_personnel(catalogue, as_role, role):
    client, _ = as_role(role)
    assert client.get(URL).status_code == 403


def test_offres_module_ferme_404(catalogue, as_role, settings):
    admin, _ = as_role("ADMIN")
    settings.SUJETS_ENABLED = False
    response = admin.get(URL)
    assert response.status_code == 404 and response.json()["error"]["code"] == "SUJETS_DISABLED"


# --- Libelles du questionnaire -------------------------------------------------------------------------------------------


def test_referentiels_exposent_les_libelles_des_reponses(catalogue):
    data = APIClient().get(f"{API}/sujets/referentiels").json()["data"]
    par_cle = {q["cle"]: q for q in data["questionnaire"]}
    assert par_cle["q2"]["libelle"].startswith("2. Comment y répondez-vous")
    assert {"value": "OUI_FREQUENT", "label": "Oui, de façon fréquente"} in par_cle["q1"]["choix"]
    assert par_cle["q7"]["bloc"] == "C" and par_cle["q13_autre"]["libelle"] == "13. Autre frein"
    assert {c["value"] for c in par_cle["q14"]["choix"]} >= {"LETTRE_INTERET", "TUTEUR"}
    assert [e["value"] for e in data["echeances"]] == ["OUVERTE", "SOUS_7_JOURS", "SOUS_30_JOURS", "DEPASSEE", "SANS"]
    assert not any("—" in q["libelle"] for q in data["questionnaire"])


# --- Catalogue public : statut et echeance -------------------------------------------------------------------------------


def _ouvrir(code: str, limite: datetime.date, exercice: Exercice):
    sujet = Sujet.objects.get(code=code)
    Sujet.objects.filter(pk=sujet.pk).update(statut=SujetStatut.OUVERT)
    ApportEngagement.objects.create(
        sujet=sujet,
        exercice=exercice,
        statut=EngagementStatut.CONFIRME,
        apport_usd=sujet.apport_usd,
        montant=sujet.apport_usd,
        valide_le=timezone.now(),
        date_limite_candidature=limite,
    )


def _codes(**params):
    out = APIClient().get(f"{API}/sujets", {"pageSize": 100, **params}).json()["data"]
    return {i["code"]: i for i in out["items"]}, out["total"]


def test_catalogue_filtre_statut_et_echeance(catalogue):
    today = timezone.localdate()
    exercice = Exercice.objects.create(annee=2026, enveloppe_usd=10_000_000)
    _ouvrir("MPE-MIN-01", today + datetime.timedelta(days=5), exercice)
    _ouvrir("MPE-MIN-02", today + datetime.timedelta(days=20), exercice)
    _ouvrir("MPE-BOI-02", today - datetime.timedelta(days=1), exercice)

    items, total = _codes(statut="OUVERT")
    assert set(items) == {"MPE-MIN-01", "MPE-MIN-02", "MPE-BOI-02"} and total == 3
    assert items["MPE-MIN-01"]["dateLimiteCandidature"] == (today + datetime.timedelta(days=5)).isoformat()

    assert set(_codes(echeance="SOUS_7_JOURS")[0]) == {"MPE-MIN-01"}
    assert set(_codes(echeance="SOUS_30_JOURS")[0]) == {"MPE-MIN-01", "MPE-MIN-02"}
    assert set(_codes(echeance="OUVERTE")[0]) == {"MPE-MIN-01", "MPE-MIN-02"}
    assert set(_codes(echeance="DEPASSEE")[0]) == {"MPE-BOI-02"}
    sans, total_sans = _codes(echeance="SANS")
    assert "MPE-MIN-01" not in sans and total_sans == _codes()[1] - 3
    assert next(iter(sans.values()))["dateLimiteCandidature"] is None
    # Valeur inconnue : ignoree (aucun filtre).
    assert _codes(echeance="XYZ")[1] == _codes()[1]
