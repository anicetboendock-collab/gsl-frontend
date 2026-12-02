"""Administration des formulaires (permission `contact:manage`) et purge de conservation."""

from datetime import timedelta

import pytest
from django.core import mail
from django.utils import timezone

from contact import tasks
from contact.models import ContactMessage, EventInvitationRequest, FormSubmission, NewsletterSubscription, RoutingRule
from core.models import AuditLog
from projects.models import Event

pytestmark = [pytest.mark.django_db, pytest.mark.urls("contact.tests.urls")]
API = "/api/v1"

ADMIN_ROUTES = [
    ("get", "/admin/messages"),
    ("get", "/admin/messages/attributaires"),
    ("get", "/admin/formulaires"),
    ("get", "/admin/formulaires/export"),
    ("get", "/admin/pack-maturite"),
    ("get", "/admin/abonnements"),
    ("get", "/admin/abonnements/export"),
    ("get", "/admin/invitations"),
    ("get", "/admin/invitations/evenements"),
    ("get", "/admin/routage"),
]


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


def make_message(**extra) -> ContactMessage:
    defaults = {
        "reference": f"MSG-2026-{ContactMessage.objects.count():06d}",
        "audience": "PME",
        "subject": "PME",
        "full_name": "Mukendi",
        "email": "m@example.cd",
        "message": "Question sur le Parcours PME.",
        "consent_at": timezone.now(),
        "routed_to": "contact@generationcontenulocal.cd",
    }
    defaults.update(extra)
    return ContactMessage.objects.create(**defaults)


def make_submission(**extra) -> FormSubmission:
    defaults = {
        "reference": f"FRM-2026-{FormSubmission.objects.count():06d}",
        "kind": "NMVF",
        "full_name": "Kalala",
        "email": "k@example.cd",
        "payload": {"full_name": "Kalala", "email": "k@example.cd", "zone": "Kivu", "project_name": "=CMD()"},
        "consent_at": timezone.now(),
        "routed_to": "contact@generationcontenulocal.cd",
    }
    defaults.update(extra)
    return FormSubmission.objects.create(**defaults)


@pytest.mark.parametrize(("method", "path"), ADMIN_ROUTES)
def test_admin_routes_require_contact_manage(client, as_role, method, path):
    assert getattr(client, method)(f"{API}{path}").status_code == 401
    for role in ("STUDENT", "COMPANY", "PRINCIPAL"):
        c, _ = as_role(role)
        assert getattr(c, method)(f"{API}{path}").status_code == 403
    admin, _ = as_role("ADMIN")
    assert getattr(admin, method)(f"{API}{path}").status_code == 200


def test_messages_list_filter_assign_annotate_close(as_role):
    admin, admin_user = as_role("ADMIN")
    pme = make_message()
    make_message(subject="TECHNIQUE", audience="UTILISATEUR", full_name="Ilunga", email="i@example.cd")
    assert len(ok(admin.get(f"{API}/admin/messages"))) == 2
    assert [m["id"] for m in ok(admin.get(f"{API}/admin/messages", {"subject": "PME"}))] == [str(pme.id)]
    assert [m["fullName"] for m in ok(admin.get(f"{API}/admin/messages", {"q": "ilun"}))] == ["Ilunga"]
    assert ok(admin.get(f"{API}/admin/messages", {"status": "CLOSED"})) == []
    detail = ok(admin.get(f"{API}/admin/messages/{pme.id}"))
    assert "ipHash" not in detail and detail["status"] == "NEW"

    assignables = ok(admin.get(f"{API}/admin/messages/attributaires"))
    assert str(admin_user.id) in [u["id"] for u in assignables]
    updated = ok(admin.patch(f"{API}/admin/messages/{pme.id}", {"assignedToId": str(admin_user.id)}, format="json"))
    assert updated["assignedToId"] == str(admin_user.id) and updated["status"] == "IN_PROGRESS"
    assert updated["assignedToName"] == admin_user.full_name
    updated = ok(
        admin.patch(
            f"{API}/admin/messages/{pme.id}",
            {"adminNotes": "Rappeler mardi.", "routedTo": "PME@generationcontenulocal.cd"},
            format="json",
        )
    )
    assert updated["adminNotes"] == "Rappeler mardi." and updated["routedTo"] == "pme@generationcontenulocal.cd"
    closed = ok(admin.patch(f"{API}/admin/messages/{pme.id}", {"status": "CLOSED"}, format="json"))
    assert closed["status"] == "CLOSED" and closed["closedAt"] and closed["adminNotes"] == "Rappeler mardi."
    reopened = ok(admin.patch(f"{API}/admin/messages/{pme.id}", {"status": "IN_PROGRESS", "assignedToId": None}, format="json"))
    assert reopened["closedAt"] is None and reopened["assignedToId"] is None
    assert AuditLog.objects.filter(action="contact.message.update").count() == 4


