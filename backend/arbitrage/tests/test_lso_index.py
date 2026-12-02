"""
Index public LSO (specification GCL-LSO-2026-01-DEV, tests de recette T1 a T14 ; precision du client du 12 novembre 2026) :
activation manuelle a double validation jamais avant le 30 juin 2028 a 00 h 00 (Kinshasa), repetition sans effet
public, regles de publication, numerotation, verification par numero, export CSV.
"""
import csv
import io
from datetime import date, datetime

import pytest
from rest_framework.test import APIClient

from arbitrage import lso
from arbitrage.models import (
    AttestationCounter,
    Decision,
    DecisionHistory,
    IndexActivation,
    PlatformSetting,
)
from core.models import AuditLog

pytestmark = pytest.mark.django_db
API = "/api/v1/arbitrage"
EVE = datetime(2028, 6, 29, 20, 0, tzinfo=lso.KINSHASA)
JUST_BEFORE = datetime(2028, 6, 29, 23, 59, 59, tzinfo=lso.KINSHASA)
OPENING = datetime(2028, 6, 30, 0, 0, tzinfo=lso.KINSHASA)
AFTER = datetime(2028, 7, 10, 10, 0, tzinfo=lso.KINSHASA)


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


@pytest.fixture
def at(monkeypatch):
    """`at(datetime)` : fige l'horloge du module LSO."""

    def _at(moment):
        monkeypatch.setattr(lso, "_now", lambda: moment)

    return _at


@pytest.fixture
def internal(make_user, login):
    """Compte interne connecte, double authentification activee (lue en base a chaque appel)."""

    def _make(role, mfa=True):
        user = make_user(role)
        c = login(user, APIClient())
        if mfa:
            type(user).objects.filter(id=user.id).update(mfa_enabled=True)
        return c, user

    return _make


@pytest.fixture
def coordination(internal):
    return internal("ADMIN"), internal("ADMIN")


def open_index():
    PlatformSetting.objects.update_or_create(key=lso.PUBLISHED_KEY, defaults={"value": True})


@pytest.fixture
def dossier(internal, make_user, entity_of, scored):
    """`dossier(pillars, total, ...)` : decision rendue par le Comite, dossier LSO saisi (brouillon)."""
    committee_c, _ = internal("LSO_COMMITTEE")

    def _make(pillars=(18, 17, 18, 17, 19), total=None, clause=False, name="Kamoto Mining SA", site="Concession de Kolwezi", owner=None):
        if owner is None:
            owner = make_user("PRINCIPAL")
        entity = entity_of(owner, name=name)
        for code in ("IIAC", "PCL", "IAC"):
            scored(entity, code)
        decision = ok(committee_c.post(f"{API}/entites/{entity.id}/decisions", {"period": "2026"}, format="json"), 201)
        payload = {"site": site, "province": "Lualaba", "lsoSector": "MINES", "eliminatoryClause": clause}
        if pillars:
            payload |= {"pillarNotes": list(pillars), "totalNote": sum(pillars) if total is None else total}
        return ok(committee_c.patch(f"{API}/decisions/{decision['id']}/dossier-lso", payload, format="json")), owner

    _make.committee = committee_c
    return _make


def decide(committee_c, decision_id, notified=date(2028, 5, 1), decided=date(2028, 6, 5)):
    ok(committee_c.post(f"{API}/decisions/{decision_id}/notifier-projet", {"notifiedOn": str(notified)}, format="json"))
    reasons = "Decision motivee du Comite apres contradiction."
    ok(committee_c.post(f"{API}/decisions/{decision_id}/decision-comite", {"decidedOn": str(decided), "reasons": reasons}, format="json"))
    return ok(committee_c.post(f"{API}/decisions/{decision_id}/valider-comite"))


# --- Activation : jamais automatique, jamais avant le 30 juin 2028, double validation ------------------------------------


def test_index_is_closed_by_default_and_never_opens_by_itself(client, at):
    at(datetime(2029, 1, 1, tzinfo=lso.KINSHASA))
    data = ok(client.get(f"{API}/index"))
    assert data["published"] is False and data["items"] == [] and data["openingAt"].startswith("2028-06-30T00:00:00+01:00")
    # Meme le parametre force a vrai ne publie rien avant la date (double garde).
    at(JUST_BEFORE)
    open_index()
    assert lso.index_published() is False


