"""
Candidatures Elle Fournit : brouillon en huit etapes, pieces, soumission, modification jusqu'a la cloture, accuses de
reception ; back-office de consultation, de changement de statut et d'export (note GCL-SITE-2026-11-EF, phase 1).

- Periode de depot controlee cote serveur, heure de Kinshasa (`window`) : avant l'ouverture et apres la cloture
  (5 fevrier 2027 a 23 h 59), ni brouillon, ni piece, ni soumission, ni modification (409). Les brouillons non soumis
  ne sont jamais pris en compte (ni liste, ni compteurs de candidatures, ni export). `ELLE_FOURNIT_FORCE_OPEN` force
  l'ouverture (essai, demonstration).
- Modification d'un dossier soumis jusqu'a la cloture (statuts `EDITABLE`) : chaque enregistrement est journalise
  (champs modifies, jamais les valeurs sensibles) et doit laisser le dossier complet (sinon 400, rien n'est change).
- Doublons (dossiers soumis d'une meme campagne) : telephone, courriel, numeros RCCM, d'identification nationale et
  d'impot normalises (controle explicite, puis contraintes partielles en base).
- Donnees sensibles (handicap, peuple autochtone) : chiffrees (`sensitive_data`), rendues a la candidate et aux seuls
  roles `elle-fournit:sensitive` ; jamais dans l'export par dossier ; comptees dans la synthese agregee pour ces roles.
- A la soumission : numero de dossier EF27-000001, accuse de reception par courriel (avec la cellule d'ecoute en pied)
  et par SMS, apres validation de la transaction.
- Equipe (`elle-fournit:review`) : lecture, statuts de l'annexe C.4 avec motif obligatoire, pieces dechiffrees a la
  demande, exports ; chaque lecture de dossier ou de piece, chaque changement de statut et chaque export sont journalises.
"""

import csv
import datetime
import io
import json
import uuid
from collections import Counter

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from accounts.models import User
from core import cellule_ecoute
from core.audit import write_audit_log
from core.crypto import decrypt_text, encrypt_text
from core.enums import DocumentConfidentiality, NotificationChannel, NotificationType
from core.errors import CodedError, ConflictError, NotFoundError, PayloadTooLargeError, ValidationError
from core.storage import detect_mime, retrieve_decrypted_document
from documents.services import upload_document
from elle_fournit import catalog as cat
from elle_fournit import validation
from elle_fournit.models import ApplicationStatus, ElleFournitApplication, ElleFournitCounter, ElleFournitPiece, ElleFournitStatusChange
from notifications.services import enqueue_notification

S = ApplicationStatus
SENSITIVE_PERMISSION = "elle-fournit:sensitive"
# La candidate peut encore modifier son dossier (jusqu'a la cloture) ; au-dela, l'equipe a commence a decider.
EDITABLE = (S.DRAFT, S.SUBMITTED, S.INCOMPLETE, S.ELIGIBLE)
# Statuts que l'equipe peut attribuer (le brouillon reste l'affaire de la candidate).
TEAM_STATUSES = tuple(s for s in S if s != S.DRAFT)
NON_SENSITIVE_PROFILES = tuple(k for k in cat.INCLUSION_PROFILES if k not in cat.SENSITIVE_KEYS)


def _now() -> datetime.datetime:
    return timezone.now()


def _today() -> datetime.date:
    return _now().astimezone(cat.KINSHASA).date()


def get_campaign(code: str) -> cat.Campaign:
    campaign = cat.CAMPAIGNS.get(str(code))
    if campaign is None:
        raise NotFoundError("Campagne de candidature introuvable.")
    return campaign


def window(campaign: cat.Campaign) -> dict:
    now = _now()
    forced = bool(getattr(settings, "ELLE_FOURNIT_FORCE_OPEN", False))
    if forced:
        phase = "OPEN"
    elif now < campaign.opens_at:
        phase = "BEFORE"
    elif now >= campaign.closes_before:
        phase = "CLOSED"
    else:
        phase = "OPEN"
    return {
        "phase": phase,
        "is_open": phase == "OPEN",
        "forced": forced,
        "opens_at": campaign.opens_at,
        "closes_at": campaign.closes_before - datetime.timedelta(minutes=1),
        "opens_label": campaign.opens_label,
        "closes_label": campaign.closes_label,
        "results_label": campaign.results_label,
    }


def _assert_open(campaign: cat.Campaign) -> None:
    phase = window(campaign)["phase"]
    if phase == "BEFORE":
        raise CodedError(409, "CANDIDATURES_PAS_ENCORE_OUVERTES", f"Les candidatures ouvrent le {campaign.opens_label}, heure de Kinshasa.")
    if phase == "CLOSED":
        raise CodedError(
            409,
            "CANDIDATURES_CLOSES",
            f"Les candidatures sont closes depuis le {campaign.closes_label}, heure de Kinshasa : le dossier ne peut plus être modifié.",
        )


# --- Donnees sensibles -------------------------------------------------------------------------------------------------


def read_sensitive(application: ElleFournitApplication) -> dict:
    if not application.sensitive_data:
        return {}
    return json.loads(decrypt_text(application.sensitive_data))