def test_message_update_errors(as_role, make_user):
    admin, _ = as_role("ADMIN")
    message = make_message()
    student = make_user("STUDENT")
    url = f"{API}/admin/messages/{message.id}"
    assert admin.patch(url, {"assignedToId": str(student.id)}, format="json").status_code == 400
    assert admin.patch(url, {"status": "ARCHIVED"}, format="json").status_code == 400
    assert admin.patch(url, {"adminNotes": "<img src=x>"}, format="json").status_code == 400
    assert admin.get(f"{API}/admin/messages/pas-un-uuid").status_code == 404
    assert admin.patch(f"{API}/admin/messages/00000000-0000-0000-0000-000000000000", {}, format="json").status_code == 404
    message.anonymized_at = timezone.now()
    message.save()
    assert admin.patch(url, {"status": "CLOSED"}, format="json").status_code == 409


def test_submissions_list_update_and_csv(as_role):
    admin, _ = as_role("ADMIN")
    nmvf = make_submission()
    make_submission(kind="PACK_MATURITE", payload={"full_name": "A", "email": "a@example.cd", "company": "SNEL"})
    assert len(ok(admin.get(f"{API}/admin/formulaires"))) == 2
    rows = ok(admin.get(f"{API}/admin/formulaires", {"kind": "NMVF"}))
    assert [r["id"] for r in rows] == [str(nmvf.id)]
    # Les cles du formulaire restent en snake_case (champ JSON libre `payload`).
    assert rows[0]["payload"]["project_name"] == "=CMD()"
    updated = ok(admin.patch(f"{API}/admin/formulaires/{nmvf.id}", {"status": "CLOSED", "adminNotes": "Retenu."}, format="json"))
    assert updated["status"] == "CLOSED" and updated["closedAt"]
    assert ok(admin.get(f"{API}/admin/formulaires", {"status": "CLOSED"}))[0]["id"] == str(nmvf.id)

    export = admin.get(f"{API}/admin/formulaires/export", {"kind": "NMVF"})
    assert export.status_code == 200 and export["Content-Type"].startswith("text/csv")
    assert 'filename="formulaires-nmvf.csv"' in export["Content-Disposition"]
    content = export.content.decode("utf-8-sig")
    assert content.splitlines()[0].startswith("Référence;Formulaire;Date;Statut;Nom;Courriel")
    assert "Kivu" in content and "'=CMD()" in content  # injection de formule neutralisee
    every = admin.get(f"{API}/admin/formulaires/export").content.decode("utf-8-sig")
    assert "SNEL" in every and "Kivu" in every

    assert admin.patch(f"{API}/admin/formulaires/pas-un-uuid", {}, format="json").status_code == 404
    nmvf.anonymized_at = timezone.now()
    nmvf.save()
    assert admin.patch(f"{API}/admin/formulaires/{nmvf.id}", {"status": "NEW"}, format="json").status_code == 409


