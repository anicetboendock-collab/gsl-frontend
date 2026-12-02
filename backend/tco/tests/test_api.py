"""API des calculateurs TCO : droits par role, versions, concurrence, soumission signee, Jury Special, exports."""

import copy
import datetime
import io
from decimal import Decimal

import pytest
from django.apps import apps
from django.db import DatabaseError, transaction

from accounts.models import User
from core.models import AuditLog
from notifications.models import Notification
from tco import engine, services
from tco.models import ExchangeRate, ReferenceParameterSet, TcoComment, TcoDossier, TcoReview, TcoSignature, TcoVersion
from tco.tests.conftest import API, example_payload, ok

pytestmark = pytest.mark.django_db
FIN = {"r": 12, "g": 4, "pay": "USD", "dep": 15}


def _row(rows, label):
    return next(r[1] for r in rows if r[0] == label)


def _version(client, dossier_id, base, hypotheses, status=201, **extra):
    body = {"baseVersion": base, "hypotheses": hypotheses, "finances": extra.pop("finances", FIN), **extra}
    return client.post(f"{API}/dossiers/{dossier_id}/versions", body, format="json"), status


# --- Outils, formulaires, calcul ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("role", "tools"),
    [("COMPANY", ["DO"]), ("PRINCIPAL", ["DO"]), ("SME", ["PME"]), ("STUDENT", ["ETU"]), ("RESEARCHER", ["ETU"]), ("JURY", []), ("ADMIN", [])],
)
def test_tools_follow_the_role(actor, role, tools):
    client, _ = actor(role)
    data = ok(client.get(f"{API}/outils"))
    assert [t["tool"] for t in data] == tools
    if tools == ["PME"]:
        assert [t["tab"] for t in data[0]["tabs"]] == ["equip", "intrant", "service", "imp"]


def test_anonymous_is_rejected(client):
    assert client.get(f"{API}/outils").status_code == 401
    assert client.post(f"{API}/calcul", {}, format="json").status_code == 401
    assert client.get(f"{API}/dossiers").status_code == 401


def test_form_bundle(actor, settings):
    settings.DEMO_FEATURES_ENABLED = True  # serveur de demonstration : exemples fictifs servis
    client, _ = actor("JURY")
    data = ok(client.get(f"{API}/formulaires/ETU/etu"))
    assert data["paramsVersion"] == 2 and set(data["examples"]) == {"bien", "serv"}  # v2 : migration 0005 (v2026.10)
    assert data["schema"]["variants"][1]["id"] == "serv" and data["schema"]["sections"][2]["visibleWhen"] == {
        "field": "settings.nat",
        "equals": "serv",
    }
    assert data["blank"]["settings"]["nat"] == "bien" and data["financesDefault"] == {**FIN, "gl": 4}
    equip = ok(client.get(f"{API}/formulaires/DO/equip"))
    assert list(equip["examples"]) == ["default"] and equip["examples"]["default"]["offers"][0]["nom"] == "Atelier A"
    assert equip["schema"]["sections"][1]["columns"] == ["Offre 1", "Offre 2", "Offre 3"]
    assert client.get(f"{API}/formulaires/DO/imp").status_code == 404


def test_stateless_calculation(actor):
    client, _ = actor("COMPANY")
    data = ok(client.post(f"{API}/calcul", {"tool": "DO", "tab": "equip", **example_payload("DO", "equip")}, format="json"))
    assert round(_row(data["rows"], "Atelier A : TCO actualisé")) == 1_041_361
    assert data["paramsVersion"] == 2 and data["exchangeRate"] is None and data["currency"] == "USD"
    assert data["report"][0]["type"] == "verdict" and data["report"][0]["tone"] == "ok"
    assert data["results"]["offers"][0]["evalTco"] > 0  # cles du moteur intactes (camelCase)
    # Un autre outil que le sien : 403 ; onglet inexistant : 404 ; finances hors bornes : 400.
    assert client.post(f"{API}/calcul", {"tool": "PME", "tab": "imp", "hypotheses": {}}, format="json").status_code == 403
    assert client.post(f"{API}/calcul", {"tool": "DO", "tab": "imp", "hypotheses": {}}, format="json").status_code == 404
    bad = {"tool": "DO", "tab": "equip", "hypotheses": {}, "finances": {"r": -5}}
    assert client.post(f"{API}/calcul", bad, format="json").status_code == 400
    huge = {"tool": "DO", "tab": "equip", "hypotheses": {"settings": {"objet": "x" * 200_000}}}
    assert client.post(f"{API}/calcul", huge, format="json").status_code == 400
    assert client.post(f"{API}/calcul", {"tool": "DO", "tab": "equip", "hypotheses": []}, format="json").status_code == 400


