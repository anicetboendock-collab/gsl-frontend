"""
Messagerie etudiant ou chercheur / professeur referent (plan d'integration du 6 novembre 2026, §2.2 points 1 et 3) :
cycle de vie des conversations, regles d'acces, chiffrement, ajout seul, accuses de lecture, notifications,
recapitulatif e-mail, limite d'envoi, pieces jointes et signalement au RUP.
"""

import datetime

import pytest
from django.core import mail
from django.core.management import call_command
from django.db import DatabaseError, connection, transaction
from django.utils import timezone

from applications.models import ApplicationEndorsement, EndorsementStatus
from core.enums import ApplicationStatus
from core.models import AuditLog
from doleances.models import Report
from messagerie import services
from messagerie.models import Conversation, Message, MessageReport, ParticipantState
from messagerie.tests.conftest import API, client_for, ok
from notifications.models import Notification

pytestmark = pytest.mark.django_db

SECRET = "Voici mes résultats confidentiels sur les réactifs de flottation"


def _conversation(p) -> Conversation:
    return Conversation.objects.get(candidate=p["student_user"], professor=p["professor_user"])


def _send(client, conversation_id, body=SECRET, status=201, **extra):
    return ok(client.post(f"{API}/conversations/{conversation_id}/messages", {"body": body, **extra}, format="json"), status)


# --- Cycle de vie ------------------------------------------------------------------------------------------------


def test_conversation_opens_when_supervision_is_accepted_and_closes_when_it_ends(pair, commit):
    p = pair(accepted=False)
    assert not Conversation.objects.exists()
    endorsement = p["endorsement"]
    endorsement.status = EndorsementStatus.ACCEPTED
    commit(endorsement.save, update_fields=["status", "updated_at"])
    conversation = _conversation(p)
    assert conversation.status == "OPEN" and conversation.subject == "Guichet Innovation verte"
    assert ParticipantState.objects.filter(conversation=conversation).count() == 2

    # Fin du lien (candidature rejetee) : conversation fermee, lisible, en lecture seule.
    _send(p["student"], conversation.id, "Avant la fin")
    application = p["application"]
    application.status = ApplicationStatus.REJECTED
    commit(application.save, update_fields=["status", "updated_at"])
    conversation.refresh_from_db()
    assert conversation.status == "CLOSED" and conversation.closed_at
    thread = ok(p["student"].get(f"{API}/conversations/{conversation.id}"))
    assert thread["canWrite"] is False and thread["messages"][0]["body"] == "Avant la fin"
    response = p["student"].post(f"{API}/conversations/{conversation.id}/messages", {"body": "Encore ?"}, format="json")
    assert response.status_code == 409

    # Lien retabli : la meme conversation (historique conserve) est rouverte.
    application.status = ApplicationStatus.DRAFT
    commit(application.save, update_fields=["status", "updated_at"])
    conversation.refresh_from_db()
    assert conversation.status == "OPEN" and Conversation.objects.count() == 1


def test_replacing_the_supervisor_closes_the_old_conversation(pair, make_user, commit):
    p = pair()
    old = _conversation(p)
    endorsement = p["endorsement"]
    endorsement.status = EndorsementStatus.CANCELLED
    commit(endorsement.save, update_fields=["status", "updated_at"])
    other = make_user("PROFESSOR", full_name="Prof. Nsimba")
    commit(
        ApplicationEndorsement.objects.create,
        application=p["application"],
        kind="SUPERVISOR",
        user=other,
        status=EndorsementStatus.ACCEPTED,
    )
    old.refresh_from_db()
    assert old.status == "CLOSED"
    assert Conversation.objects.get(professor=other).status == "OPEN"


def test_listing_resynchronises_links_created_without_signal(pair):
    p = pair()
    Conversation.objects.all().delete()  # lien anterieur au module (aucun message)
    listing = ok(p["student"].get(f"{API}/conversations"))
    assert len(listing) == 1 and listing[0]["other"]["fullName"] == "Prof. Mbaya"
    assert listing[0]["other"]["roleLabel"] == "Professeur référent"


def test_professor_decision_through_the_real_endorsement_flow_opens_the_conversation(pair, commit):
    p = pair(accepted=False)
    response = commit(
        p["professor"].post,
        f"/api/v1/encadrements/{p['endorsement'].id}/decision",
        {"decision": "ACCEPTED", "comment": "Avec plaisir"},
        format="json",
    )
    assert response.status_code == 200, response.content
    assert _conversation(p).status == "OPEN"


