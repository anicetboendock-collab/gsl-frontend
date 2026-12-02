"""Parcours complet par l'API : declaration (§3), calcul (§4), instruction et decision (§5), lien avec l'Attestation (§7)."""

import datetime

from django.core import mail
from django.utils import timezone

from ownership_registry import services
from ownership_registry.models import ChainEntity, Declaration, Piece, RegistryCompany, StatusChange
from ownership_registry.tests.conftest import API, IDS, annex4_structure, err, ok, subject_id


def test_annex4_through_the_api_with_nominee_marking(flow, capture):
    with capture():
        flow.ready()
    d = Declaration.objects.get(id=flow.id)
    assert d.status == "DEPOSEE"
    comp = d.computation
    assert comp["indicator1"]["display"] == "75,00 %" and comp["indicator1"]["reached"] is True
    assert comp["pcr"]["display"] == "61,00 %" and comp["pcr"]["threshold_display"] == "51,00 %" and comp["pcr"]["reached"] is True
    assert comp["workers"]["display"] == "0,00 %" and comp["workers"]["reached"] is False
    assert comp["suggested_outcome"] == "VERIFIEE_RESERVES"
    assert comp["disclaimer"] == "Calcul du Programme GCL, sans valeur d'appréciation administrative"
    assert comp["pcr"]["gap_display"] == "+10,00 %"
    # Accuse de depot envoye depuis l'adresse du Registre.
    assert any(m.from_email.endswith("registre@generationcontenulocal.cd>") and "Accusé de dépôt" in m.subject for m in mail.outbox)
    detail = flow.instruct()
    signals = {s["code"]: s for s in detail["signals"]}
    assert signals["TRAVAILLEURS_INF_SEUIL"]["checked"] and signals["TRAVAILLEURS_INF_SEUIL"]["autoDetected"]
    ok(
        flow.internal("agent").post(
            f"{API}/registre/dossiers/{flow.id}/prete-nom",
            {"person_id": IDS["A"], "established": True, "motivation": "Entretien : agit pour le compte de M. D."},
            format="json",
        )
    )
    d.refresh_from_db()
    assert d.computation["indicator1"]["display"] == "35,00 %" and d.computation["pcr"]["display"] == "21,00 %"


def test_vérifiée_impossible_while_a_checked_signal_lacks_appreciation(flow):
    flow.ready()
    flow.instruct()
    flow.control_pieces()
    body = {"outcome": "VERIFIEE", "motivation": "Tout est cohérent."}
    err(flow.internal("agent").post(f"{API}/registre/dossiers/{flow.id}/proposition", body, format="json"), 409, "SIGNALS_UNAPPRECIATED")
    flow.appreciate_all()
    ok(flow.internal("agent").post(f"{API}/registre/dossiers/{flow.id}/proposition", body, format="json"))


def test_full_decision_cycle_and_attestation_gate(flow, world, capture):
    owner = world.users["owner"]
    assert services.attestation_block_reason(owner.id)  # aucun dossier : Attestation bloquee
    with capture():
        flow.ready()
        flow.instruct()
        # La proposition ne peut pas etre validee par son auteur (le Responsable qui instruit lui-meme).
        detail = flow.decide("VERIFIEE_RESERVES")
    assert detail["status"] == "DECISION_NOTIFIEE" and detail["outcome"] == "VERIFIEE_RESERVES"
    assert detail["reserve"]["deadline"] == "2027-06-30"
    assert services.attestation_block_reason(owner.id) is None
    company = RegistryCompany.objects.get(owner=owner)
    assert company.next_annual_confirmation and company.renewal_due
    assert any("Décision sur votre déclaration" in m.subject for m in mail.outbox)
    # Carte du tableau de bord MPME.
    card = ok(flow.owner.get(f"{API}/propriete-reelle/carte"))
    assert card["message"].startswith("Votre déclaration est vérifiée avec réserves. Prochaine confirmation annuelle :")
    # Document de preparation ARSP, avec la mention exacte.
    response = flow.owner.get(f"{API}/propriete-reelle/declarations/{flow.id}/arsp")
    assert response.status_code == 200 and response["Content-Type"] == "application/pdf"


def test_manager_cannot_validate_own_proposal(flow, world):
    flow.ready()
    ok(flow.assign("agent"))
    # Le Responsable instruit lui-meme (droit registry:instruct), puis tente de valider sa propre proposition.
    ok(flow.confirm("manager"))
    ok(flow.internal("manager").post(f"{API}/registre/dossiers/{flow.id}/recevabilite", {"decision": "RECEVABLE"}, format="json"))
    flow.control_pieces("manager")
    flow.appreciate_all("manager")
    body = {"outcome": "NON_VERIFIEE", "motivation": "Chaîne incomplète."}
    ok(flow.internal("manager").post(f"{API}/registre/dossiers/{flow.id}/proposition", body, format="json"))
    err(
        flow.internal("manager").post(f"{API}/registre/dossiers/{flow.id}/validation", {"approve": True, "motivation": "OK."}, format="json"),
        409,
        "SEPARATION_DES_TACHES",
    )
    ok(flow.confirm("manager2"))
    ok(
        flow.internal("manager2").post(
            f"{API}/registre/dossiers/{flow.id}/validation", {"approve": True, "motivation": "Validée."}, format="json"
        )
    )


