"""Scenarios d'acceptation A, B, J (06_Tests_acceptation.md) : communautes, inscription libre, depot et validation, etude GCL."""

import datetime

import pytest
from django.db import connection, transaction
from django.utils import timezone

from dcl import calendar
from dcl.enums import StatutEglise, StatutProjet, Tradition
from dcl.models import CodeTentative, DemandeAdhesion, Eglise, FideleEglise, FideleProfil, JournalEglise, Projet, ProjetStatutHistorique
from dcl.services import communautes
from dcl.tests.conftest import PROJET

pytestmark = pytest.mark.django_db
BASE = "/api/v1/dcl"


def _register_payload(client, eglise=None, **over):
    phone = over.pop("telephone", "+243 81 555 0101")
    code = client.post(f"{BASE}/inscription/telephone", {"telephone": phone}, format="json").json()["data"]["demoCode"]
    data = {
        "email": over.pop("email", "fidele.inscrit@test.cd"),
        "password": "MotDePasse!2026#Fidele",
        "acceptTerms": True,
        "acceptPolicies": True,
        "tradition": eglise.tradition if eglise else Tradition.CHRETIEN_DIMANCHE,
        "egliseId": str(eglise.id) if eglise else None,
        "nom": "Kabila",
        "prenom": "Grâce",
        "sexe": "F",
        "anneeNaissance": 1998,
        "telephone": phone,
        "codeSms": code,
        "commune": "Lemba",
        "ville": "Kinshasa",
        "membreDepuisAnnee": 2010,
        "responsabilite": "RESPONSABLE_DEPARTEMENT",
        "consentementDonnees": True,
    }
    data.update(over)
    return data


# --- Politiques (dossier v7.5, p. 162) : acceptation obligatoire et horodatee, comme /auth/register ---------


@pytest.mark.parametrize("value", [None, False])
def test_fidele_registration_requires_policies(client, make_church, value):
    from accounts.models import User

    eglise, _ = make_church()
    payload = _register_payload(client, eglise)
    if value is None:
        payload.pop("acceptPolicies")
    else:
        payload["acceptPolicies"] = value
    r = client.post(f"{BASE}/inscription", payload, format="json")
    assert r.status_code == 400 and "Politique anticorruption" in r.json()["error"]["message"]
    assert not User.objects.filter(email="fidele.inscrit@test.cd").exists()


def test_fidele_registration_records_policies(client, make_church):
    from politiques.models import PolicyAcceptance

    eglise, _ = make_church()
    r = client.post(f"{BASE}/inscription", _register_payload(client, eglise), format="json")
    assert r.status_code == 201, r.content
    rows = PolicyAcceptance.objects.filter(user_id=r.json()["data"]["id"])
    assert sorted(rows.values_list("policy_code", flat=True)) == ["GCL-POL-COR-2026-05", "GCL-POL-ETH-2026-02"]
    assert all(row.context == "REGISTER_DCL" and row.accepted_at for row in rows)
    from politiques.services import status

    assert status(r.json()["data"]["id"])["required"] is False


def _community_payload(client, **over):
    phone = "+243 81 555 0177"
    code = client.post(f"{BASE}/inscription/telephone", {"telephone": phone}, format="json").json()["data"]["demoCode"]
    data = {
        "tradition": Tradition.MUSULMAN_VENDREDI,
        "nom": "Mosquée test politiques",
        "denomination": "Communauté islamique",
        "ville": "Kinshasa",
        "fullName": "Imam Test",
        "telephoneCompte": phone,
        "codeSms": code,
        "email": "imam.politiques@test.cd",
        "password": "MotDePasse!2026#Imam",
        "acceptTerms": True,
        "acceptPolicies": True,
    }
    data.update(over)
    return data


def test_community_registration_requires_and_records_policies(client):
    from accounts.models import User
    from politiques.models import PolicyAcceptance

    payload = _community_payload(client)
    refused = client.post(f"{BASE}/communautes/inscription", {**payload, "acceptPolicies": False}, format="json")
    assert refused.status_code == 400 and not User.objects.filter(email="imam.politiques@test.cd").exists()
    ok = client.post(f"{BASE}/communautes/inscription", payload, format="json")
    assert ok.status_code == 201, ok.content
    user = User.objects.get(email="imam.politiques@test.cd")
    assert PolicyAcceptance.objects.filter(user=user, context="REGISTER_DCL_COMMUNITY").count() == 2


