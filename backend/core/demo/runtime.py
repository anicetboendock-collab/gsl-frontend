"""
Outils communs du seed de demonstration.

Le seed passe par les vrais services (audit chaine, stockage chiffre, controles
metier), comme le faisait `prisma/seed.ts`. Seuls les effets asynchrones sont
detournes pendant son execution :

- notifications : la ligne `Notification` est creee directement, sans passer
  par Celery ni envoyer d'email ou de SMS a des adresses de demonstration ;
- analyse antivirale : executee tout de suite, dans le processus, apres chaque
  depot (une candidature ne peut pas etre soumise tant que ses pieces sont en
  quarantaine) ;
- document de decision LSO : genere en appelant la tache de facon synchrone apres la
  decision, plutot que par un worker.
"""
import io
import os
from contextlib import contextmanager
from types import SimpleNamespace
from unittest import mock

from django.utils import timezone
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

from accounts.models import User, UserRoleAssignment
from arbitrage.tasks import generate_decision_document as _REAL_DECISION_DOCUMENT_TASK
from core.crypto import hash_password
from core.enums import UserStatus
from documents.tasks import scan_document as _REAL_SCAN_TASK

DEFAULT_DEMO_PASSWORD = "Decouverte!2026#GCL"
DEFAULT_ADMIN_EMAIL = "admin@gcl.cd"
DEFAULT_ADMIN_PASSWORD = "ChangeMoi!2026#Admin"


def demo_password() -> str:
    return os.environ.get("SEED_DEMO_PASSWORD") or DEFAULT_DEMO_PASSWORD


def admin_email() -> str:
    return os.environ.get("SEED_ADMIN_EMAIL") or DEFAULT_ADMIN_EMAIL


def admin_password() -> str:
    return os.environ.get("SEED_ADMIN_PASSWORD") or DEFAULT_ADMIN_PASSWORD


def _create_notification_row(payload: dict) -> None:
    from notifications.models import Notification

    if not User.objects.filter(id=payload["user_id"]).exists():
        return
    Notification.objects.create(
        user_id=payload["user_id"],
        type=payload["type"],
        channel=payload["channel"],
        title=payload["title"],
        body=payload["body"],
        metadata=payload.get("metadata"),
    )


@contextmanager
def seeding_side_effects():
    """Detourne les taches Celery declenchees par les services (voir docstring du module)."""
    from arbitrage import tasks as arbitrage_tasks
    from documents import tasks as document_tasks
    from notifications import tasks as notification_tasks

    with (
        mock.patch.object(notification_tasks, "send_notification", SimpleNamespace(delay=_create_notification_row)),
        # Invitations a rejoindre la plateforme : jamais d'e-mail vers une adresse de demonstration.
        mock.patch.object(notification_tasks, "send_external_email", SimpleNamespace(delay=lambda *_a, **_k: None)),
        # Analyse deja faite par `scan_now` juste apres le depot.
        mock.patch.object(document_tasks, "scan_document", SimpleNamespace(delay=lambda *_a, **_k: None)),
        # Certificat genere explicitement par le seed juste apres la decision.
        mock.patch.object(arbitrage_tasks, "generate_decision_document", SimpleNamespace(delay=lambda *_a, **_k: None)),
    ):
        yield


def scan_now(document) -> None:
    """Analyse antivirale synchrone (meme tache que le worker) ; la piece doit sortir de quarantaine."""
    _REAL_SCAN_TASK.apply(args=[str(document.id)])
    document.refresh_from_db()
    if not document.is_usable:
        raise RuntimeError(f"Piece {document.original_name} non utilisable apres analyse : {document.scan_status} {document.scan_detail}")


def generate_decision_document_now(decision_id) -> None:
    _REAL_DECISION_DOCUMENT_TASK.apply(args=[str(decision_id)], throw=True)


def make_pdf(title: str, lines: list[str]) -> bytes:
    """PDF valide et distinct (equivalent de `makePdfBuffer` du seed Prisma), accepte par le pipeline de stockage."""
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    pdf.setTitle(title)
    pdf.setFont("Helvetica-Bold", 14)
    pdf.drawString(40, 790, title)
    pdf.setFont("Helvetica", 10)
    y = 750
    for line in lines:
        pdf.drawString(40, y, line)
        y -= 18
    pdf.showPage()
    pdf.save()
    return buffer.getvalue()


def upload_scanned(data: bytes, name: str, owner_id, confidentiality: str):
    from documents.services import upload_document

    document = upload_document(data, name, str(owner_id), confidentiality)
    scan_now(document)
    return document


def ensure_user(email: str, full_name: str, role: str, password: str, *, phone: str | None = None) -> tuple[User, bool]:
    """
    Compte actif et verifie, avec son role. Un compte existant n'est pas modifie
    (mot de passe compris), sauf s'il a ete desactive par `--reset-demo` : il
    est alors reactive avec le mot de passe de demonstration.
    """
    user = User.objects.filter(email=email).first()
    created = False
    if user is None:
        user = User.objects.create(
            email=email,
            password_hash=hash_password(password),
            full_name=full_name,
            phone=phone,
            status=UserStatus.ACTIVE,
            email_verified_at=timezone.now(),
        )
        created = True
    elif user.status == UserStatus.DISABLED:
        user.password_hash = hash_password(password)
        user.status = UserStatus.ACTIVE
        user.disabled_at = None
        user.failed_login_attempts = 0
        user.locked_until = None
        user.save(update_fields=["password_hash", "status", "disabled_at", "failed_login_attempts", "locked_until", "updated_at"])
    UserRoleAssignment.objects.get_or_create(user=user, role=role, guichet=None)
    return user, created
