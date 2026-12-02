"""
Mesures et recours (§5.4, Art. 24 et 25), journal chaine (§10), conservation (§11), seuils (§4.4), rappels (§6) —
criteres de recette 2, 9, 10 et 11 (§15).
"""

import datetime

import pytest
from django.db import connection, transaction
from django.db.utils import DatabaseError
from django.utils import timezone

from documents import official
from documents.models import OfficialDocument, OfficialDocumentKind
from ownership_registry import journal, params, services, tasks
from ownership_registry.models import JournalEntry, Measure, Person, Piece, RegistryCompany, ReminderLog
from ownership_registry.tests.conftest import API, COMPANY, err, ok


def _decided(flow):
    flow.ready()
    flow.instruct()
    flow.decide("VERIFIEE_RESERVES")
    return RegistryCompany.objects.get(owner=flow.w.users["owner"])


# --- Seuils (critere 2) --------------------------------------------------------------------------------------------


@pytest.mark.django_db
def test_thresholds_table_and_sector_mentions():
    rows = list(params.current_thresholds())
    assert len([r for r in rows if not r.sector_legislation]) == 30  # Annexe 5 recue : 30 rubriques
    assert params.applicable_threshold("HYDROCARBURES")["natural_person"] == 8
    assert params.applicable_threshold("PETITS_COMMERCES")["natural_person"] == 100
    assert params.applicable_threshold("PETITS_COMMERCES")["workers"] is None
    mines = params.applicable_threshold("MINES")
    assert mines["natural_person"] is None and mines["sector_legislation"] is True
    assert params.applicable_threshold("TRANSPORT_TERRESTRE")["general_rule"] is True
    # Activites multiples : le seuil le plus eleve s'applique.
    assert params.applicable_threshold("COMMERCE", ["MEDIAS_PUBLICITE"])["natural_person"] == 51


def test_displayed_thresholds_for_hydrocarbons_small_shops_and_mining(flow):
    flow.create()
    for sector, expected in (
        ("HYDROCARBURES", "8,00 %"),
        ("PETITS_COMMERCES", "100,00 %"),
        ("MINES", "seuil fixé par la législation sectorielle"),
    ):
        flow.fill(sector=sector)
        assert flow.controls()["computation"]["pcr"]["thresholdDisplay"] == expected


def test_threshold_history_and_manager_only(world):
    body = {
        "code": "HYDROCARBURES",
        "natural_person_threshold": "10",
        "worker_threshold": "5",
        "valid_from": "2027-01-01",
        "change_reason": "Décret d'application (EXEMPLE).",
    }
    err(world.client("agent").post(f"{API}/registre/seuils", body, format="json"), 403)
    ok(world.client("manager").post(f"{API}/registre/seuils", body, format="json"), 201)
    assert params.threshold_for("HYDROCARBURES").natural_person_threshold == 8  # en vigueur aujourd'hui
    assert params.threshold_for("HYDROCARBURES", datetime.date(2027, 1, 2)).natural_person_threshold == 10
    history = ok(world.client("manager").get(f"{API}/registre/seuils"))["results"]
    assert len([h for h in history if h["code"] == "HYDROCARBURES"]) == 2


# --- Mesures (critere 9) ---------------------------------------------------------------------------------------------


def test_no_suspension_without_the_three_steps(flow, world):
    company = _decided(flow)
    owner = world.users["owner"]
    doc = official.issue(
        kind=OfficialDocumentKind.ATTESTATION_GCL, holder=owner, holder_name=COMPANY["name"], title="Attestation GCL", object="EXEMPLE"
    )
    manager = world.client("manager")
    m = ok(
        manager.post(
            f"{API}/registre/entreprises/{company.id}/mesures",
            {"kind": "RETRAIT", "facts": "Prête-nom établi lors de l'entretien."},
            format="json",
        ),
        201,
    )["result"]
    assert m["step"] == "FAITS_NOTIFIES"
    # Etape 3 impossible avant les observations ou l'expiration du delai de 15 jours.
    err(
        manager.post(f"{API}/registre/mesures/{m['id']}/decision", {"apply": True, "motivation": "Retrait."}, format="json"),
        409,
        "CONTRADICTORY_PROCEDURE",
    )
    company.refresh_from_db()
    assert official.status_of(OfficialDocument.objects.get(id=doc.id)) == "VALID"
    ok(
        flow.owner.post(
            f"{API}/propriete-reelle/mesures/{m['id']}/observations", {"text": "Nous contestons les faits reprochés."}, format="json"
        )
    )
    ok(
        manager.post(
            f"{API}/registre/mesures/{m['id']}/decision", {"apply": True, "motivation": "Observations examinées, faits établis."}, format="json"
        )
    )
    assert official.status_of(OfficialDocument.objects.get(id=doc.id)) == "REVOKED"
    assert services.current_declaration(company).outcome == "REJETEE"
    measure = Measure.objects.get(id=m["id"])
    assert measure.facts_notified_at and measure.observations_at and measure.decided_at


