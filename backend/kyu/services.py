"""
Parcours du demandeur et transitions communes du cycle de vie (sections 3 et 4).

Toute transition passe par `set_status`, qui l'inscrit au journal d'audit avec
l'acteur, l'horodatage, le numero de transition et le motif (KYU-ETA-03), puis
invalide le cache d'acces du compte (kyu.gate). Aucune fonction systeme ne mene
a VALIDATED (KYU-ETA-01) : seules `review.decide` (T8) et `review.counter_validate` (T10).
"""

import hashlib
import json
import re
import secrets
from datetime import timedelta

import pyotp
from django.db import transaction
from django.utils import timezone

from accounts.models import StudentProfile, User
from core.audit import write_audit_log
from core.crypto import decrypt_text, sha256_hex
from core.enums import UniversityStatus
from core.errors import ConflictError, NotFoundError, ValidationError
from core.ratelimit import check_rate_limit, get_redis
from core.request_context import get_context
from core.text import normalize_identifier, normalize_text
from guichets.models import University
from kyu import controls, errors, otp, params
from kyu.enums import (
    APPLICANT_STATUS_BY_STATUS,
    OPEN_REVIEW_STATUSES,
    STEP_BY_KIND,
    AppealStatus,
    DossierStatus,
    PieceKind,
)
from kyu.gate import invalidate_gate
from kyu.models import AdminDivision, KyuAppeal, KyuDossier, KyuPiece, KyuVideoChallenge
from kyu.notify import notify_applicant
from kyu.validation import is_disposable_email, nationality_codes, normalize_phone

DEVICE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{16,128}$")

DECLARATION_VERSION = "2026-10-v1"
DECLARATION_TEXT = (
    "Je certifie sur l'honneur l'exactitude et la sincérité de l'ensemble des informations et des pièces fournies "
    "dans ce dossier. Je reconnais qu'une fausse déclaration ou la production d'un document falsifié entraîne le "
    "rejet de mon dossier et mon exclusion définitive de la plateforme Génération Contenu Local, sans préjudice "
    "des poursuites prévues par la loi."
)

STEPS = [
    (1, "COMPTE", "Création du compte"),
    (2, "IDENTITE", "Identité"),
    (3, "PIECE_IDENTITE", "Pièce d'identité"),
    (4, "PRESENCE", "Présence"),
    (5, "UNIVERSITE", "Université"),
    (6, "LEGITIMITE", "Légitimité"),
    (7, "RECAPITULATIF", "Récapitulatif et soumission"),
]


def _now():
    return timezone.now()


def _ip() -> str | None:
    ctx = get_context()
    return ctx.ip_address if ctx else None


def _ua() -> str | None:
    ctx = get_context()
    return ctx.user_agent if ctx else None


def device_hashes(device_id: str | None) -> tuple[str | None, str | None]:
    """En-tete X-Device-Id : identifiant aleatoire du navigateur ; seules ses empreintes sont gardees."""
    if not device_id or not DEVICE_ID_RE.match(device_id):
        return None, None
    return sha256_hex(f"device|{device_id}"), sha256_hex(f"device|{device_id}|{_ua() or ''}")


# --- Transitions ---------------------------------------------------------------------------------


def set_status(d: KyuDossier, new_status: str, *, actor_id, transition: str, reason: str | None = None, extra: dict | None = None) -> None:
    previous = d.status
    d.status = new_status
    d.save()
    write_audit_log(
        user_id=actor_id,
        action="kyu.transition",
        resource_type="KyuDossier",
        resource_id=d.id,
        before={"status": previous},
        after={"status": new_status, "transition": transition, "reason": reason, **(extra or {})},
    )
    invalidate_gate(d.user_id)
    transaction.on_commit(lambda: invalidate_gate(d.user_id))


# --- Chronometre SLA (KYU-SLA-01) ------------------------------------------------------------


def sla_elapsed(d: KyuDossier, now=None) -> int:
    now = now or _now()
    running = int((now - d.sla_running_since).total_seconds()) if d.sla_running_since else 0
    return d.sla_consumed_seconds + running


def sla_resume(d: KyuDossier, now) -> None:
    d.sla_running_since = now
    remaining = params.get_param("SLA_DECISION") * 3600 - d.sla_consumed_seconds
    d.sla_deadline = now + timedelta(seconds=remaining)


def sla_pause(d: KyuDossier, now) -> None:
    d.sla_consumed_seconds = sla_elapsed(d, now)
    d.sla_running_since = None
    d.sla_deadline = None