def test_deposit_impossible_without_every_consent(flow):
    """Critere de recette 5."""
    flow.create()
    flow.fill()
    flow.upload_required()
    flow.consents(skip=("M. C Exemple",))
    flow.sign_declarant()
    body = err(flow.owner.post(f"{API}/propriete-reelle/declarations/{flow.id}/depot", {}, format="json"), 409, "DEPOSIT_BLOCKED")
    codes = [i["code"] for i in body["details"]["issues"]]
    assert codes == ["CONSENT_MISSING"]


def test_consent_link_is_single_use(flow):
    flow.create()
    flow.fill()
    flow.upload_required()
    links = flow.consents()
    token = links[0]["demoLink"].rsplit("/", 1)[-1]
    from rest_framework.test import APIClient

    err(APIClient().get(f"{API}/propriete-reelle/consentement/{token}"), 410, "CONSENT_LINK_USED")
    err(APIClient().get(f"{API}/propriete-reelle/consentement/inconnu"), 404, "CONSENT_LINK_INVALID")


def test_editing_after_signature_invalidates_declarant_signature(flow):
    flow.create()
    flow.fill()
    flow.upload_required()
    flow.consents()
    flow.sign_declarant()
    assert flow.controls()["declarantSigned"] is True
    ok(flow.owner.patch(f"{API}/propriete-reelle/declarations/{flow.id}", {"company": {"head_office": "Lubumbashi"}}, format="json"))
    assert flow.controls()["declarantSigned"] is False


def test_loop_refused_with_explicit_message_in_the_wizard(flow):
    """Critere de recette 3 : A detient B qui detient A."""
    detail = flow.create()
    s = annex4_structure(subject_id(detail))
    a, b = "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"
    s["entities"] = [{"id": a, "name": "A SARL", "country": "CD"}, {"id": b, "name": "B SARL", "country": "CD"}]
    s["holdings"] = [
        {"holder_id": a, "held_id": subject_id(detail), "capital_pct": "100", "votes_pct": "100"},
        {"holder_id": b, "held_id": a, "capital_pct": "100", "votes_pct": "100"},
        {"holder_id": a, "held_id": b, "capital_pct": "100", "votes_pct": "100"},
    ]
    flow.fill(structure=s)
    issues = flow.controls()["issues"]
    cycle = [i for i in issues if i["code"] == "CYCLE"]
    assert cycle and cycle[0]["message"].startswith("Structure en boucle refusée")
    assert "A SARL qui détient B SARL" in cycle[0]["message"] or "B SARL qui détient A SARL" in cycle[0]["message"]


def test_mandatory_persons_foreign_4_99_vs_congolese_1(flow):
    """Critere de recette 4, de bout en bout."""
    detail = flow.create()
    sid = subject_id(detail)
    s = annex4_structure(sid)
    s["entities"] = []
    s["holdings"] = [
        {"holder_id": IDS["C"], "held_id": sid, "capital_pct": "4.99", "votes_pct": "4.99"},
        {"holder_id": IDS["B"], "held_id": sid, "capital_pct": "1", "votes_pct": "1"},
        {"holder_id": IDS["D"], "held_id": sid, "capital_pct": "94.01", "votes_pct": "94.01"},
    ]
    s["persons"] = [p for p in s["persons"] if p["id"] != IDS["A"]]
    flow.fill(structure=s)
    names = {m["personId"] for m in flow.controls()["mandatoryPersons"]}
    assert IDS["C"] not in names and IDS["B"] in names and IDS["D"] in names


def test_one_declaration_in_progress_and_conditional_pieces(flow):
    flow.create()
    err(flow.owner.post(f"{API}/propriete-reelle/declarations", {"nature": "INITIALE"}, format="json"), 409)
    flow.fill(answers={"hasOtherControl": True, "gclGroupParticipation": False, "olderThanOneYear": True})
    controls = flow.controls()
    kinds = {p["kind"] for p in controls["requiredPieces"]}
    assert {"PACTE_CONTROLE", "PV_ASSEMBLEES", "PV_PERTE_REINVESTISSEMENT", "IMMATRICULATION_CHAINE"} <= kinds
    assert any(i["code"] == "CONTROL_PIECE" for i in controls["issues"])


