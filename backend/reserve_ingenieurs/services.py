"""
Reserve des ingenieurs : brouillon en huit etapes, pieces, soumission (« Inscrit »), accuse de reception, correction avant
verification, droits sur les donnees ; ecran minimal de l'administration (liste paginee, dossier, pieces, PME exclues).

- Une seule fiche par compte. Le brouillon peut etre incomplet ; la soumission exige un dossier complet
  (`validation.issues`) et une PME non exclue. Un dossier « Inscrit » reste corrigeable par l'ingenieur jusqu'a la
  verification : chaque correction est journalisee et doit laisser le dossier complet (sinon 400, rien n'est change).
- Fiche PME unique par RCCM normalise : creee ou rattachee a la soumission ; compteur = recommandations soumises qui la
  designent. Une PME exclue bloque la soumission et toute correction qui la designe (409 PME_EXCLUE).
- Statuts : chaque changement passe par `_change_status` (journal qui, quand, pourquoi ; journal d'audit ; notification
  par courriel et dans la plateforme). Seule la soumission est ouverte dans ce lot.
- Pieces : PDF seulement, 10 Mo au plus (RESERVE_INGENIEURS_MAX_PIECE_MO) ; type reel verifie, neutralisation, chiffrement
  et antivirus par `documents.services.upload_document` ; chaque lecture est journalisee.
"""

import datetime
import uuid
from collections import Counter

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone

from accounts.models import User
from core import cellule_ecoute
from core.audit import write_audit_log
from core.enums import DocumentConfidentiality, NotificationChannel, NotificationType
from core.errors import CodedError, ConflictError, NotFoundError, PayloadTooLargeError, ValidationError
from core.storage import detect_mime, retrieve_decrypted_document
from documents.services import upload_document
from reserve_ingenieurs import catalog as cat
from reserve_ingenieurs import validation
from reserve_ingenieurs.models import (
    DataRequestStatus,
    EngineerCounter,
    EngineerDataRequest,
    EngineerDossier,
    EngineerPiece,
    EngineerStatus,
    EngineerStatusChange,
    PmeRecommendation,
    ReservePme,
)

S = EngineerStatus
# L'ingenieur corrige lui-meme son dossier jusqu'a la verification (note, chapitre 7 : « corriger »).
EDITABLE = (S.DRAFT, S.INSCRIT)
TEAM_STATUSES = tuple(s for s in S if s != S.DRAFT)
PAGE_SIZE = 50
MAX_PAGE_SIZE = 100
DATA_PROTECTION_EMAIL = "protection.donnees@generationcontenulocal.cd"
# Alerte « nombre inhabituel de recommandations » (seuil provisoire, a confirmer par le client ; circuit du 15 janvier).
PME_ALERT_THRESHOLD_DEFAULT = 10

# Etapes restantes affichees dans le tableau de bord (chapitre 4 ; seule l'inscription est ouverte au 30 novembre).
NEXT_STEPS = {
    S.DRAFT: "Complétez les huit étapes de votre fiche, puis soumettez votre dossier.",
    S.INSCRIT: (
        "Votre dossier est enregistré. Le Programme vérifiera vos diplômes auprès des établissements, votre expérience et la "
        "recommandation de votre PME. Vous pouvez corriger votre dossier tant que la vérification n'a pas commencé."
    ),
    S.VERIFIE: "Votre dossier est vérifié. Prochaine étape : l'entretien technique devant le jury sectoriel.",
    S.QUALIFIE: "Vous êtes qualifié. Tenez votre passeport et votre disponibilité à jour pour devenir mobilisable.",
    S.MOBILISABLE: "Vous êtes mobilisable : vous serez informé dès qu'une formation correspond à votre profil.",
    S.EN_MISSION: "Vous êtes en mission : pensez à votre rapport de formation dans le mois qui suit votre retour.",
    S.REFERENT: "Vous êtes Référent de la Réserve.",
    S.SUSPENDU: "Votre dossier est suspendu. Le motif vous a été communiqué ; contactez le Programme pour toute question.",
    S.EXCLU: "Votre dossier est exclu de la Réserve. Le motif vous a été communiqué.",
}
PATH = (S.INSCRIT, S.VERIFIE, S.QUALIFIE, S.MOBILISABLE, S.EN_MISSION, S.REFERENT)


def _now() -> datetime.datetime:
    return timezone.now()


def _today() -> datetime.date:
    return _now().astimezone(cat.KINSHASA).date()


def _max_piece_bytes() -> int:
    return int(getattr(settings, "RESERVE_INGENIEURS_MAX_PIECE_MO", 10)) * 1024 * 1024


def _pme_alert_threshold() -> int:
    return int(getattr(settings, "RESERVE_INGENIEURS_PME_ALERT_THRESHOLD", PME_ALERT_THRESHOLD_DEFAULT))


def is_open() -> bool:
    return bool(getattr(settings, "RESERVE_INGENIEURS_FORCE_OPEN", False)) or _now() >= cat.OPENS_AT


def _uuid(value):
    try:
        return uuid.UUID(str(value))
    except ValueError:
        return None


