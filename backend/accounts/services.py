"""
Authentification et cycle de vie des comptes.

Portage fidele de l'ancien `src/modules/auth/service.ts` : memes messages,
memes codes d'erreur, memes garanties (anti-enumeration, verrouillage apres
5 echecs, rotation des refresh tokens avec detection de reutilisation).
"""
import uuid
from dataclasses import dataclass
from datetime import timedelta

import jwt
import pyotp
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from accounts.models import (
    CompanyProfile,
    EmailVerificationToken,
    InvestorProfile,
    MentorProfile,
    PartnerProfile,
    PasswordResetToken,
    RefreshToken,
    ResearcherProfile,
    StudentProfile,
    User,
    UserRoleAssignment,
)
from core import cellule_ecoute
from core.audit import write_audit_log
from core.client_info import describe_device, normalize_ip, normalize_user_agent
from core.crypto import (
    DUMMY_PASSWORD_HASH,
    decrypt_text,
    encrypt_text,
    generate_opaque_token,
    hash_password,
    sha256_hex,
    verify_password,
)
from core.enums import InvestorType, NotificationChannel, NotificationType, UserStatus
from core.errors import AccountLockedError, ConflictError, MfaRequiredError, UnauthorizedError, ValidationError
from core.ratelimit import get_redis
from core.request_context import get_context
from core.revocation import revoke_session, revoke_token, revoke_user_tokens
from core.tokens import sign_access_token, sign_refresh_token, verify_refresh_token
from notifications.services import enqueue_notification

ACCOUNT_LOCK_THRESHOLD = 5  # AUTH-03


def _now():
    return timezone.now()


# --- Inscription et verification d'email --------------------------------------


@transaction.atomic
def register_user(
    *,
    email: str,
    password: str,
    full_name: str,
    role: str,
    phone: str | None = None,
    verification_hours: int = 24,
    email_verified: bool = False,
    profile: dict | None = None,
) -> str:
    """
    `email_verified` : adresse deja prouvee (lien d'invitation recu a cette adresse), compte actif d'emblee.
    `profile` : informations d'organisation saisies a l'inscription (detenteur de technologie, laboratoire).
    """
    if User.objects.filter(email=email).exists():
        raise ConflictError("Un compte existe deja avec cet email.")
    user = User.objects.create(
        email=email,
        password_hash=hash_password(password),
        full_name=full_name,
        phone=phone or None,
        expires_at=_now() + timedelta(days=settings.ACCOUNT_DEFAULT_EXPIRY_DAYS),
        **({"status": UserStatus.ACTIVE, "email_verified_at": _now()} if email_verified else {}),
    )
    UserRoleAssignment.objects.create(user=user, role=role)
    _create_profile(user, role, profile or {})
    if not email_verified:
        _send_email_verification(user, hours=verification_hours)
    write_audit_log(
        user_id=user.id,
        action="user.register",
        resource_type="User",
        resource_id=user.id,
        after={"email": user.email, "role": role},
    )
    return str(user.id)


def _create_profile(user: User, role: str, profile: dict | None = None) -> None:
    profile = profile or {}
    if role == "TECH_HOLDER":
        from technologies.services import create_holder_profile

        create_holder_profile(user, profile)
    elif role == "RESEARCH_CENTER" and profile.get("organization"):
        # Laboratoire inscrit de lui-meme : centre PENDING (verifie ensuite par l'administration).
        # Sans nom (inscription par invitation), le centre est celui de l'invitation.
        from research.services import register_center_for

        register_center_for(user, name=profile["organization"], acronym=profile.get("organization_acronym"))
    elif role == "STUDENT":
        StudentProfile.objects.create(user=user)
    elif role == "RESEARCHER":
        ResearcherProfile.objects.create(user=user)
    elif role in ("COMPANY", "SME", "PRINCIPAL"):
        CompanyProfile.objects.create(user=user, name=user.full_name)
    elif role == "INSTITUTION":
        # Institution publique : son profil d'organisation porte ses verrous (comme un donneur d'ordre).
        CompanyProfile.objects.create(user=user, name=profile.get("organization") or user.full_name)
    elif role == "INVESTOR":
        InvestorProfile.objects.create(user=user, name=user.full_name, type=InvestorType.INDIVIDUAL)
    elif role == "PARTNER":
        PartnerProfile.objects.create(user=user, organization_name=user.full_name)
    elif role in ("PROFESSOR", "EXPERT"):
        MentorProfile.objects.create(user=user, type=role)