def test_subscriptions_list_and_csv(as_role):
    admin, _ = as_role("ADMIN")
    now = timezone.now()
    NewsletterSubscription.objects.create(list="AGENDA", email="ok@example.cd", status="CONFIRMED", consent_at=now, confirmed_at=now)
    NewsletterSubscription.objects.create(list="AGENDA", email="attente@example.cd", consent_at=now)
    NewsletterSubscription.objects.create(list="ACTUALITES", email="news@example.cd", status="CONFIRMED", consent_at=now)
    assert len(ok(admin.get(f"{API}/admin/abonnements"))) == 3
    assert [s["email"] for s in ok(admin.get(f"{API}/admin/abonnements", {"list": "AGENDA", "status": "PENDING"}))] == ["attente@example.cd"]
    export = admin.get(f"{API}/admin/abonnements/export", {"list": "AGENDA"}).content.decode("utf-8-sig")
    assert "ok@example.cd" in export and "attente@example.cd" not in export and "news@example.cd" not in export
    pending = admin.get(f"{API}/admin/abonnements/export", {"status": "PENDING"}).content.decode("utf-8-sig")
    assert "attente@example.cd" in pending


def test_invitation_workflow_accept_sends_nominative_invitation(as_role, send):
    admin, _ = as_role("ADMIN")
    event = Event.objects.create(
        name="Journée fournisseurs",
        type="JOURNEE_FOURNISSEURS",
        location="Lubumbashi",
        is_published=True,
        start_date=timezone.now() + timedelta(days=20),
    )
    for email in ("a@example.cd", "b@example.cd"):
        send(
            f"{API}/formulaires/evenements/{event.id}/invitation",
            {
                "fullName": f"Invité {email[0]}",
                "institution": "SNEL",
                "function": "Acheteur",
                "email": email,
                "motive": "Rencontrer les acheteurs.",
                "consent": True,
            },
        )
    events = ok(admin.get(f"{API}/admin/invitations/evenements"))
    assert events[0]["requests"] == {"pending": 2, "accepted": 0, "refused": 0} and events[0]["isOpen"] is True
    requests = ok(admin.get(f"{API}/admin/invitations", {"eventId": str(event.id), "status": "PENDING"}))
    assert len(requests) == 2 and requests[0]["eventName"] == "Journée fournisseurs"
    first, second = sorted(requests, key=lambda r: r["email"])

    accepted = ok(admin.post(f"{API}/admin/invitations/{first['id']}/decision", {"decision": "ACCEPTED"}, format="json"))
    assert accepted["status"] == "ACCEPTED" and accepted["decidedAt"]
    refused = ok(
        admin.post(f"{API}/admin/invitations/{second['id']}/decision", {"decision": "REFUSED", "adminNotes": "Complet."}, format="json")
    )
    assert refused["status"] == "REFUSED" and refused["adminNotes"] == "Complet."
    assert admin.post(f"{API}/admin/invitations/{first['id']}/decision", {"decision": "REFUSED"}, format="json").status_code == 409
    assert admin.post(f"{API}/admin/invitations/{first['id']}/decision", {"decision": "PENDING"}, format="json").status_code == 400
    assert admin.post(f"{API}/admin/invitations/pas-un-uuid/decision", {"decision": "ACCEPTED"}, format="json").status_code == 404
    assert admin.get(f"{API}/admin/invitations", {"eventId": "pas-un-uuid"}).status_code == 400
    counts = ok(admin.get(f"{API}/admin/invitations/evenements"))[0]["requests"]
    assert counts == {"pending": 0, "accepted": 1, "refused": 1}
    assert AuditLog.objects.filter(action="contact.invitation.decide").count() == 2