# --- Regles d'acces ----------------------------------------------------------------------------------------------


OTHER_ROLES = [
    "ADMIN",
    "FOLLOWUP_OFFICER",
    "COMPANY",
    "RESEARCH_CENTER",
    "EXPERT",
    "PARTNER",
    "INVESTOR",
    "LISTENING_TEAM",
    "ETHICS_CELL",
    "JURY",
    "COORDINATOR",
    "INSTITUTION",
]


@pytest.mark.parametrize("role", OTHER_ROLES)
def test_every_other_role_is_refused(pair, make_user, role):
    p = pair()
    conversation = _conversation(p)
    message = _send(p["student"], conversation.id)
    intruder = client_for(make_user(role, mfa_enabled=True))
    for method, url in (
        ("get", f"{API}/conversations"),
        ("get", f"{API}/non-lus"),
        ("get", f"{API}/conversations/{conversation.id}"),
        ("post", f"{API}/conversations/{conversation.id}/messages"),
        ("post", f"{API}/conversations/{conversation.id}/lu"),
        ("post", f"{API}/messages/{message['id']}/signalement"),
    ):
        response = getattr(intruder, method)(url, {"body": "intrusion", "category": "DATA"}, format="json")
        assert response.status_code in (403, 404), (role, url, response.status_code)
    response = intruder.get(f"{API}/messages/{message['id']}/piece-jointe")
    assert response.status_code in (403, 404)


def test_other_students_and_professors_get_404(pair, make_user):
    p = pair()
    conversation = _conversation(p)
    for role in ("STUDENT", "RESEARCHER", "PROFESSOR"):
        outsider = client_for(make_user(role))
        assert ok(outsider.get(f"{API}/conversations")) == []
        assert outsider.get(f"{API}/conversations/{conversation.id}").status_code == 404
        assert outsider.post(f"{API}/conversations/{conversation.id}/messages", {"body": "x"}, format="json").status_code == 404


def test_admin_has_no_default_read_access(pair, make_user):
    p = pair()
    conversation = _conversation(p)
    _send(p["student"], conversation.id)
    admin = client_for(make_user("ADMIN"))
    response = admin.get(f"{API}/conversations/{conversation.id}")
    assert response.status_code == 403 and "messagerie:use" in response.json()["error"]["message"]
    assert admin.get(f"{API}/signalements").status_code == 403


# --- Chiffrement, ajout seul ---------------------------------------------------------------------------------------


def test_bodies_are_encrypted_at_rest_and_history_is_append_only(pair):
    p = pair()
    conversation = _conversation(p)
    sent = _send(p["student"], conversation.id)
    assert sent["body"] == SECRET and sent["mine"] is True
    row = Message.objects.get(id=sent["id"])
    assert SECRET not in row.body_encrypted
    with connection.cursor() as cursor:
        cursor.execute("SELECT body_encrypted FROM chat_messages WHERE id = %s", [row.id])
        assert SECRET not in cursor.fetchone()[0]
    with pytest.raises(DatabaseError), transaction.atomic():
        Message.objects.filter(id=row.id).update(body_encrypted="altere")
    with pytest.raises(DatabaseError), transaction.atomic():
        Message.objects.filter(id=row.id).delete()
    assert ok(p["professor"].get(f"{API}/conversations/{conversation.id}"))["messages"][0]["body"] == SECRET


def test_new_tables_have_their_migrations():
    call_command("makemigrations", "messagerie", "matching", "--check", "--dry-run", verbosity=0)
    with connection.cursor() as cursor:
        cursor.execute("SELECT tgname FROM pg_trigger WHERE tgname = 'chat_messages_append_only'")
        assert cursor.fetchone() is not None


# --- Lecture, notifications, recapitulatif -------------------------------------------------------------------------