# --- A. Eglises et rattachement -------------------------------------------------------------------------


def test_a1_pending_church_is_not_listed(client, make_church):
    pending, _ = make_church(active=False, nom="Église en attente")
    active, _ = make_church(nom="Église active")
    names = [e["nom"] for e in client.get(f"{BASE}/eglises").json()["data"]]
    assert "Église active" in names and "Église en attente" not in names
    assert all("codeEglise" not in e for e in client.get(f"{BASE}/eglises").json()["data"])


def test_a2_a3_registration_with_consent_and_refusal_without(client, make_church):
    eglise, _ = make_church()
    refused = client.post(f"{BASE}/inscription", _register_payload(client, eglise, consentementDonnees=False), format="json")
    assert refused.status_code == 422 and refused.json()["error"]["code"] == "CONSENTEMENT_REQUIS"
    client.post(f"{BASE}/inscription/telephone", {"telephone": "+243815550102"}, format="json")  # nouveau code ; l'ancien a ete consomme ?
    ok = client.post(f"{BASE}/inscription", _register_payload(client, eglise, telephone="+243815550103"), format="json")
    assert ok.status_code == 201, ok.content
    profile = FideleProfil.objects.get(user__email="fidele.inscrit@test.cd")
    assert profile.user.dcl_declarations.get(jusqu_au__isnull=True).eglise_id == eglise.id


def test_a4_suspended_church_gets_no_project_and_no_fundraiser(journey, make_user):
    j = journey("VALIDE")
    communautes.set_status(j["eglise"].id, StatutEglise.SUSPENDUE, "Rapport en retard de plus de 60 jours", make_user("ADMIN").id)
    assert j["co"].post(f"{BASE}/projets/{j['projet_id']}/envoi-eglise").status_code == 409
    levee = calendar.prochaine_levee(Tradition.CHRETIEN_DIMANCHE)
    rows = j["co"].get(f"{BASE}/dimanches?tradition=CHRETIEN_DIMANCHE&annee={levee['date'].year}").json()["data"]
    levee_id = next(r["id"] for r in rows if r["type"] == "LEVEE_FONDS" and r["date"] == levee["date"].isoformat())
    names = [c["id"] for c in j["co"].get(f"{BASE}/dimanches/{levee_id}").json()["data"]["communautes"]]
    assert str(j["eglise"].id) not in names


# --- J. Inscription libre, validation au depot ----------------------------------------------------------


def test_j1_j2_free_registration_active_account_and_one_phone_one_account(client, make_church, login):
    eglise, _ = make_church()
    r = client.post(f"{BASE}/inscription", _register_payload(client, eglise), format="json")
    assert r.status_code == 201, r.content
    from accounts.models import User
    from conftest import TEST_PASSWORD  # noqa: F401  (le mot de passe de l'inscription est celui du payload)

    user = User.objects.get(email="fidele.inscrit@test.cd")
    assert user.status == "ACTIVE"
    assert client.post("/api/v1/auth/login", {"email": user.email, "password": "MotDePasse!2026#Fidele"}, format="json").status_code == 200
    board = client.get(f"{BASE}/moi/tableau-de-bord")
    assert board.status_code == 200
    # Cellule SOS-Dirigeant : numero dedie de la cellule d'ecoute (note GCL-SITE-2026-11-SM), pas le numero general.
    assert board.json()["data"]["sosDirigeant"] == "+243 999 900 057 (WhatsApp 24 h/24)"
    from rest_framework.test import APIClient

    again = APIClient().post(f"{BASE}/inscription/telephone", {"telephone": "+243 81 555 0101"}, format="json")
    assert again.status_code == 409