def _send_email_verification(user: User, hours: int = 24) -> None:
    raw, token_hash = generate_opaque_token()
    EmailVerificationToken.objects.create(user=user, token_hash=token_hash, expires_at=_now() + timedelta(hours=hours))
    link = f"{settings.APP_URL}/verifier-email/{raw}"
    enqueue_notification(
        user_id=user.id,
        type=NotificationType.ACCOUNT_CREATED,
        channel=NotificationChannel.EMAIL,
        title="Bienvenue sur la plateforme GCL",
        # Note GCL-SITE-2026-11-SM : coordonnees de la cellule d'ecoute en bas du courriel de bienvenue.
        body=cellule_ecoute.with_email_footer(f"Confirmez votre adresse email en visitant (lien valable {hours} h) : {link}"),
        metadata={"link": link},
    )


@transaction.atomic
def verify_email(raw_token: str) -> None:
    record = EmailVerificationToken.objects.select_for_update().filter(token_hash=sha256_hex(raw_token)).first()
    if not record or record.used_at or record.expires_at < _now():
        raise ValidationError("Jeton de verification invalide ou expire.")
    record.used_at = _now()
    record.save(update_fields=["used_at"])
    User.objects.filter(id=record.user_id).update(email_verified_at=_now(), status=UserStatus.ACTIVE)
    write_audit_log(user_id=record.user_id, action="user.email_verified", resource_type="User", resource_id=record.user_id)
    # Adresse desormais prouvee : les invitations (encadreur, centre de recherche) qui lui sont adressees sont rattachees.
    from research.services import link_pending_invitations

    link_pending_invitations(User.objects.get(id=record.user_id))


# --- Connexion, session ----------------------------------------------------------


@dataclass
class LoginResult:
    access_token: str
    refresh_token: str
    user: dict


def _roles_and_scopes(user: User) -> tuple[list[str], list[str]]:
    assignments = list(user.roles.all())
    roles = [a.role for a in assignments]
    scopes = [str(a.guichet_id) for a in assignments if a.guichet_id]
    return roles, scopes


def _user_summary(user: User, roles: list[str]) -> dict:
    return {"id": str(user.id), "email": user.email, "full_name": user.full_name, "roles": roles}


def _issue_tokens(user: User, family: uuid.UUID, *, record_client: bool) -> tuple[str, str, uuid.UUID]:
    jti = uuid.uuid4()
    refresh = sign_refresh_token(user_id=str(user.id), family=str(family), jti=str(jti))
    ctx = get_context()
    RefreshToken.objects.create(
        id=jti,
        user=user,
        token_hash=sha256_hex(refresh),
        family=family,
        expires_at=_now() + timedelta(days=settings.JWT_REFRESH_TTL_DAYS),
        ip_address=ctx.ip_address if (ctx and record_client) else None,
        user_agent=ctx.user_agent if (ctx and record_client) else None,
    )
    roles, scopes = _roles_and_scopes(user)
    access = sign_access_token(
        user_id=str(user.id), roles=roles, guichet_scopes=scopes, mfa_verified=user.mfa_enabled, session_id=str(family)
    )
    return access, refresh, jti