def test_unread_counts_and_read_receipts(pair):
    p = pair()
    conversation = _conversation(p)
    _send(p["student"], conversation.id, "Premier")
    _send(p["student"], conversation.id, "Second")
    assert ok(p["professor"].get(f"{API}/non-lus")) == {"total": 2, "conversations": 1}
    listing = ok(p["professor"].get(f"{API}/conversations"))
    assert listing[0]["unreadCount"] == 2 and listing[0]["lastMessagePreview"] == "Second"
    thread = ok(p["student"].get(f"{API}/conversations/{conversation.id}"))
    assert [m["readByOther"] for m in thread["messages"]] == [False, False]

    ok(p["professor"].post(f"{API}/conversations/{conversation.id}/lu"))
    assert ok(p["professor"].get(f"{API}/non-lus"))["total"] == 0
    thread = ok(p["student"].get(f"{API}/conversations/{conversation.id}"))
    assert [m["readByOther"] for m in thread["messages"]] == [True, True]
    # Rafraichissement : seulement les messages posterieurs (a la milliseconde pres : le client dedoublonne par id).
    after = thread["messages"][-1]["createdAt"]
    known = {m["id"] for m in thread["messages"]}
    fresh = ok(p["student"].get(f"{API}/conversations/{conversation.id}", {"apres": after}))["messages"]
    assert {m["id"] for m in fresh} <= {thread["messages"][-1]["id"]}
    _send(p["professor"], conversation.id, "Nouveau")
    fresh = ok(p["student"].get(f"{API}/conversations/{conversation.id}", {"apres": after}))["messages"]
    assert [m["body"] for m in fresh if m["id"] not in known] == ["Nouveau"]
    assert p["student"].get(f"{API}/conversations/{conversation.id}", {"apres": "pas-une-date"}).status_code == 400


def test_in_app_notification_on_each_message_without_its_content(pair, commit):
    p = pair()
    conversation = _conversation(p)
    commit(_send, p["student"], conversation.id)
    notification = Notification.objects.get(user=p["professor_user"])
    assert notification.channel == "IN_APP" and notification.title == "Nouveau message de Étudiante Kalala"
    assert SECRET not in notification.body and notification.metadata["conversationId"] == str(conversation.id)
    assert notification.metadata["link"].endswith(f"/professeur/messages/{conversation.id}")
    assert not Notification.objects.filter(user=p["student_user"]).exists()


def test_hourly_email_digest_only_for_unread_messages(pair, commit):
    p = pair()
    conversation = _conversation(p)
    _send(p["student"], conversation.id, "Un")
    _send(p["student"], conversation.id, "Deux")
    now = timezone.now()
    mail.outbox.clear()
    # Delai de grace : rien tant que le message a moins de 10 minutes.
    assert commit(services.send_unread_digests, now) == 0
    later = now + datetime.timedelta(minutes=15)
    assert commit(services.send_unread_digests, later) == 1
    assert len(mail.outbox) == 1
    email = mail.outbox[0]
    assert email.to == [p["professor_user"].email] and "2 messages non lus" in email.subject
    assert "Un" not in email.body.split("\n")[0] and SECRET not in email.body
    # Au plus un par heure et par conversation (recapitulatif precedent ramene a l'instant reel).
    ParticipantState.objects.filter(user=p["professor_user"]).update(last_digest_at=timezone.now())
    _send(p["student"], conversation.id, "Trois")
    assert commit(services.send_unread_digests, now + datetime.timedelta(minutes=30)) == 0
    assert commit(services.send_unread_digests, now + datetime.timedelta(minutes=75)) == 1
    assert "1 message non lu " in mail.outbox[-1].subject
    # Lu : plus de recapitulatif.
    ok(p["professor"].post(f"{API}/conversations/{conversation.id}/lu"))
    _send(p["professor"], conversation.id, "Réponse")
    assert commit(services.send_unread_digests, later + datetime.timedelta(hours=5)) == 1  # pour l'etudiante seulement
    assert mail.outbox[-1].to == [p["student_user"].email]


def test_sending_is_rate_limited(pair):
    p = pair()
    conversation = _conversation(p)
    for i in range(20):
        _send(p["student"], conversation.id, f"Message {i}")
    response = p["student"].post(f"{API}/conversations/{conversation.id}/messages", {"body": "Un de trop"}, format="json")
    assert response.status_code == 429


def test_message_validation(pair):
    p = pair()
    conversation = _conversation(p)
    assert p["student"].post(f"{API}/conversations/{conversation.id}/messages", {"body": "  "}, format="json").status_code == 400
    too_long = "x" * (services.MAX_BODY + 1)
    assert p["student"].post(f"{API}/conversations/{conversation.id}/messages", {"body": too_long}, format="json").status_code == 400


# --- Pieces jointes ----------------------------------------------------------------------------------------------


