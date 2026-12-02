"""
Services de la page « Carrières et engagement » (note GCL-SITE-2026-11-CAR) : dépôt public d'une candidature, espace de
l'équipe de recrutement (liste, filtres, dossier, pièces, statut, export CSV), conservation de douze mois.

Le dépôt reprend les protections des formulaires publics (`contact.services.guard_public_submission` : limite globale
par IP, preuve de travail ALTCHA, champ piège) et le téléversement sécurisé des pièces
(`documents.services.upload_document` : type réel, PDF reconstruit, chiffrement, antivirus). Chaque consultation d'un
dossier, chaque téléchargement de pièce et chaque export est journalisé (`core.audit`).
"""

from __future__ import annotations

import csv
import io
import logging
import secrets
import uuid
from datetime import datetime
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from appels_offres.models import Publication, Rubrique, TypePublication
from carrieres.models import Candidature, Disponibilite, Domaine, Statut, Voie, Zone
from contact.catalog import PROVINCES
from core.audit import write_audit_log
from core.enums import DocumentConfidentiality, NotificationChannel, NotificationType, UserStatus
from core.errors import ConflictError, NotFoundError, PayloadTooLargeError, ValidationError
from core.serialization import to_json_value

logger = logging.getLogger("carrieres")

PERMISSION = "carriere:review"
PREFIX = "CAR"
ADMIN_PATH = "/admin/carrieres"
KINSHASA = ZoneInfo("Africa/Kinshasa")
CAREER_EMAIL = "carriere@generationcontenulocal.cd"
DATA_PROTECTION_EMAIL = "protection.donnees@generationcontenulocal.cd"

# Pièces jointes : PDF uniquement, 10 Mo au plus chacune ; lettre de motivation d'une page au plus.
PIECE_MAX_BYTES = 10 * 1024 * 1024
LETTRE_MAX_PAGES = 1
PIECES = {
    "cv": ("cv", "CV à jour"),
    "lettre": ("lettre", "Lettre de motivation"),
    "resume": ("resume_recherche", "Résumé du sujet de recherche"),
}

# Type de publication d'une offre selon la voie choisie : obligatoire pour « Emploi — offre publiée », facultative pour
# un stage ou le Corps des Pionniers (appel à candidatures GCL-AC-PIONNIERS-2026, par exemple), absente sinon.
TYPE_OFFRE_PAR_VOIE = {
    Voie.EMPLOI_OFFRE: TypePublication.EMPLOI,
    Voie.STAGE: TypePublication.STAGE,
    Voie.PIONNIERS: TypePublication.VOLONTARIAT,
}


def max_piece_bytes() -> int:
    return min(PIECE_MAX_BYTES, settings.MAX_UPLOAD_SIZE_BYTES)


def fake_reference() -> str:
    return f"{PREFIX}-{timezone.now():%Y}-{secrets.token_hex(3).upper()}"


def plus_douze_mois(moment: datetime) -> datetime:
    try:
        return moment.replace(year=moment.year + 1)
    except ValueError:  # 29 février
        return moment.replace(year=moment.year + 1, day=28)


def _uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError):
        return None


# --- Offres en cours (publications CARRIERES de appels_offres) --------------------------------------------------------


def offre_ouverte(offre_id, voie: str) -> Publication:
    """Offre en ligne de la rubrique CARRIERES, non clôturée, du type attendu par la voie ; 400 sinon."""
    from appels_offres.services import EN_COURS, statut

    pk = _uuid(offre_id)
    attendu = TYPE_OFFRE_PAR_VOIE.get(voie)
    publication = Publication.objects.filter(id=pk, est_publie=True, rubrique=Rubrique.CARRIERES).first() if pk and attendu else None
    if publication is None or publication.type_publication != attendu or statut(publication) != EN_COURS:
        raise ValidationError("Cette offre n'est pas ouverte aux candidatures.", {"offre": ["Offre fermée ou inconnue."]})
    return publication


# --- Dépôt public -----------------------------------------------------------------------------------------------------


def _technical_owner():
    """Propriétaire technique des pièces : le premier administrateur actif (même règle que les signalements)."""
    from accounts.models import User

    return User.objects.filter(roles__role="ADMIN", status=UserStatus.ACTIVE).order_by("created_at").first()