def test_calculation_has_its_own_rate_limit(actor, monkeypatch):
    from tco.api import CALC_LIMIT, CalcView

    assert CALC_LIMIT == (120, 60)
    monkeypatch.setattr(CalcView, "authenticated_rate_limit", (2, 60))
    client, _ = actor("SME")
    body = {"tool": "PME", "tab": "intrant", **example_payload("PME", "intrant")}
    for _ in range(2):
        ok(client.post(f"{API}/calcul", body, format="json"))
    assert client.post(f"{API}/calcul", body, format="json").status_code == 429
    assert client.get(f"{API}/outils").status_code == 200  # compteur distinct du compteur general


def test_cdf_input_is_converted_with_the_dated_rate(actor, rate):
    client, _ = actor("SME")
    usd = example_payload("PME", "imp")
    cdf = copy.deepcopy(usd)
    for k in ("fob", "fobp"):
        cdf["hypotheses"]["settings"][k] *= 2850
    for row in cdf["hypotheses"]["costs"]:
        row["u1"] *= 2850
        row["u3"] *= 2850
    for row in cdf["hypotheses"]["stages"]:
        row["sal"] *= 2850
    a = ok(client.post(f"{API}/calcul", {"tool": "PME", "tab": "imp", **usd}, format="json"))
    b = ok(client.post(f"{API}/calcul", {"tool": "PME", "tab": "imp", "currency": "CDF", **cdf}, format="json"))
    assert b["exchangeRate"]["rate"] == "2850" and b["hypotheses"]["settings"]["fob"] == 3200 * 2850
    for x, y in zip(a["rows"], b["rows"], strict=True):
        assert x[1] == pytest.approx(y[1]) if isinstance(x[1], float) else x[1] == y[1]


def test_cdf_without_any_rate_is_refused(actor):
    client, _ = actor("SME")
    body = {"tool": "PME", "tab": "imp", "currency": "CDF", **example_payload("PME", "imp")}
    assert client.post(f"{API}/calcul", body, format="json").status_code == 400
    body = {"tool": "PME", "tab": "imp", "exchangeRateId": "00000000-0000-0000-0000-000000000000", **example_payload("PME", "imp")}
    assert client.post(f"{API}/calcul", body, format="json").status_code == 400


# --- Dossiers et versions ---------------------------------------------------------------------------------


def test_owner_creates_and_versions_a_dossier(actor, new_dossier):
    client, user = actor("COMPANY")
    dossier = new_dossier(client)
    assert dossier["status"] == "DRAFT" and dossier["versionsCount"] == 1 and dossier["canEdit"] and dossier["canSubmit"]
    assert not dossier["canDecide"] and dossier["canComment"]
    v1 = dossier["latestVersion"]
    assert v1["number"] == 1 and v1["paramsVersion"] == 2 and len(v1["fingerprint"]) == 64 and v1["changes"] == []
    assert v1["authorName"] == user.full_name and v1["signature"] is None
    assert round(_row(v1["results"]["rows"], "Atelier A : TCO actualisé")) == 1_041_361

    hyp = copy.deepcopy(v1["hypotheses"])
    hyp["offers"][1]["prix"] = 150000
    response, status = _version(client, dossier["id"], 1, hyp, note="Prix revu", finances={**FIN, "r": 10}, organisation="Kamoto SA")
    v2 = ok(response, status)
    assert v2["number"] == 2 and v2["note"] == "Prix revu" and v2["authorOrganisation"] == "Kamoto SA"
    paths = {c["path"]: c for c in v2["changes"]}
    assert paths["hypotheses.offers[1].prix"] == {
        "path": "hypotheses.offers[1].prix",
        "label": "Prix d'achat : Offre 2",
        "old": 165000,
        "new": 150000,
    }
    assert paths["finances.r"]["old"] == 12 and paths["finances.r"]["new"] == 10

    versions = ok(client.get(f"{API}/dossiers/{dossier['id']}/versions"))
    assert [v["number"] for v in versions] == [2, 1] and versions[0]["changesCount"] == 2 and "hypotheses" not in versions[0]
    assert ok(client.get(f"{API}/dossiers/{dossier['id']}/versions/1"))["hypotheses"]["offers"][1]["prix"] == 165000
    assert client.get(f"{API}/dossiers/{dossier['id']}/versions/9").status_code == 404
    history = ok(client.get(f"{API}/dossiers/{dossier['id']}/historique"))
    assert history[0]["version"] == 2 and history[0]["authorName"] == user.full_name and history[-1]["label"] == "Création de la version 1"
    listing = ok(client.get(f"{API}/dossiers"))
    assert listing[0]["latestVersionNumber"] == 2 and listing[0]["ownerName"] == user.full_name
    assert AuditLog.objects.filter(action="tco.version_saved", resource_id=dossier["id"]).count() == 2


def test_create_without_version_then_first_save(actor, new_dossier):
    client, _ = actor("SME")
    dossier = new_dossier(client, tool="PME", tab="service", with_version=False)
    assert dossier["latestVersion"] is None and not dossier["canSubmit"]
    response, status = _version(client, dossier["id"], 0, engine.example("PME", "service"))
    assert ok(response, status)["number"] == 1
    assert client.post(f"{API}/dossiers", {"tool": "DO", "tab": "equip", "title": "x y"}, format="json").status_code == 403
    assert client.post(f"{API}/dossiers", {"tool": "PME", "tab": "etu", "title": "x y"}, format="json").status_code == 404


