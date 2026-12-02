import io
import uuid

import pytest
from django.conf import settings
from reportlab.pdfgen import canvas
from rest_framework.test import APIClient

from accounts.models import User, UserRoleAssignment
from core.crypto import hash_password
from core.enums import UserStatus
from core.tokens import sign_access_token
from documents.tests.conftest import object_storage  # noqa: F401 (stockage objet en memoire si MinIO absent)
from gestion_documentaire import services
from gestion_documentaire.access import Lecteur
from gestion_documentaire.models import FicheDocument


def make_pdf(pages: list[str]) -> bytes:
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer)
    for texte in pages:
        for i, ligne in enumerate(texte.split("\n")):
            pdf.drawString(72, 760 - 16 * i, ligne)
        pdf.showPage()
    pdf.save()
    return buffer.getvalue()


PTBA_PAGES = ["Chapitre 1 : Budget consolidé 2027\nMontant total : 4 250 000 USD", "Chapitre 2 : Ventilation par pilier"]


@pytest.fixture
def compte(db):
    """Compte actif avec rôles ; double authentification activée par défaut (comptes internes)."""

    def _make(*roles: str, nom: str | None = None, mfa: bool = True) -> User:
        user = User.objects.create(
            email=f"gd-{uuid.uuid4().hex[:10]}@test.cd",
            password_hash=hash_password("MotDePasse!2026#Test"),
            full_name=nom or f"Test {'-'.join(roles) or 'sans role'}",
            status=UserStatus.ACTIVE,
            mfa_enabled=mfa,
        )
        for role in roles:
            UserRoleAssignment.objects.create(user=user, role=role)
        return user

    return _make


@pytest.fixture
def client_de():
    """Client authentifié par un jeton d'accès signé (rôles et MFA de session), comme la matrice d'autorisation."""

    def _client(user: User | None, *, mfa: bool = True) -> APIClient:
        c = APIClient()
        if user is not None:
            roles = list(user.roles.values_list("role", flat=True))
            c.cookies[settings.ACCESS_TOKEN_COOKIE_NAME] = sign_access_token(
                user_id=str(user.id), roles=roles, guichet_scopes=[], mfa_verified=mfa, session_id=str(uuid.uuid4())
            )
        return c

    return _client


@pytest.fixture
def sg(compte):
    return compte("SECRETARIAT_GENERAL", nom="Mireille Secrétaire")


@pytest.fixture
def lecteur_sg(sg):
    return Lecteur(user_id=str(sg.id), roles=["SECRETARIAT_GENERAL"], mfa=True, nom=sg.full_name)


@pytest.fixture
def charge(db, sg):
    """Chargement initial complet (28 fiches, ARC et PDS en version 2.0 « projet »)."""
    from gestion_documentaire.chargement import charger

    charger(secretariat=sg, log=lambda *_: None)
    return {f.reference: f for f in FicheDocument.objects.all()}


@pytest.fixture
def deposer(lecteur_sg):
    def _deposer(fiche: FicheDocument, numero: str = "2.0", pages: list[str] | None = None, statut: str = "PROJET", **extra):
        return services.deposer_version(
            lecteur_sg,
            fiche,
            numero=numero,
            pdf_bytes=make_pdf(pages or [f"{fiche.titre}\nVersion {numero}"]),
            pdf_nom=f"{fiche.reference}.pdf",
            statut=statut,
            **extra,
        )

    return _deposer
