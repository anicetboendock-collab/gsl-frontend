"""
Cle de securite des verificateurs et superviseurs (KYU-SEC-05), via py_webauthn.

Deroule :
1. enregistrement : options -> `navigator.credentials.create()` -> verification ;
   la premiere cle s'enregistre apres connexion (mot de passe + TOTP le cas
   echeant) ; toute cle supplementaire exige une session deja verifiee par cle ;
2. a chaque session : options -> `navigator.credentials.get()` -> verification ;
   la session (famille du jeton de rafraichissement, claim `sid`) est alors
   marquee verifiee pour KYU_WEBAUTHN_SESSION_HOURS (12 h par defaut).

Le defi est garde dans Redis 5 minutes, a usage unique. `KYU_WEBAUTHN_CROSS_PLATFORM_ONLY`
demande au navigateur une cle externe ; l'attachement declare par le client
(`authenticatorAttachment`) est en outre verifie, mais il n'est pas prouvable
cryptographiquement sans attestation (format `none` demande pour ne pas
dependre d'un service de metadonnees etranger).
"""

import base64
import json

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers.exceptions import InvalidAuthenticationResponse, InvalidRegistrationResponse
from webauthn.helpers.structs import (
    AttestationConveyancePreference,
    AuthenticatorAttachment,
    AuthenticatorSelectionCriteria,
    AuthenticatorTransport,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from accounts.models import User
from core.audit import write_audit_log
from core.errors import NotFoundError
from core.permissions import AuthContext
from core.ratelimit import get_redis
from kyu import errors
from kyu.models import WebAuthnCredential

_CHALLENGE_TTL = 300


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def unb64url(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def _session_key(auth: AuthContext) -> str | None:
    return f"kyu:webauthn:session:{auth.user_id}:{auth.session_id}" if auth.session_id else None


def session_is_verified(auth: AuthContext) -> bool:
    key = _session_key(auth)
    return bool(key and get_redis().get(key))


def _store_challenge(kind: str, user_id, challenge: bytes) -> None:
    get_redis().set(f"kyu:webauthn:challenge:{kind}:{user_id}", b64url(challenge), ex=_CHALLENGE_TTL)


def _pop_challenge(kind: str, user_id) -> bytes:
    raw = get_redis().getdel(f"kyu:webauthn:challenge:{kind}:{user_id}")
    if not raw:
        raise errors.webauthn_invalid("Défi expiré ou déjà utilisé : recommencez.")
    return unb64url(raw)


def _descriptor(credential: WebAuthnCredential) -> PublicKeyCredentialDescriptor:
    transports = []
    for t in credential.transports or []:
        try:
            transports.append(AuthenticatorTransport(t))
        except ValueError:
            continue
    return PublicKeyCredentialDescriptor(id=unb64url(credential.credential_id), transports=transports or None)


def _parse_credential(raw: str) -> dict:
    try:
        credential = json.loads(raw)
        assert isinstance(credential, dict)
        return credential
    except (ValueError, AssertionError) as exc:
        raise errors.webauthn_invalid("Réponse de la clé illisible.") from exc


def registration_options(auth: AuthContext) -> dict:
    user = User.objects.get(id=auth.user_id)
    existing = list(WebAuthnCredential.objects.filter(user=user))
    if existing and not session_is_verified(auth):
        # Ajouter une cle exige d'avoir presente une cle deja enregistree dans cette session.
        raise errors.webauthn_required()
    attachment = AuthenticatorAttachment.CROSS_PLATFORM if settings.KYU_WEBAUTHN_CROSS_PLATFORM_ONLY else None
    options = generate_registration_options(
        rp_id=settings.KYU_WEBAUTHN_RP_ID,
        rp_name=settings.APP_NAME,
        user_id=user.id.bytes,
        user_name=user.email,
        user_display_name=user.full_name,
        attestation=AttestationConveyancePreference.NONE,
        authenticator_selection=AuthenticatorSelectionCriteria(
            authenticator_attachment=attachment,
            resident_key=ResidentKeyRequirement.DISCOURAGED,
            user_verification=UserVerificationRequirement.PREFERRED,
        ),
        exclude_credentials=[_descriptor(c) for c in existing],
    )
    _store_challenge("reg", user.id, options.challenge)
    return json.loads(options_to_json(options))


def register_credential(auth: AuthContext, raw_credential: str, name: str) -> WebAuthnCredential:
    credential = _parse_credential(raw_credential)
    challenge = _pop_challenge("reg", auth.user_id)
    if settings.KYU_WEBAUTHN_CROSS_PLATFORM_ONLY and credential.get("authenticatorAttachment") == "platform":
        raise errors.webauthn_invalid("Une clé de sécurité physique est exigée (authentificateur intégré refusé).")
    try:
        verified = verify_registration_response(
            credential=credential,
            expected_challenge=challenge,
            expected_rp_id=settings.KYU_WEBAUTHN_RP_ID,
            expected_origin=settings.KYU_WEBAUTHN_ORIGIN,
        )
    except InvalidRegistrationResponse as exc:
        raise errors.webauthn_invalid(f"Enregistrement refusé : {exc}") from exc
    credential_id = b64url(verified.credential_id)
    if WebAuthnCredential.objects.filter(credential_id=credential_id).exists():
        raise errors.webauthn_invalid("Cette clé est déjà enregistrée.")
    transports = (credential.get("response") or {}).get("transports") or []
    with transaction.atomic():
        record = WebAuthnCredential.objects.create(
            user_id=auth.user_id,
            credential_id=credential_id,
            public_key=b64url(verified.credential_public_key),
            sign_count=verified.sign_count,
            transports=[t for t in transports if isinstance(t, str)][:6],
            aaguid=str(verified.aaguid or ""),
            attachment=str(credential.get("authenticatorAttachment") or ""),
            name=(name or "Clé de sécurité")[:80],
        )
        write_audit_log(
            user_id=auth.user_id,
            action="kyu.webauthn_registered",
            resource_type="WebAuthnCredential",
            resource_id=record.id,
            after={"name": record.name, "aaguid": record.aaguid, "attachment": record.attachment},
        )
    return record


def authentication_options(auth: AuthContext) -> dict:
    credentials = list(WebAuthnCredential.objects.filter(user_id=auth.user_id))
    if not credentials:
        raise errors.webauthn_enrollment_required()
    options = generate_authentication_options(
        rp_id=settings.KYU_WEBAUTHN_RP_ID,
        allow_credentials=[_descriptor(c) for c in credentials],
        user_verification=UserVerificationRequirement.PREFERRED,
    )
    _store_challenge("auth", auth.user_id, options.challenge)
    return json.loads(options_to_json(options))


def authenticate(auth: AuthContext, raw_credential: str) -> dict:
    credential = _parse_credential(raw_credential)
    challenge = _pop_challenge("auth", auth.user_id)
    if not auth.session_id:
        raise errors.webauthn_invalid("Session sans identifiant : reconnectez-vous.")
    record = WebAuthnCredential.objects.filter(user_id=auth.user_id, credential_id=str(credential.get("id") or "")).first()
    if not record:
        raise errors.webauthn_invalid("Clé inconnue pour ce compte.")
    try:
        verified = verify_authentication_response(
            credential=credential,
            expected_challenge=challenge,
            expected_rp_id=settings.KYU_WEBAUTHN_RP_ID,
            expected_origin=settings.KYU_WEBAUTHN_ORIGIN,
            credential_public_key=unb64url(record.public_key),
            credential_current_sign_count=record.sign_count,
        )
    except InvalidAuthenticationResponse as exc:
        write_audit_log(user_id=auth.user_id, action="kyu.webauthn_failed", resource_type="WebAuthnCredential", resource_id=record.id)
        raise errors.webauthn_invalid(f"Assertion refusée : {exc}") from exc
    record.sign_count = verified.new_sign_count
    record.last_used_at = timezone.now()
    record.save(update_fields=["sign_count", "last_used_at"])
    ttl = settings.KYU_WEBAUTHN_SESSION_HOURS * 3600
    get_redis().set(_session_key(auth), "1", ex=ttl)
    write_audit_log(user_id=auth.user_id, action="kyu.webauthn_verified", resource_type="WebAuthnCredential", resource_id=record.id)
    return {"verified": True, "expires_in_seconds": ttl}


def list_credentials(user_id) -> list[dict]:
    return [
        {"id": str(c.id), "name": c.name, "attachment": c.attachment, "created_at": c.created_at, "last_used_at": c.last_used_at}
        for c in WebAuthnCredential.objects.filter(user_id=user_id).order_by("created_at")
    ]


def reset_credentials(target_user_id, actor_id) -> int:
    """Perte de cle : l'administrateur retire toutes les cles d'un agent (tracee) ; l'agent en reenregistre une."""
    if not User.objects.filter(id=target_user_id).exists():
        raise NotFoundError("Utilisateur introuvable.")
    with transaction.atomic():
        count, _ = WebAuthnCredential.objects.filter(user_id=target_user_id).delete()
        write_audit_log(
            user_id=actor_id, action="kyu.webauthn_reset", resource_type="User", resource_id=target_user_id, after={"removed": count}
        )
    client = get_redis()
    for key in client.scan_iter(f"kyu:webauthn:session:{target_user_id}:*"):
        client.delete(key)
    return count
