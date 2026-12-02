"""Parcours complet : mise a niveau, Attestation GCL (preparation, decision, emission), suivi annuel, referencement, contrats."""

import datetime

import pytest
from django.utils import timezone

from documents.models import OfficialDocument
from notifications.models import Notification
from pme_followup.models import AttestationDecision, DossierStatus
from pme_followup.tests.conftest import API, ok

# Echeances relatives au jour du test : une date fixe finit toujours par etre depassee.
TODAY = timezone.localdate()
SOON = (TODAY + datetime.timedelta(days=30)).isoformat()
LATER = (TODAY + datetime.timedelta(days=60)).isoformat()
MUCH_LATER = (TODAY + datetime.timedelta(days=105)).isoformat()

pytestmark = pytest.mark.django_db


def test_upgrade_plan_actions_and_closure_rules(world, ivp, doc):
    w = world()
    j = f"{API}/pme/{w.journey_id}"
    assert w.officer.put(f"{j}/plan", {"summary": "Plan"}, format="json").status_code == 409  # pas de diagnostic
    assert w.officer.post(f"{j}/plan/actions", {"title": "X", "dueDate": LATER}, format="json").status_code == 409
    ivp(w, "52", "C")
    ok(w.officer.put(f"{j}/plan", {"summary": "Plan initial", "targetClass": "B", "establishedOn": "2026-10-01"}, format="json"))
    detail = ok(w.officer.put(f"{j}/plan", {"summary": "Plan révisé"}, format="json"))
    assert detail["plan"]["summary"] == "Plan révisé" and detail["plan"]["targetClass"] == "B"
    assert w.officer.post(f"{j}/plan/actions", {"title": "  ", "dueDate": LATER}, format="json").status_code == 400
    detail = ok(w.officer.post(f"{j}/plan/actions", {"title": "Statuts", "area": "LEGAL", "dueDate": LATER}, format="json"), 201)
    detail = ok(w.officer.post(f"{j}/plan/actions", {"title": "CNSS", "area": "FISCAL_SOCIAL", "dueDate": SOON}, format="json"), 201)
    first, second = (a["id"] for a in detail["plan"]["actions"])
    # Report sans motif refuse, avec motif accepte ; abandon motive.
    assert w.officer.patch(f"{API}/actions/{first}", {"dueDate": MUCH_LATER}, format="json").status_code == 400
    ok(w.officer.patch(f"{API}/actions/{first}", {"dueDate": MUCH_LATER, "note": "Greffe fermé"}, format="json"))
    assert w.officer.patch(f"{API}/actions/{second}", {"status": "ABANDONNEE"}, format="json").status_code == 400
    assert w.officer.patch(f"{API}/actions/{first}", {"title": " "}, format="json").status_code == 400
    proof = doc(w.owner_user, "statuts.pdf")
    detail = ok(
        w.officer.patch(
            f"{API}/actions/{first}", {"status": "REALISEE", "proofDocumentId": proof, "area": "LEGAL", "title": "Statuts à jour"}, format="json"
        )
    )
    action = detail["plan"]["actions"][0]
    assert (
        action["status"] == "REALISEE" and action["doneOn"] == timezone.localdate().isoformat() and action["proof"]["fileName"] == "statuts.pdf"
    )
    assert detail["upgrade"] == {"total": 2, "done": 1, "remaining": 1, "overdue": 0}
    ok(w.officer.patch(f"{API}/actions/{first}", {}, format="json"))  # rien a changer
    ok(w.officer.post(f"{j}/pieces", {"step": "MISE_A_NIVEAU", "documentId": doc(w.owner_user)}, format="json"), 201)
    ok(w.officer.post(f"{j}/pieces", {"step": "DIAGNOSTIC", "documentId": doc(w.owner_user)}, format="json"), 201)
    # Diagnostic non cloture, puis action restante : refus.
    assert (
        "diagnostic"
        in w.officer.post(f"{j}/clotures", {"step": "MISE_A_NIVEAU", "outcome": "VALIDEE"}, format="json").json()["error"]["message"]
    )
    ok(w.officer.post(f"{j}/clotures", {"step": "DIAGNOSTIC", "outcome": "VALIDEE"}, format="json"), 201)
    assert (
        "restent" in w.officer.post(f"{j}/clotures", {"step": "MISE_A_NIVEAU", "outcome": "VALIDEE"}, format="json").json()["error"]["message"]
    )
    ok(w.officer.patch(f"{API}/actions/{second}", {"status": "ABANDONNEE", "note": "Sans objet pour cette PME"}, format="json"))
    detail = ok(w.officer.post(f"{j}/clotures", {"step": "MISE_A_NIVEAU", "outcome": "VALIDEE"}, format="json"), 201)
    assert detail["step"]["code"] == "MISE_A_NIVEAU"
    # Etape close : plan et actions figes.
    assert w.officer.put(f"{j}/plan", {"summary": "Encore"}, format="json").status_code == 409
    assert w.officer.patch(f"{API}/actions/{first}", {"status": "EN_COURS"}, format="json").status_code == 409
    assert w.officer.post(f"{j}/plan/actions", {"title": "Y", "dueDate": LATER}, format="json").status_code == 409