def check_piece(slot: str, data: bytes) -> None:
    """PDF réel (signature du contenu, pas l'extension), 10 Mo au plus ; lettre : une page au plus."""
    from pypdf import PdfReader

    from core.storage import detect_mime

    label = PIECES[slot][1]
    if len(data) > max_piece_bytes():
        raise PayloadTooLargeError(f"{label} : 10 Mo au plus.")
    if detect_mime(data) != "application/pdf":
        raise ValidationError(f"{label} : joignez un fichier PDF.", {slot: ["PDF attendu."]})
    if slot == "lettre":
        try:
            pages = len(PdfReader(io.BytesIO(data)).pages)
        except Exception as exc:
            raise ValidationError(f"{label} : PDF illisible ou protégé.", {slot: ["PDF illisible."]}) from exc
        if pages > LETTRE_MAX_PAGES:
            raise ValidationError(f"{label} : une page au plus (le fichier en compte {pages}).", {slot: ["Une page au plus."]})


def _store(slot: str, data: bytes, name: str, owner_id: str):
    from documents.services import upload_document

    base = (name or f"{slot}.pdf").replace("/", "_").replace("\\", "_")[:200]
    return upload_document(data, base, owner_id, DocumentConfidentiality.CONFIDENTIAL)


def _recruiter_ids() -> list:
    from accounts.models import User
    from core.permissions import ROLE_PERMISSIONS

    roles = [role for role, perms in ROLE_PERMISSIONS.items() if PERMISSION in perms]
    return list(User.objects.filter(roles__role__in=roles, status=UserStatus.ACTIVE).values_list("id", flat=True).distinct())


def _acknowledge(candidature: Candidature) -> None:
    from notifications.services import enqueue_external_email

    lines = [
        f"Bonjour {candidature.prenom} {candidature.nom},",
        "",
        "Nous avons bien reçu votre candidature au Programme Génération Contenu Local.",
        "",
        f"Référence de votre candidature : {candidature.reference}",
        f"Voie choisie : {Voie(candidature.voie).label}",
    ]
    if candidature.offre_intitule:
        lines.append(f"Offre : {candidature.offre_intitule} ({candidature.offre_reference})")
    lines += [""]
    if candidature.voie == Voie.EMPLOI_OFFRE:
        lines.append("Nous vous répondrons sous quinze jours ouvrés.")
    else:
        lines.append(
            "Votre candidature est conservée douze mois dans notre vivier de talents ; nous vous contactons dès qu'une "
            "mission correspond à votre profil."
        )
    lines += [
        "",
        "Aucun frais, jamais : le Programme ne demande aucune somme d'argent pour un recrutement, un stage ou une "
        "inscription. Toute demande de ce type est une fraude : signalez-la sur la page « Transparence et équité » ou au "
        "+243 82 999 0005.",
        "",
        f"Pour toute question : {CAREER_EMAIL}. Vos données personnelles : {DATA_PROTECTION_EMAIL}.",
        "",
        "L'Incubateur Génération Contenu Local (IGCL-ASBL)",
    ]
    enqueue_external_email(email=candidature.email, title="Votre candidature a bien été reçue", body="\n".join(lines))


def _notify_team(candidature: Candidature) -> None:
    """Courriel à la boîte de recrutement et notification aux comptes autorisés : jamais l'identité du candidat."""
    from contact.services import _notify_team as notify_by_email
    from notifications.services import enqueue_notification

    link = f"{ADMIN_PATH}?id={candidature.id}"
    notify_by_email(
        candidature.routed_to,
        f"[Carrières] {Voie(candidature.voie).label} · {candidature.reference}",
        [
            ("Référence", candidature.reference),
            ("Voie", Voie(candidature.voie).label),
            ("Offre", f"{candidature.offre_intitule} ({candidature.offre_reference})" if candidature.offre_reference else ""),
            ("Domaine de compétence", Domaine(candidature.domaine).label),
            ("Zone", Zone(candidature.zone).label),
            ("Disponibilité", Disponibilite(candidature.disponibilite).label),
        ],
        link,
    )
    for user_id in _recruiter_ids():
        enqueue_notification(
            user_id=user_id,
            type=NotificationType.STATUS_CHANGED,
            channel=NotificationChannel.IN_APP,
            title="Nouvelle candidature (Carrières et engagement)",
            body=f"Candidature {candidature.reference} : {Voie(candidature.voie).label}.",
            metadata={"link": link},
        )


