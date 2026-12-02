"""
Campagnes d'invitation a valider (GCL-SPEC-VAL-2026-01 §7.2 ; plan d'integration §7.3 ; decision Q14 du 8 novembre 2026).

Parcours :
1. L'administrateur (ou le responsable de suivi, pour ses guichets) televerse un fichier CSV de contacts
   (entreprises, federations, chambres, regies, administrations), DECLARE la base legale du traitement et l'origine du
   fichier (Loi n° 20/017), choisit les sujets et/ou les guichets cibles. La campagne est creee en brouillon : les
   coordonnees sont chiffrees au repos, les adresses de la liste d'opposition sont ecartees des l'import.
2. Au lancement, chaque destinataire recoit le courriel de doc 2 §9.4 (texte a l'identique, tiret long remplace par
   deux-points : decision Q15) avec un lien PERSONNEL (`/campagnes-sujets/<jeton>`) : jeton signe, empreinte stockee,
   valable 30 jours, a usage unique, et un lien de desinscription en un clic (plus l'en-tete RFC 8058).
   Envoi par Celery, etale dans le temps (`SUJETS_CAMPAGNE_PAR_MINUTE`, 30 par defaut) et limite par tache.
3. Relances automatiques a J+7 et J+14 (tache beat `relancer_campagnes`) tant que le lien n'a pas ete utilise.
4. Le destinataire ouvre le lien : il voit les sujets ; connecte avec un compte donneur d'ordre, entreprise ou
   institution, il « utilise » le jeton (une seule fois) et arrive dans sa rubrique « Sujets à valider » ; sans compte,
   il cree un compte donneur d'ordre puis revient sur le lien (la validation ne compte qu'apres verification du compte,
   regle du Lot 1).

Ni pixel de suivi ni suivi des rebonds : le gabarit de courriel de la plateforme les exclut (WEB-01) et aucun
fournisseur ne remonte les rebonds. La « consultation » est l'ouverture du lien personnel (premiere visite de la page).
Chaque etape est ecrite au journal d'audit, sans adresse en clair.
"""

from __future__ import annotations

import csv
import io
import json
import unicodedata
from datetime import timedelta

from celery import shared_task
from django.conf import settings
from django.core import signing
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from core.audit import write_audit_log
from core.crypto import decrypt_text, encrypt_text, hmac_sha256_hex, sha256_hex
from core.errors import CodedError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from sujets import access, referentiels
from sujets.models import (
    BaseLegale,
    CampagneInvitation,
    CampagneLien,
    CampagneStatut,
    InvitationCampagne,
    InvitationCampagneStatut,
    OppositionCampagne,
    Sujet,
    SujetStatut,
    TypeContact,
)

SALT_JETON = "sujets.campagnes.jeton"
SALT_DESINSCRIPTION = "sujets.campagnes.desinscription"
VALIDITE_JOURS = 30
RELANCES_JOURS = (7, 14)
MAX_FICHIER_OCTETS = 2 * 1024 * 1024
MAX_CONTACTS = 5000
MAX_SUJETS_COURRIEL = 15
MIN_DETAILS_BASE_LEGALE = 20
STATUTS_A_VALIDER = (SujetStatut.A_VALIDER, SujetStatut.VALIDATION_RECUE, SujetStatut.A_MODIFIER)
VALIDATOR_ROLES = ("PRINCIPAL", "COMPANY", "INSTITUTION")