def _write_sensitive(application: ElleFournitApplication, values: dict) -> None:
    kept = {k: True for k, v in values.items() if v is True}
    application.sensitive_data = encrypt_text(json.dumps(kept, sort_keys=True)) if kept else ""


def _can_see_sensitive(auth) -> bool:
    return auth is not None and auth.has(SENSITIVE_PERMISSION)


# --- Presentation ------------------------------------------------------------------------------------------------------


def _slot_counts(application: ElleFournitApplication | None) -> dict[str, int]:
    if application is None:
        return {}
    counts: Counter = Counter()
    for piece in application.pieces.select_related("document"):
        if piece.document.scan_status not in ("INFECTED", "SCAN_ERROR"):
            counts[piece.slot] += 1
    return dict(counts)


def _issues(application: ElleFournitApplication, today: datetime.date | None = None) -> list[dict]:
    campaign = cat.CAMPAIGNS.get(application.campaign)
    return validation.issues(
        application, today or _today(), _slot_counts(application), age_reference=campaign.age_reference_date if campaign else None
    )


def _piece_dict(piece: ElleFournitPiece) -> dict:
    doc = piece.document
    slot = cat.SLOTS.get(piece.slot)
    return {
        "id": str(piece.id),
        "slot": piece.slot,
        "slot_label": slot.label if slot else piece.slot,
        "sensitive": bool(slot and slot.sensitive),
        "original_name": doc.original_name,
        "mime_type": doc.mime_type,
        "size_bytes": doc.size_bytes,
        "scan_status": doc.scan_status,
        "created_at": piece.created_at,
    }


def _application_dict(application: ElleFournitApplication, today: datetime.date, *, with_sensitive: bool) -> dict:
    pieces = list(application.pieces.select_related("document"))
    answers = dict(application.answers or {})
    if with_sensitive:
        answers.update(read_sensitive(application))
    return {
        "id": str(application.id),
        "campaign": application.campaign,
        "status": application.status,
        "status_label": S(application.status).label,
        "editable": application.status in EDITABLE,
        "reference": application.reference,
        "category": application.category,
        "edition": application.edition,
        "answers": answers,
        "pieces": [_piece_dict(p) for p in pieces],
        "issues": _issues(application, today),
        "submitted_at": application.submitted_at,
        "updated_at": application.updated_at,
    }


def _catalog(campaign: cat.Campaign) -> dict:
    return {
        "categories": [{"value": k, "label": v[0], "description": v[1]} for k, v in cat.CATEGORIES.items()],
        "editions": [{"value": k, "label": v} for k, v in cat.EDITIONS.items()],
        "sectors": [{"value": k, "label": v, "examples": cat.SECTEURS_EXEMPLES[k]} for k, v in cat.SECTEURS.items()],
        "slots": [
            {
                "code": s.code,
                "label": s.label,
                "sensitive": s.sensitive,
                "required_always": s.code in cat.SLOTS_ALWAYS,
                "required_category_a": s.code in cat.SLOTS_CATEGORY_A,
                "required_category_a_if_staff": s.code == cat.SLOT_CNSS_IF_STAFF,
                "engageable": s.code in cat.ENGAGEABLE_SLOTS,
                "engagement_text": cat.ENGAGEMENT_DECLARATION_TEXT if s.code == "DECLARATION_PROPRIETE" else cat.ENGAGEMENT_TEXT,
            }
            for s in cat.SLOTS.values()
        ],
        "max_files_per_slot": cat.MAX_FILES_PER_SLOT,
        "max_piece_bytes": _max_piece_bytes(),
        "allowed_mime_types": list(cat.ALLOWED_PIECE_MIME_TYPES),
        "age_reference_date": campaign.age_reference_date,
        "age_reference_label": campaign.age_reference_label,
        "declaration_propriete_href": cat.DECLARATION_PROPRIETE_HREF,
        "statuses": [{"value": s.value, "label": s.label} for s in S],
    }


def _max_piece_bytes() -> int:
    return int(getattr(settings, "ELLE_FOURNIT_MAX_PIECE_MO", 10)) * 1024 * 1024


def overview(user_id, code: str) -> dict:
    campaign = get_campaign(code)
    user = User.objects.get(id=user_id)
    application = ElleFournitApplication.objects.filter(user_id=user_id, campaign=campaign.code).first()
    return {
        "campaign": campaign.code,
        "title": campaign.title,
        "window": window(campaign),
        "account": {"full_name": user.full_name, "email": user.email, "phone": user.phone or ""},
        "catalog": _catalog(campaign),
        # La candidate voit ses propres reponses sensibles (dechiffrees pour elle seule).
        "application": _application_dict(application, _today(), with_sensitive=True) if application else None,
    }


# --- Candidate -----------------------------------------------------------------------------------------------------


def _for_update(user_id, campaign: cat.Campaign, *, create: bool) -> ElleFournitApplication:
    application = ElleFournitApplication.objects.select_for_update().filter(user_id=user_id, campaign=campaign.code).first()
    if application is None:
        if not create:
            raise NotFoundError("Aucune candidature en cours.")
        try:
            with transaction.atomic():
                application = ElleFournitApplication.objects.create(user_id=user_id, campaign=campaign.code)
        except IntegrityError:
            application = ElleFournitApplication.objects.select_for_update().get(user_id=user_id, campaign=campaign.code)
        else:
            write_audit_log(
                user_id=user_id, action="elle_fournit.draft_create", resource_type="ElleFournitApplication", resource_id=application.id
            )
    if application.status not in EDITABLE:
        raise CodedError(
            409,
            "CANDIDATURE_NON_MODIFIABLE",
            f"Votre dossier est au statut « {S(application.status).label} » : il ne peut plus être modifié.",
        )
    return application


