"""
Back-office documentaire (note GCL-SITE-2026-11-DOC, chapitres 5, 6, 9 et 11) : fiches, dépôt des versions, cycle de vie,
droits, journal, notifications.

Toutes les actions sont inscrites au journal d'audit de la plateforme (`core.audit.write_audit_log`) : ajout seul imposé
par la base (déclencheur `audit_logs_no_update_delete`), lignes chaînées par HMAC (toute modification casse la chaîne,
vérifiable par `core.audit.verify_chain`). Les actions du module portent le préfixe `gd.` ; le journal n'est jamais
purgé par l'application (conservation d'au moins un an, chapitre 11).
"""

import logging

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from core.audit import write_audit_log
from core.errors import ConflictError, ForbiddenError, NotFoundError, PayloadTooLargeError, ValidationError
from gestion_documentaire import access, pdf, references
from gestion_documentaire.access import Lecteur
from gestion_documentaire.models import (
    DesignationNominative,
    EffetNominatif,
    Espace,
    Famille,
    FicheDocument,
    Instance,
    Niveau,
    Profil,
    Rubrique,
    Statut,
    VersionDocument,
)

logger = logging.getLogger("documents")

RESOURCE = "FicheDocument"
RESOURCE_VERSION = "VersionDocument"
MO = 1024 * 1024
TAILLES_AUTORISEES = (10, 40)
DOCX_MIMES = ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/zip")

# Transitions permises (chapitre 6). « Remplacé » est automatique, à l'adoption de la version suivante.
TRANSITIONS: dict[str, set[str]] = {
    Statut.BROUILLON: {Statut.PROJET},
    Statut.PROJET: {Statut.ADOPTE, Statut.BROUILLON},
    Statut.ADOPTE: {Statut.ABROGE},
    Statut.REMPLACE: set(),
    Statut.ABROGE: set(),
}


def journal(action: str, *, user_id=None, fiche: FicheDocument | None = None, version: VersionDocument | None = None, **details):
    after = {"reference": fiche.reference if fiche else None, **({"version": version.numero} if version else {}), **details}
    write_audit_log(
        action=f"gd.{action}",
        resource_type=RESOURCE_VERSION if version else RESOURCE,
        resource_id=(version.id if version else (fiche.id if fiche else None)),
        user_id=user_id,
        after=after,
    )


# --- Fiches --------------------------------------------------------------------------------------------------------------


def _verifier_listes(data: dict) -> None:
    for champ, valeurs in (("espaces", Espace.values), ("profils_autorises", Profil.values), ("profils_exclus", Profil.values)):
        inconnus = [v for v in data.get(champ, []) or [] if v not in valeurs]
        if inconnus:
            raise ValidationError(f"Valeur inconnue pour {champ} : " + ", ".join(inconnus))
    for v in data.get("lecture_profils", []) or []:
        if v not in Profil.values:
            raise ValidationError(f"Profil inconnu : {v}")
    if Profil.F4 in (data.get("profils_autorises") or []) and data.get("niveau") == Niveau.STRICT:
        raise ValidationError("F4 ne peut pas être autorisé sur un document strictement confidentiel.")


def creer_fiche(lecteur: Lecteur, data: dict) -> FicheDocument:
    if not lecteur.est_secretariat:
        raise ForbiddenError("Seul le Secrétariat Général crée les fiches.")
    reference = references.valider_reference(data["reference"])
    _verifier_listes(data)
    if data["famille"] not in Famille.values or data["rubrique"] not in Rubrique.values or data["niveau"] not in Niveau.values:
        raise ValidationError("Famille, rubrique ou niveau inconnu.")
    if data["instance_adoption"] not in Instance.values:
        raise ValidationError("Instance d'adoption inconnue.")
    if FicheDocument.objects.filter(reference=reference).exists():
        journal("fiche.reference-refusee", user_id=lecteur.user_id, reference_demandee=reference)
        raise ConflictError("Cette référence existe déjà : une référence n'est jamais réutilisée, même abrogée.")
    champs = {k: data[k] for k in _CHAMPS_FICHE if k in data}
    try:
        with transaction.atomic():
            fiche = FicheDocument.objects.create(reference=reference, cree_par_id=lecteur.user_id, **champs)
            journal("fiche.creation", user_id=lecteur.user_id, fiche=fiche, niveau=fiche.niveau, espaces=fiche.espaces)
    except IntegrityError as exc:
        raise ConflictError("Cette référence existe déjà : une référence n'est jamais réutilisée, même abrogée.") from exc
    return fiche