def login_user(*, email: str, password: str, mfa_code: str | None = None) -> LoginResult:
    user = User.objects.prefetch_related("roles").filter(email=email).first()
    if not user:
        verify_password(DUMMY_PASSWORD_HASH, password)  # temps constant (anti-enumeration)
        raise UnauthorizedError("Identifiants invalides.")
    if user.status == UserStatus.LOCKED and user.locked_until and user.locked_until > _now():
        raise AccountLockedError(f"Compte verrouille jusqu'a {user.locked_until.isoformat()}.")
    if user.status == UserStatus.DISABLED:
        raise UnauthorizedError("Compte desactive.")
    if user.expires_at and user.expires_at < _now():
        raise UnauthorizedError("Compte expire. Contactez un administrateur.")
    if not verify_password(user.password_hash, password):
        _handle_failed_login(user)
        raise UnauthorizedError("Identifiants invalides.")
    is_student = any(a.role == "STUDENT" for a in user.roles.all())
    # Comptes etudiants anterieurs au KYU (actifs, sans dossier) : comportement historique conserve.
    if is_student and not user.email_verified_at and (user.status == UserStatus.PENDING_VERIFICATION or user.kyu_dossiers.exists()):
        # KYU-INS-02 : pas de connexion etudiante avant confirmation de l'e-mail (verifie apres le
        # mot de passe : la reponse ne revele pas l'existence du compte a qui ne le connait pas).
        from kyu.errors import email_not_verified

        raise email_not_verified()
    if user.mfa_enabled:
        if not mfa_code:
            raise MfaRequiredError()
        if not pyotp.TOTP(decrypt_text(user.mfa_secret_encrypted)).verify(mfa_code, valid_window=1):
            _handle_failed_login(user)
            raise UnauthorizedError("Code MFA invalide.")

    # AUTH-11 : MFA obligatoire pour les administrateurs (vérification après le mdp
    # pour ne pas révéler l'existence du compte).
    _roles_check, _ = _roles_and_scopes(user)
    if "ADMIN" in _roles_check and not user.mfa_enabled:
        raise ValidationError(
            "Les administrateurs doivent activer la double authentification avant de se connecter. "
            "Contactez un administrateur disposant déjà de la MFA pour débloquer votre compte."
        )

    _on_successful_login(user, activate=not is_student or user.status != UserStatus.PENDING_VERIFICATION)
    access, refresh, _ = _issue_tokens(user, uuid.uuid4(), record_client=True)
    write_audit_log(user_id=user.id, action="user.login", resource_type="User", resource_id=user.id)
    roles, _ = _roles_and_scopes(user)
    return LoginResult(access, refresh, _user_summary(user, roles))


def _handle_failed_login(user: User) -> None:
    # Validee avant la reponse 401 : le compteur doit survivre a l'erreur.
    with transaction.atomic():
        attempts = user.failed_login_attempts + 1
        lock = attempts >= ACCOUNT_LOCK_THRESHOLD
        User.objects.filter(id=user.id).update(
            failed_login_attempts=attempts,
            status=UserStatus.LOCKED if lock else user.status,
            locked_until=_now() + timedelta(minutes=settings.ACCOUNT_LOCKOUT_MINUTES) if lock else None,
        )
        if lock:
            enqueue_notification(
                user_id=user.id,
                type=NotificationType.SECURITY_ACCOUNT_LOCKED,
                channel=NotificationChannel.EMAIL,
                title="Votre compte a été verrouillé",
                body=(
                    f"Suite à {ACCOUNT_LOCK_THRESHOLD} tentatives de connexion échouées, votre compte est "
                    f"verrouillé pendant {settings.ACCOUNT_LOCKOUT_MINUTES} minutes."
                ),
            )
            write_audit_log(user_id=user.id, action="user.locked", resource_type="User", resource_id=user.id)


def _on_successful_login(user: User, activate: bool = True) -> None:
    """`activate=False` : la connexion seule n'active jamais un compte etudiant en attente (KYU-INS-02)."""
    ctx = get_context()
    # Deja normalises par RequestContextMiddleware ; re-normalises ici pour les appels hors requete (audit F7).
    ip = normalize_ip(ctx.ip_address) if ctx else None
    ua = normalize_user_agent(ctx.user_agent) if ctx else None
    is_new_device = _record_device(str(user.id), ip, ua)
    User.objects.filter(id=user.id).update(
        failed_login_attempts=0,
        locked_until=None,
        status=UserStatus.ACTIVE if activate else user.status,
        last_login_at=_now(),
        last_login_ip=ip,
    )
    if is_new_device:
        enqueue_notification(
            user_id=user.id,
            type=NotificationType.SECURITY_NEW_DEVICE,
            channel=NotificationChannel.EMAIL,
            title="Nouvelle connexion détectée",
            body=(
                # Minimisation (audit F7) : resume « systeme / navigateur » sans version, jamais l'agent brut.
                f"Une connexion a été effectuée depuis un nouvel appareil (IP : {ip or 'inconnue'}, "
                f"appareil : {describe_device(ua)}) le {timezone.localtime().strftime('%d/%m/%Y %H:%M:%S')}."
            ),
        )


def _record_device(user_id: str, ip: str | None, ua: str | None) -> bool:
    fingerprint = sha256_hex(f"{ip or ''}:{ua or ''}")
    key = f"known-devices:{user_id}"
    client = get_redis()
    added = client.sadd(key, fingerprint)
    if added:
        client.expire(key, 60 * 60 * 24 * settings.SECURITY_LOG_RETENTION_DAYS)  # audit F7 : meme duree de conservation
    return bool(added)