def test_piece_format_size_and_identity_storage(flow, settings):
    from django.core.files.uploadedfile import SimpleUploadedFile

    flow.create()
    flow.fill()
    bad = SimpleUploadedFile("x.txt", b"bonjour", content_type="text/plain")
    err(flow.owner.post(f"{API}/propriete-reelle/declarations/{flow.id}/pieces", {"file": bad, "kind": "STATUTS"}, format="multipart"), 400)
    big = SimpleUploadedFile("big.pdf", b"%PDF-1.4" + b"0" * (10 * 1024 * 1024 + 10), content_type="application/pdf")
    err(flow.owner.post(f"{API}/propriete-reelle/declarations/{flow.id}/pieces", {"file": big, "kind": "STATUTS"}, format="multipart"), 413)
    identity = flow.upload("PIECE_IDENTITE", person_id=IDS["A"])
    general = flow.upload("STATUTS")
    assert identity["identityStorage"] is True and general["identityStorage"] is False
    pi, pg = Piece.objects.get(id=identity["id"]), Piece.objects.get(id=general["id"])
    assert pi.storage_key.startswith("registre-identite/") and pg.storage_key.startswith("registre-pieces/")
    # Cle distincte : la piece d'identite ne se dechiffre pas avec la cle generale des fichiers.
    from core import storage
    from core.crypto import decrypt_bytes

    blob = storage._s3().get_object(Bucket=pi.bucket, Key=pi.storage_key)["Body"].read()
    try:
        decrypt_bytes(blob)
        decrypted = True
    except Exception:
        decrypted = False
    assert decrypted is False
    response = flow.owner.get(f"{API}/propriete-reelle/pieces/{identity['id']}/fichier")
    assert response.status_code == 200 and response.content.startswith(b"%PDF")


def test_sla_excludes_waiting_periods(flow):
    flow.ready()
    flow.instruct()
    d = Declaration.objects.get(id=flow.id)
    monday = timezone.make_aware(datetime.datetime(2026, 11, 2, 9))
    d.admissible_at = monday
    d.save()
    StatusChange.objects.filter(declaration=d).delete()
    StatusChange.objects.create(declaration=d, from_status="EN_INSTRUCTION", to_status="EN_ATTENTE", at=monday + datetime.timedelta(days=2))
    StatusChange.objects.create(declaration=d, from_status="EN_ATTENTE", to_status="EN_INSTRUCTION", at=monday + datetime.timedelta(days=9))
    # Du mardi 3 au vendredi 13 novembre : 9 jours ouvres, dont 5 « En attente » (mer. 4 -> mar. 10 exclus).
    assert services.business_days_elapsed(d, until=monday + datetime.timedelta(days=11)) == 4


def test_waiting_status_and_reply(flow, world):
    flow.ready()
    flow.instruct()
    ok(
        flow.internal("agent").post(
            f"{API}/registre/dossiers/{flow.id}/demandes",
            {"kind": "PIECES", "message": "Statuts certifiés.", "due_date": "2026-12-01"},
            format="json",
        )
    )
    detail = ok(flow.owner.get(f"{API}/propriete-reelle/declarations/{flow.id}"))
    assert detail["status"] == "EN_ATTENTE"
    req = detail["requests"][0]["id"]
    flow.upload("STATUTS")
    ok(
        flow.owner.post(
            f"{API}/propriete-reelle/declarations/{flow.id}/demandes/{req}/reponse", {"answer": "Statuts certifiés joints."}, format="json"
        )
    )
    ok(flow.internal("agent").post(f"{API}/registre/dossiers/{flow.id}/reprise", {}, format="json"))
    assert Declaration.objects.get(id=flow.id).status == "EN_INSTRUCTION"


def test_update_creates_new_version_and_keeps_history(flow):
    flow.ready()
    flow.instruct()
    flow.decide("VERIFIEE_RESERVES")
    update = ok(flow.owner.post(f"{API}/propriete-reelle/declarations", {"nature": "MISE_A_JOUR"}, format="json"), 201)
    assert update["version"] == 2
    assert ChainEntity.objects.filter(declaration_id=update["id"], name="Société Y SARL").exists()
    mine = ok(flow.owner.get(f"{API}/propriete-reelle/mon-dossier"))
    assert [d["version"] for d in mine["declarations"]] == [2, 1] and mine["current"]["version"] == 1


def test_annual_confirmation_one_click(flow):
    flow.ready()
    flow.instruct()
    flow.decide("VERIFIEE_RESERVES")
    company = RegistryCompany.objects.get(owner=flow.w.users["owner"])
    before = company.next_annual_confirmation
    code = ok(flow.owner.post(f"{API}/propriete-reelle/confirmation-annuelle/code", {"channel": "SMS"}, format="json"))["demoCode"]
    text = ok(flow.owner.get(f"{API}/propriete-reelle/mon-dossier"))["texts"]["confirmation"]["id"]
    ok(flow.owner.post(f"{API}/propriete-reelle/confirmation-annuelle", {"code": code, "text_id": text, "accepted": True}, format="json"), 201)
    company.refresh_from_db()
    assert company.next_annual_confirmation == services.add_years(before, 1)