def test_activation_is_refused_before_opening_through_the_api(coordination, at):
    (a_c, _), _ = coordination
    at(JUST_BEFORE)
    refused = a_c.post(f"{API}/index/activation", {"action": "ACTIVATE"}, format="json")
    assert refused.status_code == 409 and "30 juin 2028" in refused.json()["error"]["message"]
    assert ok(a_c.get(f"{API}/index/activation"))["activationAllowed"] is False
    assert not IndexActivation.objects.exists()


def test_activation_needs_a_second_distinct_coordination_account(coordination, internal, client, at):
    (a_c, a), (b_c, b) = coordination
    at(OPENING)
    pending = ok(a_c.post(f"{API}/index/activation", {"action": "ACTIVATE"}, format="json"), 201)
    assert pending["status"] == "PENDING"
    assert ok(client.get(f"{API}/index"))["published"] is False  # T4 : en attente de la seconde validation

    # Le demandeur ne confirme pas lui-meme ; un compte sans double authentification non plus.
    assert a_c.post(f"{API}/index/activation/{pending['id']}/confirmer").status_code == 403
    no_mfa_c, _ = internal("ADMIN", mfa=False)
    refused = no_mfa_c.post(f"{API}/index/activation/{pending['id']}/confirmer")
    assert refused.status_code == 403 and refused.json()["error"]["code"] == "MFA_REQUIRED"
    regulator_c, _ = internal("REGULATOR")
    assert regulator_c.post(f"{API}/index/activation/{pending['id']}/confirmer").status_code == 403

    confirmed = ok(b_c.post(f"{API}/index/activation/{pending['id']}/confirmer"))
    assert confirmed["status"] == "CONFIRMED" and confirmed["confirmedByName"] == b.full_name
    assert ok(client.get(f"{API}/index"))["published"] is True
    entry = IndexActivation.objects.get(id=pending["id"])
    assert (entry.requested_by_id, entry.confirmed_by_id) == (a.id, b.id) and entry.confirmed_at
    assert AuditLog.objects.filter(action="arbitrage.index_action_confirmed", resource_id=entry.id).exists()


def test_deactivation_requires_a_reason_and_the_same_double_validation(coordination, client, at):
    (a_c, _), (b_c, _) = coordination
    at(AFTER)
    open_index()
    assert a_c.post(f"{API}/index/activation", {"action": "DEACTIVATE"}, format="json").status_code == 400
    reason = "Erreur constatee sur plusieurs fiches."
    pending = ok(a_c.post(f"{API}/index/activation", {"action": "DEACTIVATE", "reason": reason}, format="json"), 201)
    assert ok(client.get(f"{API}/index"))["published"] is True
    ok(b_c.post(f"{API}/index/activation/{pending['id']}/confirmer"))
    assert ok(client.get(f"{API}/index"))["published"] is False
    journal = ok(a_c.get(f"{API}/index/activation"))["journal"]
    assert journal[0]["action"] == "DEACTIVATE" and journal[0]["reason"].startswith("Erreur")


def test_pending_request_expires_and_can_be_cancelled(coordination, at):
    (a_c, _), (b_c, _) = coordination
    at(OPENING)
    first = ok(a_c.post(f"{API}/index/activation", {"action": "ACTIVATE"}, format="json"), 201)
    assert a_c.post(f"{API}/index/activation", {"action": "ACTIVATE"}, format="json").status_code == 409  # une seule en attente
    ok(b_c.post(f"{API}/index/activation/{first['id']}/annuler"))
    second = ok(a_c.post(f"{API}/index/activation", {"action": "ACTIVATE"}, format="json"), 201)
    at(OPENING + lso.PENDING_TTL)
    assert b_c.post(f"{API}/index/activation/{second['id']}/confirmer").status_code == 409
    assert IndexActivation.objects.get(id=second["id"]).status == "EXPIRED"
    assert lso.index_published() is False


# --- Repetition : meme geste, aucun effet public --------------------------------------------------------------------------