# En-tetes reconnus du fichier de contacts (normalises : minuscules, sans accents ni espaces).
COLONNES = {
    "email": ("email", "courriel", "e-mail", "mail", "adresse"),
    "organisation": ("organisation", "entreprise", "raisonsociale", "societe", "institution", "structure"),
    "nom": ("nom", "contact", "nomducontact", "personne"),
    "fonction": ("fonction", "poste", "titre"),
    "telephone": ("telephone", "tel", "phone", "mobile"),
    "type": ("type", "categorie", "typedecontact"),
    "province": ("province",),
    "secteur": ("secteur", "filiere"),
}
TYPES = {
    "ENTREPRISE": TypeContact.ENTREPRISE,
    "SOCIETE": TypeContact.ENTREPRISE,
    "INSTITUTION": TypeContact.INSTITUTION,
    "ADMINISTRATION": TypeContact.INSTITUTION,
    "FEDERATION": TypeContact.FEDERATION,
    "CHAMBRE": TypeContact.CHAMBRE,
    "REGIE": TypeContact.REGIE,
}
MODELE_CSV = (
    "email;organisation;nom;fonction;telephone;type;province;secteur\r\n"
    "achats@exemple-mines.cd;Société minière exemple;Prénom Nom;Directeur des achats;+243 000 000 000;ENTREPRISE;Lualaba;Mines\r\n"
)


# --- Outils --------------------------------------------------------------------------------------------------------


def _norm(value: str) -> str:
    text = unicodedata.normalize("NFKD", value or "").encode("ascii", "ignore").decode().lower()
    return "".join(ch for ch in text if ch.isalnum() or ch == "-")


def email_empreinte(email: str) -> str:
    """Empreinte HMAC (cle du serveur) de l'adresse normalisee : doublons et liste d'opposition sans adresse en clair."""
    return hmac_sha256_hex(settings.FILE_ENCRYPTION_KEY, "sujets-campagnes:" + email.strip().lower())


def contact(blob: str) -> dict:
    try:
        return json.loads(decrypt_text(blob)) if blob else {}
    except Exception:  # noqa: BLE001 (donnee illisible : jamais d'erreur dans un export)
        return {}


def masquer(email: str) -> str:
    local, _, domain = (email or "").partition("@")
    return f"{local[:1]}***@{domain}" if domain else "***"


def jeton(invitation: InvitationCampagne) -> str:
    """Signature HMAC (SECRET_KEY) de l'identifiant, sans horodatage : le meme lien est renvoye a chaque relance ;
    l'echeance (30 jours) et l'usage unique sont portes par la base (`expire_le`, `utilisee_le`)."""
    return signing.Signer(salt=SALT_JETON).sign(str(invitation.id))


def jeton_desinscription(empreinte: str) -> str:
    return signing.Signer(salt=SALT_DESINSCRIPTION).sign(empreinte)


def _url(path: str) -> str:
    return f"{settings.APP_URL.rstrip('/')}{path}"


def _audit(action: str, campagne: CampagneInvitation | None, user_id, after: dict) -> None:
    write_audit_log(
        action=f"sujet.campagne.{action}",
        resource_type="sujet_campagne",
        resource_id=campagne.id if campagne else None,
        user_id=user_id,
        after=after,
    )


# --- Perimetre ------------------------------------------------------------------------------------------------------


def can_manage(auth: AuthContext | None) -> bool:
    return access.has(auth, access.MANAGE) or access.has(auth, access.OFFICER)


def _scope_sujets(auth: AuthContext):
    from sujets.suivi_export import scoped_queryset

    return scoped_queryset(auth)


def campagnes_visibles(auth: AuthContext):
    from sujets.suivi_export import can_read_all

    qs = CampagneInvitation.objects.all()
    if can_read_all(auth):
        return qs
    if access.has(auth, access.OFFICER):
        return qs.filter(cree_par_id=auth.user_id)
    raise ForbiddenError("Campagnes réservées au personnel de l'Incubateur.")


def get_campagne(auth: AuthContext, campagne_id) -> CampagneInvitation:
    row = campagnes_visibles(auth).filter(id=campagne_id).first()
    if row is None:
        raise NotFoundError("Campagne introuvable.")
    return row


