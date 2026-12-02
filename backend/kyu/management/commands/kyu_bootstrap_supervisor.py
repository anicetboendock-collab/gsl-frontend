"""
Amorcage du premier superviseur KYU, a executer SUR LE SERVEUR (acces shell requis) :

    python manage.py kyu_bootstrap_supervisor --email chef.verif@gcl.cd --full-name "Prenom NOM"

Tout role KYU attribue ensuite par un administrateur doit etre approuve par un
superviseur approuve different du beneficiaire : un administrateur ne peut donc
pas s'ouvrir seul l'acces aux pieces. La commande refuse de s'executer s'il
existe deja un superviseur approuve (sauf `--force`, trace). Le compte recoit un
lien de definition du mot de passe valable 48 h ; il devra ensuite enregistrer
sa cle de securite (WebAuthn).
"""
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import PasswordResetToken, User
from core.crypto import generate_opaque_token, hash_password
from core.enums import UserStatus
from core.errors import ApiError
from kyu.agents import bootstrap_supervisor


class Command(BaseCommand):
    help = "Crée et approuve le premier superviseur KYU (amorçage, sur le serveur)."

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True)
        parser.add_argument("--full-name", required=True)
        parser.add_argument("--force", action="store_true", help="Même si un superviseur approuvé existe déjà.")

    def handle(self, *args, **options):
        email = options["email"].strip().lower()
        with transaction.atomic():
            user = User.objects.filter(email=email).first()
            created = user is None
            if created:
                user = User.objects.create(
                    email=email,
                    password_hash=hash_password(secrets.token_urlsafe(32)),
                    full_name=options["full_name"].strip(),
                    status=UserStatus.ACTIVE,
                    email_verified_at=timezone.now(),
                )
            try:
                bootstrap_supervisor(user, force=options["force"])
            except ApiError as exc:
                raise CommandError(exc.message) from exc
            link = None
            if created:
                raw, token_hash = generate_opaque_token()
                PasswordResetToken.objects.create(user=user, token_hash=token_hash, expires_at=timezone.now() + timedelta(hours=48))
                link = f"{settings.APP_URL}/reinitialiser/{raw}"
        self.stdout.write(self.style.SUCCESS(f"Superviseur KYU approuvé : {email}"))
        if link:
            self.stdout.write(f"Lien de définition du mot de passe (48 h, à transmettre de façon sûre) : {link}")
