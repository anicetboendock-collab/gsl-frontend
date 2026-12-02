"""Roles et acces (§2, §5.3, §8, §11) — criteres de recette 6, 7 et 8 (§15)."""

import json
import re

import pytest
from django.core import mail
from rest_framework.test import APIClient

from documents import official
from documents.models import OfficialDocumentKind
from ownership_registry.models import AgentProfile, JournalEntry
from ownership_registry.tests.conftest import API, COMPANY, IDS, client_for, err, ok


def _decided(flow):
    flow.ready()
    flow.instruct()
    flow.decide("VERIFIEE_RESERVES")


def test_module_disabled_returns_404(world, settings):
    settings.OWNERSHIP_REGISTRY_ENABLED = False
    err(world.client("owner").get(f"{API}/propriete-reelle/mon-dossier"), 404, "REGISTRY_DISABLED")
    err(world.client("manager").get(f"{API}/registre/tableau-de-bord"), 404, "REGISTRY_DISABLED")
    assert ok(APIClient().get(f"{API}/propriete-reelle/etat"))["enabled"] is False
    # Le drapeau prime sur le refus par role : un compte sans droit `registry:*` recoit aussi 404 (F1).
    err(world.client("admin").get(f"{API}/registre/journal"), 404, "REGISTRY_DISABLED")
    err(world.client("principal").post(f"{API}/propriete-reelle/declarations", {"nature": "INITIALE"}, format="json"), 404, "REGISTRY_DISABLED")
    # Carte du tableau de bord et contexte : toujours servis (ils indiquent le module ferme).
    assert ok(world.client("owner").get(f"{API}/propriete-reelle/carte"))["enabled"] is False
    assert ok(world.client("admin").get(f"{API}/registre/contexte"))["enabled"] is False
    assert APIClient().get(f"{API}/propriete-reelle/mon-dossier").status_code == 401


def test_declared_ceilings_refuse_other_roles(world):
    """Plafonds declares (F1) : chaque espace n'est atteint que par ses roles `registry:*`."""
    principal, owner, agent, committee = (world.client(k) for k in ("principal", "owner", "agent", "committee"))
    err(principal.get(f"{API}/propriete-reelle/mon-dossier"), 403)
    err(principal.post(f"{API}/propriete-reelle/confirmation-annuelle/code", {"channel": "EMAIL"}, format="json"), 403)
    err(owner.get(f"{API}/propriete-reelle/consultations"), 403)
    err(owner.get(f"{API}/registre/dossiers"), 403)
    err(agent.post(f"{API}/registre/seuils", {}, format="json"), 403)
    err(agent.get(f"{API}/registre/journal"), 403)
    err(committee.put(f"{API}/registre/dossiers/{IDS['A']}/instruction", {}, format="json"), 403)
    # Carte et contexte : toute session (donnees propres seulement).
    assert ok(principal.get(f"{API}/propriete-reelle/carte"))["status"] == "INDISPONIBLE"
    assert ok(owner.get(f"{API}/registre/contexte"))["roles"] == []


def test_admin_has_no_access_to_dossiers(flow, world):
    flow.ready()
    err(world.client("admin").get(f"{API}/registre/dossiers/{flow.id}"), 403)
    err(world.client("admin").get(f"{API}/registre/tableau-de-bord"), 403)
    # Plafond declare (F1) : l'ADMIN n'a aucun droit `registry:*`, refus avant toute lecture.
    err(world.client("admin").get(f"{API}/propriete-reelle/pieces/00000000-0000-0000-0000-000000000000/fichier"), 403)


def test_internal_roles_require_mfa(world):
    agent = world.users["agent"]
    agent.mfa_enabled = False
    agent.save(update_fields=["mfa_enabled"])
    err(world.client("agent").get(f"{API}/registre/tableau-de-bord"), 403, "MFA_REQUIRED")
    assert ok(world.client("agent").get(f"{API}/registre/contexte"))["mfaEnabled"] is False