def _merge(application: ElleFournitApplication, data: dict, cleaned: dict) -> list[str]:
    """Applique les reponses envoyees ; renvoie les champs modifies (noms seulement)."""
    changed: list[str] = []
    if "category" in data and (data["category"] or None) != application.category:
        application.category = data["category"] or None
        changed.append("category")
    if "edition" in data and (data["edition"] or None) != application.edition:
        application.edition = data["edition"] or None
        changed.append("edition")
    answers = dict(application.answers or {})
    for key in cat.LEGACY_KEYS:
        answers.pop(key, None)
    sensitive = read_sensitive(application)
    stamps = dict(answers.get("horodatage") or {})
    for key, value in cleaned.items():
        if key in cat.SENSITIVE_KEYS:
            if bool(sensitive.get(key)) != (value is True):
                changed.append(key)
            sensitive[key] = value is True
            continue
        if answers.get(key) != value and not (value is None and key not in answers):
            changed.append(key)
        if value is None:
            answers.pop(key, None)
        else:
            answers[key] = value
    # La question « peuple autochtone » n'existe qu'apres le consentement specifique : sans lui, aucune reponse gardee.
    if answers.get("consentement_autochtone") is not True and sensitive.get("autochtone"):
        sensitive["autochtone"] = False
        if "autochtone" not in changed:
            changed.append("autochtone")
    if answers.get("riveraine") is not True:
        answers.pop("riveraine_site", None)
    # Cases horodatees : moment ou chacune a ete cochee (heure du serveur) ; decochee, l'horodatage disparait.
    now = _now().isoformat()
    for key in cat.TIMESTAMPED_KEYS:
        if answers.get(key) is True:
            stamps.setdefault(key, now)
        else:
            stamps.pop(key, None)
    if stamps:
        answers["horodatage"] = stamps
    else:
        answers.pop("horodatage", None)
    application.answers = answers
    _write_sensitive(application, sensitive)
    return sorted(set(changed))


def save_draft(user_id, code: str, data: dict) -> dict:
    """Enregistre une etape (brouillon) ou modifie un dossier deja soumis (journalise, dossier toujours complet)."""
    campaign = get_campaign(code)
    _assert_open(campaign)
    cleaned = validation.clean_answers(data.get("answers"))
    try:
        with transaction.atomic():
            application = _for_update(user_id, campaign, create=True)
            changed = _merge(application, data, cleaned)
            if application.status != S.DRAFT and changed:
                _guard_submitted(application, "Modification refusée : ")
                _summarize(application)
                _assert_no_duplicate(application)
                application.save()
                write_audit_log(
                    user_id=user_id,
                    action="elle_fournit.update",
                    resource_type="ElleFournitApplication",
                    resource_id=application.id,
                    after={"reference": application.reference, "fields": changed},
                )
            else:
                application.save()
    except IntegrityError as exc:
        raise CodedError(409, "DOUBLON", DUPLICATE_MESSAGES["generic"]) from exc
    return overview(user_id, code)


def _guard_submitted(application: ElleFournitApplication, prefix: str) -> None:
    found = _issues(application)
    if found:
        raise CodedError(400, "CANDIDATURE_A_COMPLETER", prefix + found[0]["message"], details={"issues": found})


def _size_label(size: int) -> str:
    return f"{size / (1024 * 1024):.1f}".replace(".", ",") + " Mo"


def attach_piece(user_id, code: str, slot: str, upload) -> dict:
    campaign = get_campaign(code)
    _assert_open(campaign)
    if slot not in cat.SLOTS:
        raise ValidationError("Rubrique de pièce inconnue.")
    if upload is None:
        raise ValidationError("Aucun fichier fourni.")
    limit = _max_piece_bytes()
    if upload.size > limit:
        raise PayloadTooLargeError(
            f"Fichier trop volumineux : « {(upload.name or 'fichier')[:80]} » pèse {_size_label(upload.size)}, la limite est de "
            f"{limit // (1024 * 1024)} Mo par fichier. Réduisez-le (photo moins lourde, PDF compressé ou scanné en noir et blanc) "
            "puis déposez-le à nouveau."
        )
    data = upload.read()
    if detect_mime(data) not in cat.ALLOWED_PIECE_MIME_TYPES:
        raise ValidationError("Formats acceptés : PDF ou image (JPEG ou PNG).")
    with transaction.atomic():
        application = _for_update(user_id, campaign, create=True)
        if application.pieces.filter(slot=slot).count() >= cat.MAX_FILES_PER_SLOT:
            raise ConflictError(f"{cat.MAX_FILES_PER_SLOT} fichiers au plus pour ce document : retirez-en un avant d’en ajouter.")
        # Verification du type reel, neutralisation, chiffrement, antivirus (documents.services.upload_document).
        document = upload_document(data, (upload.name or "piece")[:200], str(user_id), DocumentConfidentiality.CONFIDENTIAL)
        piece = ElleFournitPiece.objects.create(application=application, document=document, slot=slot)
        application.save(update_fields=["updated_at"])
        write_audit_log(
            user_id=user_id,
            action="elle_fournit.piece_attach",
            resource_type="ElleFournitApplication",
            resource_id=application.id,
            after={"pieceId": str(piece.id), "slot": slot, "reference": application.reference},
        )
    return overview(user_id, code)