def sujets_cibles(campagne: CampagneInvitation, auth: AuthContext | None = None):
    """Sujets publies, en ligne (hors guichet sensible DSEC, decision Q4), en attente de validation."""
    cond = Q(code__in=campagne.sujets_codes or [])
    guichets = [g.upper() for g in campagne.guichets or []]
    if referentiels.TRANSVERSAL in guichets:
        cond |= Q(guichet_code=referentiels.TRANSVERSAL)
    codes = [
        g if g.startswith(referentiels.GUICHET_PREFIX) else referentiels.GUICHET_PREFIX + g for g in guichets if g != referentiels.TRANSVERSAL
    ]
    if codes:
        cond |= Q(guichet__code__in=codes)
    base = _scope_sujets(auth) if auth is not None else Sujet.objects.all()
    qs = base.filter(cond, publie=True, hors_ligne=False, statut__in=STATUTS_A_VALIDER)
    if campagne.province:
        qs = qs.filter(Q(province=campagne.province) | Q(province=""))
    return qs.select_related("version_courante").order_by("code")


# --- Import du fichier de contacts -------------------------------------------------------------------------------


def lire_contacts(raw: bytes) -> tuple[list[dict], list[dict]]:
    """Contacts valides (dedoublonnes) et rejets (ligne, motif). Separateur detecte (; , tabulation)."""
    if len(raw) > MAX_FICHIER_OCTETS:
        raise ValidationError("Fichier trop volumineux (2 Mo au plus).")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin-1")
    first = text.splitlines()[0] if text.strip() else ""
    delimiter = max((";", ",", "\t"), key=first.count)
    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    header = next(reader, None)
    if not header:
        raise ValidationError("Fichier vide.")
    columns: dict[str, int] = {}
    for index, name in enumerate(header):
        key = _norm(name)
        for field, aliases in COLONNES.items():
            if key in aliases and field not in columns:
                columns[field] = index
    if "email" not in columns:
        raise ValidationError("Colonne « email » introuvable dans la première ligne du fichier.")
    contacts, rejets, seen = [], [], set()
    for line, row in enumerate(reader, start=2):
        if not any(cell.strip() for cell in row):
            continue

        def get(field, row=row):
            i = columns.get(field)
            return row[i].strip()[:200] if i is not None and i < len(row) else ""

        email = get("email").lower()
        try:
            validate_email(email)
        except DjangoValidationError:
            rejets.append({"ligne": line, "motif": "Adresse électronique invalide."})
            continue
        empreinte = email_empreinte(email)
        if empreinte in seen:
            rejets.append({"ligne": line, "motif": "Doublon dans le fichier."})
            continue
        seen.add(empreinte)
        contacts.append(
            {
                "email": email,
                "empreinte": empreinte,
                "organisation": get("organisation"),
                "nom": get("nom"),
                "fonction": get("fonction"),
                "telephone": get("telephone"),
                "type": TYPES.get(_norm(get("type")).upper().replace("-", ""), TypeContact.ENTREPRISE if not get("type") else TypeContact.AUTRE),
                "province": get("province")[:60],
            }
        )
        if len(contacts) > MAX_CONTACTS:
            raise ValidationError(f"{MAX_CONTACTS} contacts au plus par campagne.")
    if not contacts:
        raise ValidationError("Aucun contact valide dans le fichier.")
    return contacts, rejets


def _verifier_ciblage(auth: AuthContext, data: dict) -> None:
    codes = [c.strip() for c in data.get("sujets_codes") or [] if c.strip()]
    guichets = [g.strip().upper() for g in data.get("guichets") or [] if g.strip()]
    if not codes and not guichets:
        raise ValidationError("Choisissez au moins un sujet ou un guichet.")
    scope = _scope_sujets(auth)
    if codes:
        known = set(scope.filter(code__in=codes).values_list("code", flat=True))
        missing = sorted(set(codes) - known)
        if missing:
            raise ValidationError(f"Sujet(s) inconnu(s) ou hors de votre périmètre : {', '.join(missing[:10])}.")
    for g in guichets:
        if g == referentiels.TRANSVERSAL:
            ok = scope.filter(guichet_code=g).exists()
        else:
            ok = scope.filter(guichet__code=g if g.startswith(referentiels.GUICHET_PREFIX) else referentiels.GUICHET_PREFIX + g).exists()
        if not ok:
            raise ValidationError(f"Guichet inconnu ou hors de votre périmètre : {g}.")
    data["sujets_codes"], data["guichets"] = codes, guichets