_CHAMPS_FICHE = (
    "titre",
    "famille",
    "rubrique",
    "niveau",
    "espaces",
    "proprietaire",
    "instance_adoption",
    "resume_public",
    "mots_cles",
    "prochaine_revision",
    "lecture_obligatoire",
    "lecture_profils",
    "version_prevue",
)


def modifier_fiche(lecteur: Lecteur, fiche: FicheDocument, data: dict) -> FicheDocument:
    if not lecteur.est_secretariat:
        raise ForbiddenError("Seul le Secrétariat Général modifie les fiches.")
    if "reference" in data and references.normaliser(data["reference"]) != fiche.reference:
        raise ValidationError("La référence n'est pas modifiable après la création.")
    _verifier_listes({**data, "niveau": data.get("niveau", fiche.niveau), "profils_autorises": fiche.profils_autorises})
    avant = {k: _json(getattr(fiche, k)) for k in _CHAMPS_FICHE if k in data}
    for k in _CHAMPS_FICHE:
        if k in data:
            setattr(fiche, k, data[k])
    if "taille_max_mo" in data:
        if data["taille_max_mo"] not in TAILLES_AUTORISEES:
            raise ValidationError("Taille maximale : 10 Mo, ou 40 Mo sur décision du Secrétariat Général.")
        if data["taille_max_mo"] == 40 and not (data.get("decision_taille") or "").strip():
            raise ValidationError("Indiquez la décision du Secrétariat Général qui autorise 40 Mo (document illustré).")
        avant["taille_max_mo"] = fiche.taille_max_mo
        fiche.taille_max_mo = data["taille_max_mo"]
        fiche.decision_taille = (data.get("decision_taille") or "").strip()
    with transaction.atomic():
        fiche.save()
        journal("fiche.modification", user_id=lecteur.user_id, fiche=fiche, avant=avant, apres={k: _json(getattr(fiche, k)) for k in avant})
    return fiche


def _json(valeur):
    return valeur.isoformat() if hasattr(valeur, "isoformat") else valeur