def test_attachment_is_readable_by_both_participants_only(pair, upload, make_user):
    p = pair()
    conversation = _conversation(p)
    document = upload(p["student"], name="plan.pdf", confidentiality="CONFIDENTIAL").json()["data"]
    sent = _send(p["student"], conversation.id, "Mon plan", attachmentDocumentId=document["id"])
    assert sent["attachment"]["name"] == "plan.pdf"
    response = p["professor"].get(f"{API}/messages/{sent['id']}/piece-jointe")
    assert response.status_code == 200 and response["Content-Type"] == "application/pdf"
    assert AuditLog.objects.filter(action="messagerie.attachment_read", user_id=p["professor_user"].id).exists()
    outsider = client_for(make_user("STUDENT"))
    assert outsider.get(f"{API}/messages/{sent['id']}/piece-jointe").status_code == 404
    # Le meme fichier ne se joint qu'une fois ; le fichier d'autrui jamais.
    again = p["student"].post(f"{API}/conversations/{conversation.id}/messages", {"attachmentDocumentId": document["id"]}, format="json")
    assert again.status_code == 409
    stolen = p["professor"].post(f"{API}/conversations/{conversation.id}/messages", {"attachmentDocumentId": document["id"]}, format="json")
    assert stolen.status_code == 404


# --- Signalement ---------------------------------------------------------------------------------------------------


def test_reported_message_goes_to_the_rup_and_opens_reading_to_the_followup_officer(pair, make_user, commit):
    p = pair()
    conversation = _conversation(p)
    _send(p["student"], conversation.id, "Contexte de l'échange")
    offending = _send(p["professor"], conversation.id, "Propos déplacés")
    other = _send(p["professor"], conversation.id, "Message non signalé")
    officer_user = make_user("FOLLOWUP_OFFICER", mfa_enabled=True)
    officer = client_for(officer_user)
    # Rien n'est lisible avant un signalement.
    assert ok(officer.get(f"{API}/signalements")) == []
    assert officer.get(f"{API}/conversations/{conversation.id}").status_code == 403

    # On ne signale que les messages de son interlocuteur.
    own = p["professor"].post(f"{API}/messages/{offending['id']}/signalement", {"category": "HARASSMENT"}, format="json")
    assert own.status_code == 400
    created = ok(
        commit(
            p["student"].post,
            f"{API}/messages/{offending['id']}/signalement",
            {"category": "HARASSMENT", "reason": "Ton humiliant"},
            format="json",
        ),
        201,
    )
    assert created["trackingCode"].startswith("RUP-")
    report = Report.objects.get(tracking_code=created["trackingCode"])
    assert report.organ == "ETHICS" and report.identity_mode == "NOMINATIVE"
    assert "Propos déplacés" not in report.description_encrypted  # chiffre au RUP aussi
    assert Notification.objects.filter(user=officer_user, title__startswith="Message signalé").exists()
    again = p["student"].post(f"{API}/messages/{offending['id']}/signalement", {"category": "HARASSMENT"}, format="json")
    assert again.status_code == 409

    listing = ok(officer.get(f"{API}/signalements"))
    assert len(listing) == 1 and "body" not in listing[0] and listing[0]["candidateName"] == "Étudiante Kalala"
    detail = ok(officer.get(f"{API}/signalements/{listing[0]['id']}"))
    bodies = [m["body"] for m in detail["messages"]]
    assert bodies == ["Contexte de l'échange", "Propos déplacés"]  # contexte anterieur, jamais la suite
    assert "Message non signalé" not in bodies and detail["reason"] == "Ton humiliant"
    assert AuditLog.objects.filter(action="messagerie.reported_message_read", user_id=officer_user.id).exists()
    reviewed = ok(officer.post(f"{API}/signalements/{listing[0]['id']}/examen", {"note": "Entretien prévu"}, format="json"))
    assert reviewed["status"] == "REVIEWED" and reviewed["reviewNote"] == "Entretien prévu"
    assert MessageReport.objects.get().review_note_encrypted != "Entretien prévu"
    # La piece jointe d'un message non signale reste fermee au responsable du suivi.
    assert officer.get(f"{API}/messages/{other['id']}/piece-jointe").status_code == 404


def test_followup_officer_without_mfa_is_refused(make_user):
    officer = client_for(make_user("FOLLOWUP_OFFICER"))
    response = officer.get(f"{API}/signalements")
    assert response.status_code == 403 and response.json()["error"]["code"] == "MFA_REQUIRED"