@transaction.atomic
def creer(auth: AuthContext, data: dict, raw: bytes) -> CampagneInvitation:
    """Campagne en brouillon et ses destinataires (coordonnees chiffrees ; liste d'opposition appliquee)."""
    from accounts.models import User

    if not can_manage(auth):
        raise ForbiddenError("Création de campagne réservée à l'administration et aux responsables de suivi.")
    if data.get("base_legale") not in BaseLegale.values:
        raise ValidationError("Déclarez la base légale du traitement des coordonnées (Loi n° 20/017).")
    if len((data.get("base_legale_details") or "").strip()) < MIN_DETAILS_BASE_LEGALE:
        raise ValidationError("Précisez la base légale : origine des coordonnées et justification du traitement.")
    if not (data.get("origine_fichier") or "").strip():
        raise ValidationError("Indiquez l'origine du fichier de contacts.")
    _verifier_ciblage(auth, data)
    contacts, rejets = lire_contacts(raw)
    campagne = CampagneInvitation.objects.create(
        nom=data["nom"],
        base_legale=data["base_legale"],
        base_legale_details=data["base_legale_details"].strip(),
        origine_fichier=data["origine_fichier"].strip(),
        fichier_empreinte=sha256_hex(raw),
        sujets_codes=data["sujets_codes"],
        guichets=data["guichets"],
        province=data.get("province") or "",
        lien=data.get("lien") or CampagneLien.SUJETS,
        relances_actives=data.get("relances_actives", True),
        nb_lignes=len(contacts) + len(rejets),
        rejets=rejets[:200],
        cree_par_id=auth.user_id,
    )
    opposes = set(
        OppositionCampagne.objects.filter(email_empreinte__in=[c["empreinte"] for c in contacts]).values_list("email_empreinte", flat=True)
    )
    users = {u.email.lower(): u.id for u in User.objects.filter(email__in=[c["email"] for c in contacts], status="ACTIVE")}
    rows = []
    for c in contacts:
        inv = InvitationCampagne(
            campagne=campagne,
            contact_chiffre=encrypt_text(
                json.dumps({k: c[k] for k in ("email", "organisation", "nom", "fonction", "telephone")}, ensure_ascii=False)
            ),
            email_empreinte=c["empreinte"],
            type_contact=c["type"],
            province=c["province"],
            user_id=users.get(c["email"]),
            statut=InvitationCampagneStatut.OPPOSITION if c["empreinte"] in opposes else InvitationCampagneStatut.A_ENVOYER,
        )
        inv.jeton_empreinte = sha256_hex(jeton(inv))
        rows.append(inv)
    InvitationCampagne.objects.bulk_create(rows)
    _audit(
        "creation",
        campagne,
        auth.user_id,
        {
            "nom": campagne.nom,
            "base_legale": campagne.base_legale,
            "origine_fichier": campagne.origine_fichier,
            "fichier_empreinte": campagne.fichier_empreinte,
            "contacts": len(rows),
            "rejets": len(rejets),
            "opposition": len(opposes),
            "sujets": campagne.sujets_codes,
            "guichets": campagne.guichets,
        },
    )
    return campagne


# --- Lancement, annulation ------------------------------------------------------------------------------------------


def _par_minute() -> int:
    return max(1, int(getattr(settings, "SUJETS_CAMPAGNE_PAR_MINUTE", 30)))