def detach_piece(user_id, code: str, piece_id) -> dict:
    campaign = get_campaign(code)
    _assert_open(campaign)
    with transaction.atomic():
        application = _for_update(user_id, campaign, create=False)
        piece = application.pieces.filter(id=_uuid(piece_id)).first() if _uuid(piece_id) else None
        if piece is None:
            raise NotFoundError("Pièce introuvable.")
        slot = piece.slot
        piece.delete()
        if application.status != S.DRAFT:
            # Un dossier soumis reste complet : deposer d'abord le document de remplacement, puis retirer l'ancien.
            _guard_submitted(application, "Retrait refusé (déposez d’abord le document de remplacement) : ")
        application.save(update_fields=["updated_at"])
        write_audit_log(
            user_id=user_id,
            action="elle_fournit.piece_detach",
            resource_type="ElleFournitApplication",
            resource_id=application.id,
            before={"pieceId": str(piece_id), "slot": slot, "reference": application.reference},
        )
    return overview(user_id, code)


def _next_reference(campaign: cat.Campaign) -> str:
    counter, _ = ElleFournitCounter.objects.select_for_update().get_or_create(campaign=campaign.code)
    counter.value += 1
    counter.save(update_fields=["value"])
    return cat.format_reference(campaign, counter.value)


def _summarize(application: ElleFournitApplication) -> None:
    """Colonnes de tri, de filtre et de controle des doublons, recalculees a chaque soumission ou modification."""
    a = application.answers or {}
    application.leader_name = " ".join(p for p in (a.get("prenom"), a.get("nom")) if p)[:200]
    application.company_name = (a.get("nom_entreprise") or "")[:200]
    application.province = (a.get("province_residence") or "")[:60]
    application.sector = (a.get("secteur") or "")[:40]
    application.rccm_key = validation.normalize_number(a.get("rccm"))
    application.idnat_key = validation.normalize_number(a.get("id_nat"))
    application.nif_key = validation.normalize_number(a.get("numero_impot"))
    application.phone_key = validation.normalize_phone(a.get("telephone"))[:20]
    application.email_key = validation.normalize_email(a.get("email"))[:255]
    application.inclusion = [k for k in NON_SENSITIVE_PROFILES if a.get(k) is True]


DUPLICATE_MESSAGES = {
    "phone_key": "Une candidature a déjà été soumise avec ce numéro de téléphone.",
    "email_key": "Une candidature a déjà été soumise avec cette adresse électronique.",
    "nif_key": "Une candidature a déjà été soumise pour une entreprise ayant ce numéro d’impôt.",
    "rccm_key": "Une candidature a déjà été soumise pour une entreprise ayant ce numéro RCCM.",
    "idnat_key": "Une candidature a déjà été soumise pour une entreprise ayant ce numéro d’identification nationale.",
    "generic": "Une candidature a déjà été soumise avec ce téléphone, ce courriel ou ces numéros d’entreprise.",
}
DUPLICATE_FIELDS = {"phone_key": "telephone", "email_key": "email", "nif_key": "numero_impot", "rccm_key": "rccm", "idnat_key": "id_nat"}


def _assert_no_duplicate(application: ElleFournitApplication) -> None:
    others = ElleFournitApplication.objects.filter(campaign=application.campaign).exclude(status=S.DRAFT).exclude(id=application.id)
    for key in DUPLICATE_FIELDS:
        value = getattr(application, key)
        if value and others.filter(**{key: value}).exists():
            raise CodedError(
                409,
                "DOUBLON",
                DUPLICATE_MESSAGES[key] + " Une même candidate ou une même entreprise ne présente qu’un seul dossier.",
                details={"field": DUPLICATE_FIELDS[key]},
            )


def submit(user_id, code: str) -> dict:
    campaign = get_campaign(code)
    _assert_open(campaign)
    try:
        with transaction.atomic():
            application = _for_update(user_id, campaign, create=False)
            if application.status != S.DRAFT:
                raise CodedError(409, "CANDIDATURE_DEJA_SOUMISE", "Votre dossier est déjà soumis : vous pouvez le modifier jusqu’à la clôture.")
            found = _issues(application)
            if found:
                raise CodedError(
                    400,
                    "CANDIDATURE_A_COMPLETER",
                    "Votre candidature ne peut pas encore être soumise : " + found[0]["message"],
                    details={"issues": found},
                )
            _summarize(application)
            _assert_no_duplicate(application)
            application.reference = _next_reference(campaign)
            application.status = S.SUBMITTED
            application.submitted_at = _now()
            application.status_changed_at = application.submitted_at
            application.save()
            ElleFournitStatusChange.objects.create(
                application=application, from_status=S.DRAFT, to_status=S.SUBMITTED, changed_by_id=user_id, reason="Soumission par la candidate."
            )
            write_audit_log(
                user_id=user_id,
                action="elle_fournit.submit",
                resource_type="ElleFournitApplication",
                resource_id=application.id,
                after={"reference": application.reference, "category": application.category, "edition": application.edition},
            )
            _acknowledge(application, campaign)
    except IntegrityError as exc:
        raise CodedError(409, "DOUBLON", DUPLICATE_MESSAGES["generic"]) from exc
    return overview(user_id, code)