def sla_stop(d: KyuDossier, now) -> None:
    d.sla_elapsed_at_decision = sla_elapsed(d, now)
    d.sla_consumed_seconds = d.sla_elapsed_at_decision
    d.sla_running_since = None
    d.sla_deadline = None


# --- Inscription (etape 1) ------------------------------------------------------------------------


def _new_reference() -> str:
    while True:
        ref = f"KYU-{timezone.now().year}-{secrets.token_hex(3).upper()}"
        if not KyuDossier.objects.filter(reference=ref).exists():
            return ref


def check_registration_limits(device_id: str | None) -> None:
    """KYU-SEC-04 : SEUIL_INSCRIPTIONS par IP et par appareil, sur une fenetre d'une heure."""
    limit = params.get_param("SEUIL_INSCRIPTIONS")
    check_rate_limit(f"kyu:register:ip:{_ip() or 'unknown'}", limit, 3600)
    device_hash, _ = device_hashes(device_id)
    if device_hash:
        check_rate_limit(f"kyu:register:device:{device_hash}", limit, 3600)


def register_applicant(*, email: str, password: str, phone: str | None, accept_data_policy: bool, device_id: str | None) -> str:
    """
    Creation du compte etudiant (KYU-INS-01 a 03) : refus des domaines jetables,
    limites d'inscription, compte en attente de confirmation de l'e-mail
    (lien valable VALIDITE_LIEN) et dossier brouillon cree dans la meme transaction.
    """
    from accounts.services import register_user

    if is_disposable_email(email):
        raise errors.disposable_email()
    normalized_phone = normalize_phone(phone) if phone else None
    if phone and not normalized_phone:
        raise ValidationError("Numéro de téléphone invalide (format E.164, +243 par défaut).")
    check_registration_limits(device_id)
    device_hash, fingerprint = device_hashes(device_id)
    with transaction.atomic():
        user_id = register_user(
            email=email,
            password=password,
            full_name=email.split("@", 1)[0][:200],
            role="STUDENT",
            phone=None,
            verification_hours=params.get_param("VALIDITE_LIEN"),
        )
        d = KyuDossier.objects.create(
            reference=_new_reference(),
            user_id=user_id,
            email=email,
            phone=normalized_phone,
            data_policy_accepted_at=_now() if accept_data_policy else None,
            registration_ip=_ip(),
            device_id_hash=device_hash,
            device_fingerprint=fingerprint,
        )
        write_audit_log(
            user_id=user_id,
            action="kyu.dossier_created",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"reference": d.reference, "dataPolicyAccepted": accept_data_policy, "deviceKnown": bool(device_hash)},
        )
    return user_id


def resend_verification(email: str) -> None:
    """Meme reponse que le compte existe ou non (anti-enumeration)."""
    from accounts.services import _send_email_verification

    user = User.objects.filter(email=email, email_verified_at__isnull=True, kyu_dossiers__isnull=False).distinct().first()
    if user:
        with transaction.atomic():
            _send_email_verification(user, hours=params.get_param("VALIDITE_LIEN"))
            write_audit_log(user_id=user.id, action="kyu.verification_link_resent", resource_type="User", resource_id=user.id)


def is_applicant(user_id) -> bool:
    return KyuDossier.objects.filter(user_id=user_id).exists()


def latest_dossier(user_id) -> KyuDossier | None:
    return KyuDossier.objects.filter(user_id=user_id).order_by("-created_at").first()


def current_dossier(user_id) -> KyuDossier:
    d = latest_dossier(user_id)
    if not d:
        raise NotFoundError("Aucun dossier KYU pour ce compte.")
    return d


def lock_current(user_id) -> KyuDossier:
    d = KyuDossier.objects.select_for_update().filter(user_id=user_id).order_by("-created_at").first()
    if not d:
        raise NotFoundError("Aucun dossier KYU pour ce compte.")
    return d


def assert_can_enroll_totp(user_id) -> None:
    """Ordre de l'etape 1 : e-mail confirme, puis telephone verifie, puis application TOTP (KYU-INS-04/05)."""
    d = latest_dossier(user_id)
    if d and d.status == DossierStatus.DRAFT and not d.phone_verified_at:
        raise errors.step_locked("Vérifiez d'abord votre numéro de téléphone.", ["PHONE"])


# --- Etape 1 : politique, telephone ---------------------------------------------------------------