def test_plan_without_realised_action_cannot_close(world, ivp, doc):
    w = world()
    ivp(w, "52", "C")
    j = f"{API}/pme/{w.journey_id}"
    ok(w.officer.post(f"{j}/pieces", {"step": "DIAGNOSTIC", "documentId": doc(w.owner_user)}, format="json"), 201)
    ok(w.officer.post(f"{j}/clotures", {"step": "DIAGNOSTIC", "outcome": "VALIDEE"}, format="json"), 201)
    ok(w.officer.post(f"{j}/pieces", {"step": "MISE_A_NIVEAU", "documentId": doc(w.owner_user)}, format="json"), 201)
    assert (
        "aucune action"
        in w.officer.post(f"{j}/clotures", {"step": "MISE_A_NIVEAU", "outcome": "VALIDEE"}, format="json").json()["error"]["message"]
    )
    ok(w.officer.put(f"{j}/plan", {}, format="json"))
    detail = ok(w.officer.post(f"{j}/plan/actions", {"title": "Z", "dueDate": LATER}, format="json"), 201)
    ok(w.officer.patch(f"{API}/actions/{detail['plan']['actions'][0]['id']}", {"status": "ABANDONNEE", "note": "Sans objet"}, format="json"))
    assert (
        "Aucune action"
        in w.officer.post(f"{j}/clotures", {"step": "MISE_A_NIVEAU", "outcome": "VALIDEE"}, format="json").json()["error"]["message"]
    )


def test_trainings(world, doc):
    w = world()
    j = f"{API}/pme/{w.journey_id}"
    assert w.officer.post(f"{j}/formations", {"title": " ", "startDate": "2026-09-01"}, format="json").status_code == 400
    detail = ok(w.officer.post(f"{j}/formations", {"title": "HSE", "provider": "Incubateur", "startDate": "2026-09-01"}, format="json"), 201)
    training = detail["trainings"][0]["id"]
    assert w.officer.patch(f"{API}/formations/{training}", {"endDate": "2026-08-01"}, format="json").status_code == 400
    certificate = doc(w.owner_user, "certificat.pdf")
    detail = ok(
        w.officer.patch(
            f"{API}/formations/{training}",
            {"status": "SUIVIE", "endDate": "2026-09-05", "hours": 24, "certificateDocumentId": certificate},
            format="json",
        )
    )
    assert detail["trainings"][0]["statusLabel"] == "Suivie" and detail["trainings"][0]["certificate"]["fileName"] == "certificat.pdf"
    ok(w.officer.post(f"{j}/pieces", {"step": "FORMATION", "documentId": certificate}, format="json"), 201)
    ok(w.officer.post(f"{j}/clotures", {"step": "FORMATION", "outcome": "VALIDEE"}, format="json"), 201)
    assert w.officer.post(f"{j}/formations", {"title": "Autre", "startDate": "2026-09-01"}, format="json").status_code == 409
    assert w.officer.patch(f"{API}/formations/{training}", {"hours": 2}, format="json").status_code == 409