# --- Fiche PME et liste des PME exclues -----------------------------------------------------------------------------------


def find_pme(rccm) -> ReservePme | None:
    key = cat.normalize_number(cat.normalize_rccm(rccm))
    return ReservePme.objects.filter(rccm_key=key).first() if key else None


def is_pme_excluded(rccm) -> bool:
    """Exclusion valable pour tous les parcours du Programme (note, chapitre 3.1) : a appeler depuis les autres modules."""
    pme = find_pme(rccm)
    return bool(pme and pme.excluded)


def _assert_pme_not_excluded(answers: dict) -> None:
    if answers.get("pme_rccm") and is_pme_excluded(answers["pme_rccm"]):
        raise CodedError(
            409,
            "PME_EXCLUE",
            "Cette PME ne peut plus recommander de candidats au Programme : sa recommandation ne peut pas être acceptée. "
            "Demandez la recommandation d'une autre PME congolaise.",
            details={"field": "pme_rccm"},
        )


def _attach_recommendation(dossier: EngineerDossier) -> None:
    """Cree ou met a jour la recommandation du dossier soumis et la rattache a la fiche PME unique (meme RCCM)."""
    a = dossier.answers or {}
    rccm = cat.normalize_rccm(a["pme_rccm"])
    key = cat.normalize_number(rccm)
    pme = ReservePme.objects.select_for_update().filter(rccm_key=key).first()
    if pme is None:
        try:
            with transaction.atomic():
                pme = ReservePme.objects.create(
                    rccm_key=key, rccm=rccm, name=a["pme_raison_sociale"], id_nat=a["pme_id_nat"], tax_number=a["pme_numero_impot"]
                )
        except IntegrityError:
            pme = ReservePme.objects.select_for_update().get(rccm_key=key)
    if pme.excluded:
        _assert_pme_not_excluded(a)
    previous = PmeRecommendation.objects.select_for_update().filter(dossier=dossier).first()
    old_pme_id = previous.pme_id if previous else None
    signatory = a["pme_dirigeant_nom"]
    fields = {
        "pme": pme,
        "company_name": a["pme_raison_sociale"],
        "rccm": rccm,
        "id_nat": a["pme_id_nat"],
        "tax_number": a["pme_numero_impot"],
        "signatory_name": signatory,
        "signatory_function": a["pme_dirigeant_fonction"],
        "phone": a["pme_telephone"],
        "email": a["pme_email"],
        "relationship": a["pme_lien"],
        "host_willing": bool(a.get("pme_disposee_accueil")),
    }
    if previous:
        for k, v in fields.items():
            setattr(previous, k, v)
        recommendation = previous
    else:
        recommendation = PmeRecommendation(dossier=dossier, **fields)
    if signatory and signatory not in (pme.signatories or []):
        pme.signatories = [*(pme.signatories or []), signatory][-20:]
    recommendation.save()
    _recount(pme)
    if old_pme_id and old_pme_id != pme.id:
        _recount(ReservePme.objects.select_for_update().get(id=old_pme_id))
    recommendation.alerts = _alerts(dossier, pme)
    recommendation.save(update_fields=["alerts", "updated_at"])


def _recount(pme: ReservePme) -> None:
    pme.recommendations_count = pme.recommendations.count()
    pme.save(update_fields=["recommendations_count", "signatories", "updated_at"])


def _alerts(dossier: EngineerDossier, pme: ReservePme) -> list[str]:
    """Alertes pour l'agent (chapitre 3.1) ; calculees ici, traitees dans le circuit de verification (15 janvier 2027)."""
    found = []
    candidate = {t for t in (validation.full_name(dossier.answers or {}).upper().split()) if len(t) > 1}
    for signatory in pme.signatories or []:
        tokens = {t for t in signatory.upper().split() if len(t) > 1}
        if candidate and tokens and len(candidate & tokens) >= 2:
            found.append("NOM_CANDIDAT_PROCHE_DU_DIRIGEANT")
            break
    if pme.recommendations_count > _pme_alert_threshold():
        found.append("NOMBRE_INHABITUEL_DE_RECOMMANDATIONS")
    return found


# --- Presentation ---------------------------------------------------------------------------------------------------------


def _slot_counts(dossier: EngineerDossier | None) -> dict[str, int]:
    if dossier is None:
        return {}
    counts: Counter = Counter()
    for piece in dossier.pieces.select_related("document"):
        if piece.document.scan_status not in ("INFECTED", "SCAN_ERROR"):
            counts[piece.slot] += 1
    return dict(counts)


def _issues(dossier: EngineerDossier) -> list[dict]:
    found = validation.issues(dossier.answers or {}, _slot_counts(dossier), _today())
    a = dossier.answers or {}
    if a.get("pme_rccm") and is_pme_excluded(a["pme_rccm"]):
        found.append({"step": 6, "field": "pme_rccm", "message": "Cette PME ne peut plus recommander de candidats : choisissez une autre PME."})
    return found