def _assert_draft(d: KyuDossier) -> None:
    if d.status != DossierStatus.DRAFT:
        raise errors.dossier_locked("Le dossier a été soumis : il n'est plus modifiable (KYU-INS-10).")


def accept_data_policy(user_id) -> None:
    with transaction.atomic():
        d = lock_current(user_id)
        _assert_draft(d)
        if not d.data_policy_accepted_at:
            d.data_policy_accepted_at = _now()
            d.save(update_fields=["data_policy_accepted_at", "updated_at"])
            write_audit_log(user_id=user_id, action="kyu.data_policy_accepted", resource_type="KyuDossier", resource_id=d.id)


def send_phone_code(user_id, phone: str | None) -> dict:
    with transaction.atomic():
        d = lock_current(user_id)
        _assert_draft(d)
        number = normalize_phone(phone) if phone else d.phone
        if not number:
            raise ValidationError("Numéro de téléphone invalide (format E.164, +243 par défaut).")
        if number != d.phone:
            d.phone, d.phone_verified_at = number, None
            d.save(update_fields=["phone", "phone_verified_at", "updated_at"])
        result = otp.send_code(user_id, number)
        write_audit_log(user_id=user_id, action="kyu.phone_code_sent", resource_type="KyuDossier", resource_id=d.id)
    return {**result, "phone": number}


def verify_phone(user_id, code: str) -> None:
    phone = otp.verify_code(user_id, code)
    with transaction.atomic():
        d = lock_current(user_id)
        _assert_draft(d)
        if phone != d.phone:
            raise errors.otp_error("OTP_EXPIRED", "Le numéro a changé : demandez un nouveau code.")
        d.phone_verified_at = _now()
        d.save(update_fields=["phone_verified_at", "updated_at"])
        User.objects.filter(id=user_id).update(phone=phone)
        write_audit_log(user_id=user_id, action="kyu.phone_verified", resource_type="KyuDossier", resource_id=d.id)


def assert_account_step(d: KyuDossier, user: User) -> None:
    missing = controls.account_step_missing(d, user)
    if missing:
        raise errors.step_locked(
            "Terminez d'abord l'étape 1 (téléphone vérifié, application d'authentification, politique de données).", missing
        )


# --- Etapes 2 et 5 : saisie ---------------------------------------------------------------------

IDENTITY_TEXT_FIELDS = (
    "last_name",
    "post_name",
    "first_names",
    "birth_place",
    "address",
    "id_number",
    "id_issuing_authority",
    "id_issue_place",
    "commune_text",
)
NORMALIZED = {"last_name": "last_name_norm", "post_name": "post_name_norm", "first_names": "first_names_norm", "birth_place": "birth_place_norm"}


def _division(division_id, level_rank_parent=None):
    division = AdminDivision.objects.filter(id=division_id, is_active=True).first() if division_id else None
    if division_id and not division:
        raise ValidationError("Élément du référentiel administratif introuvable.")
    return division


def update_identity(user_id, data: dict) -> KyuDossier:
    with transaction.atomic():
        d = lock_current(user_id)
        _assert_draft(d)
        user = User.objects.get(id=user_id)
        assert_account_step(d, user)
        for field in IDENTITY_TEXT_FIELDS:
            if field in data:
                setattr(d, field, (data[field] or "").strip())
        for field, norm in NORMALIZED.items():
            if field in data:
                setattr(d, norm, normalize_text(getattr(d, field)))
        if "id_number" in data:
            d.id_number_norm = normalize_identifier(d.id_number)
        for field in ("sex", "birth_date", "id_issue_date", "id_expiry_date"):
            if field in data:
                setattr(d, field, data[field] or ("" if field == "sex" else None))
        if "nationality" in data:
            if data["nationality"] not in nationality_codes():
                raise ValidationError("Nationalité inconnue (code ISO 3166 alpha-2).")
            d.nationality = data["nationality"]
        if "id_type" in data:
            if not params.id_type(data["id_type"]):
                raise ValidationError("Type de pièce inconnu.")
            d.id_type = data["id_type"]
        for field in ("province_id", "city_id", "commune_id"):
            if field in data:
                setattr(d, field, _division(data[field]).id if data[field] else None)
        _check_hierarchy(d)
        d.save()
        if d.first_names or d.last_name:
            full_name = " ".join(x for x in (d.first_names, d.post_name, d.last_name) if x)[:200]
            User.objects.filter(id=user_id).update(full_name=full_name)
        write_audit_log(
            user_id=user_id,
            action="kyu.identity_saved",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"fields": sorted(data.keys())},
        )
    return d


