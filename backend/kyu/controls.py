"""
Controles automatiques (section 7). Ils ne decident jamais : AUTO-01 a 03
bloquent la soumission d'un dossier manifestement invalide (le demandeur voit
les champs a corriger : ce sont ses propres saisies) ; AUTO-04 a 10 levent des
alertes visibles du seul verificateur (KYU-AUT-01/02). Chaque controle et son
resultat sont inscrits au journal d'audit (KYU-AUT-03).
"""

import hashlib
import json
from datetime import date, timedelta

from django.db.models import Q
from django.utils import timezone

from accounts.models import User
from core.audit import write_audit_log
from core.enums import UniversityStatus
from kyu import params
from kyu.enums import (
    CONTROL_BY_ALERT,
    MAX_ATTESTATION_PAGES,
    AlertCode,
    DossierStatus,
    PieceKind,
)
from kyu.models import KyuAlert, KyuDossier, KyuPiece
from kyu.validation import academic_year_bounds, age_on, is_current_academic_year, is_valid_name, nationality_codes

IMAGE_KINDS = (PieceKind.ID_FRONT, PieceKind.ID_BACK, PieceKind.STUDENT_CARD_FRONT, PieceKind.STUDENT_CARD_BACK)


def _issue(field: str, message: str) -> dict:
    return {"field": field, "message": message}


# --- AUTO-01 a 03 : bloquants -----------------------------------------------------------------


def account_step_missing(dossier: KyuDossier, user: User) -> list[str]:
    missing = []
    if not user.email_verified_at:
        missing.append("EMAIL")
    if not dossier.phone_verified_at:
        missing.append("PHONE")
    if not user.mfa_enabled:
        missing.append("TOTP")
    if not dossier.data_policy_accepted_at:
        missing.append("DATA_POLICY")
    return missing


def identity_issues(d: KyuDossier, today: date) -> list[dict]:
    issues = []
    if not is_valid_name(d.last_name, 2, 60):
        issues.append(_issue("lastName", "Nom obligatoire (2 à 60 lettres, espaces, tirets, apostrophes)."))
    if d.post_name and not is_valid_name(d.post_name, 2, 60):
        issues.append(_issue("postName", "Postnom invalide (2 à 60 lettres)."))
    if not is_valid_name(d.first_names, 2, 80):
        issues.append(_issue("firstNames", "Prénom(s) obligatoire(s) (2 à 80 lettres)."))
    if d.sex not in ("M", "F"):
        issues.append(_issue("sex", "Sexe obligatoire (M ou F, tel qu'inscrit sur la pièce)."))
    if not d.birth_date or d.birth_date >= today:
        issues.append(_issue("birthDate", "Date de naissance obligatoire et passée."))
    if not 2 <= len(d.birth_place.strip()) <= 80:
        issues.append(_issue("birthPlace", "Lieu de naissance obligatoire (2 à 80 caractères)."))
    if d.nationality not in nationality_codes():
        issues.append(_issue("nationality", "Nationalité obligatoire (liste ISO 3166)."))
    issues += location_issues(d)
    if not 10 <= len(d.address.strip()) <= 200:
        issues.append(_issue("address", "Adresse de résidence obligatoire (10 à 200 caractères)."))
    issues += id_document_issues(d, today)
    return issues


def location_issues(d: KyuDossier) -> list[dict]:
    issues = []
    if not d.province_id or d.province.level != "PROVINCE":
        issues.append(_issue("provinceId", "Province obligatoire."))
        return issues
    if not d.city_id or d.city.parent_id != d.province_id:
        issues.append(_issue("cityId", "Ville ou territoire de la province choisie obligatoire."))
        return issues
    has_children = d.city.children.filter(is_active=True).exists()
    if has_children:
        if not d.commune_id or d.commune.parent_id != d.city_id:
            issues.append(_issue("communeId", "Commune, secteur ou chefferie de la ville ou du territoire choisi obligatoire."))
    elif not 2 <= len(d.commune_text.strip()) <= 80:
        issues.append(_issue("communeText", "Commune, secteur ou chefferie obligatoire."))
    return issues