def acknowledgement_text(application: ElleFournitApplication, campaign: cat.Campaign) -> str:
    return (
        f"Elle Fournit 2027 : candidature reçue, dossier {application.reference}. Modifiable jusqu’au 5 février 2027 à 23 h 59. "
        f"Gratuit. Écoute : {cellule_ecoute.PHONE} (WhatsApp, 24 h sur 24)."
    )


def candidate_email_body(body: str) -> str:
    """Pied de chaque courriel envoye aux candidates : la cellule d'ecoute (note, chapitre 10)."""
    return (
        f"{body}\n\n--\nBesoin de parler ? Cellule d’écoute du Programme Génération Contenu Local : {cellule_ecoute.PHONE} "
        f"({cellule_ecoute.PHONE_INTL}), sur WhatsApp, 24 h sur 24, gratuit et confidentiel."
    )


def _acknowledge(application: ElleFournitApplication, campaign: cat.Campaign) -> None:
    """Accuses de reception, publies apres validation de la transaction (taches Celery)."""
    from elle_fournit import tasks

    edition = cat.EDITIONS.get(application.edition or "", "")
    category = cat.CATEGORIES.get(application.category or "", ("", ""))
    body = (
        f"Bonjour {application.leader_name},\n\n"
        f"Nous avons bien reçu votre candidature au {campaign.title}.\n\n"
        f"Numéro de dossier : {application.reference}\n"
        f"{category[0]} : {category[1]}\n"
        f"Bootcamp choisi : {edition}\n"
        f"Entreprise ou projet : {application.company_name}\n\n"
        f"Vous pouvez modifier votre dossier sur la plateforme jusqu’au {campaign.closes_label}, heure de Kinshasa. "
        f"Les résultats seront annoncés {campaign.results_label}.\n\n"
        "La candidature est gratuite : ne versez d’argent à personne et signalez toute demande.\n\n"
        "Assistance : +243 829 990 005 (téléphone et WhatsApp). Ce message est envoyé automatiquement : n’y répondez pas."
    )
    enqueue_notification(
        user_id=application.user_id,
        type=NotificationType.APPLICATION_SUBMITTED,
        channel=NotificationChannel.EMAIL,
        title=f"{campaign.title} : accusé de réception {application.reference}",
        body=candidate_email_body(body),
        metadata={"module": "elle_fournit", "reference": application.reference},
    )
    phone = (application.answers or {}).get("telephone") or application.user.phone or ""
    if phone:
        text = acknowledgement_text(application, campaign)
        transaction.on_commit(lambda: tasks.send_ack_sms.delay(phone, text))


# --- Back-office ----------------------------------------------------------------------------------------------------


def _uuid(value):
    try:
        return uuid.UUID(str(value))
    except ValueError:
        return None


def _profile_filter(auth, params, *, export: bool) -> str:
    profile = (params.get("profil") or "").strip().lower()
    if not profile:
        return ""
    if profile not in cat.INCLUSION_PROFILES:
        raise ValidationError("Profil d’inclusion inconnu.")
    if profile in cat.SENSITIVE_KEYS:
        if export:
            raise ValidationError("Les données sensibles (handicap, peuple autochtone) ne sont exportées que sous forme agrégée.")
        if not _can_see_sensitive(auth):
            raise CodedError(403, "FORBIDDEN", "Filtre réservé aux rôles autorisés à consulter les données sensibles.")
    return profile


def _filtered(auth, code: str, params, *, export: bool = False) -> list[ElleFournitApplication]:
    campaign = get_campaign(code)
    qs = ElleFournitApplication.objects.filter(campaign=campaign.code).exclude(status=S.DRAFT).select_related("user")
    status = (params.get("statut") or "").upper()
    if status:
        if status not in TEAM_STATUSES:
            raise ValidationError("Statut inconnu.")
        qs = qs.filter(status=status)
    category = (params.get("categorie") or "").upper()
    if category:
        if category not in cat.CATEGORIES:
            raise ValidationError("Catégorie inconnue (A ou B).")
        qs = qs.filter(category=category)
    edition = (params.get("edition") or "").upper()
    if edition:
        if edition not in cat.EDITIONS:
            raise ValidationError("Bootcamp inconnu (KOLWEZI, KINSHASA ou LES_DEUX).")
        # Une candidate qui a choisi « les deux » concourt pour chacun des deux sites.
        qs = qs.filter(edition__in=[edition, "LES_DEUX"]) if edition != "LES_DEUX" else qs.filter(edition="LES_DEUX")
    province = (params.get("province") or "").strip()
    if province:
        if province not in cat.PROVINCES_RDC:
            raise ValidationError("Province inconnue.")
        qs = qs.filter(province=province)
    sector = (params.get("secteur") or "").upper()
    if sector:
        if sector not in cat.SECTEURS:
            raise ValidationError("Secteur inconnu.")
        qs = qs.filter(sector=sector)
    search = (params.get("q") or "").strip()
    if search:
        qs = qs.filter(Q(reference__icontains=search) | Q(leader_name__icontains=search) | Q(company_name__icontains=search))
    rows = list(qs.order_by("submitted_at"))
    profile = _profile_filter(auth, params, export=export)
    if profile in cat.SENSITIVE_KEYS:
        rows = [r for r in rows if read_sensitive(r).get(profile)]
    elif profile:
        rows = [r for r in rows if profile in (r.inclusion or [])]
    return rows