def _piece_dict(piece: EngineerPiece) -> dict:
    doc = piece.document
    slot = cat.SLOTS.get(piece.slot)
    return {
        "id": str(piece.id),
        "slot": piece.slot,
        "slot_label": slot.label if slot else piece.slot,
        "original_name": doc.original_name,
        "mime_type": doc.mime_type,
        "size_bytes": doc.size_bytes,
        "scan_status": doc.scan_status,
        "created_at": piece.created_at,
    }


def _history(dossier: EngineerDossier, *, with_author: bool) -> list[dict]:
    rows = []
    for c in dossier.status_changes.select_related("changed_by"):
        row = {
            "from_status": c.from_status,
            "to_status": c.to_status,
            "to_status_label": S(c.to_status).label,
            "reason": c.reason,
            "created_at": c.created_at,
        }
        if with_author:
            row["changed_by"] = c.changed_by.full_name if c.changed_by else ""
        rows.append(row)
    return rows


def _recommendation_state(dossier: EngineerDossier) -> dict:
    """Etat de la recommandation de la PME vu par l'ingenieur (tableau de bord, chapitre 6)."""
    rec = getattr(dossier, "recommendation", None) if dossier.status != S.DRAFT else None
    a = dossier.answers or {}
    if rec is None:
        return {
            "state": "A_COMPLETER" if not a.get("pme_raison_sociale") else "BROUILLON",
            "label": "Recommandation à compléter" if not a.get("pme_raison_sociale") else "Recommandation enregistrée (non soumise)",
            "company_name": a.get("pme_raison_sociale") or "",
            "letter_uploaded": bool(_slot_counts(dossier).get("LETTRE_PME")),
        }
    return {
        "state": rec.confirmation,
        "label": rec.get_confirmation_display(),
        "company_name": rec.company_name,
        "letter_uploaded": bool(_slot_counts(dossier).get("LETTRE_PME")),
    }


def _steps_state(dossier: EngineerDossier, found: list[dict]) -> list[dict]:
    open_steps = {i["step"] for i in found}
    return [{"step": n, "label": label, "complete": n not in open_steps} for n, label in cat.STEPS.items()]


def _path_state(status: str) -> list[dict]:
    reached = PATH.index(status) if status in PATH else -1
    return [{"status": s.value, "label": s.label, "reached": i <= reached, "current": i == reached} for i, s in enumerate(PATH)]


def _dossier_dict(dossier: EngineerDossier) -> dict:
    found = _issues(dossier)
    pieces = list(dossier.pieces.select_related("document"))
    return {
        "id": str(dossier.id),
        "status": dossier.status,
        "status_label": S(dossier.status).label,
        "editable": dossier.status in EDITABLE,
        "reference": dossier.reference,
        "canal": dossier.canal,
        "answers": dossier.answers or {},
        "pieces": [_piece_dict(p) for p in pieces],
        "issues": found,
        "steps": _steps_state(dossier, found),
        "path": _path_state(dossier.status),
        "next_step": NEXT_STEPS[S(dossier.status)],
        "recommendation": _recommendation_state(dossier),
        "history": _history(dossier, with_author=False),
        "submitted_at": dossier.submitted_at,
        "updated_at": dossier.updated_at,
    }


def catalog() -> dict:
    def options(mapping: dict) -> list[dict]:
        return [{"value": k, "label": v} for k, v in mapping.items()]

    return {
        "secteurs": options(cat.SECTEURS),
        "max_secteurs": cat.MAX_SECTEURS,
        "fonctions": options(cat.FONCTIONS),
        "niveaux": options(cat.NIVEAUX),
        "autres_langues": options(cat.AUTRES_LANGUES),
        "sexes": options(cat.SEXES),
        "nationalites": options(cat.NATIONALITES),
        "provinces": list(cat.PROVINCES_RDC),
        "diplomes": options(cat.DIPLOMES),
        "disponibilites": options(cat.DISPONIBILITES),
        "situations": options(cat.SITUATIONS),
        "liens_pme": options(cat.LIENS_PME),
        "slots": [{"code": s.code, "label": s.label, "required": s.required, "help": s.help} for s in cat.SLOTS.values()],
        "max_files_per_slot": cat.MAX_FILES_PER_SLOT,
        "max_piece_bytes": _max_piece_bytes(),
        "allowed_mime_types": list(cat.ALLOWED_PIECE_MIME_TYPES),
        "engagements": options(cat.ENGAGEMENTS),
        "declarations": options(cat.DECLARATIONS),
        "texts_version": cat.TEXTS_VERSION,
        "rccm_example": cat.RCCM_EXAMPLE,
        "steps": [{"step": n, "label": label} for n, label in cat.STEPS.items()],
        "statuses": options({s.value: s.label for s in S}),
    }


def overview(user_id) -> dict:
    user = User.objects.get(id=user_id)
    dossier = EngineerDossier.objects.filter(user_id=user_id).first()
    pending_deletion = EngineerDataRequest.objects.filter(user_id=user_id, status=DataRequestStatus.TRANSMISE).first()
    return {
        "account": {"full_name": user.full_name, "email": user.email, "phone": user.phone or ""},
        "window": {"is_open": is_open(), "opens_at": cat.OPENS_AT, "opens_label": cat.OPENS_LABEL, "first_wave_label": cat.FIRST_WAVE_LABEL},
        "catalog": catalog(),
        "dossier": _dossier_dict(dossier) if dossier else None,
        "deletion_request": (
            {"status": pending_deletion.status, "status_label": pending_deletion.get_status_display(), "created_at": pending_deletion.created_at}
            if pending_deletion
            else None
        ),
    }