def test_j2_unconfirmed_phone_is_refused(client, make_church):
    eglise, _ = make_church()
    data = _register_payload(client, eglise, codeSms="000000")
    r = client.post(f"{BASE}/inscription", data, format="json")
    assert r.status_code == 422


def test_j3_declared_community_and_departments_of_the_tradition(client, make_church):
    eglise, _ = make_church()
    deps = client.get(f"{BASE}/departements?tradition=MUSULMAN_VENDREDI").json()["data"]
    assert any(d["libelle"] == "Enseignement (madrasa)" for d in deps)
    wrong = client.post(f"{BASE}/inscription", _register_payload(client, eglise, departements=[deps[0]["id"]]), format="json")
    assert wrong.status_code == 422 and wrong.json()["error"]["code"] == "DEPARTEMENT_INVALIDE"
    missing = _register_payload(client, None, telephone="+243815550199", egliseId=None)
    assert client.post(f"{BASE}/inscription", missing, format="json").json()["error"]["code"] == "COMMUNAUTE_REQUISE"
    del_resp = _register_payload(client, eglise, telephone="+243815550198")
    del_resp.pop("responsabilite")
    assert client.post(f"{BASE}/inscription", del_resp, format="json").status_code == 400


def test_b1_j4_deposit_requires_code_of_active_church(api, make_church, make_fidele):
    eglise, _ = make_church()
    fidele = make_fidele(None)  # communaute non partenaire declaree
    c, _ = api(user=fidele)
    pid = c.post(f"{BASE}/projets", PROJET, format="json").json()["data"]["id"]
    r = c.post(f"{BASE}/projets/{pid}/depot", {}, format="json")
    assert r.status_code == 422 and r.json()["error"]["code"] == "CODE_EGLISE_REQUIS"
    assert c.post(f"{BASE}/projets/{pid}/depot", {"codeEglise": "FP-DIM-KIN-9999"}, format="json").status_code == 404
    assert Projet.objects.get(id=pid).statut == StatutProjet.BROUILLON


def test_deposit_requires_verified_identity(api, make_church, make_fidele):
    eglise, _ = make_church()
    c, _ = api(user=make_fidele(eglise, verified=False))
    pid = c.post(f"{BASE}/projets", PROJET, format="json").json()["data"]["id"]
    r = c.post(f"{BASE}/projets/{pid}/depot", {"codeEglise": eglise.code_eglise}, format="json")
    assert r.status_code == 422 and r.json()["error"]["code"] == "IDENTITE_NON_VERIFIEE"


def test_code_anti_abuse_blocks_after_five_errors(api, make_church, make_fidele):
    eglise, _ = make_church()
    c, user = api(user=make_fidele(eglise))
    for _ in range(5):
        assert c.post(f"{BASE}/adhesion/verification-code", {"codeEglise": "FAUX"}, format="json").status_code == 404
    r = c.post(f"{BASE}/adhesion/verification-code", {"codeEglise": eglise.code_eglise}, format="json")
    assert r.status_code == 429
    assert CodeTentative.objects.filter(user=user, reussie=False).count() == 5


def test_change_of_community_must_be_confirmed(api, make_church, make_fidele):
    declared, _ = make_church()
    other, _ = make_church()
    c, user = api(user=make_fidele(declared))
    pid = c.post(f"{BASE}/projets", PROJET, format="json").json()["data"]["id"]
    assert c.post(f"{BASE}/projets/{pid}/depot", {"codeEglise": other.code_eglise}, format="json").status_code == 409
    r = c.post(f"{BASE}/projets/{pid}/depot", {"codeEglise": other.code_eglise, "confirmerChangementCommunaute": True}, format="json")
    assert r.status_code == 200 and r.json()["data"]["statut"] == "ATTENTE_COMMUNAUTE"
    assert user.dcl_declarations.get(jusqu_au__isnull=True).eglise_id == other.id