def test_attestation_requires_closures_level_and_single_open_dossier(world, ready, ivp, doc):
    w = world()
    response = w.officer.post(f"{API}/pme/{w.journey_id}/attestations", {}, format="json")
    assert response.status_code == 409 and "clôturez" in response.json()["error"]["message"]
    w = ready()
    ivp(w, "40", "C", "2027")  # dernier diagnostic en dessous du niveau requis
    response = w.officer.post(f"{API}/pme/{w.journey_id}/attestations", {}, format="json")
    assert response.status_code == 409 and "niveau requis" in response.json()["error"]["message"]
    ivp(w, "88", "A", "2028")
    type(w.entity).objects.filter(id=w.entity.id).update(is_blocked=True)
    response = w.officer.post(f"{API}/pme/{w.journey_id}/attestations", {}, format="json")
    assert response.status_code == 409 and "intégrité" in response.json()["error"]["message"]
    type(w.entity).objects.filter(id=w.entity.id).update(is_blocked=False)
    dossier = ok(w.officer.post(f"{API}/pme/{w.journey_id}/attestations", {"summary": "S"}, format="json"), 201)
    assert dossier["classification"] == "A" and dossier["status"] == "PREPARE" and dossier["canSubmit"] is False
    assert w.officer.post(f"{API}/pme/{w.journey_id}/attestations", {}, format="json").status_code == 409
    response = w.officer.post(f"{API}/attestations/{dossier['id']}/soumission")
    assert response.status_code == 409 and "pièce" in response.json()["error"]["message"]
    piece = doc(w.owner_user)
    ok(w.officer.post(f"{API}/attestations/{dossier['id']}/pieces", {"documentId": piece}, format="json"), 201)
    assert w.officer.post(f"{API}/attestations/{dossier['id']}/pieces", {"documentId": piece}, format="json").status_code == 409


def test_officer_cannot_decide_and_preparer_never_decides(submitted, make_user, capture):
    w, dossier = submitted()
    url = f"{API}/attestations/{dossier['id']}/decision"
    body = {"outcome": "ACCORDEE", "motivation": "Dossier complet"}
    # Le responsable du suivi n'a pas la decision (fonction).
    response = w.officer.post(url, body, format="json")
    assert response.status_code == 403 and response.json()["error"]["code"] == "FORBIDDEN"
    assert w.officer.post(f"{API}/attestations/{dossier['id']}/soumission").status_code == 409
    assert w.officer.post(f"{API}/attestations/{dossier['id']}/pieces", {"documentId": dossier["id"]}, format="json").status_code == 409
    assert ok(w.admin.get(f"{API}/attestations?status=SOUMIS"))[0]["canDecide"] is True
    # Les administrateurs ont ete notifies de la soumission.
    assert Notification.objects.filter(user=w.admin_user, title="Dossier d'Attestation GCL à décider").exists()
    with capture():
        decided = ok(w.admin.post(url, {"outcome": "ACCORDEE", "motivation": "Dossier complet et conforme"}, format="json"))
    assert decided["status"] == "ACCORDEE" and decided["decision"]["decidedBy"] == "Incubateur Admin"
    assert w.admin2.post(url, body, format="json").status_code == 409  # decision finale