def test_rehearsal_on_the_eve_publishes_nothing(coordination, dossier, internal, client, at):
    (a_c, _), (b_c, _) = coordination
    at(EVE)
    decision, _ = dossier()
    decide(dossier.committee, decision["id"])

    pending = ok(a_c.post(f"{API}/index/activation", {"action": "REHEARSAL_START"}, format="json"), 201)
    assert a_c.post(f"{API}/index/activation/{pending['id']}/confirmer").status_code == 403  # deux comptes, comme le jour J
    ok(b_c.post(f"{API}/index/activation/{pending['id']}/confirmer"))
    state = ok(a_c.get(f"{API}/index/activation"))
    assert state["rehearsal"] is True and state["published"] is False

    # Public : rien ne change (page « avant publication », verification fermee, aucun export).
    public = ok(client.get(f"{API}/index"))
    assert public["published"] is False and public["items"] == [] and public["total"] == 0
    assert client.get(f"{API}/index/export").status_code == 409
    # Comptes internes : apercu de ce que l'index montrerait, sans numero.
    preview = ok(a_c.get(f"{API}/index/apercu"))
    assert preview["rehearsal"] is True and [i["entityName"] for i in preview["items"]] == ["Kamoto Mining SA"]
    assert preview["items"][0]["attestationNumber"] is None
    assert ok(dossier.committee.get(f"{API}/index/apercu"))["items"]
    principal_c, _ = internal("PRINCIPAL")
    assert principal_c.get(f"{API}/index/apercu").status_code == 403
    assert client.get(f"{API}/index/apercu").status_code == 401
    # Ni publication, ni numero, ni courriel.
    assert a_c.post(f"{API}/decisions/{decision['id']}/publier").status_code == 409
    assert not AttestationCounter.objects.exists() and not Decision.objects.filter(attestation_number__isnull=False).exists()
    assert not PlatformSetting.objects.filter(key=lso.ALERT_SENT_KEY).exists()

    at(EVE.replace(hour=22))
    ended = ok(a_c.post(f"{API}/index/activation", {"action": "REHEARSAL_END"}, format="json"), 201)
    assert ended["status"] == "CONFIRMED"
    assert a_c.get(f"{API}/index/apercu").status_code == 409
    assert [e["action"] for e in ok(a_c.get(f"{API}/index/activation"))["journal"]] == ["REHEARSAL_END", "REHEARSAL_START"]
    # Le jour J, l'activation reste soumise a la date et a la double validation.
    assert a_c.post(f"{API}/index/activation", {"action": "ACTIVATE"}, format="json").status_code == 409


# --- Regles de publication ------------------------------------------------------------------------------------------------


def test_publication_rules_contradiction_sum_and_numbering(coordination, dossier, at):
    (a_c, _), _ = coordination
    committee = dossier.committee
    at(AFTER)
    open_index()
    first, _ = dossier()
    # T5 : projet notifie il y a 29 jours : ni decision du Comite, ni publication.
    ok(committee.post(f"{API}/decisions/{first['id']}/notifier-projet", {"notifiedOn": "2028-06-11"}, format="json"))
    early = committee.post(f"{API}/decisions/{first['id']}/decision-comite", {"decidedOn": "2028-07-10", "reasons": "x" * 30}, format="json")
    assert early.status_code == 409 and early.json()["error"]["message"] == "Délai de contradiction non écoulé"
    Decision.objects.filter(id=first["id"]).update(stage="DECIDED", committee_decided_on=date(2028, 7, 10), committee_validated_at=AFTER)
    refused = a_c.post(f"{API}/decisions/{first['id']}/publier")
    assert refused.status_code == 409 and refused.json()["error"]["message"] == "Délai de contradiction non écoulé"
    Decision.objects.filter(id=first["id"]).update(project_notified_on=date(2028, 5, 1), committee_decided_on=date(2028, 6, 5))
    assert lso.publication_blockers(Decision.objects.get(id=first["id"])) == []

    # T6 : somme des piliers differente de la note totale (refusee a l'enregistrement, et a la publication).
    second, _ = dossier(name="Ruashi Mining", site="Usine de Ruashi")
    bad = committee.patch(f"{API}/decisions/{second['id']}/dossier-lso", {"pillarNotes": [18, 17, 18, 17, 19], "totalNote": 90}, format="json")
    assert bad.status_code == 400
    decide(committee, second["id"])
    Decision.objects.filter(id=second["id"]).update(total_note=90)
    assert a_c.post(f"{API}/decisions/{second['id']}/publier").status_code == 409
    Decision.objects.filter(id=second["id"]).update(total_note=89)

    # Numerotation : attribuee par le systeme, sequentielle par annee de decision.
    one = ok(a_c.post(f"{API}/decisions/{first['id']}/publier"))
    two = ok(a_c.post(f"{API}/decisions/{second['id']}/publier"))
    assert (one["attestationNumber"], two["attestationNumber"]) == ("GCL-LSO-2028-00001", "GCL-LSO-2028-00002")
    assert two["validUntil"] == "2030-06-05" and two["attestationStatus"] == "IN_FORCE"
    assert a_c.post(f"{API}/decisions/{first['id']}/publier").status_code == 409
    # Le Comite ne publie pas : c'est la Coordination Generale.
    assert committee.post(f"{API}/decisions/{second['id']}/publier").status_code == 403