def regler_droits(lecteur: Lecteur, fiche: FicheDocument, data: dict) -> FicheDocument:
    """Profils autorisés ou exclus et liste nominative (Secrétariat Général ; F4 pour les droits)."""
    if not (lecteur.est_secretariat or lecteur.est_f4):
        raise ForbiddenError("Droits réglés par le Secrétariat Général ou par F4.")
    _verifier_listes(
        {"profils_autorises": data.get("profils_autorises", []), "profils_exclus": data.get("profils_exclus", []), "niveau": fiche.niveau}
    )
    from accounts.models import User

    nominatifs = data.get("nominatifs", None)
    if nominatifs is not None:
        ids = [str(n["user_id"]) for n in nominatifs]
        if len(ids) != len(set(ids)):
            raise ValidationError("Une personne figure deux fois dans la liste nominative.")
        comptes = {str(u.id): u for u in User.objects.filter(id__in=ids).prefetch_related("roles")}
        for n in nominatifs:
            compte = comptes.get(str(n["user_id"]))
            if compte is None:
                raise ValidationError("Compte inconnu dans la liste nominative.")
            if n["effet"] not in EffetNominatif.values:
                raise ValidationError("Effet inconnu dans la liste nominative.")
            roles = {r.role for r in compte.roles.all()}
            if n["effet"] != EffetNominatif.EXCLU and access.ROLE_F4 in roles and fiche.niveau == Niveau.STRICT:
                raise ValidationError("L'administrateur technique (F4) ne peut pas être désigné sur un document strictement confidentiel.")
            if lecteur.est_f4 and str(compte.id) == lecteur.user_id and n["effet"] != EffetNominatif.EXCLU:
                raise ForbiddenError("F4 ne peut pas se désigner lui-même.")
    avant = {
        "profils_autorises": fiche.profils_autorises,
        "profils_exclus": fiche.profils_exclus,
        "nominatifs": sorted(f"{u}:{e}" for u, e in fiche.designations.values_list("user_id", "effet")),
    }
    with transaction.atomic():
        if "profils_autorises" in data:
            fiche.profils_autorises = list(dict.fromkeys(data["profils_autorises"]))
        if "profils_exclus" in data:
            fiche.profils_exclus = list(dict.fromkeys(data["profils_exclus"]))
        fiche.save(update_fields=["profils_autorises", "profils_exclus", "modifie_le"])
        if nominatifs is not None:
            fiche.designations.all().delete()
            DesignationNominative.objects.bulk_create(
                [DesignationNominative(fiche=fiche, user_id=n["user_id"], effet=n["effet"], designe_par_id=lecteur.user_id) for n in nominatifs]
            )
        apres = {
            "profils_autorises": fiche.profils_autorises,
            "profils_exclus": fiche.profils_exclus,
            "nominatifs": sorted(f"{u}:{e}" for u, e in fiche.designations.values_list("user_id", "effet")),
        }
        journal("droits.modification", user_id=lecteur.user_id, fiche=fiche, avant=avant, apres=apres)
    return fiche


def regler_titulaires(lecteur: Lecteur, fiche: FicheDocument, user_ids: list[str]) -> FicheDocument:
    if not (lecteur.est_secretariat or lecteur.est_f4):
        raise ForbiddenError("Titulaires réglés par le Secrétariat Général ou par F4.")
    from accounts.models import User

    comptes = list(User.objects.filter(id__in=user_ids))
    if len(comptes) != len(set(map(str, user_ids))):
        raise ValidationError("Compte inconnu parmi les titulaires.")
    with transaction.atomic():
        avant = sorted(str(i) for i in fiche.titulaires.values_list("id", flat=True))
        fiche.titulaires.set(comptes)
        journal("droits.titulaires", user_id=lecteur.user_id, fiche=fiche, avant=avant, apres=sorted(str(c.id) for c in comptes))
    return fiche


# --- Versions ------------------------------------------------------------------------------------------------------------

# Propriétaire technique des pièces du module (`documents.Document.owner`) : compte désactivé, sans rôle ni connexion
# possible. La personne qui dépose est inscrite sur la version (`depose_par`) et au journal ; les pièces ne dépendent
# ainsi d'aucun compte nominatif (la suppression ou la désactivation d'un compte ne touche jamais un fichier publié).
COMPTE_SYSTEME_EMAIL = "registre-documentaire@systeme.invalid"


def compte_systeme():
    import secrets

    from accounts.models import User
    from core.crypto import hash_password
    from core.enums import UserStatus

    user = User.objects.filter(email=COMPTE_SYSTEME_EMAIL).first()
    if user is None:
        user = User.objects.create(
            email=COMPTE_SYSTEME_EMAIL,
            full_name="Registre documentaire (compte technique)",
            password_hash=hash_password(secrets.token_urlsafe(32)),
            status=UserStatus.DISABLED,
        )
    return user