def _check_hierarchy(d: KyuDossier) -> None:
    if d.province_id and d.province.level != "PROVINCE":
        raise ValidationError("La province choisie n'est pas une province.")
    if d.city_id and (d.city.parent_id != d.province_id or d.city.level not in ("VILLE", "TERRITOIRE")):
        raise ValidationError("La ville ou le territoire n'appartient pas à la province choisie.")
    if d.commune_id and (d.commune.parent_id != d.city_id or d.commune.level not in ("COMMUNE", "SECTEUR", "CHEFFERIE")):
        raise ValidationError("La commune, le secteur ou la chefferie n'appartient pas à la ville ou au territoire choisi.")


def mark_university_search(user_id) -> None:
    get_redis().set(f"kyu:unisearch:{user_id}", "1", ex=6 * 3600)


def update_academic(user_id, data: dict) -> KyuDossier:
    from kyu.universities import visible_to

    with transaction.atomic():
        d = lock_current(user_id)
        _assert_draft(d)
        assert_account_step(d, User.objects.get(id=user_id))
        if data.get("university_id"):
            university = visible_to(user_id).filter(id=data["university_id"]).first()
            if not university:
                raise NotFoundError("Établissement introuvable dans le référentiel.")
            d.university = university
        elif data.get("new_university"):
            d.university = _propose_university(d, user_id, data["new_university"])
        for field in ("faculty", "department", "student_number", "academic_year"):
            if field in data:
                setattr(d, field, (data[field] or "").strip())
        if "student_number" in data:
            d.student_number_norm = normalize_identifier(d.student_number)
        if "level" in data:
            if data["level"] and not params.terminal_level(data["level"]):
                raise ValidationError("Niveau inconnu ou non sélectionnable : choisissez une année terminale de la liste.")
            d.level = data["level"] or ""
        d.save()
        write_audit_log(
            user_id=user_id,
            action="kyu.academic_saved",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"fields": sorted(data.keys()), "universityId": str(d.university_id) if d.university_id else None},
        )
    return d


def _propose_university(d: KyuDossier, user_id, fiche: dict) -> University:
    """KYU-UNI-01/02 : fiche nouvelle « A verifier », proposee seulement apres une recherche infructueuse."""
    if not get_redis().get(f"kyu:unisearch:{user_id}"):
        raise errors.step_locked("Recherchez d'abord votre établissement dans le référentiel (KYU-UNI-01).", ["UNIVERSITY_SEARCH"])
    province, city = _division(fiche["province_id"]), _division(fiche["city_id"])
    commune = _division(fiche.get("commune_id")) if fiche.get("commune_id") else None
    if province.level != "PROVINCE" or city.parent_id != province.id or (commune and commune.parent_id != city.id):
        raise ValidationError("Localisation de l'établissement incohérente.")
    commune_name = commune.name if commune else (fiche.get("commune_text") or "").strip()
    if not commune_name:
        raise ValidationError("Commune, secteur ou chefferie de l'établissement obligatoire.")
    values = {
        "name": fiche["name"].strip(),
        "acronym": (fiche.get("acronym") or "").strip() or None,
        "city": city.name,
        "province": province.name,
        "commune": commune_name,
        "address": fiche["address"].strip(),
        "official_code": fiche["official_code"].strip(),
        "founded_year": fiche["founded_year"],
        "official_email": fiche["official_email"],
        "website": fiche["website"],
        "phone": fiche["phone"],
    }
    current = d.university
    reusable = (
        current is not None
        and current.status == UniversityStatus.PENDING
        and current.proposed_by_id == d.user_id
        and not current.kyu_dossiers.exclude(id=d.id).exists()
    )
    if reusable:
        for key, value in values.items():
            setattr(current, key, value)
        current.save()
        university = current
    else:
        university = University.objects.create(status=UniversityStatus.PENDING, proposed_by_id=user_id, **values)
    write_audit_log(
        user_id=user_id,
        action="kyu.university_proposed",
        resource_type="University",
        resource_id=university.id,
        after={"name": university.name, "dossierId": str(d.id)},
    )
    return university


# --- Pieces et video -----------------------------------------------------------------------------


def assert_piece_editable(d: KyuDossier, kind: str) -> None:
    """KYU-INS-10 / REV-09 : tout en brouillon ; en complement, seules les pieces demandees."""
    if d.status == DossierStatus.DRAFT:
        user = User.objects.get(id=d.user_id)
        assert_account_step(d, user)
        return
    if d.status == DossierStatus.COMPLEMENT_REQUESTED:
        if kind not in d.complement_pieces:
            raise errors.dossier_locked("Seules les pièces demandées en complément sont modifiables (KYU-REV-09).")
        return
    raise errors.dossier_locked()