def test_optimistic_concurrency(actor, new_dossier):
    client, _ = actor("COMPANY")
    dossier = new_dossier(client)
    hyp = dossier["latestVersion"]["hypotheses"]
    ok(*_version(client, dossier["id"], 1, hyp))
    response, _ = _version(client, dossier["id"], 1, hyp)
    assert response.status_code == 409 and response.json()["error"]["details"] == {"latestVersion": 2}
    response, _ = _version(client, dossier["id"], 0, hyp)
    assert response.status_code == 409


def test_other_users_cannot_read_or_write(actor, new_dossier):
    owner, _ = actor("COMPANY")
    dossier = new_dossier(owner)
    for role in ("COMPANY", "PRINCIPAL", "SME", "STUDENT", "JURY", "ADMIN", "PROFESSOR", "RESEARCH_CENTER"):
        other, _ = actor(role)
        assert other.get(f"{API}/dossiers/{dossier['id']}").status_code == 404, role  # brouillon jamais soumis
        response, _ = _version(other, dossier["id"], 1, {})
        # Sans permission d'outil, refus de fonction (403) avant tout examen du dossier ; sinon 404 (existence non revelee).
        assert response.status_code == (404 if role in ("COMPANY", "PRINCIPAL", "SME", "STUDENT") else 403), role
        assert other.get(f"{API}/dossiers/{dossier['id']}/versions/1/export.csv").status_code == 404
        comment = other.post(f"{API}/dossiers/{dossier['id']}/commentaires", {"body": "Bonjour"}, format="json")
        assert comment.status_code == (403 if role == "ADMIN" else 404), role  # l'administration lit, ne commente jamais
    jury, _ = actor("JURY")
    assert ok(jury.get(f"{API}/dossiers?scope=jury")) == []
    company, _ = actor("COMPANY")
    assert company.get(f"{API}/dossiers?scope=jury").status_code == 403
    assert company.get(f"{API}/dossiers?scope=supervised").status_code == 403
    assert company.get(f"{API}/dossiers?scope=nimporte").status_code == 400


def test_application_link_is_reserved_to_the_application_owner(actor, new_dossier, make_user):
    from applications.models import Application
    from guichets.models import Guichet

    student, user = actor("STUDENT")
    guichet = Guichet.objects.create(code="GCL-T", name="Guichet T", slug="gcl-t", description="x", sector="Mines", status="ACTIVE")
    mine = Application.objects.create(user=user, guichet=guichet)
    other = Application.objects.create(user=make_user("STUDENT"), guichet=guichet)
    linked = new_dossier(student, tool="ETU", tab="etu", applicationId=str(mine.id))
    assert linked["applicationId"] == str(mine.id)
    refused = student.post(f"{API}/dossiers", {"tool": "ETU", "tab": "etu", "title": "Fiche", "applicationId": str(other.id)}, format="json")
    assert refused.status_code == 403


# --- Soumission, Jury Special, encadrement ----------------------------------------------------------------


def _submit(client, dossier_id, version=1):
    return client.post(f"{API}/dossiers/{dossier_id}/soumettre", {"version": version, "declaration": True}, format="json")


def test_submission_freezes_signs_and_notifies_the_jury(actor, new_dossier, make_user, django_capture_on_commit_callbacks):
    client, user = actor("SME")
    juror = make_user("JURY")
    dossier = new_dossier(client, tool="PME", tab="imp")
    assert client.post(f"{API}/dossiers/{dossier['id']}/soumettre", {"version": 1, "declaration": False}, format="json").status_code == 400
    with django_capture_on_commit_callbacks(execute=True):
        submitted = ok(_submit(client, dossier["id"]))
    assert submitted["status"] == "SUBMITTED" and not submitted["canEdit"] and not submitted["canSubmit"]
    sig = submitted["latestVersion"]["signature"]
    assert sig["signerName"] == user.full_name and sig["fingerprint"] == submitted["latestVersion"]["fingerprint"]
    assert submitted["signatures"][0]["versionNumber"] == 1 and "sincères" in sig["declaration"]
    assert Notification.objects.filter(user=juror, type="TCO_SUBMITTED").exists()
    assert AuditLog.objects.filter(action="tco.version_submitted").exists()
    # Fige : plus de version, plus de nouvelle soumission.
    response, _ = _version(client, dossier["id"], 1, {})
    assert response.status_code == 409
    assert _submit(client, dossier["id"]).status_code == 409


