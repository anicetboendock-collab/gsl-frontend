"""Revue humaine, decisions et cycle de vie (sections 3, 8, 10, 11) — criteres d'acceptation §13."""

from datetime import timedelta

import pytest
from django.core import mail
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import RefreshToken, User, UserRoleAssignment
from conftest import TEST_PASSWORD
from core.models import AuditLog
from kyu import services, system
from kyu.models import KyuAlert, KyuDossier, KyuExclusionEntry, KyuRoleApproval
from kyu.testing import make_jpeg, totp_now, upload_piece

pytestmark = pytest.mark.django_db

R = "/api/v1/kyu/revue"
S = "/api/v1/kyu/supervision"


def take(c):
    r = c.post(f"{R}/prendre")
    assert r.status_code == 200, r.content
    return r.json()["data"]


def fill_grid(c, dossier_id, nc=()):
    for point in ("G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8"):
        body = {"verdict": "NON_CONFORME", "comment": "Non concordant avec la piece"} if point in nc else {"verdict": "CONFORME"}
        assert c.put(f"{R}/dossiers/{dossier_id}/grille/{point}", body, format="json").status_code == 200


def review_alerts(c, dossier, dismissed=True):
    for alert in dossier["alerts"]:
        r = c.post(
            f"{R}/dossiers/{dossier['id']}/alertes/{alert['id']}/examen",
            {"comment": "Verifie, sans objet", "dismissed": dismissed},
            format="json",
        )
        assert r.status_code == 200


def decide(c, dossier_id, **body):
    return c.post(f"{R}/dossiers/{dossier_id}/decision", body, format="json")


def test_take_next_locks_and_verifier_cannot_choose(submitted, agent):
    _, d, _ = submitted()
    c, verifier = agent()
    overview = c.get(f"{R}/file").json()["data"]
    assert overview["waiting"] == 1 and overview["currentDossierId"] is None
    data = take(c)
    assert data["id"] == str(d.id) and data["status"] == "IN_REVIEW" and data["youHoldLock"]
    assert take(c)["id"] == str(d.id)  # meme dossier tant que le verrou est tenu
    other, _ = agent()
    assert other.post(f"{R}/prendre").json()["data"] is None
    denied = other.get(f"{R}/dossiers/{d.id}")
    assert denied.status_code == 403 and denied.json()["error"]["code"] == "KYU_LOCK_REQUIRED"
    assert AuditLog.objects.filter(action="kyu.transition", resource_id=str(d.id), after_json__transition="T3").exists()


def test_decision_requires_complete_grid_and_comment_on_non_conform(submitted, agent):
    _, d, _ = submitted()
    c, _ = agent()
    take(c)
    incomplete = decide(c, d.id, decision="VALIDATE")
    assert incomplete.status_code == 409 and incomplete.json()["error"]["code"] == "KYU_GRID_INCOMPLETE"
    nc = c.put(f"{R}/dossiers/{d.id}/grille/G1", {"verdict": "NON_CONFORME"}, format="json")
    assert nc.status_code == 400
    assert AuditLog.objects.filter(action="kyu.grid_point").count() == 0


def test_validation_without_alert_activates_account(submitted, agent, student_client, django_capture_on_commit_callbacks):
    user, d, secret = submitted()
    c, verifier = agent()
    dossier = take(c)
    assert dossier["alerts"] == []
    fill_grid(c, d.id)
    with django_capture_on_commit_callbacks(execute=True):
        r = decide(c, d.id, decision="VALIDATE")
    assert r.json()["data"]["status"] == "VALIDATED"
    d.refresh_from_db()
    assert d.decided_by_id == verifier.id and d.sla_elapsed_at_decision is not None
    assert user.student_profile.__class__.objects.get(user=user).university_id == d.university_id
    assert any("votre compte est actif" in m.body for m in mail.outbox)
    sc = student_client(user, secret)
    assert sc.get("/api/v1/candidatures").status_code == 200
    assert sc.get("/api/v1/kyu/demandeur/statut").json()["data"]["status"] == "VALIDE"


def test_duplicate_piece_number_alert_links_first_dossier(submitted):
    """Critere : un deuxieme dossier avec le meme numero de piece leve l'alerte « doublon » liee au premier."""
    _, first, _ = submitted(id_number="OB1234567")
    _, second, _ = submitted(id_number="OB 1234-567")
    alert = KyuAlert.objects.get(dossier=second, code="DUPLICATE")
    match = next(m for m in alert.details["matches"] if m["field"] == "ID_NUMBER")
    assert match["dossiers"][0]["dossier_id"] == str(first.id)
    assert not KyuAlert.objects.filter(dossier=first).exists()
    assert AuditLog.objects.filter(action="kyu.control", resource_id=str(second.id)).count() == 10  # AUT-03 : 10 controles