def test_accepting_an_invitation_emails_the_nominative_invitation(as_role, django_capture_on_commit_callbacks):
    admin, _ = as_role("ADMIN")
    event = Event.objects.create(
        name="Lancement officiel",
        type="LANCEMENT",
        location="Kinshasa",
        is_published=True,
        start_date=timezone.now() + timedelta(days=3),
    )
    request = EventInvitationRequest.objects.create(
        reference="INV-2026-000001",
        event=event,
        full_name="Ngalula Mukendi",
        institution="Gécamines",
        function="Directrice",
        motive="Présenter nos besoins.",
        email="ngalula@example.cd",
        consent_at=timezone.now(),
    )
    with django_capture_on_commit_callbacks(execute=True):
        ok(admin.post(f"{API}/admin/invitations/{request.id}/decision", {"decision": "ACCEPTED"}, format="json"))
    (invitation,) = mail.outbox
    assert invitation.to == ["ngalula@example.cd"]
    assert "Invitation nominative" in invitation.subject and "Ngalula Mukendi" in invitation.body
    assert "Lancement officiel" in invitation.body and "INV-2026-000001" in invitation.body
    request.refresh_from_db()
    assert request.invitation_sent_at is not None


def test_refusal_email_and_undated_event(as_role, django_capture_on_commit_callbacks):
    admin, _ = as_role("ADMIN")
    event = Event.objects.create(name="Atelier", type="ATELIER")
    request = EventInvitationRequest.objects.create(
        reference="INV-2026-000002",
        event=event,
        full_name="A",
        institution="B",
        function="C",
        motive="Motif valable.",
        email="a@example.cd",
        consent_at=timezone.now(),
    )
    with django_capture_on_commit_callbacks(execute=True):
        ok(admin.post(f"{API}/admin/invitations/{request.id}/decision", {"decision": "REFUSED"}, format="json"))
    assert "n'a pas pu être retenue" in mail.outbox[0].body
    from contact.services import _format_event_date

    assert _format_event_date(event) == "date à confirmer"


def test_routing_table_editor(as_role):
    admin, admin_user = as_role("ADMIN")
    rows = ok(admin.get(f"{API}/admin/routage"))
    by_code = {(r["scope"], r["code"]): r for r in rows}
    assert by_code[("SUBJECT", "TECHNIQUE")]["email"] == "support@generationcontenulocal.cd"
    assert by_code[("SUBJECT", "DONNEES")]["email"] == "protection.donnees@generationcontenulocal.cd"
    assert by_code[("SUBJECT", "PME")]["email"] == "contact@generationcontenulocal.cd"
    assert ("FORM", "INVITATION") in by_code and ("FORM", "NMVF") in by_code
    rows = ok(
        admin.put(
            f"{API}/admin/routage",
            {
                "rules": [
                    {"scope": "SUBJECT", "code": "PRESSE", "email": "presse@generationcontenulocal.cd"},
                    {"scope": "SUBJECT", "code": "PME", "email": "contact@generationcontenulocal.cd"},
                ]
            },
            format="json",
        )
    )
    presse = next(r for r in rows if r["code"] == "PRESSE" and r["scope"] == "SUBJECT")
    assert presse["email"] == "presse@generationcontenulocal.cd" and presse["defaultEmail"] == "contact@generationcontenulocal.cd"
    assert RoutingRule.objects.get(scope="SUBJECT", code="PRESSE").updated_by_id == admin_user.id
    assert AuditLog.objects.filter(action="contact.routing.update").count() == 1  # PME inchange : rien journalise
    bad = admin.put(f"{API}/admin/routage", {"rules": [{"scope": "SUBJECT", "code": "INCONNU", "email": "a@b.cd"}]}, format="json")
    assert bad.status_code == 400
    assert (
        admin.put(
            f"{API}/admin/routage", {"rules": [{"scope": "SUBJECT", "code": "PME", "email": "pas-une-adresse"}]}, format="json"
        ).status_code
        == 400
    )
    assert admin.put(f"{API}/admin/routage", {"rules": []}, format="json").status_code == 400
    # Sans ligne en base, la valeur par defaut est affichee.
    RoutingRule.objects.all().delete()
    assert {r["email"] for r in ok(admin.get(f"{API}/admin/routage")) if r["code"] == "AUTRE"} == {"contact@generationcontenulocal.cd"}
    ok(
        admin.put(
            f"{API}/admin/routage", {"rules": [{"scope": "FORM", "code": "NMVF", "email": "nmvf@generationcontenulocal.cd"}]}, format="json"
        )
    )
    assert RoutingRule.objects.get(code="NMVF").email == "nmvf@generationcontenulocal.cd"