def test_eliminatory_clause_and_classes_c_d_are_never_published(coordination, dossier, client, login, at):
    (a_c, _), _ = coordination
    at(AFTER)
    open_index()
    # T7 : clause eliminatoire -> classe D, LSO non attestee, visible de l'entreprise seule.
    clause, owner = dossier(pillars=None, clause=True, name="Prete-Nom SARL")
    assert clause["classification"] == "D" and clause["decisionLabel"] == "LSO non attestée"
    decide(dossier.committee, clause["id"])
    # T7 bis : classe C (et D) refusee par l'API, sans numero.
    weak, _ = dossier(pillars=(10, 10, 10, 10, 10), name="Fragile Mining")
    assert weak["classification"] == "C"
    decide(dossier.committee, weak["id"])
    for d in (clause, weak):
        refused = a_c.post(f"{API}/decisions/{d['id']}/publier")
        assert refused.status_code == 409 and "jamais publiées" in refused.json()["error"]["message"]
    assert not Decision.objects.filter(attestation_number__isnull=False).exists()
    # Regle d'equilibre : 85 sans pilier a 10 -> pas de classe A.
    balanced, _ = dossier(pillars=(20, 20, 20, 20, 9), name="Desequilibre SA")
    assert balanced["classification"] == "B"

    # L'entreprise voit sa decision D dans son tableau de bord ; le public ne voit rien (index, CSV).
    seen = ok(login(owner, APIClient()).get(f"{API}/decisions/{clause['id']}"))
    assert seen["classification"] == "D" and seen["eliminatoryClause"] is True
    assert ok(client.get(f"{API}/index", {"historique": "1"}))["items"] == []
    assert client.get(f"{API}/index/export").content.decode("utf-8-sig").count("\n") == 1  # en-tete seul


def test_verification_never_reveals_unpublished_files_and_serves_the_pdf(coordination, dossier, client, at):
    (a_c, _), _ = coordination
    at(AFTER)
    open_index()
    published, _ = dossier()
    decide(dossier.committee, published["id"])
    number = ok(a_c.post(f"{API}/decisions/{published['id']}/publier"))["attestationNumber"]
    pending, _ = dossier(name="En Contradiction SA")
    ok(dossier.committee.post(f"{API}/decisions/{pending['id']}/notifier-projet", {"notifiedOn": "2028-07-01"}, format="json"))

    # T8 : numero publie et en vigueur.
    data = ok(client.get(f"{API}/verification/{number}"))
    assert data["status"] == "IN_FORCE" and data["decision"] == "LSO attestée" and [p["note"] for p in data["pillars"]] == [18, 17, 18, 17, 19]
    assert data["history"][0]["kind"] == "PUBLICATION"
    assert "fileNumber" not in data and "indicatorNotes" not in data
    pdf = client.get(f"{API}/verification/{number}/synthese")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    # T9 : un dossier en contradiction (ou un numero inconnu) recoit la meme reponse.
    unknown = client.get(f"{API}/verification/GCL-LSO-2028-09999")
    assert unknown.status_code == 404 and unknown.json()["error"]["message"] == lso.NOT_FOUND_MESSAGE
    for probe in (pending["id"], "not-a-number"):
        same = client.get(f"{API}/verification/{probe}")
        assert same.status_code == 404 and same.json()["error"] == unknown.json()["error"]