def deposer_version(
    lecteur: Lecteur,
    fiche: FicheDocument,
    *,
    numero: str,
    pdf_bytes: bytes,
    pdf_nom: str,
    source_bytes: bytes | None = None,
    source_nom: str = "",
    notes: str = "",
    statut: str = Statut.BROUILLON,
    date_adoption=None,
    deliberation: str = "",
    date_entree_vigueur=None,
) -> VersionDocument:
    """
    Dépôt d'une version (chapitre 5.1) : PDF obligatoire (10 Mo, ou 40 Mo sur décision), source Word facultative.
    Statut initial : brouillon (propriétaire ou Secrétariat Général), projet (Secrétariat Général) ou remplacé (reprise
    des anciennes versions du registre, Secrétariat Général, numéro inférieur à une version existante).
    """
    from documents.services import upload_document

    est_titulaire = bool(lecteur.user_id and fiche.titulaires.filter(id=lecteur.user_id).exists())
    if not (lecteur.est_secretariat or (est_titulaire and statut == Statut.BROUILLON)):
        raise ForbiddenError("Dépôt réservé au Secrétariat Général (le propriétaire dépose un brouillon).")
    if statut not in (Statut.BROUILLON, Statut.PROJET, Statut.REMPLACE):
        raise ValidationError("Statut initial : brouillon, projet ou remplacé (reprise d'une ancienne version).")
    numero = references.normaliser_version(numero)
    ordre = references.ordre_version(numero)
    if not pdf_bytes or not pdf_bytes.startswith(b"%PDF"):
        raise ValidationError("Le fichier PDF est obligatoire (format PDF, PDF/A conseillé).")
    if len(pdf_bytes) > fiche.taille_max_mo * MO:
        raise PayloadTooLargeError(f"PDF trop volumineux : {fiche.taille_max_mo} Mo au plus pour ce document.")
    if source_bytes is not None:
        if not source_nom.lower().endswith(".docx"):
            raise ValidationError("La source doit être un fichier Word (.docx).")
        if len(source_bytes) > settings.MAX_UPLOAD_SIZE_BYTES:
            raise PayloadTooLargeError("Fichier source trop volumineux.")
    existantes = list(fiche.versions.all())
    if any(v.numero == numero for v in existantes):
        raise ConflictError(f"La version {numero} existe déjà : un fichier déposé n'est jamais remplacé, déposez une version suivante.")
    max_ordre = max((v.ordre for v in existantes), default=-1)
    if statut == Statut.REMPLACE:
        if ordre >= max_ordre:
            raise ValidationError("Une version reprise au statut « remplacé » doit précéder une version existante.")
    elif ordre <= max_ordre:
        raise ValidationError("Le numéro de version doit être supérieur aux versions existantes (règle X.Y).")
    pages, texte = pdf.analyser(pdf_bytes)
    confidentiality = "CONFIDENTIAL" if fiche.niveau in (Niveau.CONFIDENTIEL, Niveau.STRICT) else "INTERNAL"
    proprietaire = compte_systeme().id
    piece_pdf = upload_document(pdf_bytes, pdf_nom or f"{fiche.reference}_v{numero}.pdf", proprietaire, confidentiality)
    piece_source = None
    if source_bytes is not None:
        piece_source = upload_document(source_bytes, source_nom, proprietaire, "CONFIDENTIAL")
        if piece_source.mime_type not in DOCX_MIMES:
            raise ValidationError("La source doit être un fichier Word (.docx).")
    with transaction.atomic():
        precedente = next((v for v in sorted(existantes, key=lambda v: -v.ordre) if v.ordre < ordre), None)
        version = VersionDocument.objects.create(
            fiche=fiche,
            numero=numero,
            ordre=ordre,
            statut=statut,
            pdf=piece_pdf,
            source=piece_source,
            empreinte=piece_pdf.checksum_sha256,
            pages=pages,
            taille=piece_pdf.size_bytes,
            notes_de_version=notes,
            texte=texte,
            remplace=precedente if statut != Statut.REMPLACE else None,
            date_adoption=date_adoption if statut == Statut.REMPLACE else None,
            deliberation=deliberation if statut == Statut.REMPLACE else "",
            date_entree_vigueur=date_entree_vigueur if statut == Statut.REMPLACE else None,
            depose_par_id=lecteur.user_id,
            statut_modifie_le=timezone.now(),
        )
        if fiche.fichier_attendu:
            fiche.fichier_attendu = False
            fiche.save(update_fields=["fichier_attendu", "modifie_le"])
        journal(
            "version.depot",
            user_id=lecteur.user_id,
            fiche=fiche,
            version=version,
            statut=statut,
            empreinte=version.empreinte,
            pages=pages,
            taille=version.taille,
            source=bool(piece_source),
        )
    return version


