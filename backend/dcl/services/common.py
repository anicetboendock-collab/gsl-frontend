"""Briques communes des services du module « Foi et Prospérité »."""

import decimal
import re
import secrets

from django.conf import settings
from django.utils import timezone

from core.audit import write_audit_log
from core.crypto import decrypt_text, encrypt_text, hmac_sha256_hex
from core.errors import CodedError, ConflictError
from core.serialization import to_json_value
from dcl.enums import LIBELLES, StatutProjet, Tradition
from dcl.models import Eglise, JournalEglise, Projet, ProjetStatutHistorique

D = decimal.Decimal
ZERO = D("0")


def now():
    return timezone.now()


def j(value):
    return to_json_value(value)


def unprocessable(code: str, message: str, details=None) -> CodedError:
    return CodedError(422, code, message, details)


def normalize_phone(phone: str) -> str:
    digits = re.sub(r"[^0-9]", "", phone or "")
    if digits.startswith("00"):
        digits = digits[2:]
    if digits.startswith("0") and len(digits) == 10:  # 0812345678 -> 243812345678
        digits = "243" + digits[1:]
    return digits


def phone_fingerprint(phone: str) -> str:
    return hmac_sha256_hex(settings.AUDIT_LOG_SIGNING_KEY, f"dcl-phone|{normalize_phone(phone)}")


def enc(value: str | None) -> str:
    return encrypt_text(value) if value else ""


def dec(value: str | None) -> str:
    if not value:
        return ""
    try:
        return decrypt_text(value)
    except Exception:  # noqa: BLE001 - donnee illisible : jamais d'erreur 500 a l'affichage
        return ""


def opaque(n: int = 24) -> str:
    return secrets.token_urlsafe(n)


def labels(tradition: str) -> dict:
    return {"tradition": tradition, "sous_entree": Tradition(tradition).label, **LIBELLES[Tradition(tradition)]}


def eglise_resume(eglise: Eglise | None) -> dict | None:
    if eglise is None:
        return None
    return {
        "id": j(eglise.id),
        "tradition": eglise.tradition,
        "sous_entree": Tradition(eglise.tradition).label,
        "nom": eglise.nom,
        "denomination": eglise.denomination,
        "ville": eglise.ville,
        "commune": eglise.commune,
        "statut": eglise.statut,
    }


def change_status(projet: Projet, vers: str, par_id, motif: str = "") -> None:
    """Change le statut et ecrit l'historique (ajout seul) et le journal d'audit chaine."""
    de = projet.statut
    if de == vers:
        return
    projet.statut = vers
    stamp = now()
    fields = ["statut", "maj_le"]
    for status, field in (
        (StatutProjet.SOUMIS, "soumis_le"),
        (StatutProjet.VALIDE, "valide_le"),
        (StatutProjet.ENVOYE_EGLISE, "envoye_eglise_le"),
        (StatutProjet.FINANCE, "finance_le"),
        (StatutProjet.MATURE, "mature_le"),
    ):
        if vers == status:
            setattr(projet, field, stamp)
            fields.append(field)
    projet.save(update_fields=fields)
    ProjetStatutHistorique.objects.create(projet=projet, de=de, vers=vers, par_id=par_id, motif=motif or "")
    write_audit_log(
        user_id=par_id,
        action="dcl.projet_statut",
        resource_type="DclProjet",
        resource_id=projet.id,
        before={"statut": de},
        after={"statut": vers},
    )


def journal(eglise_id, auteur_id, role: str, action: str, objet_id=None, detail: str = "") -> None:
    JournalEglise.objects.create(
        eglise_id=eglise_id, auteur_id=auteur_id, auteur_role=role, action=action, objet_id=str(objet_id or ""), detail=detail
    )
    write_audit_log(
        user_id=auteur_id,
        action=f"dcl.{action.lower()}",
        resource_type="DclEglise",
        resource_id=eglise_id,
        after={"role": role, "objet": str(objet_id or "")},
    )


def conflict(message: str) -> ConflictError:
    return ConflictError(message)


def amount(value) -> str | None:
    return j(value) if value is not None else None