def test_withdrawal_reevaluation_and_expiry(coordination, dossier, client, at):
    (a_c, _), _ = coordination
    at(AFTER)
    open_index()
    first, owner = dossier()
    decide(dossier.committee, first["id"])
    number = ok(a_c.post(f"{API}/decisions/{first['id']}/publier"))["attestationNumber"]

    # T7 ter : reevaluation en classe C -> attestation retiree, ni classe ni notes nouvelles publiees.
    ok(a_c.post(f"{API}/decisions/{first['id']}/reevaluer", {"reason": "Conflit grave signale sur le site."}, format="json"))
    assert ok(client.get(f"{API}/verification/{number}"))["status"] == "UNDER_REVIEW"
    redo, _ = dossier(pillars=(10, 10, 10, 10, 10), owner=owner, name="Kamoto Mining SA 2")
    Decision.objects.filter(id=redo["id"]).update(entity_id=Decision.objects.get(id=first["id"]).entity_id)
    ok(dossier.committee.patch(f"{API}/decisions/{redo['id']}/dossier-lso", {"supersedesId": first["id"]}, format="json"))
    decide(dossier.committee, redo["id"])
    data = ok(client.get(f"{API}/verification/{number}"))
    assert data["status"] == "WITHDRAWN" and data["withdrawalReason"] == lso.REASON_REEVALUATION
    assert data["classification"] == "A"  # ancienne classe ; la nouvelle (C) n'est jamais publiee
    assert ok(client.get(f"{API}/index"))["items"] == []  # par defaut : en vigueur seulement
    listed = ok(client.get(f"{API}/index", {"historique": "1"}))["items"]
    assert [(i["attestationNumber"], i["status"]) for i in listed] == [(number, "WITHDRAWN")]  # T10 : ligne conservee

    # T11 : expiration automatique a la date de fin de validite.
    second, _ = dossier(name="Tenke SA", site="Tenke")
    decide(dossier.committee, second["id"])
    other = ok(a_c.post(f"{API}/decisions/{second['id']}/publier"))
    at(datetime(2030, 6, 5, 8, 0, tzinfo=lso.KINSHASA))
    assert lso.expire_attestations() == 1
    assert Decision.objects.get(id=second["id"]).attestation_status == "EXPIRED"
    assert DecisionHistory.objects.filter(decision_id=second["id"], kind="EXPIRY").exists()
    assert ok(client.get(f"{API}/verification/{other['attestationNumber']}"))["status"] == "EXPIRED"
    with pytest.raises(ValueError):
        DecisionHistory.objects.filter(decision_id=second["id"]).first().delete()


def test_csv_export_has_public_fields_only_and_respects_filters(coordination, dossier, client, at):
    (a_c, _), _ = coordination
    at(AFTER)
    open_index()
    for name, site in (("Kamoto Mining SA", "Kolwezi"), ("Banro Gold", "Twangiza")):
        d, _ = dossier(name=name, site=site)
        decide(dossier.committee, d["id"])
        ok(a_c.post(f"{API}/decisions/{d['id']}/publier"))
    response = client.get(f"{API}/index/export", {"q": "banro"})
    assert response.status_code == 200 and response["Content-Type"].startswith("text/csv")
    assert response["Content-Disposition"].startswith('attachment; filename="index-lso-2028-07-10-10h00.csv"')
    rows = list(csv.reader(io.StringIO(response.content.decode("utf-8-sig")), delimiter=";"))
    assert len(rows) == 2 and rows[1][1] == "Banro Gold"
    header = " ".join(rows[0]).lower()
    for private in ("dossier", "indicateur", "notification", "clause"):
        assert private not in header
    for forbidden in ("certificat", "certification", "régulateur"):
        assert forbidden not in response.content.decode("utf-8-sig").lower()


def test_alert_subscription_requires_consent_and_is_sent_once_on_activation(client, coordination, at, settings):
    from arbitrage.tasks import send_index_open_alerts
    from contact.catalog import SubscriptionStatus
    from contact.models import NewsletterSubscription

    settings.ALTCHA_ENABLED = False
    payload = {"list": "INDEX_LSO", "email": "veille@exemple.cd", "fullName": "Awa Mbuyi", "organization": "Observatoire"}
    assert client.post("/api/v1/formulaires/newsletter", payload, format="json").status_code == 400  # T13
    assert client.post("/api/v1/formulaires/newsletter", {**payload, "consent": True}, format="json").status_code == 202
    sub = NewsletterSubscription.objects.get(list="INDEX_LSO")
    assert (sub.full_name, sub.organization, sub.status) == ("Awa Mbuyi", "Observatoire", SubscriptionStatus.PENDING)
    NewsletterSubscription.objects.filter(id=sub.id).update(status=SubscriptionStatus.CONFIRMED)

    at(EVE)
    assert send_index_open_alerts() == 0  # rien pendant la repetition ni avant l'ouverture
    at(AFTER)
    open_index()
    assert send_index_open_alerts() == 1
    assert send_index_open_alerts() == 0  # courriel unique