def submit(data: dict, files: dict[str, tuple[bytes, str]]) -> Candidature:
    """`files` : {"cv": (contenu, nom), "lettre": ..., "resume": ... (facultatif)} ; pièces vérifiées avant tout stockage."""
    from contact.catalog import CAREER_ROUTING_CODE, RoutingScope
    from contact.services import client_ip, hash_ip, routing_email

    for slot in ("cv", "lettre"):
        if slot not in files:
            raise ValidationError(f"{PIECES[slot][1]} : pièce obligatoire.", {slot: ["Pièce obligatoire."]})
    for slot, (content, _name) in files.items():
        check_piece(slot, content)
    voie = data["voie"]
    offre = None
    if data.get("offre"):
        offre = offre_ouverte(data["offre"], voie)
    elif voie == Voie.EMPLOI_OFFRE:
        raise ValidationError("Choisissez l'offre à laquelle vous répondez.", {"offre": ["Offre obligatoire."]})
    owner = _technical_owner()
    if owner is None:
        raise ConflictError(f"Les candidatures ne peuvent pas être reçues pour le moment. Écrivez à {CAREER_EMAIL}.")
    now = timezone.now()
    with transaction.atomic():
        documents = {slot: _store(slot, content, name, str(owner.id)) for slot, (content, name) in files.items()}
        candidature = None
        for _ in range(5):
            try:
                with transaction.atomic():
                    candidature = Candidature.objects.create(
                        reference=fake_reference(),
                        voie=voie,
                        offre=offre,
                        offre_reference=offre.reference if offre else "",
                        offre_intitule=offre.objet if offre else "",
                        nom=data["nom"],
                        post_nom=data.get("post_nom") or "",
                        prenom=data["prenom"],
                        telephone=data["telephone"],
                        whatsapp=data.get("whatsapp") or "",
                        email=data["email"],
                        ville=data["ville"],
                        province=data["province"],
                        zone=data["zone"],
                        domaine=data["domaine"],
                        domaine_precision=(data.get("domaine_precision") or "") if data["domaine"] == Domaine.AUTRE else "",
                        disponibilite=data["disponibilite"],
                        cv=documents["cv"],
                        lettre=documents["lettre"],
                        resume_recherche=documents.get("resume"),
                        consentement_le=now,
                        conservation_jusqu_au=plus_douze_mois(now),
                        ip_hash=hash_ip(client_ip()),
                        routed_to=routing_email(RoutingScope.FORM, CAREER_ROUTING_CODE),
                    )
                break
            except IntegrityError:
                continue
        if candidature is None:
            raise ConflictError("Référence indisponible, veuillez réessayer.")
        write_audit_log(
            user_id=None,
            action="carriere.candidature.submit",
            resource_type="Candidature",
            resource_id=candidature.id,
            after={"reference": candidature.reference, "voie": voie, "offre": candidature.offre_reference},
        )
        _notify_team(candidature)
        _acknowledge(candidature)
    return candidature


# --- Espace de l'équipe de recrutement ----------------------------------------------------------------------------------


def referentiels() -> dict:
    def choices(enum):
        return [{"value": c.value, "label": c.label} for c in enum]

    return {
        "voies": choices(Voie),
        "zones": choices(Zone),
        "domaines": choices(Domaine),
        "disponibilites": choices(Disponibilite),
        "statuts": choices(Statut),
        "provinces": list(PROVINCES),
    }


def _piece_json(document) -> dict | None:
    if document is None:
        return None
    return {
        "nom": document.original_name,
        "taille_octets": document.size_bytes,
        "scan_status": document.scan_status,
        "disponible": document.is_usable,
    }


def summary_json(c: Candidature) -> dict:
    anonyme = c.anonymise_le is not None
    return {
        "id": str(c.id),
        "reference": c.reference,
        "voie": c.voie,
        "voie_label": Voie(c.voie).label,
        "offre_id": str(c.offre_id) if c.offre_id else None,
        "offre_reference": c.offre_reference,
        "offre_intitule": c.offre_intitule,
        "nom_complet": "" if anonyme else " ".join(p for p in (c.nom, c.post_nom, c.prenom) if p),
        "province": c.province,
        "zone": c.zone,
        "zone_label": Zone(c.zone).label,
        "domaine": c.domaine,
        "domaine_label": Domaine(c.domaine).label,
        "disponibilite": c.disponibilite,
        "disponibilite_label": Disponibilite(c.disponibilite).label,
        "statut": c.statut,
        "statut_label": Statut(c.statut).label,
        "pieces": [slot for slot, (field, _) in PIECES.items() if getattr(c, f"{field}_id")],
        "conservation_jusqu_au": to_json_value(c.conservation_jusqu_au),
        "anonymise_le": to_json_value(c.anonymise_le),
        "created_at": to_json_value(c.created_at),
    }