def test_agent_sees_only_assigned_dossiers_and_must_confirm_no_link(flow, world):
    flow.ready()
    err(world.client("agent").get(f"{API}/registre/dossiers/{flow.id}"), 404)
    ok(flow.assign("agent"))
    err(world.client("agent2").get(f"{API}/registre/dossiers/{flow.id}"), 404)
    err(world.client("agent").get(f"{API}/registre/dossiers/{flow.id}"), 409, "CONFLICT_CHECK_REQUIRED")
    ok(flow.confirm("agent"))
    ok(world.client("agent").get(f"{API}/registre/dossiers/{flow.id}"))
    actions = list(JournalEntry.objects.filter(declaration_id=flow.id).values_list("action", flat=True))
    assert "conflict.no_link_confirmed" in actions and "declaration.opened" in actions


def test_declared_link_blocks_assignment(flow, world):
    flow.ready()
    AgentProfile.objects.create(user=world.users["agent"], declared_links=[{"kind": "PERSONNE", "name": "Mme A Exemple", "identifier": ""}])
    err(flow.assign("agent"), 409, "CONFLICT_OF_INTEREST")


def test_gcl_group_participation_requires_independent_agent(flow, world):
    """Critere de recette 8."""
    flow.ready(answers={"hasOtherControl": False, "gclGroupParticipation": True, "gclGroupPct": "10", "olderThanOneYear": False})
    err(flow.assign("agent"), 409, "GCL_GROUP_INDEPENDENCE")
    ok(world.client("manager").put(f"{API}/registre/agents/{world.users['agent'].id}", {"independent_of_investments": True}, format="json"))
    ok(flow.assign("agent"))


def test_principal_sees_nothing_before_engagement_and_company_is_notified(flow, world, capture):
    """Critere de recette 7."""
    _decided(flow)
    do = world.client("principal")
    company_id = ok(flow.owner.get(f"{API}/propriete-reelle/mon-dossier"))["company"]["id"]
    found = ok(do.get(f"{API}/propriete-reelle/consultations/entreprises?q=Pêcheries"))["results"]
    assert [r["id"] for r in found] == [company_id] and set(found[0]) == {"id", "name", "rccm", "status", "isExample"}
    c = ok(
        do.post(
            f"{API}/propriete-reelle/consultations",
            {"company_id": company_id, "market_reference": "AO-2026-014", "motive": "Référencement fournisseur"},
            format="json",
        ),
        201,
    )
    assert c["engaged"] is False and c["engagementText"]["provisional"] is True and c["declaration"] is None
    mail.outbox.clear()
    err(do.get(f"{API}/propriete-reelle/consultations/{c['id']}"), 403, "ENGAGEMENT_REQUIRED")
    assert do.get(f"{API}/propriete-reelle/consultations/{c['id']}/pdf").status_code == 403
    assert not any("consulté" in m.subject for m in mail.outbox)
    with capture():
        ok(
            do.post(
                f"{API}/propriete-reelle/consultations/{c['id']}/engagement",
                {"text_id": c["engagementText"]["id"], "accepted": True},
                format="json",
            )
        )
        data = ok(do.get(f"{API}/propriete-reelle/consultations/{c['id']}"))
    assert any(m.subject == "Votre dossier a été consulté par un donneur d'ordres" and m.to == [world.users["owner"].email] for m in mail.outbox)
    declaration = data["declaration"]
    # Les pieces d'identite ne sont jamais affichees : type et mention seulement ; aucun numero ni coordonnee.
    identity = [p for p in declaration["pieces"] if p["kind"] == "PIECE_IDENTITE"]
    assert identity and all(set(p) == {"kind", "kindLabel", "personId", "mention"} for p in identity)
    assert all(p["mention"] == "vérifiée par la Cellule" for p in identity)
    raw = json.dumps(declaration)
    assert "OPA123456" not in raw and "a@exemple.test" not in raw
    # Journal des consultations visible par la MPME : qui, quand, motif.
    log = ok(flow.owner.get(f"{API}/propriete-reelle/mon-dossier"))["consultations"]
    assert log[0]["organisation"] and log[0]["motive"] == "Référencement fournisseur" and log[0]["market"] == "AO-2026-014"
    pdf = do.get(f"{API}/propriete-reelle/consultations/{c['id']}/pdf")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")


