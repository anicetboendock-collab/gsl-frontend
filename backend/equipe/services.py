"""
Services des fiches de la page Gouvernance (voir `equipe/models.py`) : lecture publique, administration, photo.
"""

from __future__ import annotations

import re
import uuid

from django.db import transaction
from django.db.models import Max

from core.audit import write_audit_log
from core.enums import DocumentConfidentiality
from core.errors import NotFoundError, ValidationError
from core.serialization import to_json_value
from equipe.models import FicheEquipe, Section

# Seul contact publié sur les deux sections (règle du client).
CONTACT = "contact@generationcontenulocal.cd"
PHOTO_MAX_OCTETS = 5 * 1024 * 1024
PHOTO_TYPES = ("image/jpeg", "image/png")

# Aucune adresse électronique ni aucun numéro de téléphone dans le nom ou la présentation (règle du client). Un numéro :
# au moins 9 chiffres, séparés ou non par des espaces, points, tirets ou parenthèses (« +243 82 999 0005 », « 0999900057 ») ;
# une plage d'années (« 2015-2020 ») n'en compte que 8.
_EMAIL = re.compile(r"[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}", re.IGNORECASE)
_PHONE = re.compile(r"\+?\d[\d\s().\-]{7,}\d")


def _contient_contact(text: str) -> bool:
    if _EMAIL.search(text):
        return True
    return any(len(re.sub(r"\D", "", m.group(0))) >= 9 for m in _PHONE.finditer(text))


def _uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError):
        return None


def _photo_disponible(fiche: FicheEquipe) -> bool:
    document = fiche.photo
    return bool(document and document.is_usable and document.mime_type in PHOTO_TYPES)


def photo_url(fiche: FicheEquipe) -> str:
    # L'identifiant de la pièce change à chaque remplacement : l'adresse change aussi (pas de photo périmée en cache).
    return f"/api/v1/equipe/fiches/{fiche.id}/photo?v={fiche.photo_id}"


# --- Lecture publique -------------------------------------------------------------------------------------------------


def _public_fiche(fiche: FicheEquipe) -> dict:
    personne = None
    if fiche.personne_publiable:
        personne = {
            "nom": fiche.nom.strip(),
            "presentation": fiche.presentation.strip(),
            "photo_url": photo_url(fiche) if _photo_disponible(fiche) else None,
        }
    return {"id": str(fiche.id), "fonction": fiche.fonction, "personne": personne}


def _groupes(fiches: list[FicheEquipe]) -> list[dict]:
    """Fiches consécutives d'un même groupe réunies sous son sous-titre, dans l'ordre fixé par l'administration."""
    groupes: list[dict] = []
    for fiche in fiches:
        if not groupes or groupes[-1]["titre"] != fiche.groupe:
            groupes.append({"titre": fiche.groupe, "fiches": []})
        groupes[-1]["fiches"].append(_public_fiche(fiche))
    return groupes


def public_json() -> dict:
    fiches = list(FicheEquipe.objects.filter(est_visible=True).select_related("photo").order_by("ordre", "created_at"))
    return {
        "conseil": _groupes([f for f in fiches if f.section == Section.CONSEIL]),
        "equipe": _groupes([f for f in fiches if f.section == Section.EQUIPE]),
        "contact": CONTACT,
    }


def photo_publique(fiche_id) -> tuple[bytes, object]:
    """Photo d'une fiche visible dont l'accord écrit est enregistré ; 404 dans tous les autres cas, sans en dire la cause."""
    from core.storage import retrieve_decrypted_document

    pk = _uuid(fiche_id)
    fiche = FicheEquipe.objects.select_related("photo").filter(id=pk, est_visible=True).first() if pk else None
    if fiche is None or not fiche.personne_publiable or not _photo_disponible(fiche):
        raise NotFoundError("Photo introuvable.")
    return retrieve_decrypted_document(fiche.photo.storage_key), fiche.photo


# --- Administration ---------------------------------------------------------------------------------------------------

FIELDS = ("section", "groupe", "fonction", "nom", "presentation", "accord_ecrit_recu", "accord_ecrit_date", "est_visible", "ordre")