def test_submit_only_the_latest_version_and_reject_tampering(actor, new_dossier):
    client, _ = actor("COMPANY")
    dossier = new_dossier(client)
    ok(*_version(client, dossier["id"], 1, dossier["latestVersion"]["hypotheses"]))
    response = _submit(client, dossier["id"], 1)
    assert response.status_code == 409 and response.json()["error"]["details"] == {"latestVersion": 2}
    empty = ok(client.post(f"{API}/dossiers", {"tool": "DO", "tab": "intrant", "title": "Vide"}, format="json"), 201)
    assert _submit(client, empty["id"]).status_code == 409
    # Une alteration de la ligne (impossible par l'application : declencheur) serait detectee a la soumission.
    version = TcoVersion.objects.get(dossier_id=dossier["id"], number=2)
    version.author_name = "Quelqu'un d'autre"
    assert services.version_fingerprint(version) != version.fingerprint


def test_tampered_fingerprint_blocks_submission(actor, new_dossier, monkeypatch):
    client, _ = actor("COMPANY")
    dossier = new_dossier(client)
    monkeypatch.setattr(services, "version_fingerprint", lambda v: "0" * 64)
    response = _submit(client, dossier["id"])
    assert response.status_code == 409 and "Empreinte non conforme" in response.json()["error"]["message"]
    assert AuditLog.objects.filter(action="tco.fingerprint_mismatch").exists()


def test_jury_reviews_comments_and_requests_changes(actor, new_dossier, django_capture_on_commit_callbacks):
    owner, owner_user = actor("COMPANY")
    jury, juror = actor("JURY")
    admin, _ = actor("ADMIN")
    dossier = new_dossier(owner)
    ok(_submit(owner, dossier["id"]))
    seen = ok(jury.get(f"{API}/dossiers/{dossier['id']}"))
    assert seen["canDecide"] and seen["canComment"] and not seen["canEdit"]
    assert [d["id"] for d in ok(jury.get(f"{API}/dossiers?scope=jury"))] == [dossier["id"]]
    assert [d["id"] for d in ok(admin.get(f"{API}/dossiers?scope=jury&status=SUBMITTED"))] == [dossier["id"]]
    admin_view = ok(admin.get(f"{API}/dossiers/{dossier['id']}"))
    assert not admin_view["canDecide"] and not admin_view["canComment"]
    assert admin.post(f"{API}/dossiers/{dossier['id']}/decision", {"decision": "ACCEPT"}, format="json").status_code == 403
    assert admin.post(f"{API}/dossiers/{dossier['id']}/commentaires", {"body": "Remarque"}, format="json").status_code == 403

    with django_capture_on_commit_callbacks(execute=True):
        comment = ok(
            jury.post(
                f"{API}/dossiers/{dossier['id']}/commentaires",
                {"body": "Le coût d'arrêt paraît élevé.", "version": 1, "fieldPath": "hypotheses.settings.arret"},
                format="json",
            ),
            201,
        )
    assert (
        comment["authorRoleLabel"] == "Jury Spécial" and comment["fieldPath"] == "hypotheses.settings.arret" and comment["versionNumber"] == 1
    )
    assert Notification.objects.filter(user=owner_user, type="TCO_COMMENTED").exists()
    with django_capture_on_commit_callbacks(execute=True):
        reply = ok(owner.post(f"{API}/dossiers/{dossier['id']}/commentaires", {"body": "Valeur fournie par le client."}, format="json"), 201)
    assert reply["authorRoleLabel"] == "Porteur du dossier"
    assert Notification.objects.filter(user=juror, type="TCO_COMMENTED").exists()
    assert len(ok(owner.get(f"{API}/dossiers/{dossier['id']}/commentaires"))) == 2
    assert jury.post(f"{API}/dossiers/{dossier['id']}/commentaires", {"body": "x", "version": 7}, format="json").status_code == 400
    assert jury.post(f"{API}/dossiers/{dossier['id']}/commentaires", {"body": "Bonjour", "version": 7}, format="json").status_code == 404

    assert (
        jury.post(f"{API}/dossiers/{dossier['id']}/decision", {"decision": "REQUEST_CHANGES", "comment": "court"}, format="json").status_code
        == 400
    )
    with django_capture_on_commit_callbacks(execute=True):
        back = ok(
            jury.post(
                f"{API}/dossiers/{dossier['id']}/decision",
                {"decision": "REQUEST_CHANGES", "comment": "Justifiez le coût d'une heure d'arrêt."},
                format="json",
            )
        )
    assert back["status"] == "CHANGES_REQUESTED" and back["reviews"][0]["decision"] == "REQUEST_CHANGES"
    assert Notification.objects.filter(user=owner_user, type="TCO_CHANGES_REQUESTED").exists()
    assert jury.post(f"{API}/dossiers/{dossier['id']}/decision", {"decision": "ACCEPT"}, format="json").status_code == 409
    assert back["canEdit"] is False and ok(owner.get(f"{API}/dossiers/{dossier['id']}"))["canSubmit"] is False
    assert _submit(owner, dossier["id"], 1).status_code == 409  # deja signee : il faut une nouvelle version

    # Le porteur corrige (nouvelle version) et resoumet ; le jury accepte.
    hyp = back["latestVersion"]["hypotheses"]
    hyp["settings"]["arret"] = 600
    ok(*_version(owner, dossier["id"], 1, hyp))
    ok(_submit(owner, dossier["id"], 2))
    with django_capture_on_commit_callbacks(execute=True):
        accepted = ok(jury.post(f"{API}/dossiers/{dossier['id']}/decision", {"decision": "ACCEPT"}, format="json"))
    assert accepted["status"] == "ACCEPTED" and len(accepted["signatures"]) == 2
    assert Notification.objects.filter(user=owner_user, type="TCO_ACCEPTED").exists()
    # Le rapport de la version acceptee est range dans « Mes documents officiels » du porteur.
    from documents.models import OfficialDocument

    report = OfficialDocument.objects.get(holder=owner_user, kind="RAPPORT_TCO")
    assert report.metadata["fingerprint"] == accepted["latestVersion"]["fingerprint"] and report.metadata["toolVersion"] == "2026.10"
    assert "acceptée par le Jury Spécial" in report.object
    response, _ = _version(owner, dossier["id"], 2, hyp)
    assert response.status_code == 409


