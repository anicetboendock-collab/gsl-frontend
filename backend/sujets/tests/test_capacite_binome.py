"""
Lot 2b : mise en relation MPME et jeune chercheur (GCL-SPEC-VAL-2026-01 §5.4 et §6 ; decision Q10 du 8 novembre 2026).

Invitation (profil resume sans coordonnees, seulement les etudiants-chercheurs qui suivent le sujet), acceptation ou
refus, conversation BINOME dans la messagerie existante : lisible et inscriptible par les DEUX participants seulement,
texte chiffre au repos, notifications reutilisees.
"""

import pytest

from messagerie.models import Conversation, ConversationKind, Message
from notifications.models import Notification
from sujets.models import InvitationBinome
from sujets.tests.test_capacite import (
    API,
    born,
    client_for,
    err,
    moyen,
    mpme_fixture,  # noqa: F401 (fixture « mpme »)
    ok,
    years_ago,
)

pytestmark = pytest.mark.django_db
CHAT = f"{API}/messagerie"


@pytest.fixture
def commit(django_capture_on_commit_callbacks):
    def _run(fn, *args, **kwargs):
        with django_capture_on_commit_callbacks(execute=True):
            return fn(*args, **kwargs)

    return _run


@pytest.fixture
def setting(catalogue, mpme, make_user):
    sujet = moyen()
    company, company_client = mpme()
    student = make_user("STUDENT", full_name="Étudiante Kalala", phone="+243810000000")
    born(student, years_ago(26))
    ok(client_for(student).post(f"{API}/sujets/{sujet.code}/suivi"))
    return sujet, company, company_client, student


def test_mpme_sees_followers_without_contact_details(setting, make_user):
    sujet, _, c, student = setting
    outsider = make_user("STUDENT")  # ne suit pas le sujet
    rows = ok(c.get(f"{API}/pme/sujets/{sujet.code}/chercheurs"))
    assert [r["id"] for r in rows] == [str(student.id)]
    row = rows[0]
    assert row["fullName"] == "Étudiante Kalala" and row["niveau"] == "Master" and row["invitation"] is None
    flat = str(row).lower()
    assert student.email.lower() not in flat and "+243" not in flat and "email" not in flat and "phone" not in flat
    assert str(outsider.id) not in str(rows)


def test_invitation_only_to_followers_and_once(setting, make_user, commit):
    sujet, _, c, student = setting
    outsider = make_user("STUDENT")
    err(c.post(f"{API}/pme/sujets/{sujet.code}/invitations", {"chercheurId": str(outsider.id)}, format="json"), 404)
    data = ok(
        commit(
            c.post, f"{API}/pme/sujets/{sujet.code}/invitations", {"chercheurId": str(student.id), "message": "Rejoignez-nous."}, format="json"
        ),
        201,
    )
    assert data["statut"] == "PENDING" and data["conversationId"] is None
    notification = Notification.objects.get(user=student, type="SUJET_INVITATION_BINOME")
    assert sujet.code in notification.body and "—" not in notification.body
    err(c.post(f"{API}/pme/sujets/{sujet.code}/invitations", {"chercheurId": str(student.id)}, format="json"), 409)
    # Sujet leger : pas de binome (entreprise d'accueil seulement).
    from sujets.models import Sujet

    leger = Sujet.objects.filter(publie=True, niveau="LEGER", hors_ligne=False).first()
    err(c.post(f"{API}/pme/sujets/{leger.code}/invitations", {"chercheurId": str(student.id)}, format="json"), 409)


def test_acceptance_opens_a_binome_conversation_readable_by_the_two_parties_only(setting, make_user, commit):
    sujet, company, c, student = setting
    invitation = ok(commit(c.post, f"{API}/pme/sujets/{sujet.code}/invitations", {"chercheurId": str(student.id)}, format="json"), 201)
    student_client = client_for(student)
    # Un autre etudiant ne peut ni voir ni repondre a l'invitation.
    intruder = make_user("STUDENT")
    assert ok(client_for(intruder).get(f"{API}/binomes/invitations")) == []
    err(client_for(intruder).post(f"{API}/binomes/invitations/{invitation['id']}/reponse", {"decision": "ACCEPT"}, format="json"), 404)
    # Acceptation par l'invitee.
    received = ok(student_client.get(f"{API}/binomes/invitations"))
    assert received[0]["entreprise"]["nom"] == "Atelier Kasaï SARL"
    accepted = ok(commit(student_client.post, f"{API}/binomes/invitations/{invitation['id']}/reponse", {"decision": "ACCEPT"}, format="json"))
    conversation = Conversation.objects.get(id=accepted["conversationId"])
    assert conversation.kind == ConversationKind.BINOME and conversation.candidate_id == student.id and conversation.professor_id == company.id
    assert Notification.objects.filter(user=company, type="SUJET_INVITATION_BINOME", title="Invitation acceptée").exists()
    err(student_client.post(f"{API}/binomes/invitations/{invitation['id']}/reponse", {"decision": "DECLINE"}, format="json"), 409)

    # Les deux participants voient la conversation et y ecrivent.
    company_list = ok(c.get(f"{CHAT}/conversations"))
    assert [x["id"] for x in company_list] == [str(conversation.id)]
    assert company_list[0]["kind"] == "BINOME" and company_list[0]["other"]["roleLabel"] == "Jeune chercheur (binôme)"
    assert ok(student_client.get(f"{CHAT}/conversations"))[0]["other"]["roleLabel"] == "MPME ou start-up"
    ok(commit(c.post, f"{CHAT}/conversations/{conversation.id}/messages", {"body": "Bonjour, parlons du prototype."}, format="json"), 201)
    ok(commit(student_client.post, f"{CHAT}/conversations/{conversation.id}/messages", {"body": "Avec plaisir."}, format="json"), 201)
    thread = ok(student_client.get(f"{CHAT}/conversations/{conversation.id}"))
    assert [m["body"] for m in thread["messages"]] == ["Bonjour, parlons du prototype.", "Avec plaisir."]
    # Chiffrement reutilise : la base ne contient que du chiffre.
    assert all("prototype" not in m.body_encrypted for m in Message.objects.filter(conversation=conversation))
    # Notification de nouveau message reutilisee, sans le contenu, avec le lien de la messagerie de la MPME.
    note = Notification.objects.filter(user=company, metadata__kind="chat_message").first()
    assert note is not None and "Avec plaisir" not in note.body and "/tableau-de-bord/pme/sujets/messages/" in note.metadata["link"]

    # Personne d'autre ne la lit : autre etudiant, autre MPME, administration, responsable du suivi.
    other_company = make_user("SME")
    for outsider, status in (
        (intruder, 404),
        (other_company, 404),
        (make_user("PROFESSOR"), 404),
        (make_user("ADMIN"), 403),
        (make_user("FOLLOWUP_OFFICER"), 403),
    ):
        outsider_client = client_for(outsider)
        assert outsider_client.get(f"{CHAT}/conversations/{conversation.id}").status_code == status
        response = outsider_client.post(f"{CHAT}/conversations/{conversation.id}/messages", {"body": "intrusion"}, format="json")
        assert response.status_code == status
        if status == 404:
            assert ok(outsider_client.get(f"{CHAT}/conversations")) == []
    assert Message.objects.filter(conversation=conversation).count() == 2