def issue_video_challenge(user_id) -> KyuVideoChallenge:
    """KYU-VID-01/06 : nouveau geste tire au sort a chaque tentative, valable VALIDITE_DEFI_VIDEO minutes."""
    with transaction.atomic():
        d = lock_current(user_id)
        assert_piece_editable(d, PieceKind.VIDEO)
        gesture = secrets.choice(params.gestures())
        now = _now()
        challenge = KyuVideoChallenge.objects.create(
            dossier=d,
            gesture=gesture["code"],
            gesture_label=gesture["label"],
            issued_at=now,
            expires_at=now + timedelta(minutes=params.get_param("VALIDITE_DEFI_VIDEO")),
        )
        write_audit_log(
            user_id=user_id,
            action="kyu.video_challenge_issued",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"challengeId": str(challenge.id), "gesture": challenge.gesture},
        )
    return challenge


def delete_piece(user_id, piece_id) -> None:
    from core.storage import delete_stored_document

    with transaction.atomic():
        d = lock_current(user_id)
        piece = d.pieces.filter(id=piece_id, is_current=True).first()
        if not piece:
            raise NotFoundError("Pièce introuvable.")
        assert_piece_editable(d, piece.kind)
        if d.status != DossierStatus.DRAFT:
            raise errors.dossier_locked("En complément, remplacez la pièce au lieu de la supprimer.")
        key = piece.storage_key
        piece.delete()
        write_audit_log(
            user_id=user_id,
            action="kyu.piece_deleted",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"pieceId": str(piece_id), "kind": piece.kind, "slot": piece.slot},
        )
        transaction.on_commit(lambda: delete_stored_document(key))


def owner_piece(user_id, piece_id) -> KyuPiece:
    d = current_dossier(user_id)
    piece = d.pieces.filter(id=piece_id, is_current=True, quarantined=False, purged_at__isnull=True).first()
    if not piece:
        raise NotFoundError("Pièce introuvable.")
    return piece


# --- Soumission (T1, T6) ---------------------------------------------------------------------------


def _verify_totp(user: User, code: str) -> None:
    if not user.mfa_enabled or not user.mfa_secret_encrypted:
        raise errors.step_locked("Application d'authentification non enrôlée.", ["TOTP"])
    if not pyotp.TOTP(decrypt_text(user.mfa_secret_encrypted)).verify(code, valid_window=1):
        raise errors.totp_invalid()
    if not get_redis().set(f"kyu:totp-used:{user.id}:{code}", "1", nx=True, ex=120):
        raise errors.totp_invalid()  # rejeu d'un code deja consomme


def snapshot(d: KyuDossier) -> dict:
    fields = (
        "last_name",
        "post_name",
        "first_names",
        "sex",
        "birth_date",
        "birth_place",
        "nationality",
        "province_id",
        "city_id",
        "commune_id",
        "commune_text",
        "address",
        "email",
        "phone",
        "id_type",
        "id_number",
        "id_issue_date",
        "id_expiry_date",
        "id_issuing_authority",
        "id_issue_place",
        "university_id",
        "faculty",
        "department",
        "level",
        "student_number",
        "academic_year",
    )
    data = {f: str(getattr(d, f)) if getattr(d, f) is not None else None for f in fields}
    data["pieces"] = [[p.kind, p.slot, p.academic_year, p.sha256_received] for p in controls.current_pieces(d)]
    return data