def _snapshot(fiche: FicheEquipe) -> dict:
    return {**{f: to_json_value(getattr(fiche, f)) for f in FIELDS}, "photo": str(fiche.photo_id) if fiche.photo_id else None}


def admin_json(fiche: FicheEquipe) -> dict:
    document = fiche.photo
    return {
        "id": str(fiche.id),
        "section": fiche.section,
        "section_label": Section(fiche.section).label,
        "groupe": fiche.groupe,
        "fonction": fiche.fonction,
        "nom": fiche.nom,
        "presentation": fiche.presentation,
        "accord_ecrit_recu": fiche.accord_ecrit_recu,
        "accord_ecrit_date": fiche.accord_ecrit_date,
        "est_visible": fiche.est_visible,
        "ordre": fiche.ordre,
        # Ce que le site public affiche : la personne (nom, photo, présentation) ou le seul intitulé de la fonction.
        "personne_publiee": fiche.est_visible and fiche.personne_publiable,
        "photo": (
            {
                "nom_fichier": document.original_name,
                "taille_octets": document.size_bytes,
                "utilisable": _photo_disponible(fiche),
                "publiee": fiche.est_visible and fiche.personne_publiable and _photo_disponible(fiche),
            }
            if document
            else None
        ),
        "updated_at": fiche.updated_at,
    }


def _ordered(section: str) -> list[FicheEquipe]:
    return list(FicheEquipe.objects.filter(section=section).order_by("ordre", "created_at"))


def list_admin() -> dict:
    fiches = FicheEquipe.objects.select_related("photo").order_by("section", "ordre", "created_at")
    groupes = {section: sorted({f.groupe for f in FicheEquipe.objects.filter(section=section) if f.groupe}) for section in Section.values}
    return {
        "items": [admin_json(f) for f in fiches],
        "sections": [{"value": s.value, "label": s.label} for s in Section],
        "groupes": groupes,
        "contact": CONTACT,
    }


def _get(fiche_id) -> FicheEquipe:
    pk = _uuid(fiche_id)
    fiche = FicheEquipe.objects.select_related("photo").filter(id=pk).first() if pk else None
    if fiche is None:
        raise NotFoundError("Fiche introuvable.")
    return fiche


def _check(fiche: FicheEquipe) -> None:
    errors: dict[str, list[str]] = {}
    for field in ("nom", "presentation", "fonction", "groupe"):
        if _contient_contact(getattr(fiche, field) or ""):
            errors[field] = ["Aucun numéro de téléphone ni aucune adresse électronique : le seul contact publié est " + CONTACT + "."]
    if fiche.accord_ecrit_recu and not fiche.accord_ecrit_date:
        errors["accordEcritDate"] = ["Indiquez la date de l'accord écrit."]
    if errors:
        raise ValidationError("Fiche non enregistrée.", errors)


def create(actor_id, data: dict) -> dict:
    section = data["section"]
    fiche = FicheEquipe(
        section=section,
        groupe=(data.get("groupe") or "").strip(),
        fonction=data["fonction"].strip(),
        nom=(data.get("nom") or "").strip(),
        presentation=(data.get("presentation") or "").strip(),
        accord_ecrit_recu=bool(data.get("accord_ecrit_recu")),
        accord_ecrit_date=data.get("accord_ecrit_date") if data.get("accord_ecrit_recu") else None,
        est_visible=data.get("est_visible", True),
        updated_by_id=actor_id,
    )
    _check(fiche)
    with transaction.atomic():
        last = FicheEquipe.objects.filter(section=section).aggregate(m=Max("ordre"))["m"]
        fiche.ordre = (last or 0) + 10
        fiche.save()
        write_audit_log(user_id=actor_id, action="equipe.create", resource_type="FicheEquipe", resource_id=fiche.id, after=_snapshot(fiche))
    return admin_json(_get(fiche.id))