def _name_key(name: str) -> str:
    return validation.normalize_number(name)


def _counts(campaign: cat.Campaign, auth) -> dict:
    taken = list(ElleFournitApplication.objects.filter(campaign=campaign.code).exclude(status=S.DRAFT))
    by_category = Counter(a.category for a in taken)
    by_edition = Counter(a.edition for a in taken)
    by_status = Counter(a.status for a in taken)
    # Compteur simple par categorie et par site (« les deux » compte pour chaque site) ; quotas : phase 2.
    sites = []
    for code in ("A", "B"):
        rows = [a for a in taken if a.category == code]
        sites.append(
            {
                "category": code,
                "kolwezi": sum(1 for a in rows if a.edition in ("KOLWEZI", "LES_DEUX")),
                "kinshasa": sum(1 for a in rows if a.edition in ("KINSHASA", "LES_DEUX")),
                "les_deux": sum(1 for a in rows if a.edition == "LES_DEUX"),
                "total": len(rows),
            }
        )
    inclusion = {k: sum(1 for a in taken if k in (a.inclusion or [])) for k in NON_SENSITIVE_PROFILES}
    if _can_see_sensitive(auth):
        decoded = [read_sensitive(a) for a in taken]
        for k in cat.SENSITIVE_KEYS:
            inclusion[k] = sum(1 for d in decoded if d.get(k))
    return {
        "submitted": len(taken),
        "drafts": ElleFournitApplication.objects.filter(campaign=campaign.code, status=S.DRAFT).count(),
        "category_a": by_category.get("A", 0),
        "category_b": by_category.get("B", 0),
        "kolwezi": by_edition.get("KOLWEZI", 0),
        "kinshasa": by_edition.get("KINSHASA", 0),
        "les_deux": by_edition.get("LES_DEUX", 0),
        "by_status": {s.value: by_status.get(s.value, 0) for s in TEAM_STATUSES},
        "by_category_site": sites,
        "inclusion": inclusion,
    }


def committee_list(auth, code: str, params) -> dict:
    campaign = get_campaign(code)
    rows = _filtered(auth, code, params)
    names = Counter(
        _name_key(n)
        for n in ElleFournitApplication.objects.filter(campaign=campaign.code).exclude(status=S.DRAFT).values_list("company_name", flat=True)
    )
    piece_counts = Counter(ElleFournitPiece.objects.filter(application__in=rows).values_list("application_id", flat=True))
    return {
        "campaign": campaign.code,
        "title": campaign.title,
        "window": window(campaign),
        "can_see_sensitive": _can_see_sensitive(auth),
        "counts": _counts(campaign, auth),
        "statuses": [{"value": s.value, "label": s.label} for s in TEAM_STATUSES],
        "items": [
            {
                "id": str(r.id),
                "reference": r.reference,
                "status": r.status,
                "status_label": S(r.status).label,
                "category": r.category,
                "edition": r.edition,
                "leader_name": r.leader_name,
                "company_name": r.company_name,
                "province": r.province,
                "sector": r.sector,
                "sector_label": cat.SECTEURS.get(r.sector, r.sector),
                "inclusion": list(r.inclusion or []),
                "engagements": sorted((r.answers or {}).get("engagements_clinique") or {}),
                "submitted_at": r.submitted_at,
                "pieces_count": piece_counts.get(r.id, 0),
                # Meme nom d'entreprise (normalise) qu'un autre dossier soumis : a verifier par l'equipe.
                "possible_duplicate": bool(_name_key(r.company_name)) and names[_name_key(r.company_name)] > 1,
            }
            for r in rows
        ],
    }


def _submitted(code: str, application_id, *, lock: bool = False) -> ElleFournitApplication:
    campaign = get_campaign(code)
    pk = _uuid(application_id)
    qs = ElleFournitApplication.objects.select_related("user").filter(id=pk, campaign=campaign.code).exclude(status=S.DRAFT) if pk else None
    application = (qs.select_for_update(of=("self",)) if lock else qs).first() if qs is not None else None
    if application is None:
        raise NotFoundError("Candidature introuvable.")
    return application


def _history(application: ElleFournitApplication) -> list[dict]:
    return [
        {
            "from_status": c.from_status,
            "to_status": c.to_status,
            "to_status_label": S(c.to_status).label,
            "reason": c.reason,
            "changed_by": c.changed_by.full_name if c.changed_by else "",
            "created_at": c.created_at,
        }
        for c in application.status_changes.select_related("changed_by")
    ]