def test_supervisor_and_research_center_follow_linked_dossiers(actor, new_dossier):
    if not apps.is_installed("research"):
        pytest.skip("Module d'encadrement absent")
    from applications.models import Application
    from guichets.models import Guichet

    endorsement = apps.get_model("applications", "ApplicationEndorsement")
    center_model = apps.get_model("research", "ResearchCenter")
    member_model = apps.get_model("research", "ResearchCenterMember")
    student, user = actor("STUDENT")
    professor, prof_user = actor("PROFESSOR")
    center_client, center_user = actor("RESEARCH_CENTER")
    stranger, _ = actor("PROFESSOR")
    guichet = Guichet.objects.create(code="GCL-R", name="Guichet R", slug="gcl-r", description="x", sector="Mines", status="ACTIVE")
    application = Application.objects.create(user=user, guichet=guichet)
    center = center_model.objects.create(name="Centre de recherche minière")
    member_model.objects.create(center=center, user=center_user)
    endorsement.objects.create(application=application, kind="SUPERVISOR", user=prof_user, status="ACCEPTED")
    endorsement.objects.create(application=application, kind="RESEARCH_CENTER", research_center=center, status="ACCEPTED")
    dossier = new_dossier(student, tool="ETU", tab="etu", applicationId=str(application.id))
    unlinked = new_dossier(student, tool="ETU", tab="etu", title="Autre fiche")

    for client in (professor, center_client):
        assert [d["id"] for d in ok(client.get(f"{API}/dossiers?scope=supervised"))] == [dossier["id"]]
        detail = ok(client.get(f"{API}/dossiers/{dossier['id']}"))
        assert detail["canComment"] and not detail["canDecide"] and not detail["canEdit"]
        assert client.get(f"{API}/dossiers/{unlinked['id']}").status_code == 404
        assert client.post(f"{API}/dossiers/{dossier['id']}/decision", {"decision": "ACCEPT"}, format="json").status_code == 403
    comment = ok(professor.post(f"{API}/dossiers/{dossier['id']}/commentaires", {"body": "Revoir la décote de risque."}, format="json"), 201)
    assert comment["authorRoleLabel"] == "Encadrement"
    assert stranger.get(f"{API}/dossiers/{dossier['id']}").status_code == 404
    assert ok(stranger.get(f"{API}/dossiers?scope=supervised")) == []


def test_supervised_scope_degrades_gracefully(monkeypatch, make_user):
    from core.permissions import AuthContext
    from tco import access

    auth = AuthContext(user_id=str(make_user("PROFESSOR").id), roles=["PROFESSOR"])

    def missing(*args):
        raise LookupError("absent")

    monkeypatch.setattr(access.apps, "get_model", missing)
    assert access.supervised_dossier_ids(auth) == set()
    assert access.supervised_dossier_ids(AuthContext(user_id=auth.user_id, roles=["COMPANY"])) == set()


def test_supervised_scope_survives_a_schema_change(monkeypatch, make_user):
    from core.permissions import AuthContext
    from tco import access

    class Broken:
        class objects:  # noqa: N801
            @staticmethod
            def filter(**kwargs):
                raise ValueError("champ renomme")

    monkeypatch.setattr(access.apps, "get_model", lambda *a: Broken)
    assert access.supervised_dossier_ids(AuthContext(user_id=str(make_user("PROFESSOR").id), roles=["PROFESSOR"])) == set()


# --- Verification publique et exports ------------------------------------------------------------------------


def test_public_verification(actor, new_dossier, client):
    owner, user = actor("COMPANY")
    dossier = new_dossier(owner)
    fingerprint = dossier["latestVersion"]["fingerprint"]
    unsigned = ok(client.get(f"{API}/verification/{fingerprint}"))
    assert unsigned == {
        "fingerprint": fingerprint,
        "tool": "DO",
        "toolLabel": engine.TOOL_LABELS["DO"],
        "tab": "equip",
        "tabLabel": "Équipement",
        "version": 1,
        "signed": False,
        "signedAt": None,
        "signerName": None,
        "status": "DRAFT",
    }
    ok(_submit(owner, dossier["id"]))
    signed = ok(client.get(f"{API}/verification/{fingerprint.upper()}"))
    assert signed["signed"] and signed["signerName"] == user.full_name and signed["status"] == "SUBMITTED"
    assert "hypotheses" not in signed and "results" not in signed
    assert client.get(f"{API}/verification/{'0' * 64}").status_code == 404
    assert client.get(f"{API}/verification/zz").status_code == 404