def lancer(auth: AuthContext, campagne_id) -> CampagneInvitation:
    if not can_manage(auth):
        raise ForbiddenError("Lancement réservé à l'administration et aux responsables de suivi.")
    with transaction.atomic():
        campagne = CampagneInvitation.objects.select_for_update().filter(id=get_campagne(auth, campagne_id).id).first()
        if campagne.statut != CampagneStatut.BROUILLON:
            raise CodedError(409, "CAMPAGNE_DEJA_LANCEE", "Cette campagne a déjà été lancée ou annulée.")
        sujets = list(sujets_cibles(campagne, auth))
        if not sujets:
            raise CodedError(409, "CAMPAGNE_SANS_SUJET", "Aucun sujet publié et en attente de validation dans le ciblage choisi.")
        now = timezone.now()
        campagne.sujets.set(sujets)
        campagne.statut, campagne.lancee_le, campagne.lancee_par_id = CampagneStatut.ENVOYEE, now, auth.user_id
        campagne.save(update_fields=["statut", "lancee_le", "lancee_par"])
        pending = list(campagne.invitations.filter(statut=InvitationCampagneStatut.A_ENVOYER).values_list("id", flat=True))
        campagne.invitations.filter(id__in=pending).update(expire_le=now + timedelta(days=VALIDITE_JOURS))
        _audit("lancement", campagne, auth.user_id, {"sujets": [s.code for s in sujets], "destinataires": len(pending)})
        intervalle = 60.0 / _par_minute()

        def planifier():
            for i, inv_id in enumerate(pending):
                envoyer_invitation.apply_async(args=[str(inv_id), 0], countdown=round(i * intervalle, 1))

        transaction.on_commit(planifier)
    return campagne


@transaction.atomic
def annuler(auth: AuthContext, campagne_id) -> CampagneInvitation:
    if not can_manage(auth):
        raise ForbiddenError("Annulation réservée à l'administration et aux responsables de suivi.")
    campagne = CampagneInvitation.objects.select_for_update().filter(id=get_campagne(auth, campagne_id).id).first()
    if campagne.statut == CampagneStatut.ANNULEE:
        raise CodedError(409, "CAMPAGNE_ANNULEE", "Cette campagne est déjà annulée.")
    campagne.statut, campagne.annulee_le = CampagneStatut.ANNULEE, timezone.now()
    campagne.save(update_fields=["statut", "annulee_le"])
    n = campagne.invitations.filter(statut=InvitationCampagneStatut.A_ENVOYER).update(statut=InvitationCampagneStatut.ANNULEE)
    _audit("annulation", campagne, auth.user_id, {"non_envoyees": n})
    return campagne


# --- Courriel (doc 2 §9.4) ------------------------------------------------------------------------------------------


def courriel(invitation: InvitationCampagne, relance: int = 0) -> tuple[str, str, str]:
    """(objet, corps, URL de desinscription) : texte de doc 2 §9.4 (`sujets.notify`, Lot 1), lien personnel."""
    from sujets.notify import RELANCE_CORPS, RELANCE_OBJET

    campagne = invitation.campagne
    data = contact(invitation.contact_chiffre)
    sujets = list(campagne.sujets.select_related("version_courante", "guichet").order_by("code"))
    shown = sujets[:MAX_SUJETS_COURRIEL]
    if campagne.lien == CampagneLien.SECTEUR:
        lines = [f"- {s.code} : {s.version_courante.titre if s.version_courante_id else ''}" for s in shown]
        guichets = sorted({s.guichet.code for s in sujets if s.guichet_id})
        lines.append(f"Liste des sujets de votre secteur : {_url('/sujets?guichet=' + ','.join(guichets))}")
    else:
        lines = [f"- {s.code} : {s.version_courante.titre if s.version_courante_id else ''} ({_url(f'/sujets/{s.code}')})" for s in shown]
        if len(sujets) > len(shown):
            lines.append(f"et {len(sujets) - len(shown)} autre(s) sujet(s), à retrouver depuis le lien ci-dessous.")
    lien = _url(f"/campagnes-sujets/{jeton(invitation)}")
    desinscription_page = _url(f"/campagnes-sujets/desinscription/{jeton_desinscription(invitation.email_empreinte)}")
    objet = RELANCE_OBJET.format(organisation=data.get("organisation") or "Madame, Monsieur")
    if relance:
        objet = f"Rappel : {objet}"
    corps = RELANCE_CORPS.format(sujets="\n".join(lines), lien_valider=lien)
    corps += (
        f"\n\nCe lien est personnel et valable jusqu'au {timezone.localtime(invitation.expire_le).strftime('%d/%m/%Y')}."
        if invitation.expire_le
        else ""
    )
    corps += (
        "\n\nVous recevez ce message parce que vos coordonnées professionnelles figurent dans un fichier de contacts utilisé "
        f"par l'Incubateur ({BaseLegale(campagne.base_legale).label.lower()}). Pour ne plus recevoir d'invitation : "
        f"{desinscription_page}\nProtection des données : protection.donnees@generationcontenulocal.cd"
    )
    return objet, corps, _url(f"/api/v1/sujets-campagnes/desinscription/{jeton_desinscription(invitation.email_empreinte)}")