def committee_detail(auth, code: str, application_id) -> dict:
    application = _submitted(code, application_id)
    sensitive = _can_see_sensitive(auth)
    write_audit_log(
        user_id=auth.user_id,
        action="elle_fournit.committee_read",
        resource_type="ElleFournitApplication",
        resource_id=application.id,
        after={"sensitive": sensitive},
    )
    return {
        **_application_dict(application, _today(), with_sensitive=sensitive),
        "can_see_sensitive": sensitive,
        "status_reason": application.status_reason,
        "history": _history(application),
        "account_email": application.user.email,
        "account_name": application.user.full_name,
        "leader_name": application.leader_name,
        "company_name": application.company_name,
    }


def change_status(auth, code: str, application_id, data: dict) -> dict:
    """Changement manuel de statut par l'equipe (annexe C.4), avec motif ; les notifications par statut sont en phase 2."""
    status = str(data.get("status") or "").upper()
    reason = str(data.get("reason") or "").strip()
    if status not in TEAM_STATUSES:
        raise ValidationError("Statut inconnu.")
    if len(reason) < 3:
        raise ValidationError("Indiquez le motif du changement de statut.")
    with transaction.atomic():
        application = _submitted(code, application_id, lock=True)
        previous = application.status
        if previous == status:
            raise ConflictError(f"Le dossier est déjà au statut « {S(status).label} ».")
        application.status = status
        application.status_reason = reason[:2000]
        application.status_changed_at = _now()
        application.save(update_fields=["status", "status_reason", "status_changed_at", "updated_at"])
        ElleFournitStatusChange.objects.create(
            application=application, from_status=previous, to_status=status, reason=reason[:2000], changed_by_id=auth.user_id
        )
        write_audit_log(
            user_id=auth.user_id,
            action="elle_fournit.status_change",
            resource_type="ElleFournitApplication",
            resource_id=application.id,
            before={"status": previous},
            after={"status": status, "reason": reason[:2000], "reference": application.reference},
        )
    return committee_detail(auth, code, application_id)


def committee_piece(auth, code: str, application_id, piece_id) -> tuple[bytes, str, str]:
    application = _submitted(code, application_id)
    pk = _uuid(piece_id)
    piece = application.pieces.select_related("document").filter(id=pk).first() if pk else None
    if piece is None or not piece.document.is_usable:
        raise NotFoundError("Pièce introuvable ou en cours d’analyse antivirale.")
    data = retrieve_decrypted_document(piece.document.storage_key)
    write_audit_log(
        user_id=auth.user_id,
        action="elle_fournit.piece_read",
        resource_type="ElleFournitApplication",
        resource_id=application.id,
        after={"pieceId": str(piece.id), "slot": piece.slot},
    )
    return data, piece.document.mime_type, piece.document.original_name


# --- Exports (tableur, CSV « ; » UTF-8) --------------------------------------------------------------------------------


def _csv_cell(value) -> str:
    """Neutralise l'injection de formules (=, +, -, @) a l'ouverture dans un tableur."""
    text = "" if value is None else str(value)
    return f"'{text}" if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


def _csv(rows: list[list]) -> bytes:
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";", lineterminator="\r\n")
    for row in rows:
        writer.writerow([_csv_cell(v) for v in row])
    return ("﻿" + buffer.getvalue()).encode("utf-8")


def _label(mapping: dict, value) -> str:
    if value in (None, ""):
        return ""
    entry = mapping.get(value, value)
    return " : ".join(p for p in entry if p) if isinstance(entry, tuple) else str(entry)


def _bool(value) -> str:
    return "Oui" if value is True else ("Non" if value is False else "")


SIMPLE_COLUMNS = (
    "nom",
    "prenom",
    "date_naissance",
    "fonction",
    "telephone",
    "whatsapp",
    "email",
    "province_residence",
    "ville_residence",
    "nom_entreprise",
    "forme_juridique_precision",
    "date_creation",
    "produits_services",
    "employes_total",
    "employes_femmes",
    "adresse",
    "part_capital_femmes",
    "part_votes_femmes",
    "associes",
    "decisions_quotidiennes",
    "signataire_contrats",
    "dependance_explication",
    "rccm",
    "id_nat",
    "numero_impot",
    "quitus_numero",
    "quitus_date",
    "arsp_numero",
    "arsp_date",
    "cnss_numero",
    "riveraine_site",
    "amenagement",
    "connu_par",
    "capacite",
    "equipements",
    "fabrique_rdc",
    "prix",
    "normes_obtenues_details",
    "normes_exigees_clients",
    "normes_formation",
    "types_acheteurs_autres",
    "deja_fourni",
    "motivation",
    "obstacle",
    "vision",
    "fait_a",
    "signature",
)
CHOICE_COLUMNS = {
    "sexe": cat.SEXES,
    "nationalite": cat.NATIONALITES,
    "forme_juridique": cat.FORMES_JURIDIQUES,
    "secteur": cat.SECTEURS,
    "chiffre_affaires": cat.CHIFFRES_AFFAIRES,
    "dependance": cat.OUI_NON,
    "participation_complete": cat.OUI_NON,
    "prise_en_charge": cat.OUI_NON_SANS_OBJET,
    "pavillons": cat.OUI_NON,
}
BOOL_COLUMNS = ("decl_controle", "riveraine", "cooperative_miniere", "zone_rurale")
FILTER_KEYS = ("statut", "categorie", "edition", "province", "secteur", "profil", "q")


def _filters(params) -> dict:
    return {k: params.get(k) for k in FILTER_KEYS if params.get(k)}