def test_alerts_are_never_shown_to_applicant(submitted, student_client):
    """KYU-AUT-02 / NOT-04."""
    submitted(id_number="DUP0001")
    user, d, secret = submitted(id_number="DUP0001")
    c = student_client(user, secret)
    for url in ("/api/v1/kyu/demandeur/statut", "/api/v1/kyu/demandeur/dossier"):
        text = c.get(url).content.decode()
        assert "DUPLICATE" not in text and "alert" not in text.lower()


def test_excluded_phone_goes_straight_to_supervisor(submitted, agent, django_capture_on_commit_callbacks):
    """Critere : un dossier dont le telephone figure sur la liste d'exclusion part directement chez le superviseur."""
    from kyu.exclusions import value_hash

    sup_user = User.objects.create(email="x@test.cd", password_hash="x", full_name="X")
    KyuExclusionEntry.objects.create(
        kind="PHONE", value_hash=value_hash("PHONE", "+243810099999"), value_masked="+24***99", reason="Fraude", added_by=sup_user
    )
    _, d, _ = submitted(phone="+243810099999")
    assert d.supervisor_queue and KyuAlert.objects.filter(dossier=d, code="EXCLUSION").exists()
    verifier, _ = agent("KYU_VERIFIER")
    assert verifier.post(f"{R}/prendre").json()["data"] is None
    supervisor, _ = agent("KYU_SUPERVISOR")
    assert supervisor.get(f"{S}/file").json()["data"]["supervisorQueue"][0]["id"] == str(d.id)
    assert take(supervisor)["id"] == str(d.id)


def test_rejection_effective_only_after_counter_validation_by_other_supervisor(submitted, agent, django_capture_on_commit_callbacks):
    """Critere : un rejet n'est effectif qu'apres contre-validation par un superviseur different du verificateur."""
    user, d, _ = submitted()
    sup_a, a = agent("KYU_SUPERVISOR")
    take(sup_a)
    fill_grid(sup_a, d.id, nc=("G2",))
    no_reason = decide(sup_a, d.id, decision="REJECT")
    assert no_reason.status_code == 400
    r = decide(sup_a, d.id, decision="REJECT", reasonCode="INVALID_DOCUMENT", comment="Piece illisible et non conforme")
    assert r.json()["data"]["status"] == "PENDING_COUNTER_VALIDATION"
    same = sup_a.post(f"{S}/dossiers/{d.id}/contre-validation", {"decision": "CONFIRM"}, format="json")
    assert same.status_code == 403 and same.json()["error"]["code"] == "KYU_SAME_AGENT"
    sup_b, _ = agent("KYU_SUPERVISOR")
    with django_capture_on_commit_callbacks(execute=True):
        ok = sup_b.post(f"{S}/dossiers/{d.id}/contre-validation", {"decision": "CONFIRM", "comment": "Confirme"}, format="json")
    assert ok.json()["data"]["status"] == "REJECTED"
    d.refresh_from_db()
    assert d.resubmission_allowed_at and not d.is_fraud and not KyuExclusionEntry.objects.exists()


def test_supervisor_cannot_validate_alone_what_he_instructed(submitted, agent):
    _, d, _ = submitted()
    sup, _ = agent("KYU_SUPERVISOR")
    take(sup)
    fill_grid(sup, d.id)
    assert decide(sup, d.id, decision="VALIDATE").json()["data"]["status"] == "PENDING_COUNTER_VALIDATION"


def test_validation_with_raised_alert_needs_counter_validation(submitted, agent):
    _, first, _ = submitted(id_number="SAMEID-001")
    _, d, _ = submitted(id_number="SAMEID-001")
    c, _ = agent()
    dossier = take(c)
    if dossier["id"] != str(d.id):  # le premier dossier (sans alerte) peut sortir d'abord : on s'en ecarte
        c.post(f"{R}/dossiers/{dossier['id']}/conflit", {"reason": "test"}, format="json")
        dossier = take(c)
    fill_grid(c, d.id)
    unreviewed = decide(c, d.id, decision="VALIDATE")
    assert unreviewed.json()["error"]["code"] == "KYU_ALERTS_UNREVIEWED"
    review_alerts(c, dossier)
    proposed = decide(c, d.id, decision="VALIDATE")
    assert proposed.json()["data"]["proposal"] == "VALIDATE_WITH_ALERT"
    # Le premier dossier est valide entre-temps par un autre agent (T8)...
    other, _ = agent()
    assert take(other)["id"] == str(first.id)
    fill_grid(other, first.id)
    assert decide(other, first.id, decision="VALIDATE").json()["data"]["status"] == "VALIDATED"
    # ... KYU-DON-02 : la meme identite ne peut pas etre validee une seconde fois
    sup, _ = agent("KYU_SUPERVISOR")
    refused = sup.post(f"{S}/dossiers/{d.id}/contre-validation", {"decision": "CONFIRM"}, format="json")
    assert refused.status_code == 409