def test_csv_export(actor, new_dossier, rate):
    client, user = actor("SME")
    dossier = new_dossier(client, tool="PME", tab="imp", finances={**FIN, "pay": "CDF_fixe"})
    response = client.get(f"{API}/dossiers/{dossier['id']}/versions/1/export.csv")
    assert response.status_code == 200 and response["Content-Type"].startswith("text/csv")
    assert response["Content-Disposition"].startswith('attachment; filename="GCL_PME_imp_v1_')
    text = response.content.decode("utf-8")
    assert text.startswith("﻿") and "\r\n" in text
    lines = text.lstrip("﻿").split("\r\n")
    assert lines[0] == "Outil;Argumentaire TCO : MPME" and "Version;1" in lines
    # Mention obligatoire de la note methodologique (dossier des contenus, Partie C).
    assert lines[1] == "Avertissement;Outil indicatif, en attente de revue indépendante (note méthodologique version 2026.10)."
    assert "Version de l'outil;2026.10" in lines
    assert f"Saisi par;{user.full_name}" in lines and f"Empreinte SHA-256;{dossier['latestVersion']['fingerprint']}" in lines
    assert "Signature;Version non signée" in lines and "Version des paramètres de référence;2" in lines and "Devise de saisie;USD" in lines
    assert any(line.startswith("Taux de change;2850;CDF pour 1 USD, BCC, saisi par l'administration, taux du 01/10/2026") for line in lines)
    assert "HYPOTHÈSES;Valeur;Unité" in lines and "Prix FOB chez le fabricant étranger;3200;USD/unité" in lines
    assert "Fret international et assurance : Client seul;12,5;%" in lines
    assert "Paiement de l'offre locale;en CDF à prix fixe;" in lines and "Taux d'actualisation;12;% par an" in lines
    assert "Votre prix;4988,42;USD/unité" in lines and "Résultat robuste (± incertitude);non;" in lines
    assert lines[-1].startswith("Résultats indicatifs")


def test_csv_cells_are_safe():
    from tco.exports import NumberText, csv_cell

    assert csv_cell("=HYPERLINK(1)") == "'=HYPERLINK(1)" and csv_cell(NumberText("-5")) == "-5" and csv_cell(-5.555) == "-5,55"
    assert csv_cell('a;b"c') == '"a;b""c"' and csv_cell(None) == "" and csv_cell(True) == "oui" and csv_cell(1234567.891) == "1234567,89"


def test_pdf_export(actor, new_dossier, rate):
    client, _ = actor("RESEARCHER")
    dossier = new_dossier(client, tool="ETU", tab="etu", title="Fiche de viabilité — réactif local", finances={**FIN, "pay": "CDF_fixe"})
    response = client.get(f"{API}/dossiers/{dossier['id']}/versions/1/export.pdf")
    assert response.status_code == 200 and response["Content-Type"] == "application/pdf"
    assert response.content.startswith(b"%PDF") and len(response.content) > 20_000
    ok(_submit(client, dossier["id"]))
    signed = client.get(f"{API}/dossiers/{dossier['id']}/versions/1/export.pdf").content
    text = _pdf_text(signed)
    assert "Signée par" in text and dossier["latestVersion"]["fingerprint"] in text.replace("\n", "")
    assert "version 1" in text and "2" in text


def _pdf_text(content: bytes) -> str:
    try:
        from pypdf import PdfReader
    except ImportError:  # pragma: no cover
        pytest.skip("pypdf absent")
    return "\n".join(page.extract_text() for page in PdfReader(io.BytesIO(content)).pages)


@pytest.mark.parametrize(("tool", "tab"), [(t, tab) for t, tabs in engine.TOOLS.items() for tab in tabs])
def test_pdf_renders_every_tab(tool, tab, make_user):
    from tco.pdf import build_pdf

    owner = make_user({"DO": "COMPANY", "PME": "SME", "ETU": "STUDENT"}[tool])
    dossier = TcoDossier.objects.create(owner=owner, tool=tool, tab=tab, title="Dossier « test » très long " * 4)
    pset = services.active_parameter_set()
    for variant in engine.VARIANTS.get((tool, tab), [None]):
        hyp = engine.example(tool, tab, None, variant)
        out = engine.compute(tool, tab, hyp, FIN)
        version = TcoVersion(
            dossier=dossier,
            number=1,
            hypotheses=hyp,
            finances=FIN,
            parameter_set=pset,
            params_version=1,
            results=out,
            fingerprint="f" * 64,
            author_name="Auteur",
            created_by=owner,
        )
        pdf = build_pdf(
            version,
            services.params_of(pset),
            verification_url="https://gcl.cd/tco/verification/" + "f" * 64,
            owner_name="Auteur",
            total_versions=1,
        )
        assert pdf.startswith(b"%PDF")