def _envoyable(invitation: InvitationCampagne, relance: int) -> bool:
    if invitation.campagne.statut != CampagneStatut.ENVOYEE:
        return False
    if relance and (invitation.utilisee_le or invitation.statut != InvitationCampagneStatut.ENVOYEE):
        return False
    if not relance and invitation.statut != InvitationCampagneStatut.A_ENVOYER:
        return False
    if invitation.expire_le and invitation.expire_le <= timezone.now():
        return False
    return True


@shared_task(bind=True, max_retries=3, retry_backoff=30, retry_backoff_max=900, acks_late=True, rate_limit="60/m")
def envoyer_invitation(self, invitation_id: str, relance: int = 0) -> str:
    """Un courriel (premier envoi ou relance n). Liste d'opposition verifiee au dernier moment."""
    from django.core.mail import EmailMultiAlternatives

    from notifications.tasks import email_layout

    invitation = InvitationCampagne.objects.select_related("campagne").filter(id=invitation_id).first()
    if invitation is None or not _envoyable(invitation, relance):
        return "ignoree"
    if OppositionCampagne.objects.filter(email_empreinte=invitation.email_empreinte).exists():
        InvitationCampagne.objects.filter(id=invitation.id).update(statut=InvitationCampagneStatut.OPPOSITION)
        return "opposition"
    email = contact(invitation.contact_chiffre).get("email")
    if not email:
        InvitationCampagne.objects.filter(id=invitation.id).update(statut=InvitationCampagneStatut.ECHEC, erreur="Coordonnées illisibles.")
        return "echec"
    objet, corps, desinscription = courriel(invitation, relance)
    try:
        message = EmailMultiAlternatives(
            subject=objet,
            body=corps,
            to=[email],
            headers={"List-Unsubscribe": f"<{desinscription}>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"},
        )
        message.attach_alternative(email_layout(objet, corps), "text/html")
        message.send()
    except Exception as exc:
        if self.request.retries >= self.max_retries:
            InvitationCampagne.objects.filter(id=invitation.id).update(statut=InvitationCampagneStatut.ECHEC, erreur=type(exc).__name__[:200])
            return "echec"
        raise self.retry(exc=exc) from exc
    now = timezone.now()
    if relance:
        InvitationCampagne.objects.filter(id=invitation.id).update(relances=relance, derniere_relance_le=now)
    else:
        InvitationCampagne.objects.filter(id=invitation.id).update(statut=InvitationCampagneStatut.ENVOYEE, envoyee_le=now, erreur="")
        if invitation.user_id:
            _cloche(invitation, objet)
    return "envoyee"


def _cloche(invitation: InvitationCampagne, objet: str) -> None:
    """Compte existant a la meme adresse : invitation aussi dans le tableau de bord (cloche), sans second courriel."""
    from core.enums import NotificationChannel, NotificationType
    from notifications.services import enqueue_notification

    codes = list(invitation.campagne.sujets.values_list("code", flat=True)[:MAX_SUJETS_COURRIEL])
    enqueue_notification(
        user_id=invitation.user_id,
        type=NotificationType.SUJET_INVITATION,
        channel=NotificationChannel.IN_APP,
        title=objet,
        body="L'Incubateur vous invite à valider des sujets de votre secteur : " + ", ".join(codes) + ".",
        metadata={"campagne": str(invitation.campagne_id), "sujets": codes},
    )