def declaration_hash(d: KyuDossier) -> str:
    canonical = json.dumps(snapshot(d), sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(f"{DECLARATION_VERSION}\n{DECLARATION_TEXT}\n{canonical}".encode()).hexdigest()


def submit(user_id, *, totp_code: str, declaration_version: str, device_id: str | None) -> KyuDossier:
    user = User.objects.get(id=user_id)
    if declaration_version != DECLARATION_VERSION:
        raise ValidationError("Version de la déclaration sur l'honneur périmée : rechargez la page.")
    _verify_totp(user, totp_code)  # KYU-INS-09 : re-authentification
    now = _now()
    with transaction.atomic():
        d = lock_current(user_id)
        if d.status not in (DossierStatus.DRAFT, DossierStatus.COMPLEMENT_REQUESTED):
            raise errors.dossier_locked("Ce dossier a déjà été soumis.")
        resubmission = d.status == DossierStatus.COMPLEMENT_REQUESTED
        if resubmission:
            missing = [
                k
                for k in d.complement_pieces
                if not d.pieces.filter(kind=k, is_current=True, uploaded_at__gt=d.complement_requested_at).exists()
            ]
            if missing:
                raise errors.submission_blocked(
                    [{"field": f"pieces.{k}", "message": f"Pièce attendue : {PieceKind(k).label}."} for k in missing]
                )
        device_hash, fingerprint = device_hashes(device_id)
        if device_hash:
            d.device_id_hash, d.device_fingerprint = device_hash, fingerprint
        d.submit_ip = _ip()
        results = controls.blocking_issues(d, user, now)
        controls.audit_blocking(d, user_id, results)
        issues = [i for control in results.values() for i in control]
        if issues:
            d.save()
        else:
            _accept_submission(d, user_id, now, resubmission)
    if issues:
        raise errors.submission_blocked(issues)
    return d


def _accept_submission(d: KyuDossier, user_id, now, resubmission: bool) -> None:
    d.declaration_version = DECLARATION_VERSION
    d.declaration_signed_at = now
    d.declaration_ip, d.declaration_user_agent = _ip(), (_ua() or "")[:255]
    d.declaration_hash = declaration_hash(d)
    d.email = User.objects.get(id=user_id).email
    if not d.submitted_at:
        d.submitted_at = now
    alerts = controls.run_alert_controls(d, user_id, now)
    if any(a.code == "EXCLUSION" for a in d.alerts.all()):
        d.supervisor_queue = True  # KYU-REV-01 / AUTO-05
    if resubmission:
        history = list(d.complement_history)
        if history:
            history[-1]["responded_at"] = now.isoformat()
        d.complement_history = history
    sla_resume(d, now)
    d.control_results = {"submitted_at": now.isoformat(), "new_alerts": [a.code for a in alerts]}
    set_status(
        d,
        DossierStatus.SUBMITTED,
        actor_id=user_id,
        transition="T6" if resubmission else "T1",
        reason="Complément reçu" if resubmission else "Soumission",
        extra={"declarationHash": d.declaration_hash},
    )
    write_audit_log(
        user_id=user_id,
        action="kyu.declaration_signed",
        resource_type="KyuDossier",
        resource_id=d.id,
        after={"version": DECLARATION_VERSION, "hash": d.declaration_hash, "ip": d.declaration_ip},
    )
    notify_applicant(d, "submitted")


# --- Nouveau dossier, recours ----------------------------------------------------------------------


def _prefill(new: KyuDossier, old: KyuDossier) -> None:
    for field in (
        "last_name",
        "last_name_norm",
        "post_name",
        "post_name_norm",
        "first_names",
        "first_names_norm",
        "sex",
        "birth_date",
        "birth_place",
        "birth_place_norm",
        "nationality",
        "province_id",
        "city_id",
        "commune_id",
        "commune_text",
        "address",
        "id_type",
        "id_number",
        "id_number_norm",
        "id_issue_date",
        "id_expiry_date",
        "id_issuing_authority",
        "id_issue_place",
        "faculty",
        "department",
        "level",
        "student_number",
        "student_number_norm",
        "academic_year",
        "phone",
        "phone_verified_at",
        "data_policy_accepted_at",
        "device_id_hash",
        "device_fingerprint",
    ):
        setattr(new, field, getattr(old, field))
    if old.university_id and old.university.status == UniversityStatus.VERIFIED:
        new.university_id = old.university_id


def new_dossier_availability(d: KyuDossier | None) -> tuple[bool, object]:
    """(possible, date a partir de laquelle) — KYU-NOT-03 : jamais si le demandeur est exclu."""
    from kyu.exclusions import is_excluded

    if d is None:
        return True, None
    if d.status in (DossierStatus.CLOSED, DossierStatus.VALIDATED):
        return True, None
    if d.status != DossierStatus.REJECTED:
        return False, None
    if hasattr(d, "appeal") and d.appeal.status == AppealStatus.PENDING:
        return False, None
    if d.is_fraud or d.resubmission_allowed_at is None or is_excluded(d):
        return False, None
    return (_now() >= d.resubmission_allowed_at), d.resubmission_allowed_at


def start_new_dossier(user_id, device_id: str | None) -> KyuDossier:
    with transaction.atomic():
        old = lock_current(user_id)
        allowed, available_at = new_dossier_availability(old)
        if not allowed:
            raise errors.resubmission_forbidden(available_at.isoformat() if available_at and _now() < available_at else None)
        user = User.objects.get(id=user_id)
        d = KyuDossier(reference=_new_reference(), user_id=user_id, email=user.email, previous_dossier=old, registration_ip=_ip())
        _prefill(d, old)
        device_hash, fingerprint = device_hashes(device_id)
        if device_hash:
            d.device_id_hash, d.device_fingerprint = device_hash, fingerprint
        d.save()
        write_audit_log(
            user_id=user_id,
            action="kyu.dossier_created",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"reference": d.reference, "previousDossierId": str(old.id), "previousStatus": old.status},
        )
        invalidate_gate(user_id)
        transaction.on_commit(lambda: invalidate_gate(user_id))
    return d