def test_admin_who_prepared_a_dossier_cannot_decide_it(ready, doc, capture):
    w = ready()
    dossier = ok(w.admin.post(f"{API}/pme/{w.journey_id}/attestations", {}, format="json"), 201)
    ok(w.officer.post(f"{API}/attestations/{dossier['id']}/pieces", {"documentId": doc(w.officer_user)}, format="json"), 201)
    ok(w.officer.post(f"{API}/attestations/{dossier['id']}/soumission"))
    url = f"{API}/attestations/{dossier['id']}/decision"
    response = w.admin.post(url, {"outcome": "ACCORDEE", "motivation": "Je valide"}, format="json")
    assert response.status_code == 403 and response.json()["error"]["code"] == "SEPARATION_DES_TACHES"
    assert ok(w.admin.get(f"{API}/attestations"))[0]["canDecide"] is False
    assert w.admin2.post(url, {"outcome": "ACCORDEE"}, format="json").status_code == 400  # motif obligatoire
    with capture():
        ok(w.admin2.post(url, {"outcome": "REFUSEE", "motivation": "Pièces insuffisantes"}, format="json"))
    assert not OfficialDocument.objects.filter(kind="ATTESTATION_GCL").exists()
    assert AttestationDecision.objects.get().outcome == "REFUSEE"
    # Un nouveau dossier peut etre prepare apres un refus.
    ok(w.officer.post(f"{API}/pme/{w.journey_id}/attestations", {}, format="json"), 201)


def test_granted_attestation_is_issued_valid_two_years_in_pme_documents(submitted, capture):
    w, dossier = submitted()
    with capture():
        ok(w.admin.post(f"{API}/attestations/{dossier['id']}/decision", {"outcome": "ACCORDEE", "motivation": "Conforme"}, format="json"))
    doc = OfficialDocument.objects.get(kind="ATTESTATION_GCL")
    today = timezone.localdate()
    assert doc.holder_id == w.owner_user.id and doc.holder_name == "Atelier Test SARL"
    assert doc.valid_until == today.replace(year=today.year + 2)
    assert doc.source_type == "PmeAttestationDossier" and doc.source_id == dossier["id"]
    detail = ok(w.officer.get(f"{API}/pme/{w.journey_id}"))
    assert detail["attestation"]["status"] == "VALID" and detail["attestation"]["daysLeft"] > 700
    assert detail["step"]["code"] == "ATTESTATION" and detail["nextStep"]["code"] == "SUIVI_ANNUEL"
    assert detail["attestationDossiers"][0]["officialDocumentNumber"] == doc.number
    kinds = {d["kind"] for d in detail["documents"]["official"]}
    assert {"ATTESTATION_GCL", "RAPPORT_DIAGNOSTIC_IVP", "PLAN_MISE_A_NIVEAU"} <= kinds
    assert Notification.objects.filter(user=w.owner_user, title="Attestation GCL accordée").exists()
    # Renouvellement trop tot : refuse.
    response = w.officer.post(f"{API}/pme/{w.journey_id}/attestations", {}, format="json")
    assert response.status_code == 409 and "trop tôt" in response.json()["error"]["message"]