def id_document_issues(d: KyuDossier, today: date) -> list[dict]:
    import re

    issues = []
    id_type = params.id_type(d.id_type)
    if not id_type:
        issues.append(_issue("idType", "Type de pièce obligatoire."))
    elif not d.id_number_norm or not re.fullmatch(id_type["number_pattern"], d.id_number_norm):
        issues.append(_issue("idNumber", "Numéro de pièce absent ou au format invalide pour ce type de pièce."))
    if not d.id_issue_date or d.id_issue_date > today or (d.birth_date and d.id_issue_date <= d.birth_date):
        issues.append(_issue("idIssueDate", "Date de délivrance obligatoire, postérieure à la naissance et non future."))
    if id_type and id_type.get("expiry_required") and not d.id_expiry_date:
        issues.append(_issue("idExpiryDate", "Date d'expiration obligatoire pour ce type de pièce."))
    if d.id_expiry_date and d.id_issue_date and d.id_expiry_date <= d.id_issue_date:
        issues.append(_issue("idExpiryDate", "La date d'expiration doit suivre la date de délivrance."))
    if not 2 <= len(d.id_issuing_authority.strip()) <= 120:
        issues.append(_issue("idIssuingAuthority", "Autorité émettrice obligatoire."))
    if not 2 <= len(d.id_issue_place.strip()) <= 80:
        issues.append(_issue("idIssuePlace", "Lieu de délivrance obligatoire."))
    return issues


def academic_issues(d: KyuDossier, today: date) -> list[dict]:
    issues = []
    if not d.university_id:
        issues.append(_issue("universityId", "Établissement obligatoire."))
    elif d.university.status == UniversityStatus.REJECTED or (
        d.university.status == UniversityStatus.PENDING and d.university.proposed_by_id != d.user_id
    ):
        issues.append(_issue("universityId", "Établissement invalide : choisissez-en un autre dans le référentiel."))
    for field, label in (("faculty", "Faculté"), ("department", "Département / filière"), ("student_number", "Matricule")):
        if not 2 <= len(getattr(d, field).strip()) <= 150:
            issues.append(_issue(_camel(field), f"{label} obligatoire."))
    if not params.terminal_level(d.level):
        issues.append(_issue("level", "Niveau obligatoire : une année terminale de la liste."))
    if not is_current_academic_year(d.academic_year, today):
        issues.append(_issue("academicYear", "Année académique en cours obligatoire (format AAAA-AAAA)."))
    return issues


def _camel(name: str) -> str:
    head, *rest = name.split("_")
    return head + "".join(p.title() for p in rest)


def current_pieces(d: KyuDossier) -> list[KyuPiece]:
    return list(d.pieces.filter(is_current=True, quarantined=False).order_by("kind", "slot"))


def piece_issues(d: KyuDossier, pieces: list[KyuPiece] | None = None) -> list[dict]:
    pieces = current_pieces(d) if pieces is None else pieces
    kinds = [p.kind for p in pieces]
    issues = []
    for kind in (PieceKind.ID_FRONT, PieceKind.ID_BACK, PieceKind.VIDEO, PieceKind.STUDENT_CARD_FRONT, PieceKind.STUDENT_CARD_BACK):
        if kind not in kinds:
            issues.append(_issue(f"pieces.{kind}", f"Pièce manquante : {PieceKind(kind).label}."))
    if not 1 <= kinds.count(PieceKind.ATTESTATION) <= MAX_ATTESTATION_PAGES:
        issues.append(_issue(f"pieces.{PieceKind.ATTESTATION}", "Attestation de fréquentation manquante (1 ou 2 pages)."))
    level = params.terminal_level(d.level)
    if level:
        required = level["transcripts"]
        if kinds.count(PieceKind.TRANSCRIPT) != required:
            issues.append(_issue(f"pieces.{PieceKind.TRANSCRIPT}", f"{required} relevé(s) de cotes attendu(s) pour le niveau {level['label']}."))
    return issues


def blocking_issues(d: KyuDossier, user: User, now) -> dict[str, list[dict]]:
    today = timezone.localdate(now)
    missing = account_step_missing(d, user)
    auto01 = [_issue(f"account.{m}", "Étape 1 incomplète.") for m in missing]
    auto01 += identity_issues(d, today) + academic_issues(d, today) + piece_issues(d)
    auto02, auto03 = [], []
    if d.birth_date and age_on(d.birth_date, today) < params.get_param("AGE_MIN"):
        auto02.append(_issue("birthDate", f"Âge minimal requis : {params.get_param('AGE_MIN')} ans à la date de soumission."))
    if d.id_expiry_date and d.id_expiry_date < today + timedelta(days=params.get_param("MARGE_EXPIRATION")):
        auto03.append(
            _issue("idExpiryDate", f"La pièce doit rester valide au moins {params.get_param('MARGE_EXPIRATION')} jours après la soumission.")
        )
    return {"AUTO-01": auto01, "AUTO-02": auto02, "AUTO-03": auto03}


# --- AUTO-04 a 10 : alertes -------------------------------------------------------------------