# --- Ingenieur : brouillon, pieces, soumission -----------------------------------------------------------------------------


def _for_update(user_id, *, create: bool) -> EngineerDossier:
    dossier = EngineerDossier.objects.select_for_update().filter(user_id=user_id).first()
    if dossier is None:
        if not create:
            raise NotFoundError("Aucun dossier en cours.")
        try:
            with transaction.atomic():
                dossier = EngineerDossier.objects.create(user_id=user_id)
        except IntegrityError:
            dossier = EngineerDossier.objects.select_for_update().get(user_id=user_id)
        else:
            write_audit_log(user_id=user_id, action="reserve_ingenieurs.draft_create", resource_type="EngineerDossier", resource_id=dossier.id)
    if dossier.status not in EDITABLE:
        raise CodedError(
            409,
            "DOSSIER_NON_MODIFIABLE",
            f"Votre dossier est au statut « {S(dossier.status).label} » : la vérification a commencé, il ne peut plus être corrigé "
            "ici. Écrivez à protection.donnees@generationcontenulocal.cd pour toute rectification.",
        )
    return dossier


def _merge(dossier: EngineerDossier, cleaned: dict) -> list[str]:
    """Applique les reponses envoyees ; renvoie les champs modifies (noms seulement, jamais les valeurs)."""
    answers = dict(dossier.answers or {})
    stamps = dict(answers.get("horodatage") or {})
    changed: list[str] = []
    for key, value in cleaned.items():
        if answers.get(key) != value and not (value is None and key not in answers):
            changed.append(key)
        if value is None:
            answers.pop(key, None)
        else:
            answers[key] = value
    if answers.get("passeport") is not True:
        answers.pop("passeport_expiration", None)
    if answers.get("situation") != "EMPLOYE":
        answers.pop("situation_entreprise", None)
    if answers.get("situation") != "DIASPORA":
        answers.pop("situation_pays", None)
    # Cases horodatees (consentement, declarations, engagements) : moment ou chacune a ete cochee, heure du serveur.
    now = _now().isoformat()
    for key in cat.TIMESTAMPED_KEYS:
        if answers.get(key) is True:
            stamps.setdefault(key, now)
        else:
            stamps.pop(key, None)
    if answers.get("engagement_signature") and all(answers.get(k) is True for k in cat.ENGAGEMENTS):
        stamps.setdefault("engagement_signe", now)
    else:
        stamps.pop("engagement_signe", None)
    if stamps:
        answers["horodatage"] = stamps
        answers["version_textes"] = cat.TEXTS_VERSION
    else:
        answers.pop("horodatage", None)
    dossier.answers = answers
    return sorted(set(changed))


def _summarize(dossier: EngineerDossier) -> None:
    a = dossier.answers or {}
    dossier.full_name = validation.full_name(a)[:300]
    dossier.sex = a.get("sexe") or ""
    dossier.province = (a.get("province") or "")[:60]
    dossier.diploma_level = a.get("diplome_niveau") or ""
    dossier.diploma_institution = (a.get("diplome_etablissement") or "")[:200]
    dossier.sectors = list(a.get("secteurs") or [])
    dossier.functions = list(a.get("fonctions") or [])
    dossier.english_level = a.get("anglais_niveau") or ""
    dossier.situation = a.get("situation") or ""
    dossier.has_passport = a.get("passeport")
    dossier.laureate = bool(a.get("laureat_memoire_projet") or a.get("laureat_nmvf"))


def _guard_complete(dossier: EngineerDossier, prefix: str) -> None:
    found = _issues(dossier)
    if found:
        raise CodedError(400, "DOSSIER_A_COMPLETER", prefix + found[0]["message"], details={"issues": found})


def save_draft(user_id, data: dict) -> dict:
    """Enregistre une etape (brouillon) ou corrige un dossier inscrit (journalise ; le dossier doit rester complet)."""
    cleaned = validation.clean_answers(data.get("answers"))
    canal = cat.normalize_canal(data.get("canal"))
    with transaction.atomic():
        dossier = _for_update(user_id, create=True)
        changed = _merge(dossier, cleaned)
        if canal and not dossier.canal:
            dossier.canal = canal
        _summarize(dossier)
        if dossier.status != S.DRAFT and changed:
            _guard_complete(dossier, "Correction refusée : ")
            _assert_pme_not_excluded(dossier.answers)
            dossier.save()
            if any(k.startswith("pme_") for k in changed):
                _attach_recommendation(dossier)
            write_audit_log(
                user_id=user_id,
                action="reserve_ingenieurs.update",
                resource_type="EngineerDossier",
                resource_id=dossier.id,
                after={"reference": dossier.reference, "fields": changed},
            )
        else:
            dossier.save()
    return overview(user_id)