def appeal_availability(d: KyuDossier) -> tuple[bool, object]:
    if d.status != DossierStatus.REJECTED or not d.decided_at or hasattr(d, "appeal"):
        return False, None
    deadline = d.decided_at + timedelta(days=params.get_param("DELAI_RECOURS"))
    return _now() <= deadline, deadline


def file_appeal(user_id, text: str) -> KyuAppeal:
    """Recours ecrit (ajout a la specification) : un seul par dossier, dans DELAI_RECOURS apres le rejet."""
    with transaction.atomic():
        d = lock_current(user_id)
        allowed, _ = appeal_availability(d)
        if not allowed:
            raise ConflictError("Aucun recours n'est possible sur ce dossier.")
        appeal = KyuAppeal.objects.create(dossier=d, text=text.strip())
        write_audit_log(
            user_id=user_id,
            action="kyu.appeal_filed",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"appealId": str(appeal.id), "length": len(appeal.text)},
        )
    return appeal


# --- Effets d'une validation (T8, T10) ---------------------------------------------------------------


def apply_validation(d: KyuDossier, actor_id, transition: str, now) -> None:
    from kyu.review import assert_identity_unique

    assert_identity_unique(d)
    KyuDossier.objects.filter(user_id=d.user_id, status=DossierStatus.VALIDATED, superseded_at__isnull=True).exclude(id=d.id).update(
        superseded_at=now
    )
    sla_stop(d, now)
    d.decided_at, d.decided_by_id = now, actor_id
    d.locked_by, d.locked_until = None, None
    set_status(d, DossierStatus.VALIDATED, actor_id=actor_id, transition=transition, reason="Validation")
    level = params.terminal_level(d.level) or {}
    profile, _ = StudentProfile.objects.get_or_create(user_id=d.user_id)
    profile.university_id = d.university_id
    profile.faculty = d.faculty[:150]
    profile.program = d.department[:150]
    profile.level = level.get("study_level") or profile.level
    profile.save()
    notify_applicant(d, "validated")


# --- Vues du demandeur ----------------------------------------------------------------------------


def applicant_status(d: KyuDossier) -> dict:
    """KYU-NOT-04 : meme statut que les notifications, sans aucun detail supplementaire."""
    status = APPLICANT_STATUS_BY_STATUS[d.status]
    allowed, available_at = new_dossier_availability(d)
    appeal_possible, appeal_deadline = appeal_availability(d)
    appeal = getattr(d, "appeal", None) if d.status in (DossierStatus.REJECTED, *OPEN_REVIEW_STATUSES) else None
    return {
        "dossier_id": str(d.id),
        "reference": d.reference,
        "status": status.value,
        "label": status.label,
        "updated_at": d.updated_at,
        "complement": (
            {"pieces": [{"kind": k, "label": PieceKind(k).label} for k in d.complement_pieces], "deadline": d.complement_deadline}
            if d.status == DossierStatus.COMPLEMENT_REQUESTED
            else None
        ),
        "new_dossier_allowed": allowed,
        "new_dossier_allowed_at": available_at if (available_at and not allowed) else None,
        "appeal": {
            "possible": appeal_possible,
            "deadline": appeal_deadline if appeal_possible else None,
            "filed_at": appeal.filed_at if appeal else None,
            "state": ("EN_COURS" if appeal.status == AppealStatus.PENDING else "EXAMINE") if appeal else None,
        },
    }


def _piece_brief(p: KyuPiece) -> dict:
    return {
        "id": str(p.id),
        "kind": p.kind,
        "slot": p.slot,
        "academic_year": p.academic_year or None,
        "mime_type": p.mime_type,
        "size_bytes": p.size_bytes,
        "sha256": p.sha256_received,
        "uploaded_at": p.uploaded_at,
        "page_count": p.page_count,
        "gesture_label": p.gesture_label or None,
    }


