"""
Comptes « Institutions » (dossier v3.1, Partie C) : ouverts uniquement par l'administration, sur invitation
nominative (decision de la direction du 25 octobre 2026) ; aucune inscription libre.
"""
import re
from datetime import timedelta

import pytest
from django.core import mail
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import CompanyProfile, User, UserConsent
from conftest import TEST_PASSWORD
from core.models import AuditLog
from research.models import PlatformInvitation

pytestmark = pytest.mark.django_db

ADMIN_API = "/api/v1/admin/institutions"
BODY = {
    "organizationName": "Ministère de l'Industrie",
    "contactName": "Marie Ilunga",
    "contactTitle": "Directrice de l'industrie",
    "email": "Marie.Ilunga@Industrie.gouv.cd",
}


def _invite(admin, capture, **extra):
    with capture(execute=True):
        return admin.post(f"{ADMIN_API}/invitations", {**BODY, **extra}, format="json")


def _token_from_last_mail() -> str:
    match = re.search(r"/inscription\?invitation=([A-Za-z0-9_-]+)", mail.outbox[-1].body)
    assert match, mail.outbox[-1].body
    return match.group(1)


def _register(client, token, **extra):
    body = {
        "email": "marie.ilunga@industrie.gouv.cd",
        "password": TEST_PASSWORD,
        "fullName": "Marie Ilunga",
        "invitationToken": token,
        "acceptTerms": True,
        **extra,
    }
    return client.post("/api/v1/auth/register", body, format="json")


def test_self_registration_as_institution_is_refused(client):
    body = {"email": "dg@industrie.gouv.cd", "password": TEST_PASSWORD, "fullName": "Marie Ilunga", "role": "INSTITUTION",
            "organization": "Ministère de l'Industrie", "acceptTerms": True}  # fmt: skip
    response = client.post("/api/v1/auth/register", body, format="json")
    assert response.status_code == 400
    assert not User.objects.filter(email="dg@industrie.gouv.cd").exists()


def test_only_admin_invites_institutions(as_role, client):
    for role in ("INSTITUTION", "COMPANY", "RESEARCH_CENTER", "COORDINATOR"):
        other, _ = as_role(role)
        assert other.post(f"{ADMIN_API}/invitations", BODY, format="json").status_code == 403, role
        assert other.get(f"{ADMIN_API}/invitations").status_code == 403, role
        assert other.get(f"{ADMIN_API}/comptes").status_code == 403, role
    assert client.post(f"{ADMIN_API}/invitations", BODY, format="json").status_code == 401
    assert not PlatformInvitation.objects.exists()


def test_admin_invites_then_contact_registers_as_institution(as_role, django_capture_on_commit_callbacks):
    admin, admin_user = as_role("ADMIN")
    created = _invite(admin, django_capture_on_commit_callbacks)
    assert created.status_code == 201, created.content
    data = created.json()["data"]
    assert data["status"] == "PENDING" and data["organizationName"] == "Ministère de l'Industrie"
    assert data["email"] == "marie.ilunga@industrie.gouv.cd" and data["contactTitle"] == "Directrice de l'industrie"
    assert data["hasAccount"] is False
    assert mail.outbox[-1].to == ["marie.ilunga@industrie.gouv.cd"]
    assert "Ministère de l'Industrie" in mail.outbox[-1].body
    token = _token_from_last_mail()
    assert AuditLog.objects.filter(action="institution.invite", user_id=admin_user.id).exists()

    # Une seconde invitation en attente pour la meme adresse est refusee (la renvoyer).
    assert _invite(admin, django_capture_on_commit_callbacks).status_code == 409
    for missing in ("organizationName", "contactName", "email"):
        assert admin.post(f"{ADMIN_API}/invitations", {k: v for k, v in BODY.items() if k != missing}, format="json").status_code == 400

    # Page d'inscription : role impose, institution pre-remplie.
    anonymous = APIClient()
    public = anonymous.get(f"/api/v1/invitations/{token}").json()["data"]
    assert public["kind"] == "INSTITUTION" and public["role"] == "INSTITUTION"
    assert public["organizationName"] == "Ministère de l'Industrie" and public["emailHint"] == "m***@industrie.gouv.cd"

    assert _register(anonymous, token, acceptTerms=False).status_code == 400  # consentement obligatoire
    assert _register(anonymous, token, email="autre@industrie.gouv.cd").status_code == 400  # autre adresse
    registered = _register(anonymous, token, role="STUDENT")  # le role transmis est ignore
    assert registered.status_code == 201, registered.content
    user = User.objects.get(email="marie.ilunga@industrie.gouv.cd")
    assert list(user.roles.values_list("role", flat=True)) == ["INSTITUTION"]
    assert user.status == "ACTIVE" and user.email_verified_at is not None
    assert CompanyProfile.objects.get(user=user).name == "Ministère de l'Industrie"
    assert UserConsent.objects.filter(user=user, context="REGISTER_INVITATION").exists()
    assert AuditLog.objects.filter(action="invitation.accept", resource_id=PlatformInvitation.objects.get().id).exists()

    # Lien a usage unique ; l'institution se connecte et ouvre son espace.
    assert _register(APIClient(), token).status_code == 400
    session = APIClient()
    assert session.post("/api/v1/auth/login", {"email": user.email, "password": TEST_PASSWORD}, format="json").status_code == 200
    assert session.get("/api/v1/tableau-de-bord/institution/accueil").status_code == 200

    listing = admin.get(f"{ADMIN_API}/invitations").json()["data"]
    assert listing[0]["status"] == "ACCEPTED" and listing[0]["acceptedBy"]["id"] == str(user.id)
    accounts = admin.get(f"{ADMIN_API}/comptes").json()["data"]
    assert [(a["id"], a["organizationName"]) for a in accounts] == [(str(user.id), "Ministère de l'Industrie")]
    # Deja institution : nouvelle invitation refusee.
    assert _invite(admin, django_capture_on_commit_callbacks).status_code == 409