def test_suspension_after_deadline_and_principals_informed(flow, world, capture):
    company = _decided(flow)
    do = world.client("principal")
    c = ok(
        do.post(
            f"{API}/propriete-reelle/consultations",
            {"company_id": str(company.id), "market_reference": "AO-7", "motive": "Marché"},
            format="json",
        ),
        201,
    )
    ok(
        do.post(
            f"{API}/propriete-reelle/consultations/{c['id']}/engagement", {"text_id": c["engagementText"]["id"], "accepted": True}, format="json"
        )
    )
    ok(do.get(f"{API}/propriete-reelle/consultations/{c['id']}"))
    m = services.open_measure(flow.w.auth("manager"), company.id, {"kind": "SUSPENSION", "facts": "Retard de mise à jour de plus de 30 jours."})
    Measure.objects.filter(id=m.id).update(observations_deadline=timezone.localdate() - datetime.timedelta(days=1))
    from django.core import mail

    with capture():
        services.decide_measure(flow.w.auth("manager"), m.id, True, "Aucune observation dans le délai.")
    company.refresh_from_db()
    assert company.suspended_at
    assert services.attestation_block_reason(company.owner_id)
    assert any(m.subject == "Information sur une entreprise consultée" and m.to == [world.users["principal"].email] for m in mail.outbox)


def test_reminders_never_sanction(flow):
    company = _decided(flow)
    due = company.next_annual_confirmation
    assert tasks.send_reminders((due - datetime.timedelta(days=30)).isoformat())["sent"] == 1
    assert tasks.send_reminders((due - datetime.timedelta(days=30)).isoformat())["sent"] == 0  # idempotent
    result = tasks.send_reminders((due + datetime.timedelta(days=16)).isoformat())
    company.refresh_from_db()
    assert result["flagged"] == 1 and company.late_flagged_at and not company.suspended_at
    assert services.current_declaration(company).outcome == "VERIFIEE_RESERVES"
    assert ReminderLog.objects.filter(company=company).exists()


# --- Recours ------------------------------------------------------------------------------------------------------------


def test_appeal_within_15_days_decided_by_committee(flow, world):
    _decided(flow)
    ok(
        flow.owner.post(
            f"{API}/propriete-reelle/declarations/{flow.id}/recours",
            {"grounds": "La réserve ne tient pas compte du plan d'actionnariat salarié."},
            format="json",
        ),
        201,
    )
    committee = world.client("committee")
    appeals = ok(committee.get(f"{API}/registre/recours"))["results"]
    assert appeals[0]["status"] == "DEPOSE"
    err(committee.get(f"{API}/registre/dossiers/{flow.id}"), 409, "CONFLICT_CHECK_REQUIRED")
    ok(flow.confirm("committee"))
    ok(committee.get(f"{API}/registre/dossiers/{flow.id}"))
    body = {"outcome": "REFORMEE", "new_outcome": "VERIFIEE", "motivation": "Plan d'actionnariat salarié signé : réserve levée."}
    ok(committee.post(f"{API}/registre/recours/{appeals[0]['id']}/decision", body, format="json"))
    detail = ok(flow.owner.get(f"{API}/propriete-reelle/declarations/{flow.id}"))
    assert detail["status"] == "DECISION_NOTIFIEE" and detail["outcome"] == "VERIFIEE"


def test_appeal_refused_after_deadline(flow):
    _decided(flow)
    from ownership_registry.models import Declaration

    Declaration.objects.filter(id=flow.id).update(notified_at=timezone.now() - datetime.timedelta(days=16))
    err(flow.owner.post(f"{API}/propriete-reelle/declarations/{flow.id}/recours", {"grounds": "Contestation tardive."}, format="json"), 409)


# --- Journal (critere 10) ---------------------------------------------------------------------------------------------