def _size_label(size: int) -> str:
    return f"{size / (1024 * 1024):.1f}".replace(".", ",") + " Mo"


def attach_piece(user_id, slot: str, upload) -> dict:
    if slot not in cat.SLOTS:
        raise ValidationError("Rubrique de pièce inconnue.")
    if upload is None:
        raise ValidationError("Aucun fichier fourni.")
    limit = _max_piece_bytes()
    if upload.size > limit:
        raise PayloadTooLargeError(
            f"Fichier trop volumineux : « {(upload.name or 'fichier')[:80]} » pèse {_size_label(upload.size)}, la limite est de "
            f"{limit // (1024 * 1024)} Mo par fichier. Compressez le PDF ou numérisez-le en noir et blanc, puis déposez-le à nouveau."
        )
    data = upload.read()
    if detect_mime(data) not in cat.ALLOWED_PIECE_MIME_TYPES:
        raise ValidationError("Format refusé : les pièces sont acceptées au format PDF uniquement.")
    with transaction.atomic():
        dossier = _for_update(user_id, create=True)
        if dossier.pieces.filter(slot=slot).count() >= cat.MAX_FILES_PER_SLOT:
            raise ConflictError(f"{cat.MAX_FILES_PER_SLOT} fichiers au plus pour cette pièce : retirez-en un avant d'en ajouter.")
        # Type reel verifie, neutralisation, chiffrement (AES-256-GCM), antivirus (documents.services.upload_document).
        document = upload_document(data, (upload.name or "piece.pdf")[:200], str(user_id), DocumentConfidentiality.CONFIDENTIAL)
        piece = EngineerPiece.objects.create(dossier=dossier, document=document, slot=slot)
        dossier.save(update_fields=["updated_at"])
        write_audit_log(
            user_id=user_id,
            action="reserve_ingenieurs.piece_attach",
            resource_type="EngineerDossier",
            resource_id=dossier.id,
            after={"pieceId": str(piece.id), "slot": slot, "reference": dossier.reference},
        )
    return overview(user_id)


def detach_piece(user_id, piece_id) -> dict:
    with transaction.atomic():
        dossier = _for_update(user_id, create=False)
        pk = _uuid(piece_id)
        piece = dossier.pieces.filter(id=pk).first() if pk else None
        if piece is None:
            raise NotFoundError("Pièce introuvable.")
        slot = piece.slot
        piece.delete()
        if dossier.status != S.DRAFT:
            # Un dossier inscrit reste complet : deposer d'abord la piece de remplacement, puis retirer l'ancienne.
            _guard_complete(dossier, "Retrait refusé (déposez d'abord la pièce de remplacement) : ")
        dossier.save(update_fields=["updated_at"])
        write_audit_log(
            user_id=user_id,
            action="reserve_ingenieurs.piece_detach",
            resource_type="EngineerDossier",
            resource_id=dossier.id,
            before={"pieceId": str(piece_id), "slot": slot, "reference": dossier.reference},
        )
    return overview(user_id)


def own_piece(user_id, piece_id) -> tuple[bytes, str, str]:
    """L'ingenieur consulte ses propres pieces (droit d'acces) ; lecture journalisee."""
    dossier = EngineerDossier.objects.filter(user_id=user_id).first()
    pk = _uuid(piece_id)
    piece = dossier.pieces.select_related("document").filter(id=pk).first() if dossier and pk else None
    if piece is None or not piece.document.is_usable:
        raise NotFoundError("Pièce introuvable ou en cours d'analyse antivirale.")
    data = retrieve_decrypted_document(piece.document.storage_key)
    write_audit_log(
        user_id=user_id,
        action="reserve_ingenieurs.own_piece_read",
        resource_type="EngineerDossier",
        resource_id=dossier.id,
        after={"pieceId": str(piece.id), "slot": piece.slot},
    )
    return data, piece.document.mime_type, piece.document.original_name


def _next_reference() -> str:
    counter, _ = EngineerCounter.objects.select_for_update().get_or_create(key="RIT")
    counter.value += 1
    counter.save(update_fields=["value"])
    return cat.format_reference(counter.value)


def _change_status(dossier: EngineerDossier, to_status: str, *, actor_id, reason: str, notify_title: str, notify_body: str) -> None:
    """Changement de statut : journal (qui, quand, pourquoi), audit, notification par courriel et dans la plateforme."""
    previous = dossier.status
    dossier.status = to_status
    dossier.status_reason = reason[:2000]
    dossier.status_changed_at = _now()
    dossier.save(update_fields=["status", "status_reason", "status_changed_at", "reference", "submitted_at", "updated_at"])
    EngineerStatusChange.objects.create(dossier=dossier, from_status=previous, to_status=to_status, reason=reason[:2000], changed_by_id=actor_id)
    write_audit_log(
        user_id=actor_id,
        action="reserve_ingenieurs.status_change",
        resource_type="EngineerDossier",
        resource_id=dossier.id,
        before={"status": previous},
        after={"status": to_status, "reason": reason[:2000], "reference": dossier.reference},
    )
    # Un courriel cree aussi la notification de la cloche (notifications.tasks.send_notification).
    enqueue_notification_for(dossier, notify_title, notify_body)