def refresh_session(raw_refresh_token: str) -> LoginResult:
    try:
        claims = verify_refresh_token(raw_refresh_token)
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Refresh token invalide ou expire.") from exc

    stored = RefreshToken.objects.filter(id=claims["jti"]).first()
    if not stored or stored.token_hash != sha256_hex(raw_refresh_token):
        raise UnauthorizedError("Refresh token invalide.")
    if stored.revoked_at:
        # Reutilisation d'un jeton deja consomme : probable vol, toute la famille est revoquee.
        with transaction.atomic():
            RefreshToken.objects.filter(family=stored.family, revoked_at__isnull=True).update(revoked_at=_now())
            # Audit F3 : les jetons d'acces de la session volee tombent aussi, sans attendre leur expiration.
            revoke_session(str(stored.family))
            write_audit_log(
                user_id=stored.user_id,
                action="auth.refresh_token_reuse_detected",
                resource_type="RefreshToken",
                resource_id=stored.id,
            )
        raise UnauthorizedError("Session invalidee (reutilisation de jeton detectee).")

    user = User.objects.prefetch_related("roles").filter(id=stored.user_id).first()
    if not user or user.status != UserStatus.ACTIVE:
        raise UnauthorizedError("Compte inactif.")

    with transaction.atomic():
        # Verrou sur la ligne : deux rafraichissements concurrents du meme jeton
        # ne peuvent pas tous deux reussir (le second verra revoked_at).
        locked = RefreshToken.objects.select_for_update().get(id=stored.id)
        if locked.revoked_at:
            raise UnauthorizedError("Session invalidee (reutilisation de jeton detectee).")
        access, refresh, new_jti = _issue_tokens(user, stored.family, record_client=False)
        RefreshToken.objects.filter(id=stored.id).update(revoked_at=_now(), replaced_by=new_jti)
    roles, _ = _roles_and_scopes(user)
    return LoginResult(access, refresh, _user_summary(user, roles))


def logout_user(user_id: str, refresh_token_id: str | None, auth=None) -> None:
    if refresh_token_id:
        RefreshToken.objects.filter(id=refresh_token_id, user_id=user_id, revoked_at__isnull=True).update(revoked_at=_now())
    if auth is not None:
        # Audit F3 : le jeton d'acces de la session fermee est refuse des maintenant (liste de revocation Redis).
        if auth.session_id:
            revoke_session(auth.session_id, expires_at=auth.expires_at)
        else:
            revoke_token(auth.token_id, expires_at=auth.expires_at)
    write_audit_log(user_id=user_id, action="user.logout", resource_type="User", resource_id=user_id)


# --- Mots de passe ------------------------------------------------------------------


@transaction.atomic
def change_password(user_id: str, current_password: str, new_password: str) -> None:
    user = User.objects.get(id=user_id)
    if not verify_password(user.password_hash, current_password):
        raise UnauthorizedError("Mot de passe actuel incorrect.")
    user.password_hash = hash_password(new_password)
    user.save(update_fields=["password_hash", "updated_at"])
    RefreshToken.objects.filter(user_id=user_id, revoked_at__isnull=True).update(revoked_at=_now())
    # Audit F3 : sessions deja ouvertes fermees (les jetons emis ensuite, dont la nouvelle connexion, restent valides).
    revoke_user_tokens(user_id)
    write_audit_log(user_id=user_id, action="user.password_changed", resource_type="User", resource_id=user_id)


def request_password_reset(email: str) -> None:
    """Meme reponse que le compte existe ou non (anti-enumeration)."""
    user = User.objects.filter(email=email).first()
    if not user:
        return
    raw, token_hash = generate_opaque_token()
    PasswordResetToken.objects.create(user=user, token_hash=token_hash, expires_at=_now() + timedelta(minutes=15))
    link = f"{settings.APP_URL}/reinitialiser/{raw}"
    enqueue_notification(
        user_id=user.id,
        type=NotificationType.ACCOUNT_CREATED,
        channel=NotificationChannel.EMAIL,
        title="Réinitialisation de votre mot de passe",
        body=f"Réinitialisez votre mot de passe (lien valable 15 minutes) : {link}",
        metadata={"link": link},
    )


