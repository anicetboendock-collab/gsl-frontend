"""Aides de test partagees : clients authentifies sans passer par /auth/login (limite a 5/min/IP)."""
import uuid

from django.conf import settings
from rest_framework.test import APIClient

from accounts.models import CompanyProfile, User, UserRoleAssignment
from core.crypto import hash_password
from core.enums import GuichetStatus, UserStatus
from core.tokens import sign_access_token
from guichets.models import Guichet


def make_account(role: str, *, email: str | None = None, guichet=None, **extra) -> User:
    user = User.objects.create(
        email=email or f"{role.lower()}-{uuid.uuid4().hex[:8]}@test.cd",
        password_hash=hash_password("MotDePasse!2026#Test"),
        full_name=extra.pop("full_name", f"Test {role}"),
        status=extra.pop("status", UserStatus.ACTIVE),
        **extra,
    )
    UserRoleAssignment.objects.create(user=user, role=role, guichet=guichet)
    if role == "COMPANY":
        CompanyProfile.objects.create(user=user, name=f"Entreprise {user.full_name}")
    return user


def client_for(user: User) -> APIClient:
    assignments = list(user.roles.all())
    token = sign_access_token(
        user_id=str(user.id),
        roles=[a.role for a in assignments],
        guichet_scopes=[str(a.guichet_id) for a in assignments if a.guichet_id],
        mfa_verified=False,
    )
    client = APIClient()
    client.cookies[settings.ACCESS_TOKEN_COOKIE_NAME] = token
    return client


def make_guichet(code: str = "GCL-TEST", *, sensitive: bool = False, status: str = GuichetStatus.ACTIVE) -> Guichet:
    return Guichet.objects.create(
        code=code,
        name=f"Guichet {code}",
        slug=code.lower(),
        description="Guichet de test",
        sector="Test",
        status=status,
        is_sensitive=sensitive,
    )