def test_pack_status(as_role):
    admin, _ = as_role("ADMIN")
    make_submission(kind="PACK_MATURITE")
    status = ok(admin.get(f"{API}/admin/pack-maturite"))
    assert status == {"release": None, "pendingRequests": 1, "sentRequests": 0}


# --- Purge de conservation (B11) ------------------------------------------------------------------------------------


def test_retention_purge_anonymizes_after_two_years():
    old = timezone.now() - timedelta(days=2 * 365 + 1)
    recent = timezone.now() - timedelta(days=30)
    old_message = make_message(last_activity_at=old, admin_notes="Note", phone="+243 82 000 0000")
    recent_message = make_message(last_activity_at=recent)
    old_submission = make_submission(last_activity_at=old)
    event = Event.objects.create(name="Atelier", type="ATELIER")
    old_invitation = EventInvitationRequest.objects.create(
        reference="INV-2026-000009",
        event=event,
        full_name="A",
        institution="B",
        function="C",
        motive="Motif.",
        email="a@example.cd",
        consent_at=old,
        last_activity_at=old,
    )
    stale = timezone.now() - timedelta(days=31)
    NewsletterSubscription.objects.create(list="AGENDA", email="jamais@example.cd", consent_at=stale)
    NewsletterSubscription.objects.create(
        list="AGENDA", email="parti@example.cd", status="UNSUBSCRIBED", consent_at=stale, unsubscribed_at=stale
    )
    NewsletterSubscription.objects.create(list="AGENDA", email="fidele@example.cd", status="CONFIRMED", consent_at=old)

    result = tasks.retention_purge()
    assert result == {"solicitations": 0, "messages": 1, "submissions": 1, "invitations": 1, "subscriptions": 2}
    old_message.refresh_from_db()
    assert old_message.anonymized_at and old_message.email == "" and old_message.message == "" and old_message.phone == ""
    assert old_message.subject == "PME" and old_message.admin_notes == ""  # l'objet reste pour les statistiques
    recent_message.refresh_from_db()
    assert recent_message.anonymized_at is None and recent_message.email
    old_submission.refresh_from_db()
    assert old_submission.payload == {} and old_submission.email == ""
    old_invitation.refresh_from_db()
    assert old_invitation.motive == "" and old_invitation.email == ""
    assert list(NewsletterSubscription.objects.values_list("email", flat=True)) == ["fidele@example.cd"]
    # Idempotente : un second passage ne touche plus rien.
    assert tasks.retention_purge() == {"solicitations": 0, "messages": 0, "submissions": 0, "invitations": 0, "subscriptions": 0}


def test_pack_dispatch_task_without_release():
    make_submission(kind="PACK_MATURITE")
    assert tasks.dispatch_pack_maturity() == 0


def test_beat_schedule_declares_contact_tasks():
    from config.celery import app

    tasks_ = {entry["task"] for entry in app.conf.beat_schedule.values()}
    assert {"contact.tasks.retention_purge", "contact.tasks.dispatch_pack_maturity"} <= tasks_


def test_routes_are_mounted_in_the_project_urlconf():
    from django.urls import resolve

    for path in ("/api/v1/contact/messages", "/api/v1/formulaires/nmvf", "/api/v1/admin/routage", "/api/v1/formulaires/newsletter"):
        assert resolve(path, urlconf="config.urls").func.view_class.__module__ == "contact.api"