def committee_csv(auth, code: str, params) -> bytes:
    """Export par dossier, avec les filtres de la liste ; jamais de donnees sensibles (handicap, peuple autochtone)."""
    rows_data = _filtered(auth, code, params, export=True)
    header = ["N° de dossier", "Statut", "Motif du statut", "Date de soumission", "Catégorie", "Bootcamp choisi", "Compte (courriel)"]
    header += [cat.FIELD_LABELS[k] for k in CHOICE_COLUMNS]
    header += [cat.FIELD_LABELS[k] for k in BOOL_COLUMNS]
    header += [cat.FIELD_LABELS[k] for k in SIMPLE_COLUMNS]
    header += ["Dirigeantes (nom et fonction)", cat.FIELD_LABELS["provinces_livraison"], cat.FIELD_LABELS["types_acheteurs"]]
    header += [" ".join(p for p in cat.NORMES[k] if p) for k in cat.NORMES]
    header += [f"Référence {i} ({part})" for i in (1, 2, 3) for part in ("client", "produit ou service", "année", "contact")]
    header += ["Engagements (cases cochées)", "Engagement clinique de conformité"]
    header += [f"Pièces : {s.label}" for s in cat.SLOTS.values()]
    rows = [header]
    pieces = Counter(ElleFournitPiece.objects.filter(application__in=rows_data).values_list("application_id", "slot"))
    for r in rows_data:
        a = r.answers or {}
        refs = (a.get("references") or []) + [{}] * 3
        engagements = a.get("engagements_clinique") or {}
        row = [
            r.reference,
            S(r.status).label,
            r.status_reason,
            r.submitted_at.astimezone(cat.KINSHASA).strftime("%Y-%m-%d %H:%M") if r.submitted_at else "",
            r.category,
            _label(cat.EDITIONS, r.edition),
            r.user.email,
        ]
        row += [_label(choices, a.get(k)) for k, choices in CHOICE_COLUMNS.items()]
        row += [_bool(a.get(k)) for k in BOOL_COLUMNS]
        row += [a.get(k, "") for k in SIMPLE_COLUMNS]
        row += [
            " ; ".join(" : ".join(p for p in (d.get("nom"), d.get("fonction")) if p) for d in a.get("dirigeantes") or []),
            ", ".join(a.get("provinces_livraison") or []),
            ", ".join(_label(cat.TYPES_ACHETEURS, t) for t in a.get("types_acheteurs") or []),
        ]
        row += [_label(cat.NORME_STATUTS, (a.get("normes") or {}).get(k)) for k in cat.NORMES]
        for ref in refs[:3]:
            row += [ref.get("client", ""), ref.get("produit", ""), ref.get("annee", ""), ref.get("contact", "")]
        row += [_bool(all(a.get(k) is True for k in cat.DECLARATIONS))]
        row += [", ".join(cat.SLOTS[c].label for c in cat.ENGAGEABLE_SLOTS if engagements.get(c))]
        row += [pieces.get((r.id, s.code), 0) for s in cat.SLOTS.values()]
        rows.append(row)
    write_audit_log(
        user_id=auth.user_id,
        action="elle_fournit.committee_export",
        resource_type="ElleFournitApplication",
        after={"campaign": code, "count": len(rows_data), "filters": _filters(params)},
    )
    return _csv(rows)


def committee_summary_csv(auth, code: str, params) -> bytes:
    """Synthese agregee (aucune donnee nominative) : effectifs par categorie et site, statut, province, secteur, profil.

    Handicap et peuple autochtone n'y figurent que pour les roles `elle-fournit:sensitive` (export agrege seulement)."""
    campaign = get_campaign(code)
    counts = _counts(campaign, auth)
    taken = list(ElleFournitApplication.objects.filter(campaign=campaign.code).exclude(status=S.DRAFT))
    rows: list[list] = [["Rubrique", "Valeur", "Nombre de dossiers soumis"]]
    rows.append(["Total", "Dossiers soumis (brouillons exclus)", counts["submitted"]])
    for line in counts["by_category_site"]:
        rows.append(["Catégorie et site", f"Catégorie {line['category']} : Kolwezi (y compris « les deux »)", line["kolwezi"]])
        rows.append(["Catégorie et site", f"Catégorie {line['category']} : Kinshasa (y compris « les deux »)", line["kinshasa"]])
        rows.append(["Catégorie et site", f"Catégorie {line['category']} : les deux sites", line["les_deux"]])
    for status, value in counts["by_status"].items():
        rows.append(["Statut", S(status).label, value])
    for province, value in sorted(Counter(a.province for a in taken).items()):
        rows.append(["Province", province or "Non renseignée", value])
    for sector, value in sorted(Counter(a.sector for a in taken).items()):
        rows.append(["Secteur", cat.SECTEURS.get(sector, sector or "Non renseigné"), value])
    for key, value in counts["inclusion"].items():
        rows.append(["Profil d’inclusion", cat.INCLUSION_PROFILES[key], value])
    write_audit_log(
        user_id=auth.user_id,
        action="elle_fournit.committee_summary_export",
        resource_type="ElleFournitApplication",
        after={"campaign": code, "count": counts["submitted"], "sensitive": _can_see_sensitive(auth)},
    )
    return _csv(rows)