# --- Parametres de reference et taux de change -----------------------------------------------------------------


def _params_body(**changes):
    values = copy.deepcopy(engine.DEFAULT_PARAMS)
    values.update(changes)
    camel = {
        "factors": values["factors"],
        "localRisks": values["local_risks"],
        "ivpThreshold": values["ivp_threshold"],
        "ivpBonusCoefficient": values["ivp_bonus_coefficient"],
        "nonResidentWithholding": values["non_resident_withholding"],
        "defaultUncertainty": values["default_uncertainty"],
        "defaultLearningRate": values["default_learning_rate"],
        "etuRiskDiscount": values["etu_risk_discount"],
    }
    return {"values": camel, "note": "Seuil releve apres consultation"}


def test_parameter_versioning_keeps_old_results(actor, new_dossier):
    admin, _ = actor("ADMIN")
    student, _ = actor("STUDENT")
    company, _ = actor("COMPANY")
    assert company.get(f"{API}/parametres").status_code == 403
    first = new_dossier(student, tool="ETU", tab="etu")
    assert first["latestVersion"]["results"]["results"]["ivpThreshold"] == 0.65

    published = ok(admin.post(f"{API}/parametres", _params_body(ivp_threshold=0.7), format="json"), 201)
    assert published["version"] == 3 and published["isActive"] and published["values"]["ivpThreshold"] == 0.7
    assert published["values"]["localRisks"][0]["key"] == "r1" and published["values"]["ivpBonusCoefficient"] == 20
    listing = ok(admin.get(f"{API}/parametres"))
    assert [(p["version"], p["isActive"]) for p in listing] == [(3, True), (2, False), (1, False)]
    assert AuditLog.objects.filter(action="tco.parameters_published").exists()

    # L'ancienne version garde ses parametres ; la suivante utilise le jeu actif.
    old = ok(student.get(f"{API}/dossiers/{first['id']}/versions/1"))
    assert old["paramsVersion"] == 2 and old["results"]["results"]["ivpThreshold"] == 0.65
    second = ok(*_version(student, first["id"], 1, old["hypotheses"]))
    assert second["paramsVersion"] == 3 and second["results"]["results"]["ivpThreshold"] == 0.7
    assert second["results"]["results"]["ivpPassed"] is False
    assert ok(student.get(f"{API}/formulaires/ETU/etu"))["paramsVersion"] == 3
    old_csv = student.get(f"{API}/dossiers/{first['id']}/versions/1/export.csv").content.decode()
    assert "Version des paramètres de référence;2" in old_csv

    bad = _params_body()
    bad["values"]["factors"] = bad["values"]["factors"][:9]
    assert admin.post(f"{API}/parametres", bad, format="json").status_code == 400
    bad = _params_body()
    bad["values"]["factors"][0]["lo"] = 50
    assert admin.post(f"{API}/parametres", bad, format="json").status_code == 400
    bad = _params_body()
    bad["values"]["localRisks"] = list(reversed(bad["values"]["localRisks"]))
    assert admin.post(f"{API}/parametres", bad, format="json").status_code == 400


def test_parameter_sets_are_immutable_in_the_database(db):
    pset = ReferenceParameterSet.objects.get(version=1)
    for op in (
        lambda: ReferenceParameterSet.objects.filter(id=pset.id).update(values={}),
        lambda: ReferenceParameterSet.objects.filter(id=pset.id).delete(),
    ):
        with pytest.raises(DatabaseError), transaction.atomic():
            op()
    ReferenceParameterSet.objects.filter(is_active=True).update(is_active=False)  # seul l'etat actif peut changer
    assert services.active_parameter_set().version == 2  # a defaut de jeu actif : le plus recent


def test_reference_parameters_v2026_10_migration(db):
    """Migration 0005 (pack v3.1) : un nouveau jeu v2 actif, la v1 des premiers prototypes reste intacte."""
    v1, v2 = ReferenceParameterSet.objects.get(version=1), ReferenceParameterSet.objects.get(version=2)
    assert v2.is_active and not v1.is_active and v2.note.startswith("Calculateurs de référence v2026.10")
    assert v1.values["default_learning_rate"] == 85 and v2.values["default_learning_rate"] == 90
    f7 = {p.version: next(f["note"] for f in p.values["factors"] if f["key"] == "f7") for p in (v1, v2)}
    assert f7 == {1: "casse, vol, surestaries, attente à Kasumbalesa", 2: engine.DEFAULT_PARAMS["factors"][6]["note"]}
    assert engine.resolve(v2.values) == engine.DEFAULT_PARAMS