def test_decline_opens_nothing_and_cancel_closes_the_conversation(setting, commit):
    sujet, company, c, student = setting
    student_client = client_for(student)
    first = ok(commit(c.post, f"{API}/pme/sujets/{sujet.code}/invitations", {"chercheurId": str(student.id)}, format="json"), 201)
    declined = ok(commit(student_client.post, f"{API}/binomes/invitations/{first['id']}/reponse", {"decision": "DECLINE"}, format="json"))
    assert declined["statut"] == "DECLINED" and not Conversation.objects.filter(kind=ConversationKind.BINOME).exists()
    assert Notification.objects.filter(user=company, title="Invitation refusée").exists()
    # Nouvelle invitation possible apres un refus ; acceptee puis annulee par l'entreprise : lecture seule.
    second = ok(commit(c.post, f"{API}/pme/sujets/{sujet.code}/invitations", {"chercheurId": str(student.id)}, format="json"), 201)
    accepted = ok(commit(student_client.post, f"{API}/binomes/invitations/{second['id']}/reponse", {"decision": "ACCEPT"}, format="json"))
    ok(c.post(f"{API}/pme/sujets/invitations/{second['id']}/annulation"))
    conversation_id = accepted["conversationId"]
    assert ok(student_client.get(f"{CHAT}/conversations/{conversation_id}"))["canWrite"] is False
    err(student_client.post(f"{CHAT}/conversations/{conversation_id}/messages", {"body": "Encore là ?"}, format="json"), 409)
    # Une nouvelle acceptation (autre sujet) rouvre la meme conversation : une par paire.
    other = moyen(code__gt=sujet.code)
    ok(student_client.post(f"{API}/sujets/{other.code}/suivi"))
    third = ok(commit(c.post, f"{API}/pme/sujets/{other.code}/invitations", {"chercheurId": str(student.id)}, format="json"), 201)
    reopened = ok(commit(student_client.post, f"{API}/binomes/invitations/{third['id']}/reponse", {"decision": "ACCEPT"}, format="json"))
    assert reopened["conversationId"] == conversation_id
    conversation = Conversation.objects.get(id=conversation_id)
    assert conversation.status == "OPEN" and other.code in conversation.subject


def test_only_the_inviting_company_cancels(setting, mpme, commit):
    sujet, _, c, student = setting
    invitation = ok(commit(c.post, f"{API}/pme/sujets/{sujet.code}/invitations", {"chercheurId": str(student.id)}, format="json"), 201)
    _, other = mpme()
    err(other.post(f"{API}/pme/sujets/invitations/{invitation['id']}/annulation"), 404)
    assert ok(c.post(f"{API}/pme/sujets/invitations/{invitation['id']}/annulation"))["statut"] == "CANCELLED"
    assert ok(client_for(student).get(f"{API}/binomes/invitations")) == []


def test_referent_sync_never_touches_binome_conversations(setting, commit):
    from messagerie import links

    sujet, company, c, student = setting
    invitation = ok(commit(c.post, f"{API}/pme/sujets/{sujet.code}/invitations", {"chercheurId": str(student.id)}, format="json"), 201)
    ok(commit(client_for(student).post, f"{API}/binomes/invitations/{invitation['id']}/reponse", {"decision": "ACCEPT"}, format="json"))
    links.sync_user(student.id)
    links.sync_user(company.id)
    conversation = Conversation.objects.get(kind=ConversationKind.BINOME)
    assert conversation.status == "OPEN"
    assert InvitationBinome.objects.get(id=invitation["id"]).conversation_id == conversation.id