def _others(d: KyuDossier):
    return KyuDossier.objects.exclude(user_id=d.user_id).exclude(status=DossierStatus.DRAFT).filter(data_purged_at__isnull=True)


def _linked(qs) -> list[dict]:
    return [
        {
            "dossier_id": str(x.id),
            "reference": x.reference,
            "status": x.status,
            "submitted_at": x.submitted_at.isoformat() if x.submitted_at else None,
        }
        for x in qs.order_by("submitted_at")[:20]
    ]


def check_duplicates(d: KyuDossier) -> dict | None:
    matches = []
    others = _others(d)
    if d.id_number_norm:
        same = others.filter(id_number_norm=d.id_number_norm)
        if same.exists():
            matches.append({"field": "ID_NUMBER", "dossiers": _linked(same)})
    same_email = others.filter(email__iexact=d.email)
    if same_email.exists():
        matches.append({"field": "EMAIL", "dossiers": _linked(same_email)})
    if d.phone:
        same_phone = others.filter(phone=d.phone)
        accounts = User.objects.filter(phone=d.phone).exclude(id=d.user_id).count()
        if same_phone.exists() or accounts:
            matches.append({"field": "PHONE", "dossiers": _linked(same_phone), "other_accounts": accounts})
    if d.student_number_norm and d.university_id:
        same = others.filter(university_id=d.university_id, student_number_norm=d.student_number_norm)
        if same.exists():
            matches.append({"field": "STUDENT_NUMBER", "dossiers": _linked(same)})
    if not matches:
        return None
    fields = ", ".join(m["field"] for m in matches)
    return {"explanation": f"Données déjà présentes dans un autre dossier ou compte : {fields}.", "details": {"matches": matches}}


def check_exclusion(d: KyuDossier) -> dict | None:
    from kyu.exclusions import match_dossier

    hits = match_dossier(d)
    if not hits:
        return None
    return {
        "explanation": "Le dossier correspond à la liste interne d'exclusion ; il est routé vers le superviseur.",
        "details": {"matches": hits},
    }


def check_multi_accounts(d: KyuDossier, now) -> dict | None:
    since = now - timedelta(days=params.get_param("FENETRE_DETECTION"))
    threshold = params.get_param("SEUIL_COMPTES_APPAREIL")
    criteria = Q()
    used = []
    if d.device_id_hash:
        criteria |= Q(device_id_hash=d.device_id_hash) | Q(device_fingerprint=d.device_fingerprint)
        used.append("appareil")
    ips = {ip for ip in (d.registration_ip, d.submit_ip) if ip}
    if ips:
        criteria |= Q(registration_ip__in=ips) | Q(submit_ip__in=ips)
        used.append("adresse IP")
    if not used:
        return None
    others = KyuDossier.objects.filter(criteria, created_at__gte=since).exclude(user_id=d.user_id)
    users = set(others.values_list("user_id", flat=True))
    total = len(users) + 1
    if total <= threshold:
        return None
    return {
        "explanation": f"{total} dossiers sur {params.get_param('FENETRE_DETECTION')} jours partagent le même {' ou la même '.join(used)} "
        f"(seuil : {threshold}).",
        "details": {"accounts": total, "dossiers": _linked(others.exclude(status=DossierStatus.DRAFT)), "criteria": used},
    }


def check_suspect_documents(pieces: list[KyuPiece]) -> dict | None:
    from kyu.uploads import INFORMATIVE_FLAGS

    flagged = [
        {"piece_id": str(p.id), "kind": p.kind, "slot": p.slot, "flags": [f for f in p.retouch_flags if f["code"] not in INFORMATIVE_FLAGS]}
        for p in pieces
    ]
    flagged = [f for f in flagged if f["flags"]]
    if not flagged:
        return None
    return {"explanation": "Les métadonnées de certains fichiers indiquent une retouche.", "details": {"pieces": flagged}}


def check_reused_pieces(d: KyuDossier, pieces: list[KyuPiece]) -> dict | None:
    from kyu.media import hamming

    threshold = params.get_param("SEUIL_SIMILARITE_IMAGE")
    mine = [p for p in pieces if p.kind in IMAGE_KINDS and p.phash is not None]
    hashes = {p.sha256_received for p in pieces}
    matches = []
    candidates = (
        KyuPiece.objects.exclude(dossier__user_id=d.user_id)
        .filter(purged_at__isnull=True, quarantined=False)
        .filter(Q(phash__isnull=False) | Q(sha256_received__in=hashes))
        .values_list("id", "dossier_id", "dossier__reference", "kind", "phash", "sha256_received")
    )
    for other_id, dossier_id, reference, kind, phash, sha in candidates.iterator():
        reasons = []
        if sha in hashes:
            reasons.append("fichier identique")
        if phash is not None:
            for p in mine:
                distance = hamming(p.phash, phash)
                if distance <= threshold:
                    reasons.append(f"{PieceKind(p.kind).label} proche (distance {distance})")
                    break
        if reasons:
            matches.append({"dossier_id": str(dossier_id), "reference": reference, "piece_id": str(other_id), "kind": kind, "reasons": reasons})
    if not matches:
        return None
    return {"explanation": "Une ou plusieurs pièces sont très semblables à celles d'un autre dossier.", "details": {"matches": matches[:20]}}