def test_annual_review_referral_contracts_and_jobs(submitted, capture, doc):
    w, dossier = submitted()
    j = f"{API}/pme/{w.journey_id}"
    assert w.officer.post(f"{j}/suivis-annuels", {"year": 2027, "summary": "Suivi"}, format="json").status_code == 409
    with capture():
        ok(w.admin.post(f"{API}/attestations/{dossier['id']}/decision", {"outcome": "ACCORDEE", "motivation": "Conforme"}, format="json"))
    with capture():
        ok(w.officer.post(f"{j}/suivis-annuels", {"year": 2027, "reviewDate": "2027-10-01", "summary": "Activité stable"}, format="json"), 201)
    assert w.officer.post(f"{j}/suivis-annuels", {"year": 2027, "summary": "Encore une fois"}, format="json").status_code == 409
    assert OfficialDocument.objects.filter(kind="RAPPORT_SUIVI", holder=w.owner_user).count() == 1
    principals = ok(w.officer.get(f"{API}/donneurs-ordre"))
    assert [p["name"] for p in principals] == ["Mine Test SA"]
    assert w.officer.post(f"{j}/referencements", {"principalId": str(w.entity.id)}, format="json").status_code == 404
    with capture():
        detail = ok(w.officer.post(f"{j}/referencements", {"principalId": str(w.principal.id), "referredOn": "2027-01-10"}, format="json"), 201)
    assert w.officer.post(f"{j}/referencements", {"principalId": str(w.principal.id)}, format="json").status_code == 409
    referral = detail["referrals"][0]["id"]
    detail = ok(w.officer.patch(f"{API}/referencements/{referral}", {"status": "RETENU", "note": "Retenu au panel"}, format="json"))
    assert detail["referrals"][0]["statusLabel"] == "Fournisseur retenu"
    assert OfficialDocument.objects.filter(kind="DOSSIER_REFERENCEMENT").count() == 1
    contract = {"title": "Maintenance des engins", "signedOn": "2026-02-01", "referralId": referral, "amount": "25000", "currency": "USD"}
    ok(w.officer.post(f"{j}/contrats", {**contract, "proofDocumentId": doc(w.owner_user)}, format="json"), 201)
    assert w.officer.post(f"{j}/contrats", {**contract, "currency": ""}, format="json").status_code == 400
    assert w.officer.post(f"{j}/contrats", {"title": "X", "signedOn": "2026-02-01"}, format="json").status_code == 400
    assert (
        w.officer.post(f"{j}/contrats", {"title": " ", "signedOn": "2026-02-01", "principalName": "Hors plateforme"}, format="json").status_code
        == 400
    )
    future = (timezone.localdate() + datetime.timedelta(days=400)).isoformat()
    assert w.officer.post(f"{j}/contrats", {"title": "X", "signedOn": future, "principalName": "P"}, format="json").status_code == 400
    bad_ref = {"title": "X", "signedOn": "2026-02-01", "referralId": "00000000-0000-0000-0000-000000000000"}
    assert w.officer.post(f"{j}/contrats", bad_ref, format="json").status_code == 404
    ok(
        w.officer.post(
            f"{j}/contrats", {"title": "Gardiennage", "signedOn": "2026-03-01", "principalName": "Client hors plateforme"}, format="json"
        ),
        201,
    )
    ok(w.officer.put(f"{j}/emplois", {"year": 2027, "jobsCount": 12}, format="json"))
    detail = ok(w.officer.put(f"{j}/emplois", {"year": 2027, "jobsCount": 15, "note": "Correction"}, format="json"))
    assert detail["jobs"] == [{"year": 2027, "jobsCount": 15, "note": "Correction"}]
    assert detail["step"]["code"] == "CONTRATS" and detail["nextStep"] is None
    assert [c["principalName"] for c in detail["contracts"]] == ["Mine Test SA", "Client hors plateforme"]
    dossiers = ok(w.officer.get(f"{API}/attestations"))
    assert dossiers[0]["journey"]["entityName"] == "Atelier Test SARL" and dossiers[0]["status"] == DossierStatus.ACCORDEE


def test_document_download_is_limited_to_followup_pieces_and_audited(world, upload, object_storage, make_user):  # noqa: F811
    from core.models import AuditLog
    from pme_followup.tests.conftest import client_for

    w = world()
    owner_upload = client_for(w.owner_user)
    document_id = upload(owner_upload, name="rapport.pdf").json()["data"]["id"]
    other_id = upload(client_for(make_user("SME")), name="autre.pdf").json()["data"]["id"]
    assert w.officer.get(f"{API}/documents/{document_id}/fichier").status_code == 404  # pas encore verse
    ok(w.officer.post(f"{API}/pme/{w.journey_id}/pieces", {"step": "DIAGNOSTIC", "documentId": document_id}, format="json"), 201)
    response = w.officer.get(f"{API}/documents/{document_id}/fichier")
    assert response.status_code == 200 and response.content.startswith(b"%PDF")
    assert AuditLog.objects.filter(action="pme_followup.document_read", resource_id=document_id).exists()
    assert w.officer.get(f"{API}/documents/{other_id}/fichier").status_code == 404