def changer_statut(
    lecteur: Lecteur,
    version: VersionDocument,
    statut: str,
    *,
    date_adoption=None,
    deliberation: str = "",
    date_entree_vigueur=None,
) -> VersionDocument:
    """Cycle de vie (chapitre 6), piloté par le Secrétariat Général ; adoption : la version adoptée précédente passe à
    « remplacé » (un seul adopté par référence), notifications et relance des accusés de lecture."""
    if not lecteur.est_secretariat:
        raise ForbiddenError("Le cycle de vie est piloté par le Secrétariat Général.")
    version = VersionDocument.objects.select_related("fiche").get(pk=version.pk)  # statut relu en base
    if statut not in TRANSITIONS.get(version.statut, set()):
        raise ConflictError(
            f"Passage de « {Statut(version.statut).label} » à « {Statut(statut).label if statut in Statut.values else statut} » impossible."
        )
    deliberation = (deliberation or "").strip().upper()
    if statut in (Statut.ADOPTE, Statut.ABROGE):
        if not deliberation:
            raise ValidationError("Indiquez la délibération (GCL/CA/DEL/AAAA/NN) ou le procès-verbal.")
        if not references.DELIBERATION.match(deliberation):
            raise ValidationError("Délibération attendue au format GCL/CA/DEL/AAAA/NN ou GCL/[INSTANCE]/PV/AAAA/NN.")
    if statut == Statut.ADOPTE:
        if date_adoption is None:
            raise ValidationError("Indiquez la date d'adoption.")
        if version.numero == references.VERSION_SANS_NUMERO:
            raise ValidationError("Un document adopté porte un numéro de version X.Y : déposez la version adoptée avec son numéro.")
    fiche = version.fiche
    remplacee = None
    with transaction.atomic():
        version = VersionDocument.objects.select_for_update().get(pk=version.pk)
        avant = version.statut
        if statut == Statut.ADOPTE:
            remplacee = VersionDocument.objects.select_for_update().filter(fiche=fiche, statut=Statut.ADOPTE).first()
            if remplacee is not None:
                if remplacee.ordre > version.ordre:
                    raise ConflictError("Une version plus récente est déjà adoptée.")
                remplacee.statut = Statut.REMPLACE
                remplacee.remplacee_par = version
                remplacee.statut_modifie_le = timezone.now()
                remplacee.save(update_fields=["statut", "remplacee_par", "statut_modifie_le"])
                journal("version.remplacee", user_id=lecteur.user_id, fiche=fiche, version=remplacee, remplacee_par=version.numero)
            version.date_adoption = date_adoption
            version.deliberation = deliberation
            version.date_entree_vigueur = date_entree_vigueur or date_adoption
            if remplacee is not None:
                version.remplace = remplacee
        elif statut == Statut.ABROGE:
            version.deliberation = version.deliberation or deliberation
        version.statut = statut
        version.statut_modifie_le = timezone.now()
        version.save()
        journal(
            "version.statut",
            user_id=lecteur.user_id,
            fiche=fiche,
            version=version,
            avant=avant,
            apres=statut,
            deliberation=deliberation or None,
            date_adoption=_json(date_adoption) if date_adoption else None,
        )
        if statut == Statut.ADOPTE:
            from gestion_documentaire import notifications

            notifications.annoncer_adoption(fiche, version, remplacee)
    return version