def step_view(d: KyuDossier, user: User) -> list[dict]:
    today = timezone.localdate()
    pieces = controls.current_pieces(d)
    account_missing = controls.account_step_missing(d, user)
    account_ok = not account_missing
    piece_issues = controls.piece_issues(d, pieces)

    def for_step(n):
        return [i for i in piece_issues if STEP_BY_KIND.get(i["field"].split(".", 1)[1]) == n]

    issues = {
        2: controls.identity_issues(d, today),
        3: for_step(3),
        4: for_step(4),
        5: controls.academic_issues(d, today),
        6: for_step(6),
    }
    steps = [
        {
            "step": 1,
            "code": "COMPTE",
            "label": STEPS[0][2],
            "complete": account_ok,
            "locked": False,
            "issues": [],
            "items": {
                "email_verified": bool(user.email_verified_at),
                "phone_verified": bool(d.phone_verified_at),
                "totp_enrolled": user.mfa_enabled,
                "data_policy_accepted": bool(d.data_policy_accepted_at),
            },
        }
    ]
    for n, code, label in STEPS[1:6]:
        steps.append(
            {
                "step": n,
                "code": code,
                "label": label,
                "complete": account_ok and not issues[n],
                "locked": not account_ok,
                "issues": issues[n],
                "items": None,
            }
        )
    ready = all(s["complete"] for s in steps)
    steps.append(
        {
            "step": 7,
            "code": "RECAPITULATIF",
            "label": STEPS[6][2],
            "complete": d.status != DossierStatus.DRAFT,
            "locked": not ready,
            "issues": [],
            "items": None,
        }
    )
    return steps


def applicant_view(user_id) -> dict:
    d = current_dossier(user_id)
    user = User.objects.get(id=user_id)
    editable_pieces = (
        [k.value for k in PieceKind]
        if d.status == DossierStatus.DRAFT
        else list(d.complement_pieces)
        if d.status == DossierStatus.COMPLEMENT_REQUESTED
        else []
    )
    level = params.terminal_level(d.level)
    return {
        "status": applicant_status(d),
        "steps": step_view(d, user),
        "editable": d.status == DossierStatus.DRAFT,
        "editable_pieces": editable_pieces,
        "can_submit": d.status in (DossierStatus.DRAFT, DossierStatus.COMPLEMENT_REQUESTED),
        "declaration": {"version": DECLARATION_VERSION, "text": DECLARATION_TEXT, "signed_at": d.declaration_signed_at},
        "account": {
            "email": user.email,
            "phone": d.phone,
            "phone_verified": bool(d.phone_verified_at),
            "totp_enrolled": user.mfa_enabled,
            "data_policy_accepted_at": d.data_policy_accepted_at,
        },
        "identity": {
            "last_name": d.last_name,
            "post_name": d.post_name,
            "first_names": d.first_names,
            "sex": d.sex or None,
            "birth_date": d.birth_date,
            "birth_place": d.birth_place,
            "nationality": d.nationality or None,
            "province_id": str(d.province_id) if d.province_id else None,
            "city_id": str(d.city_id) if d.city_id else None,
            "commune_id": str(d.commune_id) if d.commune_id else None,
            "commune_text": d.commune_text,
            "address": d.address,
            "id_type": d.id_type or None,
            "id_number": d.id_number,
            "id_issue_date": d.id_issue_date,
            "id_expiry_date": d.id_expiry_date,
            "id_issuing_authority": d.id_issuing_authority,
            "id_issue_place": d.id_issue_place,
        },
        "academic": {
            "university": _applicant_university(d),
            "faculty": d.faculty,
            "department": d.department,
            "level": d.level or None,
            "transcripts_required": level["transcripts"] if level else None,
            "student_number": d.student_number,
            "academic_year": d.academic_year,
        },
        "pieces": [_piece_brief(p) for p in controls.current_pieces(d)],
    }


def _applicant_university(d: KyuDossier) -> dict | None:
    from kyu.universities import APPLICANT_FIELDS

    if not d.university_id:
        return None
    from core.serialization import model_dict

    data = model_dict(d.university, only=APPLICANT_FIELDS)
    # Le demandeur ne voit que « en attente de verification » pour sa propre fiche, jamais un rejet (KYU-AUT-02).
    data["status"] = "VERIFIED" if d.university.status == UniversityStatus.VERIFIED else "PENDING"
    return data