def test_j5_reminder_escalation_and_never_auto_validated(journey):
    from dcl.tasks import watch_requests

    j = journey("ATTENTE_COMMUNAUTE")
    demande = DemandeAdhesion.objects.get(id=j["demande_id"])
    assert demande.echeance_le - demande.soumise_le == datetime.timedelta(days=5)
    DemandeAdhesion.objects.filter(id=demande.id).update(soumise_le=timezone.now() - datetime.timedelta(days=3, minutes=1))
    watch_requests()
    demande.refresh_from_db()
    assert demande.relance_le is not None and demande.statut == "EN_ATTENTE"
    DemandeAdhesion.objects.filter(id=demande.id).update(echeance_le=timezone.now() - datetime.timedelta(minutes=1))
    watch_requests()
    demande.refresh_from_db()
    assert demande.statut == "ESCALADE" and demande.decide_par_id is None
    assert Projet.objects.get(id=j["projet_id"]).statut == StatutProjet.ATTENTE_COMMUNAUTE


def test_j6_validation_submits_and_refusal_returns_to_draft_with_reason(journey):
    j = journey("ATTENTE_COMMUNAUTE")
    url = f"{BASE}/eglises/{j['eglise'].id}/demandes/{j['demande_id']}/decision"
    assert j["cp"].post(url, {"decision": "REFUSER"}, format="json").status_code == 422
    r = j["cp"].post(url, {"decision": "REFUSER", "motifRefus": "Inconnu de la communauté"}, format="json")
    assert r.status_code == 200
    detail = j["cf"].get(f"{BASE}/projets/{j['projet_id']}").json()["data"]
    assert detail["statut"] == "BROUILLON" and "Inconnu" in detail["motifRetour"]
    # Nouveau depot, cette fois valide.
    j["cf"].post(f"{BASE}/projets/{j['projet_id']}/depot", {"codeEglise": j["eglise"].code_eglise}, format="json")
    d2 = j["cp"].get(f"{BASE}/eglises/{j['eglise'].id}/demandes?statut=EN_ATTENTE").json()["data"][0]["id"]
    r = j["cp"].post(f"{BASE}/eglises/{j['eglise'].id}/demandes/{d2}/decision", {"decision": "RECOMMANDER"}, format="json")
    assert r.json()["data"]["projetStatut"] == "SOUMIS"
    assert FideleEglise.objects.filter(user=j["fidele"], eglise=j["eglise"], jusqu_au__isnull=True).exists()


def test_j7_validated_member_deposits_again_without_code(journey):
    j = journey("SOUMIS")
    pid = j["cf"].post(f"{BASE}/projets", {**PROJET, "titre": "Deuxième projet"}, format="json").json()["data"]["id"]
    r = j["cf"].post(f"{BASE}/projets/{pid}/depot", {}, format="json")
    assert r.status_code == 200 and r.json()["data"]["statut"] == "SOUMIS"


def test_j8_j9_ambassador_rules(journey, api, add_role, make_fidele, make_user):
    j = journey("SOUMIS")
    eglise = j["eglise"]
    url = f"{BASE}/eglises/{eglise.id}/ambassadeurs"
    # J9 : un membre non valide ne peut pas etre designe.
    stranger = make_fidele(eglise)
    assert j["cp"].put(url, {"titulaireId": str(stranger.id)}, format="json").status_code == 422
    # Le fidele valide (identite verifiee) peut l'etre.
    r = j["cp"].put(url, {"titulaireId": str(j["fidele"].id)}, format="json")
    assert r.status_code == 200, r.content
    ca, _ = api(user=j["fidele"])
    ca.post(f"{BASE}/eglises/{eglise.id}/charte-ambassadeur")
    # J9 : seul le pasteur designe.
    assert ca.put(url, {"suppleantId": str(j["pasteur"].id)}, format="json").status_code == 403
    # J8 : l'Ambassadeur ne valide pas sa propre demande.
    pid = j["cf"].post(f"{BASE}/projets", {**PROJET, "titre": "Projet de l'Ambassadeur"}, format="json").json()["data"]["id"]
    FideleEglise.objects.filter(user=j["fidele"]).update(jusqu_au=timezone.now())  # retire pour forcer une nouvelle demande
    ca.post(f"{BASE}/projets/{pid}/depot", {"codeEglise": eglise.code_eglise}, format="json")
    own = DemandeAdhesion.objects.get(projet_id=pid)
    assert ca.post(f"{BASE}/eglises/{eglise.id}/demandes/{own.id}/decision", {"decision": "RECOMMANDER"}, format="json").status_code == 403