@transaction.atomic
def confirm_password_reset(raw_token: str, new_password: str) -> None:
    record = PasswordResetToken.objects.select_for_update().filter(token_hash=sha256_hex(raw_token)).first()
    if not record or record.used_at or record.expires_at < _now():
        raise ValidationError("Jeton de reinitialisation invalide ou expire.")
    record.used_at = _now()
    record.save(update_fields=["used_at"])
    User.objects.filter(id=record.user_id).update(
        password_hash=hash_password(new_password),
        failed_login_attempts=0,
        locked_until=None,
        status=UserStatus.ACTIVE,
    )
    RefreshToken.objects.filter(user_id=record.user_id, revoked_at__isnull=True).update(revoked_at=_now())
    revoke_user_tokens(record.user_id)
    write_audit_log(user_id=record.user_id, action="user.password_reset", resource_type="User", resource_id=record.user_id)


# --- MFA -------------------------------------------------------------------------------


def begin_mfa_setup(user_id: str) -> str:
    user = User.objects.get(id=user_id)
    secret = pyotp.random_base32()
    user.mfa_secret_encrypted = encrypt_text(secret)
    user.save(update_fields=["mfa_secret_encrypted", "updated_at"])
    return pyotp.TOTP(secret).provisioning_uri(name=user.email, issuer_name=settings.APP_NAME)


def confirm_mfa_setup(user_id: str, code: str) -> None:
    user = User.objects.get(id=user_id)
    if not user.mfa_secret_encrypted:
        raise ValidationError("Aucune configuration MFA en cours.")
    if not pyotp.TOTP(decrypt_text(user.mfa_secret_encrypted)).verify(code, valid_window=1):
        raise ValidationError("Code invalide.")
    user.mfa_enabled = True
    user.save(update_fields=["mfa_enabled", "updated_at"])
    write_audit_log(user_id=user_id, action="user.mfa_enabled", resource_type="User", resource_id=user_id)


# --- Profil chercheur -------------------------------------------------------------------------------------

RESEARCHER_PROFILE_FIELDS = (
    "institution",
    "research_center_id",
    "grade",
    "highest_degree",
    "research_domains",
    "orcid",
    "years_of_experience",
    "bio",
)


def researcher_profile_dict(profile: ResearcherProfile) -> dict:
    from core.serialization import model_dict

    center = profile.research_center
    return {
        **model_dict(profile),
        "research_center": {"id": str(center.id), "name": center.name, "acronym": center.acronym} if center else None,
    }


def _assert_researcher(user_id) -> None:
    from core.errors import ForbiddenError

    if not UserRoleAssignment.objects.filter(user_id=user_id, role="RESEARCHER").exists():
        raise ForbiddenError("Profil réservé aux comptes chercheur.")


def get_researcher_profile(user_id) -> dict:
    _assert_researcher(user_id)
    profile, _ = ResearcherProfile.objects.select_related("research_center").get_or_create(user_id=user_id)
    return researcher_profile_dict(profile)


@transaction.atomic
def update_researcher_profile(user_id, data: dict) -> dict:
    """Affiliation et parcours du chercheur ; le centre de rattachement doit etre un centre verifie."""
    from core.errors import NotFoundError
    from core.serialization import model_dict
    from research.models import ResearchCenter, ResearchCenterStatus

    _assert_researcher(user_id)
    profile, _ = ResearcherProfile.objects.select_for_update().get_or_create(user_id=user_id)
    before = model_dict(profile, only=RESEARCHER_PROFILE_FIELDS)
    for key in RESEARCHER_PROFILE_FIELDS:
        if key not in data:
            continue
        value = data[key]
        if key == "research_center_id" and value is not None:
            if not ResearchCenter.objects.filter(id=value, status=ResearchCenterStatus.ACTIVE).exists():
                raise NotFoundError("Centre de recherche introuvable.")
        if isinstance(value, str):
            value = value.strip() or None
        setattr(profile, key, value)
    profile.save()
    write_audit_log(
        user_id=user_id,
        action="researcher_profile.update",
        resource_type="ResearcherProfile",
        resource_id=profile.id,
        before=before,
        after=model_dict(profile, only=RESEARCHER_PROFILE_FIELDS),
    )
    profile.refresh_from_db()
    return researcher_profile_dict(profile)