def enqueue_notification_for(dossier: EngineerDossier, title: str, body: str) -> None:
    from notifications.services import enqueue_notification

    enqueue_notification(
        user_id=dossier.user_id,
        type=NotificationType.STATUS_CHANGED if dossier.status != S.INSCRIT else NotificationType.APPLICATION_SUBMITTED,
        channel=NotificationChannel.EMAIL,
        title=title,
        body=cellule_ecoute.with_email_footer(body),
        metadata={"module": "reserve_ingenieurs", "reference": dossier.reference, "status": dossier.status, "link": "/ingenieur"},
    )


def submit(user_id, *, force_open: bool = False) -> dict:
    """`force_open` : jeu de demonstration seulement (seed_demo), jamais par l'API."""
    if not (force_open or is_open()):
        raise CodedError(
            409,
            "INSCRIPTIONS_PAS_ENCORE_OUVERTES",
            f"Les inscriptions à la Réserve ouvrent le {cat.OPENS_LABEL} : votre brouillon est conservé.",
        )
    with transaction.atomic():
        dossier = _for_update(user_id, create=False)
        if dossier.status != S.DRAFT:
            raise CodedError(409, "DOSSIER_DEJA_SOUMIS", "Votre dossier est déjà soumis : vous pouvez le corriger jusqu'à la vérification.")
        found = _issues(dossier)
        if found:
            raise CodedError(
                400, "DOSSIER_A_COMPLETER", "Votre dossier ne peut pas encore être soumis : " + found[0]["message"], details={"issues": found}
            )
        _assert_pme_not_excluded(dossier.answers)
        _summarize(dossier)
        dossier.reference = _next_reference()
        dossier.submitted_at = _now()
        dossier.save()
        _attach_recommendation(dossier)
        a = dossier.answers or {}
        body = (
            f"Bonjour {a.get('prenom') or ''} {a.get('nom') or ''},\n\n"
            "Nous avons bien reçu votre dossier d'inscription à la Réserve des ingénieurs du transfert technologique.\n\n"
            f"Numéro de dossier : {dossier.reference}\n"
            f"Statut : {S.INSCRIT.label}\n"
            f"PME qui vous recommande : {a.get('pme_raison_sociale') or ''}\n\n"
            "Prochaines étapes : le Programme vérifie vos diplômes auprès des établissements, votre expérience et la recommandation "
            "de votre PME, qu'il contactera. Les dossiers complets reçus avant le "
            f"{cat.FIRST_WAVE_LABEL} sont traités en priorité. Aucun score TOEFL n'est demandé à l'inscription : il le sera "
            "seulement à la veille d'un départ en formation.\n\n"
            "Vous pouvez suivre et corriger votre dossier dans votre espace jusqu'à la vérification.\n\n"
            "La candidature est gratuite : personne n'est autorisé à demander de l'argent au nom du Programme. Signalez toute "
            "demande. Contact : contact@generationcontenulocal.cd (objet « Réserve des ingénieurs »), +243 829 990 005 "
            "(téléphone et WhatsApp). Ce message est envoyé automatiquement : n'y répondez pas."
        )
        _change_status(
            dossier,
            S.INSCRIT,
            actor_id=user_id,
            reason="Soumission du dossier par l'ingénieur.",
            notify_title=f"Réserve des ingénieurs : accusé de réception {dossier.reference}",
            notify_body=body,
        )
        write_audit_log(
            user_id=user_id,
            action="reserve_ingenieurs.submit",
            resource_type="EngineerDossier",
            resource_id=dossier.id,
            after={
                "reference": dossier.reference,
                "canal": dossier.canal,
                "pme": dossier.recommendation.pme_id and str(dossier.recommendation.pme_id),
            },
        )
    return overview(user_id)


# --- Droits sur les donnees (chapitre 7) ----------------------------------------------------------------------------------


def export_own(user_id) -> dict:
    """Export de toutes les donnees du dossier (format ouvert JSON) ; journalise."""
    user = User.objects.get(id=user_id)
    dossier = EngineerDossier.objects.filter(user_id=user_id).first()
    rec = getattr(dossier, "recommendation", None) if dossier else None
    write_audit_log(
        user_id=user_id, action="reserve_ingenieurs.export_own", resource_type="EngineerDossier", resource_id=dossier.id if dossier else None
    )
    return {
        "exported_at": _now(),
        "account": {"full_name": user.full_name, "email": user.email, "phone": user.phone or "", "created_at": user.created_at},
        "dossier": (
            {
                "reference": dossier.reference,
                "status": dossier.status,
                "status_label": S(dossier.status).label,
                "canal": dossier.canal,
                "answers": dossier.answers or {},
                "submitted_at": dossier.submitted_at,
                "created_at": dossier.created_at,
                "updated_at": dossier.updated_at,
                "pieces": [_piece_dict(p) for p in dossier.pieces.select_related("document")],
                "history": _history(dossier, with_author=False),
                "recommendation": (
                    {"company_name": rec.company_name, "confirmation": rec.confirmation, "confirmation_label": rec.get_confirmation_display()}
                    if rec
                    else None
                ),
            }
            if dossier
            else None
        ),
        "data_requests": [
            {"kind": r.kind, "status": r.status, "message": r.message, "created_at": r.created_at}
            for r in EngineerDataRequest.objects.filter(user_id=user_id)
        ],
    }