def test_principal_must_accept_again_for_each_new_version(flow, world):
    _decided(flow)
    do = world.client("principal")
    company_id = ok(flow.owner.get(f"{API}/propriete-reelle/mon-dossier"))["company"]["id"]
    c = ok(
        do.post(
            f"{API}/propriete-reelle/consultations", {"company_id": company_id, "market_reference": "AO-1", "motive": "Marché"}, format="json"
        ),
        201,
    )
    ok(
        do.post(
            f"{API}/propriete-reelle/consultations/{c['id']}/engagement", {"text_id": c["engagementText"]["id"], "accepted": True}, format="json"
        )
    )
    # Nouvelle version decidee : un nouvel engagement est exige.
    flow.create("MISE_A_JOUR")
    flow.upload_required()
    flow.consents()
    flow.sign_declarant()
    flow.deposit()
    flow.instruct()
    flow.decide("VERIFIEE_RESERVES", manager="manager2")
    c2 = ok(
        do.post(
            f"{API}/propriete-reelle/consultations", {"company_id": company_id, "market_reference": "AO-2", "motive": "Marché"}, format="json"
        ),
        201,
    )
    assert c2["engaged"] is False and c2["version"] == 2


def test_principal_requires_mfa(world):
    p = world.users["principal"]
    p.mfa_enabled = False
    p.save(update_fields=["mfa_enabled"])
    err(world.client("principal").get(f"{API}/propriete-reelle/consultations"), 403, "MFA_REQUIRED")


@pytest.mark.parametrize("role", ["PRINCIPAL", "COMPANY"])
def test_consulting_roles_can_activate_mfa_from_the_platform_setup_screen(world, make_user, role):
    """L'ecran d'activation commun (POST /auth/mfa/setup puis /auth/mfa/verify) est ouvert aux roles de consultation."""
    import pyotp

    user = make_user(role, email=f"consult-{role.lower()}@exemple.test")
    client = client_for(user)
    err(client.get(f"{API}/propriete-reelle/consultations"), 403, "MFA_REQUIRED")
    response = client.post(f"{API}/auth/mfa/setup")
    assert response.status_code == 200, response.content
    setup = response.json()
    secret = re.search(r"[?&]secret=([A-Z2-7]+)", setup["otpauthUrl"]).group(1)
    assert setup["qrCodeDataUrl"].startswith("data:image/png;base64,")
    assert client.post(f"{API}/auth/mfa/verify", {"code": pyotp.TOTP(secret).now()}, format="json").status_code == 200
    assert ok(client.get(f"{API}/propriete-reelle/consultations"))["results"] == []


def test_public_fiche_contains_no_name_and_no_piece(flow, world):
    """Critere de recette 6 : controle automatise du rendu de la fiche publique."""
    _decided(flow)
    owner = world.users["owner"]
    doc = official.issue(
        kind=OfficialDocumentKind.ATTESTATION_GCL,
        holder=owner,
        holder_name=COMPANY["name"],
        title="Attestation GCL",
        object="Attestation GCL (EXEMPLE)",
    )
    response = APIClient().get(f"{API}/propriete-reelle/fiche-publique/{doc.verification_code}")
    data = ok(response)
    assert set(data) == {
        "name",
        "rccm",
        "sector",
        "status",
        "verifiedOn",
        "pcr",
        "pcrDisplay",
        "gclGroupParticipation",
        "disclaimer",
        "privateToolNote",
    }
    assert data["status"] == "Vérifiée avec réserves" and data["pcrDisplay"] == "61,00 %" and data["sector"] == "Forêt, pêche et élevage"
    raw = response.content.decode()
    for forbidden in ("Mme A", "M. B", "M. C", "M. D", "Exemple", "OPA123456", "@exemple.test", "Passeport", "piece", "pièce", "Déclarant"):
        assert forbidden not in raw, forbidden
    for wording in ("registre officiel", "registre national"):
        assert wording not in raw.lower() or "ni un registre de l'état" in raw.lower()


def test_gcl_group_accounts_get_no_internal_right(world, settings):
    settings.OWNERSHIP_REGISTRY_GCL_GROUP_DOMAINS = ["exemple.test"]
    err(world.client("agent").get(f"{API}/registre/tableau-de-bord"), 403)


def test_pieces_never_readable_by_principal(flow, world):
    _decided(flow)
    piece = ok(flow.owner.get(f"{API}/propriete-reelle/declarations/{flow.id}"))["pieces"][0]["id"]
    err(world.client("principal").get(f"{API}/propriete-reelle/pieces/{piece}/fichier"), 403)
    _ = IDS