def detail_json(c: Candidature) -> dict:
    data = summary_json(c)
    data.update(
        {
            "nom": c.nom,
            "post_nom": c.post_nom,
            "prenom": c.prenom,
            "telephone": c.telephone,
            "whatsapp": c.whatsapp,
            "email": c.email,
            "ville": c.ville,
            "domaine_precision": c.domaine_precision,
            "notes_internes": c.notes_internes,
            "consentement_le": to_json_value(c.consentement_le),
            "accord_renouvele_le": to_json_value(c.accord_renouvele_le),
            "routed_to": c.routed_to,
            "fichiers": {slot: _piece_json(getattr(c, field)) for slot, (field, _) in PIECES.items()},
            "updated_at": to_json_value(c.updated_at),
        }
    )
    return data


def _filtered(params):
    qs = Candidature.objects.all()
    voie, offre, statut_, zone, q = (params.get(k) or "" for k in ("voie", "offre", "statut", "zone", "q"))
    if voie:
        if voie not in Voie.values:
            raise ValidationError("Voie inconnue.")
        qs = qs.filter(voie=voie)
    if offre:
        pk = _uuid(offre)
        if pk is None:
            raise ValidationError("Offre inconnue.")
        qs = qs.filter(offre_id=pk)
    if statut_:
        if statut_ not in Statut.values:
            raise ValidationError("Statut inconnu.")
        qs = qs.filter(statut=statut_)
    if zone:
        if zone not in Zone.values:
            raise ValidationError("Zone inconnue.")
        qs = qs.filter(zone=zone)
    q = q.strip()[:120]
    if q:
        qs = qs.filter(
            Q(reference__icontains=q) | Q(nom__icontains=q) | Q(post_nom__icontains=q) | Q(prenom__icontains=q) | Q(email__icontains=q)
        )
    return qs


def offres_candidatures() -> list[dict]:
    """Offres de la rubrique CARRIERES ayant reçu des candidatures, ou en ligne : choix du filtre « par offre »."""
    ids = set(Candidature.objects.exclude(offre_id=None).values_list("offre_id", flat=True))
    qs = Publication.objects.filter(rubrique=Rubrique.CARRIERES).filter(Q(id__in=ids) | Q(est_publie=True))
    return [{"id": str(p.id), "reference": p.reference, "intitule": p.objet} for p in qs.order_by("-date_publication")]


LIST_LIMIT = 500


def list_admin(params) -> dict:
    qs = _filtered(params)
    return {
        "items": [summary_json(c) for c in qs[:LIST_LIMIT]],
        "total": qs.count(),
        "offres": offres_candidatures(),
        "referentiels": referentiels(),
    }


def _get(candidature_id) -> Candidature:
    pk = _uuid(candidature_id)
    candidature = Candidature.objects.select_related("cv", "lettre", "resume_recherche").filter(id=pk).first() if pk else None
    if candidature is None:
        raise NotFoundError("Candidature introuvable.")
    return candidature


def detail(candidature_id, user_id) -> dict:
    candidature = _get(candidature_id)
    write_audit_log(user_id=user_id, action="carriere.candidature.view", resource_type="Candidature", resource_id=candidature.id)
    return detail_json(candidature)


def update(candidature_id, data: dict, user_id) -> dict:
    candidature = _get(candidature_id)
    if candidature.anonymise_le:
        raise ConflictError("Cette candidature a été anonymisée (durée de conservation écoulée).")
    before = {"statut": candidature.statut, "conservation_jusqu_au": to_json_value(candidature.conservation_jusqu_au)}
    if "statut" in data:
        candidature.statut = data["statut"]
    if "notes_internes" in data:
        candidature.notes_internes = data["notes_internes"]
    if data.get("renouveler_accord"):
        # Nouvel accord du candidat (recueilli par écrit par l'équipe) : douze mois de plus à compter d'aujourd'hui.
        now = timezone.now()
        candidature.accord_renouvele_le = now
        candidature.conservation_jusqu_au = plus_douze_mois(now)
    candidature.save()
    write_audit_log(
        user_id=user_id,
        action="carriere.candidature.update",
        resource_type="Candidature",
        resource_id=candidature.id,
        before=before,
        after={
            "statut": candidature.statut,
            "conservation_jusqu_au": to_json_value(candidature.conservation_jusqu_au),
            "accord_renouvele": bool(data.get("renouveler_accord")),
        },
    )
    return detail_json(candidature)