def update(actor_id, fiche_id, data: dict) -> dict:
    fiche = _get(fiche_id)
    before = _snapshot(fiche)
    for field in ("groupe", "fonction", "nom", "presentation"):
        if field in data:
            setattr(fiche, field, (data[field] or "").strip())
    if not fiche.fonction:
        raise ValidationError("Fiche non enregistrée.", {"fonction": ["L'intitulé de la fonction est obligatoire."]})
    for field in ("accord_ecrit_recu", "accord_ecrit_date", "est_visible"):
        if field in data:
            setattr(fiche, field, data[field])
    if "section" in data and data["section"] != fiche.section:
        fiche.section = data["section"]
        last = FicheEquipe.objects.filter(section=fiche.section).aggregate(m=Max("ordre"))["m"]
        fiche.ordre = (last or 0) + 10
    # Accord retiré : la date ne vaut plus ; nom et photo cessent aussitôt d'être publiés.
    if not fiche.accord_ecrit_recu:
        fiche.accord_ecrit_date = None
    _check(fiche)
    fiche.updated_by_id = actor_id
    with transaction.atomic():
        fiche.save()
        write_audit_log(
            user_id=actor_id,
            action="equipe.update",
            resource_type="FicheEquipe",
            resource_id=fiche.id,
            before=before,
            after=_snapshot(fiche),
        )
    return admin_json(_get(fiche.id))


def delete(actor_id, fiche_id) -> None:
    fiche = _get(fiche_id)
    with transaction.atomic():
        write_audit_log(user_id=actor_id, action="equipe.delete", resource_type="FicheEquipe", resource_id=fiche.id, before=_snapshot(fiche))
        fiche.delete()


def move(actor_id, fiche_id, direction: str) -> dict:
    """Monte ou descend la fiche d'un rang dans sa section (ordres renumérotés 10, 20, 30...)."""
    fiche = _get(fiche_id)
    with transaction.atomic():
        fiches = _ordered(fiche.section)
        index = next(i for i, f in enumerate(fiches) if f.id == fiche.id)
        target = index - 1 if direction == "up" else index + 1
        if 0 <= target < len(fiches):
            fiches[index], fiches[target] = fiches[target], fiches[index]
        for position, item in enumerate(fiches, start=1):
            if item.ordre != position * 10:
                item.ordre = position * 10
                item.save(update_fields=["ordre", "updated_at"])
        write_audit_log(
            user_id=actor_id,
            action="equipe.move",
            resource_type="FicheEquipe",
            resource_id=fiche.id,
            after={"direction": direction, "ordre": [str(f.id) for f in fiches]},
        )
    return list_admin()


def attach_photo(actor_id, fiche_id, upload) -> dict:
    """Pipeline des documents (type réel, image réencodée, chiffrement, antivirus), en INTERNAL : jamais servie sans accord."""
    from documents.services import upload_document

    fiche = _get(fiche_id)
    if upload is None:
        raise ValidationError("Aucun fichier fourni.")
    if upload.size and upload.size > PHOTO_MAX_OCTETS:
        raise ValidationError("La photo dépasse 5 Mo.")
    data = upload.read()
    if len(data) > PHOTO_MAX_OCTETS:
        raise ValidationError("La photo dépasse 5 Mo.")
    if not (data.startswith(b"\xff\xd8\xff") or data.startswith(b"\x89PNG\r\n\x1a\n")):
        raise ValidationError("La photo doit être une image JPEG ou PNG.")
    document = upload_document(data, upload.name, actor_id, DocumentConfidentiality.INTERNAL)
    with transaction.atomic():
        before = {"photo": str(fiche.photo_id) if fiche.photo_id else None}
        fiche.photo = document
        fiche.updated_by_id = actor_id
        fiche.save(update_fields=["photo", "updated_by", "updated_at"])
        write_audit_log(
            user_id=actor_id,
            action="equipe.photo",
            resource_type="FicheEquipe",
            resource_id=fiche.id,
            before=before,
            after={"photo": str(document.id), "originalName": document.original_name},
        )
    return admin_json(_get(fiche.id))


def remove_photo(actor_id, fiche_id) -> dict:
    fiche = _get(fiche_id)
    if fiche.photo_id:
        with transaction.atomic():
            before = {"photo": str(fiche.photo_id)}
            fiche.photo = None
            fiche.updated_by_id = actor_id
            fiche.save(update_fields=["photo", "updated_by", "updated_at"])
            write_audit_log(user_id=actor_id, action="equipe.photo.remove", resource_type="FicheEquipe", resource_id=fiche.id, before=before)
    return admin_json(_get(fiche.id))
