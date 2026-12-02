"""Dossiers TCO : partage avec un donneur d'ordre, duplication, comparaison, pre-remplissage, exemples de demonstration."""

import copy
import io

from pypdf import PdfReader

from accounts.models import CompanyProfile
from arbitrage.models import EvaluatedEntity
from core.models import AuditLog
from tco.models import TcoShare
from tco.tests.conftest import API, example_payload, ok


def test_pme_shares_its_argument_with_a_principal_then_revokes(actor, new_dossier, django_capture_on_commit_callbacks):
    pme, _ = actor("SME")
    dossier = new_dossier(pme, tool="PME", tab="imp", title="Réactif local")
    principal, principal_user = actor("PRINCIPAL")
    EvaluatedEntity.objects.create(kind="PRINCIPAL", name="Kamoto Copper", owner=principal_user)
    stranger, _ = actor("PRINCIPAL")

    # Sans partage, le donneur d'ordre ne voit rien.
    assert principal.get(f"{API}/dossiers/{dossier['id']}").status_code == 404
    assert ok(principal.get(f"{API}/dossiers?scope=shared")) == []

    found = ok(pme.get(f"{API}/destinataires?q=kamoto"))
    assert found == [{"userId": str(principal_user.id), "name": "Kamoto Copper"}]
    assert ok(pme.get(f"{API}/destinataires?q=k")) == []
    with django_capture_on_commit_callbacks(execute=True):
        share = ok(pme.post(f"{API}/dossiers/{dossier['id']}/partages", {"recipientId": str(principal_user.id)}, format="json"), 201)
    assert share["recipientName"] == "Kamoto Copper"
    assert pme.post(f"{API}/dossiers/{dossier['id']}/partages", {"recipientId": str(principal_user.id)}, format="json").status_code == 409
    assert AuditLog.objects.filter(action="tco.shared", resource_id=dossier["id"]).exists()

    shared = ok(principal.get(f"{API}/dossiers?scope=shared"))
    assert [d["id"] for d in shared] == [dossier["id"]]
    detail = ok(principal.get(f"{API}/dossiers/{dossier['id']}"))
    assert detail["sharedWithMe"] and detail["canComment"] and not detail["canEdit"] and detail["shares"] == []
    comment = ok(principal.post(f"{API}/dossiers/{dossier['id']}/commentaires", {"body": "Prix intéressant."}, format="json"), 201)
    assert comment["authorRoleLabel"] == "Donneur d'ordre destinataire"
    body = {"baseVersion": 1, **example_payload("PME", "imp")}
    assert principal.post(f"{API}/dossiers/{dossier['id']}/versions", body, format="json").status_code == 403
    assert stranger.get(f"{API}/dossiers/{dossier['id']}").status_code == 404
    # Seul le porteur gere les partages.
    assert principal.get(f"{API}/dossiers/{dossier['id']}/partages").status_code == 403

    ok(pme.post(f"{API}/dossiers/{dossier['id']}/partages/{share['id']}/revocation"))
    assert principal.get(f"{API}/dossiers/{dossier['id']}").status_code == 404
    assert TcoShare.objects.get(id=share["id"]).revoked_at is not None
    assert AuditLog.objects.filter(action="tco.share_revoked").exists()


def test_only_pme_arguments_are_shared(actor, new_dossier):
    owner, _ = actor("PRINCIPAL")
    dossier = new_dossier(owner)
    _, other = actor("PRINCIPAL")
    assert not ok(owner.get(f"{API}/dossiers/{dossier['id']}"))["canShare"]
    assert owner.post(f"{API}/dossiers/{dossier['id']}/partages", {"recipientId": str(other.id)}, format="json").status_code == 400