def test_database_refuses_journal_update(flow):
    flow.create()
    entry = JournalEntry.objects.first()
    with pytest.raises(DatabaseError), transaction.atomic():
        JournalEntry.objects.filter(id=entry.id).update(action="falsifie")


def test_integrity_check_detects_direct_modification(flow, world):
    flow.ready()
    assert journal.verify()[0] is True
    target = JournalEntry.objects.order_by("sequence")[2]
    with connection.cursor() as cursor:
        cursor.execute("ALTER TABLE rpr_journal DISABLE TRIGGER rpr_journal_append_only")
        cursor.execute("UPDATE rpr_journal SET payload = %s WHERE id = %s", ['{"falsifie": true}', str(target.id)])
        cursor.execute("ALTER TABLE rpr_journal ENABLE TRIGGER rpr_journal_append_only")
    intact, broken_at, _ = journal.verify()
    assert intact is False and broken_at == target.sequence
    result = tasks.verify_journal()
    assert result["intact"] is False and result["brokenAt"] == target.sequence


# --- Conservation (critere 11) -----------------------------------------------------------------------------------------


def test_retention_anonymizes_dossier_ended_more_than_five_years_ago(flow, capture):
    company = _decided(flow)
    ok(flow.w.client("manager").post(f"{API}/registre/entreprises/{company.id}/fin-de-relation", {"ended_on": "2020-06-30"}, format="json"))
    with capture():
        result = tasks.retention_purge("2026-11-01")
    assert result["anonymized"] == 1
    company.refresh_from_db()
    assert company.anonymized_at
    persons = Person.objects.filter(declaration__company=company)
    assert persons.exists() and all(p.anonymized and p.last_name == "Anonymisé" and not p.id_document_number and not p.email for p in persons)
    assert all(p.destroyed_at for p in Piece.objects.filter(declaration__company=company))
    # Une relation terminee il y a moins de cinq ans n'est pas touchee.
    company2 = RegistryCompany.objects.create(
        owner=flow.w.users["agent"], name="Récente EXEMPLE", file_number="RPR-2026-99999", relationship_ended_on=datetime.date(2023, 1, 1)
    )
    tasks.retention_purge("2026-11-01")
    company2.refresh_from_db()
    assert company2.anonymized_at is None


def test_statistics_have_no_nominative_data(flow, world):
    _decided(flow)
    data = ok(world.client("manager").get(f"{API}/registre/statistiques"))
    raw = str(data)
    assert "Mme A" not in raw and "Pêcheries" not in raw
    assert data["byOutcome"] == [{"outcome": "VERIFIEE_RESERVES", "label": "Vérifiée avec réserves", "count": 1}]


def test_bods_export_manager_only_and_journaled(flow, world):
    _decided(flow)
    err(world.client("agent").get(f"{API}/registre/dossiers/{flow.id}/bods"), 403)
    ok(flow.confirm("manager"))
    data = ok(world.client("manager").get(f"{API}/registre/dossiers/{flow.id}/bods"))
    kinds = [s["recordType"] for s in data["statements"]]
    assert kinds.count("person") == 4 and kinds.count("entity") == 2 and kinds.count("relationship") == 5
    assert "OPA123456" not in str(data)
    assert JournalEntry.objects.filter(action="bods.exported").exists()


def test_authority_transmission_sealed_and_discreet(flow, world):
    from ownership_registry.tests.conftest import pdf_upload

    company = _decided(flow)
    body = {
        "authority": "Parquet EXEMPLE",
        "reference": "REQ-2026-001",
        "request_date": "2026-10-30",
        "scope": "Déclaration complète",
        "discretion": True,
        "file": pdf_upload("requisition.pdf"),
    }
    t = ok(world.client("manager").post(f"{API}/registre/entreprises/{company.id}/transmissions", body, format="multipart"), 201)["result"]
    assert len(t["exportSha256"]) == 64 and len(t["exportSeal"]) == 64
    entry = JournalEntry.objects.get(action="transmission.exported")
    assert entry.payload["sha256"] == t["exportSha256"] and entry.discreet
    # Masquee dans le journal visible par la MPME, conservee au journal interne.
    log = ok(flow.owner.get(f"{API}/propriete-reelle/mon-dossier"))["consultations"]
    assert not any(row["action"] == "transmission.exported" for row in log)
    export = world.client("manager").get(f"{API}/registre/transmissions/{t['id']}/export")
    assert export.status_code == 200 and export.content.startswith(b"%PDF")