def test_j10_decisions_are_journaled_with_author_and_role(journey):
    j = journey("SOUMIS")
    entry = JournalEglise.objects.get(eglise=j["eglise"], action="RECOMMANDATION")
    assert entry.auteur_id == j["pasteur"].id and entry.auteur_role == "PASTEUR"
    with pytest.raises(Exception), transaction.atomic(), connection.cursor() as cursor:  # noqa: B017 - ajout seul impose par la base
        cursor.execute("UPDATE dcl_journal_eglise SET action = 'X'")


def test_j11_code_renewal_keeps_members_and_pending_requests(journey):
    j = journey("ATTENTE_COMMUNAUTE")
    old = j["eglise"].code_eglise
    r = j["cp"].post(f"{BASE}/eglises/{j['eglise'].id}/code")
    assert r.status_code == 200 and r.json()["data"]["codeEglise"] != old
    assert DemandeAdhesion.objects.get(id=j["demande_id"]).statut == "EN_ATTENTE"
    ok = j["cp"].post(f"{BASE}/eglises/{j['eglise'].id}/demandes/{j['demande_id']}/decision", {"decision": "RECOMMANDER"}, format="json")
    assert ok.status_code == 200


def test_j13_pending_at_closing_goes_to_next_quarter(journey, monkeypatch):
    j = journey("ATTENTE_COMMUNAUTE")
    levee = calendar.prochaine_levee(Tradition.CHRETIEN_DIMANCHE)
    after_closing = levee["cloture_soumissions"] + datetime.timedelta(days=1)
    monkeypatch.setattr(calendar, "today", lambda: after_closing)
    j["cp"].post(f"{BASE}/eglises/{j['eglise'].id}/demandes/{j['demande_id']}/decision", {"decision": "RECOMMANDER"}, format="json")
    assert Projet.objects.get(id=j["projet_id"]).trimestre_collecte != levee["trimestre"]


def test_j14_fidele_dashboard_shows_only_own_data(journey, api, make_fidele):
    j = journey("ENVOYE_EGLISE")
    other, _ = api(user=make_fidele(j["eglise"]))
    data = other.get(f"{BASE}/moi/tableau-de-bord").json()["data"]
    assert data["projets"] == []
    assert [p["id"] for p in data["projetsASoutenir"]] == [j["projet_id"]]
    assert other.get(f"{BASE}/projets/{j['projet_id']}").status_code == 404


# --- B. Projets ---------------------------------------------------------------------------------------


def test_b2_sending_a_non_validated_project_is_refused(journey):
    j = journey("SOUMIS")
    assert j["co"].post(f"{BASE}/projets/{j['projet_id']}/envoi-eglise").status_code == 409


def test_b3_rework_gives_reason_and_allows_resubmission(journey):
    j = journey("SOUMIS")
    r = j["co"].post(
        f"{BASE}/projets/{j['projet_id']}/avis",
        {"decision": "A_RETRAVAILLER", "absencePreteNom": True, "commentaire": "Préciser le marché."},
        format="json",
    )
    assert r.status_code == 201
    detail = j["cf"].get(f"{BASE}/projets/{j['projet_id']}").json()["data"]
    assert detail["statut"] == "A_RETRAVAILLER" and detail["motifRetour"] == "Préciser le marché."
    assert j["cf"].patch(f"{BASE}/projets/{j['projet_id']}", {"marcheVise": "Écoles et paroisses"}, format="json").status_code == 200
    assert j["cf"].post(f"{BASE}/projets/{j['projet_id']}/depot", {}, format="json").json()["data"]["statut"] == "SOUMIS"