# --- Accès et journal des consultations ----------------------------------------------------------------------------------


def trouver_fiche(reference: str) -> FicheDocument:
    fiche = FicheDocument.objects.filter(reference=references.normaliser(reference)).first()
    if fiche is None:
        raise NotFoundError("Document inconnu.")
    return fiche


def trouver_version(fiche: FicheDocument, numero: str) -> VersionDocument:
    version = fiche.versions.filter(numero=references.normaliser_version(numero)).first()
    if version is None:
        raise NotFoundError("Version inconnue.")
    return version


def refuser(lecteur: Lecteur, fiche: FicheDocument, version: VersionDocument | None, decision, operation: str):
    """Refus d'accès au contenu : journalisé pour toute personne connectée (recette 4), jamais avec le contenu."""
    if lecteur.user_id:
        journal(
            "acces.refuse",
            user_id=lecteur.user_id,
            fiche=fiche,
            version=version,
            operation=operation,
            motif=decision.code,
            roles=sorted(lecteur.roles),
        )
    from core.errors import CodedError

    if not lecteur.user_id:
        raise CodedError(401, decision.code, decision.message)
    raise CodedError(403, decision.code, decision.message)


def lire_contenu(lecteur: Lecteur, fiche: FicheDocument, version: VersionDocument, operation: str) -> bytes:
    """Contrôle des droits, puis journal (documents non publics) et déchiffrement du PDF déposé."""
    from core.storage import retrieve_decrypted_document
    from documents.services import UNUSABLE_MESSAGES

    decision = access.decide(lecteur, fiche, version)
    if decision.autorise:
        bloque = verifier_accuse_pds(lecteur, fiche)
        if bloque is not None:
            decision = bloque
    if not decision.autorise:
        refuser(lecteur, fiche, version, decision, operation)
    if not version.pdf.is_usable:
        raise ConflictError(UNUSABLE_MESSAGES.get(version.pdf.scan_status, "Fichier en cours d'analyse antivirale."))
    data = retrieve_decrypted_document(version.pdf.storage_key)
    if fiche.niveau != Niveau.PUBLIC or version.statut != Statut.ADOPTE:
        journal(operation, user_id=lecteur.user_id, fiche=fiche, version=version, niveau=fiche.niveau, statut=version.statut)
        if fiche.niveau == Niveau.STRICT:
            from gestion_documentaire import notifications

            notifications.alerter_si_hors_heures(lecteur, fiche, version)
    return data


def verifier_accuse_pds(lecteur: Lecteur, fiche: FicheDocument):
    """
    Chapitre 10 : pour l'engagement de confidentialité (PDS-01), l'absence d'accusé bloque l'ouverture des accès. Dans le
    module : tant que la personne concernée n'a pas accusé lecture de la version adoptée de la fiche désignée par
    `GD_REFERENCE_PDS`, elle n'ouvre aucun autre document non public.
    """
    reference_pds = getattr(settings, "GD_REFERENCE_PDS", "GCL-PDS-2026-01")
    if not lecteur.user_id or fiche.niveau == Niveau.PUBLIC or fiche.reference == reference_pds or lecteur.est_secretariat:
        return None
    pds = FicheDocument.objects.filter(reference=reference_pds, lecture_obligatoire=True).first()
    if pds is None:
        return None
    vigueur = access.version_en_vigueur(pds)
    if vigueur is None or not (lecteur.profils & set(pds.lecture_profils or [])):
        return None
    if vigueur.accuses.filter(user_id=lecteur.user_id).exists():
        return None
    return access.Decision(
        False,
        access.PDS_REQUIS,
        f"Accusez d'abord lecture de l'engagement de confidentialité ({reference_pds}) : vos accès s'ouvrent ensuite.",
    )