def test_versions_signatures_comments_and_reviews_are_append_only(actor, new_dossier):
    owner, _ = actor("COMPANY")
    jury, _ = actor("JURY")
    dossier = new_dossier(owner)
    ok(_submit(owner, dossier["id"]))
    ok(jury.post(f"{API}/dossiers/{dossier['id']}/commentaires", {"body": "Vu."}, format="json"), 201)
    ok(jury.post(f"{API}/dossiers/{dossier['id']}/decision", {"decision": "ACCEPT"}, format="json"))
    for model, change in (
        (TcoVersion, {"note": "falsifie"}),
        (TcoSignature, {"signer_name": "X"}),
        (TcoComment, {"body": "X"}),
        (TcoReview, {"comment": "X"}),
    ):
        qs = model.objects.all()
        assert qs.exists()
        with pytest.raises(DatabaseError), transaction.atomic():
            qs.update(**change)
        with pytest.raises(DatabaseError), transaction.atomic():
            qs.delete()
    assert TcoVersion.objects.filter(dossier_id=dossier["id"]).count() == 1


def test_exchange_rates(actor):
    admin, _ = actor("ADMIN")
    sme, _ = actor("SME")
    assert ok(sme.get(f"{API}/taux-change")) == {"latest": None, "items": []}
    assert sme.post(f"{API}/taux-change", {"date": "2026-10-10", "rate": "2860"}, format="json").status_code == 403
    created = ok(admin.post(f"{API}/taux-change", {"date": "2026-10-10", "rate": "2860.25", "note": "Cours indicatif BCC"}, format="json"), 201)
    assert created["rate"] == "2860.25" and created["source"] == "BCC_MANUAL" and created["sourceLabel"].startswith("BCC")
    assert admin.post(f"{API}/taux-change", {"date": "2026-10-10", "rate": "2861"}, format="json").status_code == 409
    assert admin.post(f"{API}/taux-change", {"date": "2026-10-11", "rate": "0"}, format="json").status_code == 400
    ok(admin.post(f"{API}/taux-change", {"date": "2026-10-11", "rate": "2870"}, format="json"), 201)
    listing = ok(sme.get(f"{API}/taux-change"))
    assert listing["latest"]["rate"] == "2870" and len(listing["items"]) == 2
    assert AuditLog.objects.filter(action="tco.exchange_rate_recorded").count() == 2


def test_bcc_task_is_disabled_without_a_configured_source(settings):
    from tco.tasks import refresh_bcc_rate

    settings.TCO_BCC_RATE_URL = ""
    assert refresh_bcc_rate() == "disabled"


def test_bcc_task_records_parses_and_survives_failures(settings, monkeypatch):
    from tco import tasks

    original_fetch = tasks.fetch_body
    settings.TCO_BCC_RATE_URL = "https://exemple.bcc.cd/taux.json"
    settings.TCO_BCC_RATE_PARSER = "tco.tasks.parse_json_rate"
    monkeypatch.setattr(tasks, "fetch_body", lambda url: '{"date": "2026-10-09", "rate": 2855.5}')
    assert tasks.refresh_bcc_rate() == "recorded"
    assert tasks.refresh_bcc_rate() == "unchanged"
    assert ExchangeRate.objects.get(source="BCC_AUTO").rate == Decimal("2855.5")
    monkeypatch.setattr(tasks, "fetch_body", lambda url: '{"date": "2026-10-10", "rate": 3}')
    assert tasks.refresh_bcc_rate() == "failed"  # valeur aberrante : rien n'est enregistre

    def offline(url):
        raise OSError("hors ligne")

    monkeypatch.setattr(tasks, "fetch_body", offline)
    assert tasks.refresh_bcc_rate() == "failed"
    with pytest.raises(ValueError):
        original_fetch("http://exemple.cd")
    assert ExchangeRate.objects.count() == 1


def test_default_organisation_comes_from_the_profile(make_user):
    from accounts.models import CompanyProfile

    user = make_user("COMPANY")
    assert services.default_organisation(user) == ""
    CompanyProfile.objects.create(user=user, name="Kamoto Copper Company")
    assert services.default_organisation(User.objects.get(id=user.id)) == "Kamoto Copper Company"


def test_stored_rate_snapshot_survives(actor, new_dossier, rate):
    client, _ = actor("SME")
    dossier = new_dossier(client, tool="PME", tab="intrant", finances={**FIN, "pay": "CDF_fixe"})
    v1 = dossier["latestVersion"]
    assert v1["exchangeRate"] == {"id": str(rate.id), "rate": "2850", "date": "2026-10-01", "source": "BCC_MANUAL"}
    ExchangeRate.objects.create(date=datetime.date(2026, 10, 5), rate=Decimal("2900"), source="BCC_MANUAL")
    v2 = ok(*_version(client, dossier["id"], 1, v1["hypotheses"], finances={**FIN, "pay": "CDF_fixe"}))
    assert v2["exchangeRate"]["rate"] == "2900"
    assert {c["path"] for c in v2["changes"]} == {"exchangeRate"}
    assert ok(client.get(f"{API}/dossiers/{dossier['id']}/versions/1"))["exchangeRate"]["rate"] == "2850"