@shared_task
def relancer_campagnes(now=None) -> int:
    """Relances J+7 et J+14 apres le premier envoi, tant que le lien personnel n'a pas ete utilise (tache horaire)."""
    if not access.enabled():
        return 0
    now = now or timezone.now()
    count = 0
    for rang, jours in enumerate(RELANCES_JOURS, start=1):
        rows = InvitationCampagne.objects.filter(
            campagne__statut=CampagneStatut.ENVOYEE,
            campagne__relances_actives=True,
            statut=InvitationCampagneStatut.ENVOYEE,
            utilisee_le__isnull=True,
            relances=rang - 1,
            envoyee_le__lte=now - timedelta(days=jours),
            expire_le__gt=now,
        ).values_list("id", flat=True)
        intervalle = 60.0 / _par_minute()
        for i, inv_id in enumerate(list(rows)):
            envoyer_invitation.apply_async(args=[str(inv_id), rang], countdown=round(i * intervalle, 1))
            count += 1
    return count


# --- Lien personnel (public) ----------------------------------------------------------------------------------------


def _invitation_par_jeton(token: str, *, lock: bool = False) -> InvitationCampagne:
    try:
        invitation_id = signing.Signer(salt=SALT_JETON).unsign(token)
    except signing.BadSignature as exc:
        raise NotFoundError("Lien d'invitation invalide.") from exc
    qs = InvitationCampagne.objects.select_related("campagne")
    if lock:
        qs = qs.select_for_update()
    invitation = qs.filter(id=invitation_id).first()
    if invitation is None or not signing.constant_time_compare(invitation.jeton_empreinte, sha256_hex(token)):
        raise NotFoundError("Lien d'invitation invalide.")
    return invitation


def _assert_valide(invitation: InvitationCampagne) -> None:
    if invitation.utilisee_le:
        raise CodedError(410, "INVITATION_UTILISEE", "Ce lien a déjà été utilisé. Connectez-vous pour retrouver vos sujets à valider.")
    if invitation.campagne.statut != CampagneStatut.ENVOYEE or invitation.statut != InvitationCampagneStatut.ENVOYEE:
        raise CodedError(410, "INVITATION_INACTIVE", "Cette invitation n'est plus active.")
    if not invitation.expire_le or invitation.expire_le <= timezone.now():
        raise CodedError(410, "INVITATION_EXPIREE", "Ce lien a expiré. Les sujets restent consultables dans le catalogue public.")


def consulter(token: str) -> dict:
    invitation = _invitation_par_jeton(token)
    _assert_valide(invitation)
    if invitation.consultee_le is None:
        InvitationCampagne.objects.filter(id=invitation.id, consultee_le__isnull=True).update(consultee_le=timezone.now())
    sujets = invitation.campagne.sujets.select_related("version_courante").order_by("code")
    return {
        "campagne": invitation.campagne.nom,
        "organisation": contact(invitation.contact_chiffre).get("organisation") or "",
        "expire_le": invitation.expire_le,
        "sujets": [
            {
                "code": s.code,
                "titre": s.version_courante.titre if s.version_courante_id else "",
                "guichet": s.guichet_code,
                "province": s.province or referentiels.TOUTES_PROVINCES,
                "apport_usd": s.apport_usd,
            }
            for s in sujets
        ],
    }


def espace_validation(auth: AuthContext) -> str:
    roles = set(auth.roles)
    if "COMPANY" in roles:
        return "/entreprise/sujets"
    if "PRINCIPAL" in roles:
        return "/tableau-de-bord/donneur-ordre/sujets"
    return "/institution/sujets/a-valider"