def test_duplicate_and_compare_versions(actor, new_dossier):
    client, _ = actor("PRINCIPAL")
    dossier = new_dossier(client)
    hyp = copy.deepcopy(dossier["latestVersion"]["hypotheses"])
    hyp["settings"]["arret"] = 900
    ok(
        client.post(
            f"{API}/dossiers/{dossier['id']}/versions", {"baseVersion": 1, "hypotheses": hyp, "finances": {"r": 10, "g": 4}}, format="json"
        ),
        201,
    )

    diff = ok(client.get(f"{API}/dossiers/{dossier['id']}/comparer?a=1&b=2"))
    paths = {h["path"]: h for h in diff["hypotheses"]}
    assert paths["hypotheses.settings.arret"]["b"] == 900 and paths["finances.r"] == {**paths["finances.r"], "a": 12, "b": 10}
    assert diff["a"]["number"] == 1 and diff["b"]["number"] == 2 and any(r["changed"] for r in diff["results"])
    assert client.get(f"{API}/dossiers/{dossier['id']}/comparer?a=1").status_code == 400
    assert client.get(f"{API}/dossiers/{dossier['id']}/comparer?a=1&b=9").status_code == 404

    dup = ok(client.post(f"{API}/dossiers/{dossier['id']}/dupliquer", {"version": 1, "title": "Variante"}, format="json"), 201)
    assert dup["id"] != dossier["id"] and dup["title"] == "Variante" and dup["latestVersionNumber"] == 1
    assert dup["latestVersion"]["hypotheses"] == dossier["latestVersion"]["hypotheses"]
    assert dup["latestVersion"]["note"].startswith("Copie de « Pompe de process », version 1")
    other, _ = actor("PRINCIPAL")
    assert other.post(f"{API}/dossiers/{dossier['id']}/dupliquer", {"version": 1, "title": "Vol"}, format="json").status_code == 404


def test_new_dossier_is_prefilled_from_the_profile(actor, new_dossier):
    client, user = actor("SME")
    EvaluatedEntity.objects.create(kind="SME", name="Atelier Kolwezi", owner=user, arsp_number="ARSP-2026-0042")
    dossier = new_dossier(client, tool="PME", tab="equip", with_version=False)
    assert dossier["prefill"]["settings"]["pme"] == "Atelier Kolwezi" and dossier["prefill"]["settings"]["arsp"] == "ARSP-2026-0042"

    principal, principal_user = actor("PRINCIPAL")
    CompanyProfile.objects.create(user=principal_user, name="Nzuri Cuivre", sector="Mines")
    detail = new_dossier(principal, tool="DO", tab="equip", with_version=False)
    assert detail["prefill"]["settings"]["client"] == "Nzuri Cuivre" and detail["prefill"]["settings"]["filiere"] == "Mines & métallurgie"
    # Une fois une version enregistree, plus de pre-remplissage.
    assert new_dossier(principal)["prefill"] is None


def test_demo_examples_are_hidden_for_real_users(actor, settings):
    settings.DEMO_FEATURES_ENABLED = False
    client, _ = actor("COMPANY")
    assert ok(client.get(f"{API}/formulaires/DO/equip"))["examples"] == {}
    settings.DEMO_FEATURES_ENABLED = True
    assert "default" in ok(client.get(f"{API}/formulaires/DO/equip"))["examples"]
    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200 and me.json()["data"]["demoFeaturesEnabled"] is True


def test_pdf_and_csv_carry_the_indicative_notice(actor, new_dossier):
    client, _ = actor("PRINCIPAL")
    dossier = new_dossier(client)
    pdf = client.get(f"{API}/dossiers/{dossier['id']}/versions/1/export.pdf").content
    text = PdfReader(io.BytesIO(pdf)).pages[0].extract_text()
    assert "Outil indicatif, en attente de revue indépendante" in text and "2026.10" in text


def test_recipient_directory_is_reserved_to_pme_owners(actor):
    """Audit F1 : l'annuaire des donneurs d'ordre (identifiants, raisons sociales) ne sert qu'au partage d'un argumentaire PME."""
    _, principal_user = actor("PRINCIPAL")
    EvaluatedEntity.objects.create(kind="PRINCIPAL", name="Kamoto Copper", owner=principal_user)
    for role in ("STUDENT", "COMPANY", "JURY", "PARTNER"):
        client, _ = actor(role)
        assert client.get(f"{API}/destinataires?q=kamoto").status_code == 403, role
    pme, _ = actor("SME")
    assert [r["name"] for r in ok(pme.get(f"{API}/destinataires?q=kamoto"))] == ["Kamoto Copper"]


def test_dossier_routes_are_closed_to_roles_without_tco_permission(actor, new_dossier):
    """Refus par defaut : un role sans permission `tco:*` n'atteint ni les dossiers, ni le calcul, ni les formulaires."""
    pme, _ = actor("SME")
    dossier = new_dossier(pme, tool="PME", tab="imp", title="Réactif local")
    partner, _ = actor("PARTNER")
    assert partner.get(f"{API}/dossiers").status_code == 403
    assert partner.get(f"{API}/dossiers/{dossier['id']}").status_code == 403
    assert partner.get(f"{API}/formulaires/PME/imp").status_code == 403
    assert partner.post(f"{API}/calcul", {}, format="json").status_code == 403
    assert ok(partner.get(f"{API}/outils")) == []  # ses propres outils : liste vide