def test_invited_contact_may_correct_the_institution_name(as_role, django_capture_on_commit_callbacks):
    admin, _ = as_role("ADMIN")
    _invite(admin, django_capture_on_commit_callbacks)
    response = _register(APIClient(), _token_from_last_mail(), organization="Ministère de l'Industrie et des PME")
    assert response.status_code == 201, response.content
    assert CompanyProfile.objects.get(user__email="marie.ilunga@industrie.gouv.cd").name == "Ministère de l'Industrie et des PME"


def test_existing_account_accepts_institution_invitation(as_role, make_user, django_capture_on_commit_callbacks):
    admin, _ = as_role("ADMIN")
    existing = make_user("PARTNER", email="marie.ilunga@industrie.gouv.cd")
    created = _invite(admin, django_capture_on_commit_callbacks)
    assert created.json()["data"]["hasAccount"] is True
    assert "connectez-vous" in mail.outbox[-1].body
    token = _token_from_last_mail()
    # L'inscription par le lien est refusee : le compte existe deja.
    assert _register(APIClient(), token).status_code == 409

    session = APIClient()
    session.post("/api/v1/auth/login", {"email": existing.email, "password": TEST_PASSWORD}, format="json")
    accepted = session.post(f"/api/v1/invitations/{token}/accepter")
    assert accepted.status_code == 200 and accepted.json()["data"] == {"kind": "INSTITUTION", "role": "INSTITUTION"}
    assert set(existing.roles.values_list("role", flat=True)) == {"PARTNER", "INSTITUTION"}
    assert CompanyProfile.objects.get(user=existing).name == "Ministère de l'Industrie"
    assert AuditLog.objects.filter(action="user.role_granted_by_invitation", resource_id=existing.id).exists()


def test_revoked_or_expired_invitation_is_refused_and_resend_renews_it(as_role, django_capture_on_commit_callbacks):
    admin, admin_user = as_role("ADMIN")
    invitation_id = _invite(admin, django_capture_on_commit_callbacks).json()["data"]["id"]
    first_token = _token_from_last_mail()

    # Expiree : refusee, listee comme telle ; le renvoi emet un nouveau lien de 30 jours (l'ancien ne sert plus).
    PlatformInvitation.objects.filter(id=invitation_id).update(expires_at=timezone.now() - timedelta(minutes=1))
    assert APIClient().get(f"/api/v1/invitations/{first_token}").status_code == 404
    assert _register(APIClient(), first_token).status_code == 400
    assert [i["id"] for i in admin.get(f"{ADMIN_API}/invitations?status=EXPIRED").json()["data"]] == [invitation_id]
    assert admin.get(f"{ADMIN_API}/invitations?status=PENDING").json()["data"] == []
    with django_capture_on_commit_callbacks(execute=True):
        resent = admin.post(f"{ADMIN_API}/invitations/{invitation_id}/renvoyer")
    assert resent.status_code == 200 and resent.json()["data"]["status"] == "PENDING"
    second_token = _token_from_last_mail()
    assert second_token != first_token
    assert APIClient().get(f"/api/v1/invitations/{first_token}").status_code == 404
    assert APIClient().get(f"/api/v1/invitations/{second_token}").status_code == 200
    assert AuditLog.objects.filter(action="institution.invite_resend", user_id=admin_user.id).exists()

    # Revoquee : le lien cesse de fonctionner, ni renvoi ni seconde revocation.
    revoked = admin.post(f"{ADMIN_API}/invitations/{invitation_id}/revoquer")
    assert revoked.status_code == 200 and revoked.json()["data"]["status"] == "REVOKED"
    assert AuditLog.objects.filter(action="institution.invite_revoke", user_id=admin_user.id).exists()
    assert _register(APIClient(), second_token).status_code == 400
    assert APIClient().get(f"/api/v1/invitations/{second_token}").status_code == 404
    assert admin.post(f"{ADMIN_API}/invitations/{invitation_id}/revoquer").status_code == 409
    assert admin.post(f"{ADMIN_API}/invitations/{invitation_id}/renvoyer").status_code == 409
    assert not User.objects.filter(email="marie.ilunga@industrie.gouv.cd").exists()
    # Une nouvelle invitation est de nouveau possible apres revocation.
    assert _invite(admin, django_capture_on_commit_callbacks).status_code == 201
    assert admin.post(f"{ADMIN_API}/invitations/inconnue/revoquer").status_code == 404


def test_pending_institution_invitation_is_linked_when_email_is_verified(as_role, make_user, django_capture_on_commit_callbacks):
    """Mecanisme existant : un compte qui confirme son adresse recoit les invitations encore valides qui lui sont adressees."""
    from research.services import link_pending_invitations

    admin, _ = as_role("ADMIN")
    _invite(admin, django_capture_on_commit_callbacks)
    newcomer = make_user("COMPANY", email="marie.ilunga@industrie.gouv.cd")
    CompanyProfile.objects.create(user=newcomer, name="Entreprise existante")
    assert link_pending_invitations(newcomer) == 1
    assert newcomer.roles.filter(role="INSTITUTION").exists()
    assert CompanyProfile.objects.get(user=newcomer).name == "Entreprise existante"  # profil existant conserve