def utiliser(auth: AuthContext, token: str) -> dict:
    """Usage unique : rattache le jeton au compte connecte (donneur d'ordre, entreprise, institution)."""
    if not access.has(auth, access.VALIDATE):
        raise ForbiddenError("Ce lien s'utilise avec un compte donneur d'ordre, entreprise ou institution.")
    with transaction.atomic():
        invitation = _invitation_par_jeton(token, lock=True)
        _assert_valide(invitation)
        now = timezone.now()
        invitation.utilisee_le, invitation.utilisee_par_id = now, auth.user_id
        invitation.consultee_le = invitation.consultee_le or now
        if invitation.user_id is None:
            invitation.user_id = auth.user_id
        invitation.save(update_fields=["utilisee_le", "utilisee_par", "consultee_le", "user"])
        _audit("jeton.utilisation", invitation.campagne, auth.user_id, {"invitation": str(invitation.id)})
    codes = list(invitation.campagne.sujets.values_list("code", flat=True))
    return {"redirection": espace_validation(auth), "sujets": codes}


def _empreinte_desinscription(token: str) -> str:
    try:
        return signing.Signer(salt=SALT_DESINSCRIPTION).unsign(token)
    except signing.BadSignature as exc:
        raise NotFoundError("Lien de désinscription invalide.") from exc


def etat_desinscription(token: str) -> dict:
    empreinte = _empreinte_desinscription(token)
    return {"desinscrit": OppositionCampagne.objects.filter(email_empreinte=empreinte).exists()}


def desinscrire(token: str, source: str = "LIEN") -> dict:
    """Un clic, idempotent, definitif : l'adresse n'est plus jamais contactee par une campagne."""
    empreinte = _empreinte_desinscription(token)
    with transaction.atomic():
        _, created = OppositionCampagne.objects.get_or_create(email_empreinte=empreinte, defaults={"source": source})
        n = InvitationCampagne.objects.filter(email_empreinte=empreinte, statut=InvitationCampagneStatut.A_ENVOYER).update(
            statut=InvitationCampagneStatut.OPPOSITION
        )
        if created:
            _audit("desinscription", None, None, {"empreinte": empreinte[:12], "source": source, "envois_annules": n})
    return {"desinscrit": True}


# --- Presentation ---------------------------------------------------------------------------------------------------


def _iso(value):
    return value.isoformat() if value else None


def stats(campagne: CampagneInvitation) -> dict:
    from sujets.indicateurs import invitations_stats

    return invitations_stats(InvitationCampagne.objects.filter(campagne=campagne))


def campagne_dict(campagne: CampagneInvitation, *, detail: bool = False) -> dict:
    data = {
        "id": str(campagne.id),
        "nom": campagne.nom,
        "statut": campagne.statut,
        "base_legale": campagne.base_legale,
        "base_legale_details": campagne.base_legale_details,
        "origine_fichier": campagne.origine_fichier,
        "sujets_codes": campagne.sujets_codes,
        "guichets": campagne.guichets,
        "province": campagne.province,
        "lien": campagne.lien,
        "relances_actives": campagne.relances_actives,
        "nb_lignes": campagne.nb_lignes,
        "cree_le": _iso(campagne.cree_le),
        "lancee_le": _iso(campagne.lancee_le),
        "annulee_le": _iso(campagne.annulee_le),
        "statistiques": stats(campagne),
    }
    if detail:
        data["rejets"] = campagne.rejets
        if campagne.statut == CampagneStatut.BROUILLON:
            data["sujets"] = [s.code for s in sujets_cibles(campagne)]
        else:
            data["sujets"] = list(campagne.sujets.order_by("code").values_list("code", flat=True))
    return data


def destinataire_dict(invitation: InvitationCampagne) -> dict:
    """Minimisation : organisation, type, province, adresse masquee ; ni nom, ni fonction, ni telephone."""
    data = contact(invitation.contact_chiffre)
    return {
        "id": str(invitation.id),
        "organisation": data.get("organisation") or "",
        "email_masque": masquer(data.get("email", "")),
        "type_contact": invitation.type_contact,
        "province": invitation.province,
        "compte_existant": invitation.user_id is not None,
        "statut": invitation.statut,
        "envoyee_le": _iso(invitation.envoyee_le),
        "relances": invitation.relances,
        "consultee_le": _iso(invitation.consultee_le),
        "utilisee_le": _iso(invitation.utilisee_le),
        "expire_le": _iso(invitation.expire_le),
    }