def test_b4_sent_after_closing_goes_to_next_quarter(journey, monkeypatch):
    j = journey("VALIDE")
    levee = calendar.prochaine_levee(Tradition.CHRETIEN_DIMANCHE)
    monkeypatch.setattr(calendar, "today", lambda: levee["cloture_soumissions"] + datetime.timedelta(days=1))
    data = j["co"].post(f"{BASE}/projets/{j['projet_id']}/envoi-eglise").json()["data"]
    assert data["trimestreCollecte"] != levee["trimestre"]
    assert data["referenceCollecte"].startswith("DCL-KIN-")


def test_b5_every_status_change_is_historised(journey):
    j = journey("ENVOYE_EGLISE")
    rows = list(ProjetStatutHistorique.objects.filter(projet_id=j["projet_id"]).order_by("le"))
    assert [r.vers for r in rows] == ["BROUILLON", "ATTENTE_COMMUNAUTE", "SOUMIS", "EN_ETUDE", "VALIDE", "ENVOYE_EGLISE"]
    assert all(r.le for r in rows) and rows[-1].par_id is not None


def test_forbidden_transition_is_409(journey):
    j = journey("SOUMIS")
    assert j["co"].post(f"{BASE}/projets/{j['projet_id']}/statut", {"vers": "FINANCE"}, format="json").status_code == 409


def test_excluded_activity_cannot_be_presented(api, make_church, make_fidele):
    eglise, _ = make_church(activites_exclues=["Textile"])
    c, _ = api(user=make_fidele(eglise))
    pid = c.post(f"{BASE}/projets", PROJET, format="json").json()["data"]["id"]
    assert c.post(f"{BASE}/projets/{pid}/depot", {"codeEglise": eglise.code_eglise}, format="json").json()["error"]["code"] == "ACTIVITE_EXCLUE"


def test_business_plan_hook(api, make_church, make_fidele, officer, monkeypatch):
    import uuid

    from dcl_assistant import integration

    eglise, pasteur = make_church()
    fidele = make_fidele(eglise)
    c, _ = api(user=fidele)
    # Plan inconnu ou d'un autre compte : refuse par l'assistant (404).
    assert c.post(f"{BASE}/projets", {**PROJET, "businessPlanId": str(uuid.uuid4())}, format="json").status_code == 404
    calls = []
    monkeypatch.setattr(integration, "plan_for_submission", lambda plan_id, owner_id: calls.append(("check", str(plan_id))) or {})
    monkeypatch.setattr(integration, "link_to_project", lambda plan_id, owner_id, project_ref: calls.append(("link", project_ref)) or {})
    monkeypatch.setattr(integration, "request_rework", lambda plan_id, remarks, reviewer_id: calls.append(("rework", remarks["fiche"])) or {})
    monkeypatch.setattr(integration, "study_payload", lambda plan_id: {"grille": "ok"})
    plan = str(uuid.uuid4())
    data = c.post(f"{BASE}/projets", {**PROJET, "businessPlanId": plan}, format="json").json()["data"]
    assert data["businessPlanId"] == plan and data["lienPlanAffaires"] == "/foi-et-prosperite/espace/plan-affaires"
    c.post(f"{BASE}/projets/{data['id']}/depot", {"codeEglise": eglise.code_eglise}, format="json")
    cp, _ = api(user=pasteur)
    demande = cp.get(f"{BASE}/eglises/{eglise.id}/demandes").json()["data"][0]["id"]
    cp.post(f"{BASE}/eglises/{eglise.id}/demandes/{demande}/decision", {"decision": "RECOMMANDER"}, format="json")
    co, _ = officer
    assert co.get(f"{BASE}/projets/{data['id']}").json()["data"]["planAffaires"] == {"grille": "ok"}
    co.post(
        f"{BASE}/projets/{data['id']}/avis",
        {"decision": "A_RETRAVAILLER", "absencePreteNom": True, "commentaire": "Revoir le budget."},
        format="json",
    )
    assert calls == [("check", plan), ("link", f"DCL-PRJ-{data['id']}"), ("rework", "Revoir le budget.")]


def test_church_activation_assigns_code(make_church):
    eglise, _ = make_church(ville="Kinshasa")
    assert eglise.code_eglise.startswith("FP-DIM-KIN-") and Eglise.objects.get(id=eglise.id).statut == "ACTIVE"