def check_university(d: KyuDossier) -> dict | None:
    from kyu.universities import similar_fiches

    if not d.university_id or d.university.status == UniversityStatus.VERIFIED:
        return None
    return {
        "explanation": "Établissement absent du référentiel : fiche nouvelle à vérifier sur une source indépendante (section 9).",
        "details": {"university_id": str(d.university_id), "similar": similar_fiches(d.university)},
    }


def check_path(d: KyuDossier, pieces: list[KyuPiece]) -> dict | None:
    level = params.terminal_level(d.level)
    current = academic_year_bounds(d.academic_year)
    if not level or not current:
        return None
    years = sorted(
        academic_year_bounds(p.academic_year)[0] for p in pieces if p.kind == PieceKind.TRANSCRIPT and academic_year_bounds(p.academic_year)
    )
    problems = []
    if len(set(years)) != len(years):
        problems.append("plusieurs relevés pour une même année")
    if years and any(b - a != 1 for a, b in zip(years, years[1:], strict=False)):
        problems.append("années non consécutives")
    if years and years[-1] != current[0] - 1:
        problems.append(f"le dernier relevé devrait porter sur {current[0] - 1}-{current[0]}")
    if years and years[0] < current[0] - level["transcripts"]:
        problems.append("relevé antérieur au cycle déclaré")
    if not problems:
        return None
    return {
        "explanation": "Années académiques des relevés incohérentes avec le niveau déclaré : " + " ; ".join(problems) + ".",
        "details": {"transcript_years": [f"{y}-{y + 1}" for y in years], "academic_year": d.academic_year, "level": d.level},
    }


def _ids(value) -> set[str]:
    if isinstance(value, dict):
        found = {str(v) for k, v in value.items() if k in ("dossier_id", "piece_id", "university_id", "kind", "field") and v}
        for v in value.values():
            found |= _ids(v)
        return found
    if isinstance(value, list):
        return set().union(*(_ids(v) for v in value)) if value else set()
    return set()


def _signature(code: str, result: dict) -> str:
    """Identite stable d'une alerte (dossiers, pieces, champs en cause) : un controle rejoue ne la duplique pas."""
    ids = sorted(_ids(result["details"])) or [result["explanation"]]
    return hashlib.sha256(f"{code}|{json.dumps(ids)}".encode()).hexdigest()


def run_alert_controls(d: KyuDossier, actor_id, now) -> list[KyuAlert]:
    pieces = current_pieces(d)
    results = {
        AlertCode.DUPLICATE: check_duplicates(d),
        AlertCode.EXCLUSION: check_exclusion(d),
        AlertCode.MULTI_ACCOUNT: check_multi_accounts(d, now),
        AlertCode.SUSPECT_DOCUMENT: check_suspect_documents(pieces),
        AlertCode.REUSED_PIECE: check_reused_pieces(d, pieces),
        AlertCode.UNIVERSITY_TO_VERIFY: check_university(d),
        AlertCode.INCONSISTENT_PATH: check_path(d, pieces),
    }
    created = []
    for code, result in results.items():
        control = CONTROL_BY_ALERT[code]
        if result:
            signature = _signature(code, result)
            alert, new = KyuAlert.objects.get_or_create(
                dossier=d,
                signature=signature,
                defaults={"code": code, "control": control, "explanation": result["explanation"], "details": result["details"]},
            )
            if new:
                created.append(alert)
        write_audit_log(
            user_id=actor_id,
            action="kyu.control",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"control": control, "result": "ALERT" if result else "PASS", "blocking": False, "alert": str(code) if result else None},
        )
    return created


def audit_blocking(d: KyuDossier, actor_id, results: dict[str, list[dict]]) -> None:
    for control, issues in results.items():
        write_audit_log(
            user_id=actor_id,
            action="kyu.control",
            resource_type="KyuDossier",
            resource_id=d.id,
            after={"control": control, "result": "FAIL" if issues else "PASS", "blocking": True, "issues": len(issues)},
        )