def request_deletion(user_id, message: str) -> dict:
    """Demande de suppression transmise a la protection des donnees (traitee sous reserve des obligations legales)."""
    with transaction.atomic():
        user = User.objects.select_for_update().get(id=user_id)
        if EngineerDataRequest.objects.filter(user=user, status=DataRequestStatus.TRANSMISE).exists():
            raise ConflictError("Une demande de suppression est déjà en cours de traitement.")
        dossier = EngineerDossier.objects.filter(user=user).first()
        request = EngineerDataRequest.objects.create(user=user, kind="SUPPRESSION", message=(message or "").strip()[:2000])
        write_audit_log(
            user_id=user_id,
            action="reserve_ingenieurs.deletion_request",
            resource_type="EngineerDataRequest",
            resource_id=request.id,
            after={"reference": dossier.reference if dossier else None},
        )
        from notifications.services import enqueue_external_email

        enqueue_external_email(
            email=getattr(settings, "RESERVE_INGENIEURS_DATA_PROTECTION_EMAIL", DATA_PROTECTION_EMAIL),
            title="Réserve des ingénieurs : demande de suppression de données",
            body=(
                "Une demande de suppression de données a été déposée depuis la plateforme.\n\n"
                f"Compte : {user.email}\nDossier : {(dossier.reference if dossier else None) or 'non soumis'}\n"
                f"Message : {request.message or '(aucun)'}\n\n"
                "Traitement selon le registre des traitements du Programme (politique GCL-PDS-2026-01)."
            ),
        )
    return overview(user_id)


# --- Administration (ecran minimal du 30 novembre) --------------------------------------------------------------------------


def _int(value, default: int) -> int:
    try:
        return int(str(value))
    except (TypeError, ValueError):
        return default