def piece(candidature_id, slot: str, user_id) -> tuple[bytes, object]:
    from core.storage import retrieve_decrypted_document

    if slot not in PIECES:
        raise NotFoundError("Pièce introuvable.")
    candidature = _get(candidature_id)
    document = getattr(candidature, PIECES[slot][0])
    if document is None:
        raise NotFoundError("Pièce introuvable.")
    if not document.is_usable:
        raise ConflictError("La pièce est en cours d'analyse antivirale ou a été bloquée.")
    write_audit_log(
        user_id=user_id,
        action="carriere.candidature.piece",
        resource_type="Candidature",
        resource_id=candidature.id,
        after={"piece": slot},
    )
    return retrieve_decrypted_document(document.storage_key), document


def _csv_cell(value) -> str:
    """Neutralise l'injection de formules (=, +, -, @) à l'ouverture dans un tableur."""
    text = "" if value is None else str(value)
    return f"'{text}" if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


def _local(moment) -> str:
    return moment.astimezone(KINSHASA).strftime("%Y-%m-%d %H:%M") if moment else ""


def export_csv(params, user_id) -> bytes:
    qs = list(_filtered(params))
    header = [
        "Référence",
        "Date de dépôt",
        "Voie",
        "Offre (référence)",
        "Offre (intitulé)",
        "Nom",
        "Post-nom",
        "Prénom",
        "Téléphone",
        "WhatsApp",
        "Adresse électronique",
        "Ville",
        "Province",
        "Zone",
        "Domaine de compétence principal",
        "Précision du domaine",
        "Disponibilité",
        "Résumé du sujet de recherche",
        "Statut",
        "Conservation jusqu'au",
        "Anonymisée le",
    ]
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";", lineterminator="\r\n")
    writer.writerow(header)
    for c in qs:
        writer.writerow(
            [
                _csv_cell(v)
                for v in (
                    c.reference,
                    _local(c.created_at),
                    Voie(c.voie).label,
                    c.offre_reference,
                    c.offre_intitule,
                    c.nom,
                    c.post_nom,
                    c.prenom,
                    c.telephone,
                    c.whatsapp,
                    c.email,
                    c.ville,
                    c.province,
                    Zone(c.zone).label,
                    Domaine(c.domaine).label,
                    c.domaine_precision,
                    Disponibilite(c.disponibilite).label,
                    "Oui" if c.resume_recherche_id else "Non",
                    Statut(c.statut).label,
                    _local(c.conservation_jusqu_au)[:10],
                    _local(c.anonymise_le)[:10],
                )
            ]
        )
    write_audit_log(
        user_id=user_id,
        action="carriere.candidature.export",
        resource_type="Candidature",
        after={"count": len(qs), "filters": {k: params.get(k) for k in ("voie", "offre", "statut", "zone", "q") if params.get(k)}},
    )
    return ("﻿" + buffer.getvalue()).encode("utf-8")


# --- Conservation -------------------------------------------------------------------------------------------------------


def purge_expired(now=None) -> int:
    """
    Douze mois après le dépôt (ou après le dernier accord renouvelé) : CV, lettre et résumé supprimés du stockage et de
    la base ; nom, coordonnées, ville, précision du domaine et notes effacés. Idempotente.
    """
    from core.storage import delete_stored_document
    from documents.models import Document

    now = now or timezone.now()
    expired = list(
        Candidature.objects.select_related("cv", "lettre", "resume_recherche").filter(conservation_jusqu_au__lte=now, anonymise_le__isnull=True)
    )
    for c in expired:
        documents = [d for d in (c.cv, c.lettre, c.resume_recherche) if d is not None]
        with transaction.atomic():
            Candidature.objects.filter(id=c.id).update(
                nom="",
                post_nom="",
                prenom="",
                telephone="",
                whatsapp="",
                email="",
                ville="",
                domaine_precision="",
                notes_internes="",
                ip_hash="",
                cv=None,
                lettre=None,
                resume_recherche=None,
                anonymise_le=now,
            )
            Document.objects.filter(id__in=[d.id for d in documents]).delete()
            write_audit_log(
                user_id=None,
                action="carriere.candidature.purge",
                resource_type="Candidature",
                resource_id=c.id,
                after={"pieces_supprimees": len(documents)},
            )
        for document in documents:
            try:
                delete_stored_document(document.storage_key)
            except Exception:  # stockage indisponible : l'objet chiffré reste illisible sans sa ligne ni sa clé
                logger.warning("Suppression d'une pièce de candidature impossible", extra={"documentId": str(document.id)})
    return len(expired)
