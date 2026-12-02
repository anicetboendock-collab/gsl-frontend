"""
Cree rapidement un compte etudiant au dossier KYU VALIDATED (tests E2E, demonstrations).

    python manage.py kyu_create_validated_student --email etu.e2e@test.cd --password 'MotDePasse!2026#E2E'

Outil de test : contourne la revue humaine (KYU-ETA-01) et n'est donc disponible que
si KYU_TEST_TOOLS_ENABLED=true (par defaut : DEBUG). Le dossier cree est marque comme
tel au journal d'audit (`kyu.test_fixture_validated`) et ne porte aucune piece.
"""
import secrets
from datetime import date

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import StudentProfile, User, UserRoleAssignment
from core.audit import write_audit_log
from core.crypto import hash_password
from core.enums import UniversityStatus, UserStatus
from core.text import normalize_identifier, normalize_text
from guichets.models import University
from kyu.gate import invalidate_gate
from kyu.models import KyuDossier
from kyu.services import _new_reference


def create_validated_student(email: str, password: str, first_names: str = "Etudiant", last_name: str = "TEST") -> User:
    now = timezone.now()
    with transaction.atomic():
        if User.objects.filter(email=email).exists():
            raise CommandError(f"Un compte existe déjà : {email}")
        user = User.objects.create(
            email=email,
            password_hash=hash_password(password),
            full_name=f"{first_names} {last_name}",
            phone=f"+24381{secrets.randbelow(10**7):07d}",
            status=UserStatus.ACTIVE,
            email_verified_at=now,
        )
        UserRoleAssignment.objects.create(user=user, role="STUDENT")
        university = University.objects.filter(status=UniversityStatus.VERIFIED).order_by("name").first()
        StudentProfile.objects.create(user=user, university=university, level="LICENCE")
        number = f"TEST{secrets.token_hex(5).upper()}"
        year = now.year if now.month >= 9 else now.year - 1
        d = KyuDossier.objects.create(
            reference=_new_reference(), user=user, status="VALIDATED", email=email, phone=user.phone,
            phone_verified_at=now, data_policy_accepted_at=now, last_name=last_name, last_name_norm=normalize_text(last_name),
            first_names=first_names, first_names_norm=normalize_text(first_names), sex="M", birth_date=date(2000, 1, 1),
            birth_place="Kinshasa", birth_place_norm="KINSHASA", nationality="CD", address="Avenue de test 1, Gombe, Kinshasa",
            id_type="VOTER_CARD", id_number=number, id_number_norm=normalize_identifier(number), id_issue_date=date(2020, 1, 1),
            id_issuing_authority="CENI", id_issue_place="Kinshasa", university=university, faculty="Sciences",
            department="Informatique", level="L3", student_number=number, student_number_norm=number,
            academic_year=f"{year}-{year + 1}", submitted_at=now, decided_at=now, sla_elapsed_at_decision=0,
        )  # fmt: skip
        write_audit_log(
            user_id=None, action="kyu.test_fixture_validated", resource_type="KyuDossier", resource_id=d.id,
            after={"email": email, "tool": "kyu_create_validated_student"},
        )  # fmt: skip
    invalidate_gate(user.id)
    return user


class Command(BaseCommand):
    help = "Crée un étudiant au dossier KYU validé (outil de test, KYU_TEST_TOOLS_ENABLED requis)."

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True)
        parser.add_argument("--password", required=True)
        parser.add_argument("--first-names", default="Etudiant")
        parser.add_argument("--last-name", default="TEST")

    def handle(self, *args, **options):
        if not settings.KYU_TEST_TOOLS_ENABLED:
            raise CommandError("Outil de test désactivé (KYU_TEST_TOOLS_ENABLED=false).")
        user = create_validated_student(options["email"].lower(), options["password"], options["first_names"], options["last_name"])
        self.stdout.write(self.style.SUCCESS(f"Étudiant validé créé : {user.email}"))