def admin_list(params) -> dict:
    qs = EngineerDossier.objects.exclude(status=S.DRAFT)
    status = (params.get("statut") or "").upper()
    if status:
        if status not in TEAM_STATUSES:
            raise ValidationError("Statut inconnu.")
        qs = qs.filter(status=status)
    province = (params.get("province") or "").strip()
    if province:
        if province not in cat.PROVINCES_RDC:
            raise ValidationError("Province inconnue.")
        qs = qs.filter(province=province)
    sector = (params.get("secteur") or "").upper()
    if sector:
        if sector not in cat.SECTEURS:
            raise ValidationError("Secteur inconnu.")
        qs = qs.filter(sectors__contains=[sector])
    search = (params.get("q") or "").strip()
    if search:
        qs = qs.filter(Q(reference__iexact=search) | Q(full_name__icontains=search) | Q(recommendation__company_name__icontains=search))
    page_size = max(1, min(_int(params.get("page_size"), PAGE_SIZE), MAX_PAGE_SIZE))
    total = qs.count()
    pages = max(1, -(-total // page_size))
    page = max(1, min(_int(params.get("page"), 1), pages))
    rows = list(
        qs.select_related("recommendation", "recommendation__pme")
        .annotate(pieces_count=Count("pieces"))
        .order_by("-submitted_at", "-reference")[(page - 1) * page_size : page * page_size]
    )
    by_status = dict(EngineerDossier.objects.values_list("status").annotate(n=Count("id")).order_by())
    return {
        "counts": {
            "drafts": by_status.get(S.DRAFT, 0),
            "submitted": sum(v for k, v in by_status.items() if k != S.DRAFT),
            "by_status": {s.value: by_status.get(s.value, 0) for s in TEAM_STATUSES},
        },
        "statuses": [{"value": s.value, "label": s.label} for s in TEAM_STATUSES],
        "page": page,
        "page_size": page_size,
        "pages": pages,
        "total": total,
        "items": [
            {
                "id": str(r.id),
                "reference": r.reference,
                "status": r.status,
                "status_label": S(r.status).label,
                "full_name": r.full_name,
                "sex": r.sex,
                "province": r.province,
                "sectors": list(r.sectors or []),
                "sector_labels": [cat.SECTEURS.get(s, s) for s in r.sectors or []],
                "diploma_level": r.diploma_level,
                "pme_name": r.recommendation.company_name if hasattr(r, "recommendation") else "",
                "pme_excluded": bool(hasattr(r, "recommendation") and r.recommendation.pme.excluded),
                "recommendation_state": r.recommendation.confirmation if hasattr(r, "recommendation") else "",
                "pieces_count": r.pieces_count,
                "canal": r.canal,
                "submitted_at": r.submitted_at,
            }
            for r in rows
        ],
    }


def _submitted(dossier_id) -> EngineerDossier:
    pk = _uuid(dossier_id)
    dossier = EngineerDossier.objects.select_related("user").filter(id=pk).exclude(status=S.DRAFT).first() if pk else None
    if dossier is None:
        raise NotFoundError("Dossier introuvable.")
    return dossier


def admin_detail(auth, dossier_id) -> dict:
    dossier = _submitted(dossier_id)
    write_audit_log(user_id=auth.user_id, action="reserve_ingenieurs.admin_read", resource_type="EngineerDossier", resource_id=dossier.id)
    rec = getattr(dossier, "recommendation", None)
    base = _dossier_dict(dossier)
    base["history"] = _history(dossier, with_author=True)
    return {
        **base,
        "account_email": dossier.user.email,
        "account_name": dossier.user.full_name,
        "status_reason": dossier.status_reason,
        "pme": (
            {
                "id": str(rec.pme_id),
                "name": rec.pme.name,
                "rccm": rec.pme.rccm,
                "recommendations_count": rec.pme.recommendations_count,
                "excluded": rec.pme.excluded,
                "excluded_reason": rec.pme.excluded_reason,
                "confirmation": rec.confirmation,
                "confirmation_label": rec.get_confirmation_display(),
                "alerts": list(rec.alerts or []),
                "signatory_name": rec.signatory_name,
                "signatory_function": rec.signatory_function,
                "phone": rec.phone,
                "email": rec.email,
                "relationship": rec.relationship,
                "relationship_label": cat.LIENS_PME.get(rec.relationship, rec.relationship),
                "host_willing": rec.host_willing,
            }
            if rec
            else None
        ),
        "data_requests": [
            {"kind": r.kind, "status": r.status, "message": r.message, "created_at": r.created_at}
            for r in EngineerDataRequest.objects.filter(user_id=dossier.user_id)
        ],
    }


def admin_piece(auth, dossier_id, piece_id) -> tuple[bytes, str, str]:
    dossier = _submitted(dossier_id)
    pk = _uuid(piece_id)
    piece = dossier.pieces.select_related("document").filter(id=pk).first() if pk else None
    if piece is None or not piece.document.is_usable:
        raise NotFoundError("Pièce introuvable ou en cours d'analyse antivirale.")
    data = retrieve_decrypted_document(piece.document.storage_key)
    write_audit_log(
        user_id=auth.user_id,
        action="reserve_ingenieurs.piece_read",
        resource_type="EngineerDossier",
        resource_id=dossier.id,
        after={"pieceId": str(piece.id), "slot": piece.slot, "reference": dossier.reference},
    )
    return data, piece.document.mime_type, piece.document.original_name


def _pme_dict(p: ReservePme) -> dict:
    return {
        "id": str(p.id),
        "name": p.name,
        "rccm": p.rccm,
        "id_nat": p.id_nat,
        "tax_number": p.tax_number,
        "recommendations_count": p.recommendations_count,
        "excluded": p.excluded,
        "excluded_reason": p.excluded_reason,
        "excluded_at": p.excluded_at,
    }


def admin_pmes(params) -> dict:
    qs = ReservePme.objects.all()
    if (params.get("exclues") or "") in ("1", "true", "oui"):
        qs = qs.filter(excluded=True)
    search = (params.get("q") or "").strip()
    if search:
        qs = qs.filter(Q(name__icontains=search) | Q(rccm_key__icontains=cat.normalize_number(search)))
    total = qs.count()
    pages = max(1, -(-total // PAGE_SIZE))
    page = max(1, min(_int(params.get("page"), 1), pages))
    rows = qs.order_by("-recommendations_count", "name")[(page - 1) * PAGE_SIZE : page * PAGE_SIZE]
    return {"page": page, "pages": pages, "total": total, "items": [_pme_dict(p) for p in rows]}


def admin_set_exclusion(auth, data: dict) -> dict:
    """Marque une PME « exclue » (ou leve l'exclusion), avec motif ; cree la fiche si le RCCM n'est pas encore connu."""
    rccm = cat.normalize_rccm(data.get("rccm"))
    if not cat.rccm_is_valid(rccm):
        raise ValidationError(f"Numéro RCCM invalide (format attendu {cat.RCCM_EXAMPLE}).")
    reason = str(data.get("motif") or "").strip()
    excluded = bool(data.get("exclue"))
    if len(reason) < 3:
        raise ValidationError("Indiquez le motif.")
    key = cat.normalize_number(rccm)
    with transaction.atomic():
        pme = ReservePme.objects.select_for_update().filter(rccm_key=key).first()
        if pme is None:
            name = str(data.get("raison_sociale") or "").strip()
            if len(name) < 2:
                raise ValidationError("Indiquez la raison sociale de la PME.")
            pme = ReservePme.objects.create(rccm_key=key, rccm=rccm, name=name[:200])
        before = pme.excluded
        pme.excluded = excluded
        pme.excluded_reason = reason[:2000]
        pme.excluded_at = _now() if excluded else None
        pme.excluded_by_id = auth.user_id if excluded else None
        pme.save()
        write_audit_log(
            user_id=auth.user_id,
            action="reserve_ingenieurs.pme_exclusion",
            resource_type="ReservePme",
            resource_id=pme.id,
            before={"excluded": before},
            after={"excluded": excluded, "reason": reason[:2000], "rccm": rccm},
        )
    return _pme_dict(pme)