def test_rejection_message_identical_whatever_reason(submitted, agent, django_capture_on_commit_callbacks):
    """Critere / KYU-NOT-02 : le message de rejet est identique quel que soit le motif."""
    bodies = []
    for reason in ("INVALID_DOCUMENT", "DOCUMENT_FRAUD"):
        user, d, _ = submitted(first_names="Amani")
        c, _ = agent()
        take(c)
        fill_grid(c, d.id, nc=("G1",))
        decide(c, d.id, decision="REJECT", reasonCode=reason, comment="Motif interne detaille")
        sup, _ = agent("KYU_SUPERVISOR")
        mail.outbox.clear()
        with django_capture_on_commit_callbacks(execute=True):
            sup.post(f"{S}/dossiers/{d.id}/contre-validation", {"decision": "CONFIRM"}, format="json")
        bodies.append([(m.subject, m.body) for m in mail.outbox if m.to == [user.email]])
    assert bodies[0] == bodies[1] and len(bodies[0]) == 1
    assert "n'a pas pu être validé" in bodies[0][0][1] and "Motif" not in bodies[0][0][1]
    assert KyuExclusionEntry.objects.filter(kind="ID_NUMBER").count() == 1  # fraude -> liste d'exclusion (EXC-01)


def test_complement_pauses_sla_and_only_requested_pieces_are_editable(submitted, agent, student_client, django_capture_on_commit_callbacks):
    """Critere : pendant un complement, le chronometre est suspendu et seules les pieces demandees sont modifiables."""
    user, d, secret = submitted()
    c, _ = agent()
    take(c)
    with django_capture_on_commit_callbacks(execute=True):
        r = decide(c, d.id, decision="REQUEST_COMPLEMENT", pieces=["ID_FRONT"], comment="Recto flou")
    assert r.json()["data"]["status"] == "COMPLEMENT_REQUESTED"
    d.refresh_from_db()
    consumed = d.sla_consumed_seconds
    assert d.sla_running_since is None and d.sla_deadline is None
    assert any("Pièce d'identité (recto)" in m.body for m in mail.outbox)
    assert services.sla_elapsed(d, timezone.now() + timedelta(days=3)) == consumed  # suspendu

    sc = student_client(user, secret)
    status = sc.get("/api/v1/kyu/demandeur/statut").json()["data"]
    assert status["status"] == "COMPLEMENT_DEMANDE" and status["complement"]["pieces"][0]["kind"] == "ID_FRONT"
    assert sc.patch("/api/v1/kyu/demandeur/identite", {"lastName": "Autre"}, format="json").status_code == 409
    import hashlib

    data = make_jpeg(999)
    locked = sc.post(
        "/api/v1/kyu/demandeur/televersements",
        {"kind": "ID_BACK", "sizeBytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "mimeType": "image/jpeg"},
        format="json",
    )
    assert locked.status_code == 409
    early = sc.post(
        "/api/v1/kyu/demandeur/soumission",
        {"totpCode": totp_now(secret, 30), "declarationAccepted": True, "declarationVersion": services.DECLARATION_VERSION},
        format="json",
    )
    assert early.json()["error"]["code"] == "KYU_SUBMISSION_BLOCKED"
    d.refresh_from_db()
    upload_piece(d, "ID_FRONT", data, "image/jpeg")
    with django_capture_on_commit_callbacks(execute=True):
        again = sc.post(
            "/api/v1/kyu/demandeur/soumission",
            {"totpCode": totp_now(secret, -30), "declarationAccepted": True, "declarationVersion": services.DECLARATION_VERSION},
            format="json",
        )
    assert again.status_code == 200 and again.json()["data"]["status"] == "SOUMIS"
    d.refresh_from_db()
    assert d.sla_running_since is not None and d.complement_history[0]["responded_at"]
    assert AuditLog.objects.filter(action="kyu.transition", resource_id=str(d.id), after_json__transition="T6").exists()


def test_max_complements(submitted, agent, settings):
    from kyu.params import set_param

    admin = User.objects.create(email="adm@test.cd", password_hash="x", full_name="Adm")
    set_param("MAX_COMPLEMENTS", 0, admin.id)
    _, d, _ = submitted()
    c, _ = agent()
    take(c)
    r = decide(c, d.id, decision="REQUEST_COMPLEMENT", pieces=["ID_FRONT"])
    assert r.status_code == 409


def test_sla_escalation_at_48h_and_supervisor_at_72h_never_validated(submitted, agent, django_capture_on_commit_callbacks):
    """Critere : non traite a 48 h -> signale au superviseur ; a 72 h il reste en attente et n'est pas valide."""
    _, d, _ = submitted()
    _, sup = agent("KYU_SUPERVISOR")
    with django_capture_on_commit_callbacks(execute=True):
        assert system.watch_sla(timezone.now() + timedelta(hours=49)) == {"escalated": 1, "breached": 0}
    d.refresh_from_db()
    assert d.escalated_at and d.status == "SUBMITTED"
    from notifications.models import Notification

    assert Notification.objects.filter(user=sup, type="KYU_ESCALATION").exists()
    with django_capture_on_commit_callbacks(execute=True):
        assert system.watch_sla(timezone.now() + timedelta(hours=73)) == {"escalated": 0, "breached": 1}
    d.refresh_from_db()
    assert d.status == "SUBMITTED" and d.assigned_supervisor_id == sup.id and d.supervisor_queue
    assert AuditLog.objects.filter(action="kyu.sla_breach", resource_id=str(d.id)).exists()
    assert not AuditLog.objects.filter(action="kyu.transition", after_json__status="VALIDATED").exists()


def test_escalated_dossiers_come_first(submitted, agent):
    _, older, _ = submitted()
    _, newer, _ = submitted()
    KyuDossier.objects.filter(id=newer.id).update(escalated_at=timezone.now())
    c, _ = agent()
    assert take(c)["id"] == str(newer.id)


def test_admin_cannot_view_pieces_nor_decide(submitted, as_role, agent):
    """Critere : un administrateur ne peut ni consulter une piece ni rendre une decision."""
    _, d, _ = submitted()
    piece = d.pieces.filter(kind="ID_FRONT", is_current=True).first()
    admin, admin_user = as_role("ADMIN")
    for method, url in (
        ("get", f"{R}/dossiers/{d.id}"),
        ("get", f"{R}/dossiers/{d.id}/pieces/{piece.id}/contenu"),
        ("post", f"{R}/prendre"),
        ("post", f"{R}/dossiers/{d.id}/decision"),
        ("post", f"{S}/dossiers/{d.id}/contre-validation"),
    ):
        assert getattr(admin, method)(url, {}, format="json").status_code == 403
    # ... et ne peut pas s'attribuer un role de verification
    assert admin.post(f"/api/v1/admin/users/{admin_user.id}/roles", {"role": "KYU_SUPERVISOR"}, format="json").status_code == 409
    assert admin.get("/api/v1/kyu/tableau-de-bord").status_code == 200  # tableau de bord agrege seulement


def test_piece_view_is_watermarked_audited_and_restricted(submitted, agent):
    """Critere : chaque consultation de piece apparait au journal d'audit avec le nom du verificateur."""
    _, d, _ = submitted()
    c, verifier = agent()
    take(c)
    front = d.pieces.get(kind="ID_FRONT", is_current=True)
    r = c.get(f"{R}/dossiers/{d.id}/pieces/{front.id}/contenu")
    assert r.status_code == 200 and r["Content-Type"] == "image/jpeg"
    assert r["Cache-Control"].startswith("no-store") and r["Content-Disposition"] == "inline"
    log = AuditLog.objects.get(action="kyu.piece_viewed", resource_id=str(d.id))
    assert log.user_id == verifier.id and log.after_json["viewer"] == verifier.full_name and log.after_json["kind"] == "ID_FRONT"
    pdf = d.pieces.filter(kind="ATTESTATION", is_current=True).first()
    page = c.get(f"{R}/dossiers/{d.id}/pieces/{pdf.id}/contenu", {"page": 1})
    assert page.status_code == 200 and page["X-Page-Count"] == "1" and page.content[:2] == b"\xff\xd8"
    video = d.pieces.get(kind="VIDEO", is_current=True)
    ranged = c.get(f"{R}/dossiers/{d.id}/pieces/{video.id}/contenu", HTTP_RANGE="bytes=0-99")
    assert ranged.status_code == 206 and len(ranged.content) == 100 and ranged["Content-Range"].startswith("bytes 0-99/")
    other, _ = agent()
    assert other.get(f"{R}/dossiers/{d.id}/pieces/{front.id}/contenu").status_code == 403
    sup, _ = agent("KYU_SUPERVISOR")
    assert sup.get(f"{R}/dossiers/{d.id}/pieces/{front.id}/contenu").status_code == 200


def test_conflict_of_interest_returns_dossier_and_blocks_agent_forever(submitted, agent):
    _, d, _ = submitted()
    c, verifier = agent()
    take(c)
    assert c.post(f"{R}/dossiers/{d.id}/conflit", {"reason": "Cousin"}, format="json").status_code == 200
    d.refresh_from_db()
    assert d.status == "SUBMITTED" and d.locked_by_id is None
    assert c.post(f"{R}/prendre").json()["data"] is None
    other, _ = agent()
    assert take(other)["id"] == str(d.id)


def test_lock_expires_without_action(submitted, agent):
    from kyu import review

    _, d, _ = submitted()
    c, _ = agent()
    take(c)
    KyuDossier.objects.filter(id=d.id).update(locked_until=timezone.now() - timedelta(minutes=1))
    assert review.expire_locks() == 1
    d.refresh_from_db()
    assert d.status == "SUBMITTED" and AuditLog.objects.filter(action="kyu.lock_expired").exists()
    assert c.delete(f"{R}/dossiers/{d.id}/verrou").status_code == 403


def test_return_for_new_examination_t12(submitted, agent):
    _, d, _ = submitted()
    c, verifier = agent()
    take(c)
    fill_grid(c, d.id, nc=("G3",))
    decide(c, d.id, decision="REJECT", reasonCode="PRESENCE_FAILURE", comment="Geste non execute")
    sup, _ = agent("KYU_SUPERVISOR")
    assert sup.post(f"{S}/dossiers/{d.id}/contre-validation", {"decision": "RETURN"}, format="json").status_code == 400
    r = sup.post(f"{S}/dossiers/{d.id}/contre-validation", {"decision": "RETURN", "comment": "Revoir la video attentivement"}, format="json")
    assert r.json()["data"]["status"] == "IN_REVIEW"
    detail = c.get(f"{R}/dossiers/{d.id}").json()["data"]
    assert detail["returnedComment"] == "Revoir la video attentivement" and all(g["verdict"] is None for g in detail["grid"])


def test_university_fiche_pending_invisible_then_verified(applicant, student_client, agent, submitted, client):
    """Critere : une universite saisie par un demandeur n'apparait pas chez les autres tant qu'elle n'est pas verifiee."""
    from core.enums import UniversityStatus
    from guichets.models import University

    user, d, secret = applicant()
    c = student_client(user, secret)
    assert c.get("/api/v1/kyu/demandeur/universites", {"q": "Nouvelle"}).json()["data"] == []
    p, city = d.province_id, d.city_id
    fiche = {
        "name": "Universite Nouvelle de Kinshasa",
        "foundedYear": 2015,
        "officialCode": "ESU-777",
        "provinceId": str(p),
        "cityId": str(city),
        "communeId": str(d.commune_id),
        "address": "Boulevard du 30 juin 100",
        "officialEmail": "contact@unk.cd",
        "website": "https://unk.cd",
        "phone": "+243810000000",
    }
    r = c.patch("/api/v1/kyu/demandeur/parcours", {"newUniversity": fiche}, format="json")
    assert r.status_code == 200 and r.json()["data"]["academic"]["university"]["status"] == "PENDING"
    pending = University.objects.get(name="Universite Nouvelle de Kinshasa")
    assert pending.status == UniversityStatus.PENDING and pending.proposed_by_id == user.id
    assert "Universite Nouvelle de Kinshasa" in str(c.get("/api/v1/kyu/demandeur/universites", {"q": "nouvelle"}).json())
    other_user, other_d, other_secret = applicant()
    oc = student_client(other_user, other_secret)
    assert oc.get("/api/v1/kyu/demandeur/universites", {"q": "Nouvelle"}).json()["data"] == []
    assert "Nouvelle" not in str(client.get("/api/v1/universites").json())
    assert oc.patch("/api/v1/kyu/demandeur/parcours", {"universityId": str(pending.id)}, format="json").status_code == 404

    from kyu import services as svc

    with pytest.MonkeyPatch.context():
        svc.submit(user.id, totp_code=totp_now(secret), declaration_version=svc.DECLARATION_VERSION, device_id=None)
    assert KyuAlert.objects.filter(dossier=d, code="UNIVERSITY_TO_VERIFY").exists()
    v, _ = agent()
    take(v)
    bad = v.post(f"{R}/dossiers/{d.id}/universite", {"decision": "CONFIRM"}, format="json")
    assert bad.status_code == 400
    ok = v.post(f"{R}/dossiers/{d.id}/universite", {"decision": "CONFIRM", "source": "Liste officielle ESU 2026, n. 777"}, format="json")
    assert ok.json()["data"]["status"] == "VERIFIED"
    assert oc.get("/api/v1/kyu/demandeur/universites", {"q": "Nouvelle"}).json()["data"][0]["id"] == str(pending.id)


def test_revocation_closes_all_sessions_immediately(submitted, agent, student_client):
    user, d, secret = submitted()
    c, _ = agent()
    take(c)
    fill_grid(c, d.id)
    decide(c, d.id, decision="VALIDATE")
    sc = student_client(user, secret)
    assert sc.get("/api/v1/candidatures").status_code == 200
    sup, _ = agent("KYU_SUPERVISOR")
    r = sup.post(f"{S}/dossiers/{d.id}/revocation", {"reasonCode": "DOCUMENT_FRAUD", "comment": "Faux diplome signale"}, format="json")
    assert r.json()["data"]["status"] == "REVOKED"
    assert sc.get("/api/v1/auth/me").status_code == 401  # jeton d'acces encore valide, mais refuse
    assert sc.post("/api/v1/auth/refresh").status_code == 401
    assert not RefreshToken.objects.filter(user=user, revoked_at__isnull=True).exists()
    assert User.objects.get(id=user.id).status == "DISABLED"
    assert KyuExclusionEntry.objects.filter(source_dossier=d).count() >= 4


def _reject(submitted, agent, fraud=False):
    user, d, secret = submitted()
    c, verifier = agent()
    take(c)
    fill_grid(c, d.id, nc=("G4",))
    decide(
        c,
        d.id,
        decision="REJECT",
        reasonCode="DOCUMENT_FRAUD" if fraud else "STUDENT_STATUS_NOT_PROVEN",
        comment="Carte d'etudiant non concordante",
    )
    sup, sup_user = agent("KYU_SUPERVISOR")
    sup.post(f"{S}/dossiers/{d.id}/contre-validation", {"decision": "CONFIRM"}, format="json")
    return user, d, secret, verifier, sup_user


def test_resubmission_after_delay_and_never_when_excluded(submitted, agent, student_client):
    user, d, secret, *_ = _reject(submitted, agent)
    sc = student_client(user, secret)
    status = sc.get("/api/v1/kyu/demandeur/statut").json()["data"]
    assert status["status"] == "REJETE" and not status["newDossierAllowed"] and status["newDossierAllowedAt"]
    assert sc.post("/api/v1/kyu/demandeur/nouveau-dossier").json()["error"]["code"] == "KYU_RESUBMISSION_FORBIDDEN"
    KyuDossier.objects.filter(id=d.id).update(resubmission_allowed_at=timezone.now() - timedelta(seconds=1))
    r = sc.post("/api/v1/kyu/demandeur/nouveau-dossier")
    assert r.status_code == 201 and r.json()["data"]["status"]["status"] == "BROUILLON"
    assert r.json()["data"]["identity"]["lastName"] == d.last_name and r.json()["data"]["pieces"] == []

    fraud_user, fd, fsecret, *_ = _reject(submitted, agent, fraud=True)
    fc = student_client(fraud_user, fsecret)
    assert fc.get("/api/v1/kyu/demandeur/statut").json()["data"]["newDossierAllowedAt"] is None
    assert fc.post("/api/v1/kyu/demandeur/nouveau-dossier").status_code == 403


def test_appeal_reopens_with_a_different_reviewer(submitted, agent, student_client, django_capture_on_commit_callbacks):
    user, d, secret, verifier, counter = _reject(submitted, agent)
    sc = student_client(user, secret)
    assert sc.post("/api/v1/kyu/demandeur/recours", {"text": "court"}, format="json").status_code == 400
    filed = sc.post("/api/v1/kyu/demandeur/recours", {"text": "Ma carte d'etudiant est authentique, je joins le contact."}, format="json")
    assert filed.status_code == 201
    assert sc.post("/api/v1/kyu/demandeur/recours", {"text": "Un deuxieme recours n'est pas permis ici."}, format="json").status_code == 409
    assert sc.get("/api/v1/kyu/demandeur/statut").json()["data"]["appeal"]["state"] == "EN_COURS"
    assert sc.post("/api/v1/kyu/demandeur/nouveau-dossier").status_code == 403  # recours en cours
    sup, sup_user = agent("KYU_SUPERVISOR")
    assert sup.get(f"{S}/file").json()["data"]["appeals"][0]["dossierId"] == str(d.id)
    same_reviewer = sup.post(
        f"{S}/dossiers/{d.id}/recours", {"decision": "REOPEN", "comment": "A reexaminer", "agentId": str(verifier.id)}, format="json"
    )
    assert same_reviewer.status_code == 403
    fresh_c, fresh = agent()
    with django_capture_on_commit_callbacks(execute=True):
        r = sup.post(f"{S}/dossiers/{d.id}/recours", {"decision": "REOPEN", "comment": "A reexaminer", "agentId": str(fresh.id)}, format="json")
    assert r.json()["data"]["status"] == "IN_REVIEW"
    assert fresh_c.get(f"{R}/dossiers/{d.id}").status_code == 200
    status = sc.get("/api/v1/kyu/demandeur/statut").json()["data"]
    assert status["status"] == "SOUMIS" and "STUDENT_STATUS" not in str(status)
    assert AuditLog.objects.filter(action="kyu.transition", resource_id=str(d.id), after_json__transition="T14").exists()


def test_appeal_maintained(submitted, agent, student_client):
    user, d, secret, *_ = _reject(submitted, agent)
    student_client(user, secret).post("/api/v1/kyu/demandeur/recours", {"text": "Je conteste cette decision de rejet."}, format="json")
    sup, _ = agent("KYU_SUPERVISOR")
    r = sup.post(f"{S}/dossiers/{d.id}/recours", {"decision": "MAINTAIN", "comment": "Rejet confirme apres examen"}, format="json")
    assert r.json()["data"]["status"] == "REJECTED"
    assert student_client(user, secret).get("/api/v1/kyu/demandeur/statut").json()["data"]["appeal"]["state"] == "EXAMINE"


def test_reassignment_by_supervisor(submitted, agent):
    _, d, _ = submitted()
    c, _ = agent()
    take(c)
    target_c, target = agent()
    sup, _ = agent("KYU_SUPERVISOR")
    r = sup.post(f"{S}/dossiers/{d.id}/reaffectation", {"agentId": str(target.id)}, format="json")
    assert r.status_code == 200
    assert target_c.get(f"{R}/dossiers/{d.id}").status_code == 200 and c.get(f"{R}/dossiers/{d.id}").status_code == 403


def test_reviewer_role_requires_approval_by_another_supervisor(agent, make_user, login):
    unapproved, user = agent("KYU_VERIFIER", approved=False)
    blocked = unapproved.get(f"{R}/file")
    assert blocked.status_code == 403 and blocked.json()["error"]["code"] == "KYU_AGENT_NOT_APPROVED"
    sup, sup_user = agent("KYU_SUPERVISOR")
    agents = sup.get(f"{S}/agents").json()["data"]
    pending = next(a for a in agents if a["userId"] == str(user.id))
    assert pending["approved"] is False
    own = next(a for a in agents if a["userId"] == str(sup_user.id))
    assert sup.post(f"{S}/agents/{own['assignmentId']}/approbation").status_code == 409  # pas d'auto-approbation
    ok = sup.post(f"{S}/agents/{pending['assignmentId']}/approbation")
    assert ok.json()["data"]["approvedBy"]["id"] == str(sup_user.id)
    assert unapproved.get(f"{R}/file").status_code == 200
    assert AuditLog.objects.filter(action="kyu.agent_role_approved").count() == 1
    # retirer puis reattribuer le role exige une nouvelle approbation
    assignment = UserRoleAssignment.objects.get(user=user, role="KYU_VERIFIER")
    assignment.delete()
    UserRoleAssignment.objects.create(user=user, role="KYU_VERIFIER")
    assert not KyuRoleApproval.objects.filter(assignment__user=user).exists()


def test_dashboard(submitted, agent):
    _, d, _ = submitted()
    KyuDossier.objects.filter(id=d.id).update(sla_running_since=timezone.now() - timedelta(hours=80))
    sup, _ = agent("KYU_SUPERVISOR")
    data = sup.get("/api/v1/kyu/tableau-de-bord").json()["data"]
    assert data["queueSize"] == 1 and data["overdue"][0]["reference"] == d.reference and data["slaHours"] == 72
    verifier, _ = agent()
    assert verifier.get("/api/v1/kyu/tableau-de-bord").status_code == 403


def test_submission_blocking_controls(applicant, student_client):
    from datetime import date

    user, d, secret = applicant(birth_date=date.today().replace(year=date.today().year - 16))
    KyuDossier.objects.filter(id=d.id).update(id_type="PASSPORT", id_expiry_date=date.today() + timedelta(days=10), address="")
    c = student_client(user, secret)
    body = {"totpCode": "000000", "declarationAccepted": True, "declarationVersion": services.DECLARATION_VERSION}
    assert c.post("/api/v1/kyu/demandeur/soumission", body, format="json").json()["error"]["code"] == "TOTP_INVALID"
    body["totpCode"] = totp_now(secret)
    r = c.post("/api/v1/kyu/demandeur/soumission", body, format="json")
    assert r.status_code == 400 and r.json()["error"]["code"] == "KYU_SUBMISSION_BLOCKED"
    fields = {i["field"] for i in r.json()["error"]["details"]["issues"]}
    assert {"birthDate", "idExpiryDate", "address"} <= fields  # AUTO-01, 02, 03
    assert c.post("/api/v1/kyu/demandeur/soumission", body, format="json").json()["error"]["code"] == "TOTP_INVALID"  # pas de rejeu
    no_decl = c.post("/api/v1/kyu/demandeur/soumission", {**body, "declarationAccepted": False}, format="json")
    assert no_decl.status_code == 400


def test_submission_records_signed_declaration(submitted):
    user, d, _ = submitted()
    assert d.status == "SUBMITTED" and d.declaration_version == services.DECLARATION_VERSION
    assert len(d.declaration_hash) == 64 and d.declaration_hash == services.declaration_hash(d)
    assert d.sla_deadline and abs((d.sla_deadline - d.submitted_at).total_seconds() - 72 * 3600) < 5
    assert any("délai de 72 heures" in m.body for m in mail.outbox)
    from notifications.models import Notification

    sms = Notification.objects.filter(user=user, channel="SMS", type="KYU_SUBMITTED").first()
    assert sms and d.id_number not in sms.body and d.last_name not in sms.body  # KYU-NOT-01


def test_multi_account_alert_on_shared_device(submitted):
    from kyu.services import device_hashes

    h, f = device_hashes("shared-device-0123456789")
    dossiers = []
    for _ in range(3):
        _, d, _ = submitted()
        dossiers.append(d)
    for d in dossiers:
        KyuDossier.objects.filter(id=d.id).update(device_id_hash=h, device_fingerprint=f)
    from kyu.controls import check_multi_accounts

    d = KyuDossier.objects.get(id=dossiers[-1].id)
    assert check_multi_accounts(d, timezone.now())["details"]["accounts"] == 3


def test_reused_piece_alert(applicant, submitted):
    from kyu.controls import check_reused_pieces, current_pieces

    _, first, _ = submitted()
    user, d, _ = applicant()
    original = first.pieces.get(kind="ID_FRONT", is_current=True)
    d.pieces.filter(kind="ID_FRONT", is_current=True).update(phash=original.phash)
    result = check_reused_pieces(d, current_pieces(d))
    assert result["details"]["matches"][0]["dossier_id"] == str(first.id)


def test_inconsistent_path_alert(submitted):
    from kyu.controls import check_path, current_pieces

    _, d, _ = submitted()
    d.pieces.filter(kind="TRANSCRIPT", slot=1).update(academic_year="2010-2011")
    assert "non consécutives" in check_path(d, current_pieces(d))["explanation"]


def test_login_still_allows_legacy_password_for_students(client, make_user):
    user = make_user("STUDENT")
    assert client.post("/api/v1/auth/login", {"email": user.email, "password": TEST_PASSWORD}, format="json").status_code == 200
    assert APIClient().post("/api/v1/kyu/revue/prendre").status_code == 401


def test_only_supervisor_removes_exclusion_entry_with_traced_reason(submitted, agent):
    _reject(submitted, agent, fraud=True)
    verifier, _ = agent()
    assert verifier.get(f"{S}/exclusions").status_code == 403
    sup, sup_user = agent("KYU_SUPERVISOR")
    entries = sup.get(f"{S}/exclusions").json()["data"]
    kinds = {e["kind"] for e in entries}
    assert {"ID_NUMBER", "PHONE", "EMAIL", "STUDENT_NUMBER"} <= kinds and all(
        "***" in e["valueMasked"] or e["kind"] == "DEVICE" for e in entries
    )
    target = entries[0]["id"]
    assert sup.post(f"{S}/exclusions/{target}/retrait", {"reason": "court"}, format="json").status_code == 400
    assert sup.post(f"{S}/exclusions/{target}/retrait", {"reason": "Erreur d'homonymie confirmee"}, format="json").status_code == 200
    assert sup.post(f"{S}/exclusions/{target}/retrait", {"reason": "Erreur d'homonymie confirmee"}, format="json").status_code == 409
    log = AuditLog.objects.get(action="kyu.exclusion_removed")
    assert log.user_id == sup_user.id and log.after_json["reason"] == "Erreur d'homonymie confirmee"
    assert len(sup.get(f"{S}/exclusions", {"includeRemoved": "true"}).json()["data"]) == len(entries)


def test_full_audit_trail_of_a_dossier(submitted, agent):
    """KYU-AUD-01/02 : evenements traces avec acteur nominatif, IP et identifiant du dossier."""
    _, d, _ = submitted()
    c, verifier = agent()
    take(c)
    fill_grid(c, d.id)
    decide(c, d.id, decision="VALIDATE")
    actions = set(AuditLog.objects.filter(resource_id=str(d.id)).values_list("action", flat=True))
    assert {
        "kyu.piece_uploaded",
        "kyu.control",
        "kyu.transition",
        "kyu.declaration_signed",
        "kyu.dossier_opened",
        "kyu.grid_point",
        "kyu.notification_sent",
    } <= actions
    opened = AuditLog.objects.get(action="kyu.dossier_opened", resource_id=str(d.id))
    assert opened.user_id == verifier.id and opened.ip_address
