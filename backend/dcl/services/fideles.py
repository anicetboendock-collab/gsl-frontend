"""
Inscription libre du fidele, communaute declaree, verification du telephone par SMS, code de l'Eglise
(anti-abus) et verification d'identite par GCL (palier 2) - specification §2 bis.

Le compte utilise l'authentification commune de la plateforme (adresse et mot de passe) ; le telephone est
confirme par un code SMS a 6 chiffres (empreinte HMAC dans Redis, 10 minutes, 5 essais) et un numero ne
peut porter qu'un compte. La donnee religieuse est sensible : consentement explicite, journalise.
"""

import datetime
import hmac
import secrets

from django.conf import settings
from django.db import IntegrityError, transaction

from accounts.consent import ip_hash, record_consent
from accounts.models import User
from core.audit import write_audit_log
from core.client_info import describe_device
from core.crypto import hmac_sha256_hex
from core.enums import UserStatus
from core.errors import CodedError, ConflictError, NotFoundError, ValidationError
from core.ratelimit import get_redis
from core.request_context import get_context
from dcl import params
from dcl.enums import StatutEglise, StatutProjet
from dcl.models import (
    CodeTentative,
    DeclarationCommunaute,
    DemandeAdhesion,
    DepartementRef,
    Don,
    Eglise,
    EgliseRole,
    FideleEglise,
    FideleProfil,
    PresenceSession,
    Projet,
)
from dcl.services.common import eglise_resume, j, normalize_phone, now, opaque, phone_fingerprint, unprocessable
from dcl.services.communautes import ensure_global_role

SMS_TTL = 600
SMS_MAX_ATTEMPTS = 5
SMS_COOLDOWN = 60


def _sms_key(phone: str) -> str:
    return f"dcl:sms:{phone_fingerprint(phone)}"


def _sms_hash(phone: str, code: str) -> str:
    return hmac_sha256_hex(settings.AUDIT_LOG_SIGNING_KEY, f"dcl-sms|{normalize_phone(phone)}|{code}")


def phone_taken(phone: str, exclude_user_id=None) -> bool:
    qs = FideleProfil.objects.filter(telephone_empreinte=phone_fingerprint(phone))
    if exclude_user_id:
        qs = qs.exclude(user_id=exclude_user_id)
    return qs.exists()


def send_phone_code(phone: str, user_id=None) -> dict:
    from ussd.sms import send_sms

    if len(normalize_phone(phone)) < 9:
        raise ValidationError("Numéro de téléphone invalide.")
    if phone_taken(phone, user_id):
        raise ConflictError("Ce numéro a déjà un compte : un numéro, un compte.")
    client = get_redis()
    cooldown = client.ttl(_sms_key(phone) + ":cooldown")
    if cooldown and cooldown > 0:
        raise CodedError(429, "SMS_TROP_TOT", f"Patientez {cooldown} s avant de demander un nouveau code.")
    code = f"{secrets.randbelow(1_000_000):06d}"
    client.hset(_sms_key(phone), mapping={"hash": _sms_hash(phone, code), "attempts": 0})
    client.expire(_sms_key(phone), SMS_TTL)
    client.set(_sms_key(phone) + ":cooldown", "1", ex=SMS_COOLDOWN)
    send_sms(normalize_phone(phone), f"GCL Foi et Prospérité : votre code est {code}. Il expire dans 10 minutes. Ne le communiquez à personne.")
    result = {"expire_dans_secondes": SMS_TTL, "renvoi_dans_secondes": SMS_COOLDOWN}
    if settings.SMS_DEMO_ECHO:
        result["demo_code"] = code
    return result


def check_phone_code(phone: str, code: str) -> None:
    client = get_redis()
    state = client.hgetall(_sms_key(phone))
    if not state:
        raise unprocessable("TELEPHONE_NON_CONFIRME", "Téléphone non confirmé : demandez un code par SMS.")
    attempts = client.hincrby(_sms_key(phone), "attempts", 1)
    if attempts > SMS_MAX_ATTEMPTS:
        client.delete(_sms_key(phone))
        raise CodedError(429, "SMS_TROP_ESSAIS", "Trop d'essais : demandez un nouveau code.")
    if not hmac.compare_digest(state["hash"], _sms_hash(phone, code or "")):
        raise unprocessable("CODE_SMS_INVALIDE", "Code SMS incorrect.")
    client.delete(_sms_key(phone))


# --- Declaration de la communaute ----------------------------------------------------------------------


def _declaration_fields(data: dict) -> dict:
    tradition = data["tradition"]
    eglise = None
    if data.get("eglise_id"):
        eglise = Eglise.objects.filter(id=data["eglise_id"], statut=StatutEglise.ACTIVE, tradition=tradition).first()
        if eglise is None:
            raise unprocessable("COMMUNAUTE_INDISPONIBLE", "Communauté inconnue ou non active dans cette sous-entrée.")
    elif not (data.get("eglise_non_partenaire") or "").strip():
        raise unprocessable("COMMUNAUTE_REQUISE", "Indiquez votre communauté, ou son nom si elle n'est pas encore partenaire.")
    if data["responsabilite"] == "AUTRE" and not (data.get("responsabilite_autre") or "").strip():
        raise unprocessable("RESPONSABILITE_A_PRECISER", "Précisez votre responsabilité dans la communauté.")
    if not data.get("consentement_donnees"):
        raise unprocessable("CONSENTEMENT_REQUIS", "Le consentement au traitement de vos données (dont la donnée religieuse) est obligatoire.")
    departements = list(DepartementRef.objects.filter(id__in=data.get("departements") or [], tradition=tradition, actif=True))
    if len(departements) != len(set(map(str, data.get("departements") or []))):
        raise unprocessable("DEPARTEMENT_INVALIDE", "Les départements choisis doivent appartenir à la liste de votre sous-entrée.")
    return {
        "fields": {
            "tradition": tradition,
            "eglise": eglise,
            "eglise_non_partenaire": "" if eglise else data["eglise_non_partenaire"].strip(),
            "membre_depuis_annee": data["membre_depuis_annee"],
            "responsabilite": data["responsabilite"],
            "responsabilite_autre": (data.get("responsabilite_autre") or "").strip(),
            "profession": (data.get("profession") or "").strip(),
            "consentement_donnees": True,
            "consentement_le": now(),
        },
        "departements": departements,
    }


def _create_declaration(user_id, prepared: dict) -> DeclarationCommunaute:
    declaration = DeclarationCommunaute.objects.create(user_id=user_id, **prepared["fields"])
    declaration.departements.set(prepared["departements"])
    return declaration


def register(data: dict) -> dict:
    """Inscription libre (route publique) : compte actif des la confirmation du telephone, aucun code d'Eglise."""
    from accounts.services import register_user

    if phone_taken(data["telephone"]):
        raise ConflictError("Ce numéro a déjà un compte : un numéro, un compte.")
    prepared = _declaration_fields(data)
    check_phone_code(data["telephone"], data.get("code_sms"))
    full_name = " ".join(p for p in (data.get("prenom"), data["nom"], data.get("postnom")) if p and p.strip()).strip()
    with transaction.atomic():
        user_id = register_user(
            email=data["email"], password=data["password"], full_name=full_name, role="FIDELE", phone=normalize_phone(data["telephone"])
        )
        # Le compte est actif des la confirmation du telephone (specification §2 bis).
        User.objects.filter(id=user_id).update(status=UserStatus.ACTIVE)
        try:
            with transaction.atomic():
                FideleProfil.objects.create(
                    user_id=user_id,
                    nom=data["nom"].strip(),
                    postnom=(data.get("postnom") or "").strip(),
                    prenom=(data.get("prenom") or "").strip(),
                    sexe=data["sexe"],
                    annee_naissance=data["annee_naissance"],
                    commune=data["commune"].strip(),
                    ville=data["ville"].strip(),
                    telephone_empreinte=phone_fingerprint(data["telephone"]),
                    telephone_confirme_le=now(),
                    qr_jeton=opaque(),
                )
        except IntegrityError as exc:
            raise ConflictError("Ce numéro a déjà un compte : un numéro, un compte.") from exc
        _create_declaration(user_id, prepared)
        record_consent(user_id, context="REGISTER_DCL")
        # Politiques acceptees en ligne a l'inscription (champ `acceptPolicies`, exige par la route).
        from politiques.services import record as record_policies

        record_policies(user_id, context="REGISTER_DCL")
        write_audit_log(
            user_id=user_id,
            action="dcl.fidele_inscription",
            resource_type="DclFidele",
            resource_id=user_id,
            after={"tradition": data["tradition"]},
        )
    return {"user_id": user_id}


def join_existing(user_id, data: dict) -> dict:
    """Compte existant de la plateforme (ex. Particulier) : fiche du fidele et communaute declaree."""
    if FideleProfil.objects.filter(user_id=user_id).exists():
        raise ConflictError("Votre fiche de fidèle existe déjà : changez de communauté depuis votre profil.")
    if phone_taken(data["telephone"]):
        raise ConflictError("Ce numéro a déjà un compte : un numéro, un compte.")
    prepared = _declaration_fields(data)
    check_phone_code(data["telephone"], data.get("code_sms"))
    with transaction.atomic():
        FideleProfil.objects.create(
            user_id=user_id,
            nom=data["nom"].strip(),
            postnom=(data.get("postnom") or "").strip(),
            prenom=(data.get("prenom") or "").strip(),
            sexe=data["sexe"],
            annee_naissance=data["annee_naissance"],
            commune=data["commune"].strip(),
            ville=data["ville"].strip(),
            telephone_empreinte=phone_fingerprint(data["telephone"]),
            telephone_confirme_le=now(),
            qr_jeton=opaque(),
        )
        DeclarationCommunaute.objects.filter(user_id=user_id, jusqu_au__isnull=True).update(jusqu_au=now())
        _create_declaration(user_id, prepared)
        ensure_global_role(user_id, "FIDELE")
        record_consent(user_id, context="REGISTER_DCL")
    return my_profile(user_id)


def change_community(user_id, data: dict) -> dict:
    """Changement libre de la communaute declaree (l'ancienne declaration est close)."""
    if not FideleProfil.objects.filter(user_id=user_id).exists():
        raise NotFoundError("Fiche de fidèle introuvable : inscrivez-vous d'abord.")
    prepared = _declaration_fields(data)
    with transaction.atomic():
        DeclarationCommunaute.objects.filter(user_id=user_id, jusqu_au__isnull=True).update(jusqu_au=now())
        _create_declaration(user_id, prepared)
    return my_profile(user_id)


def active_declaration(user_id) -> DeclarationCommunaute | None:
    return DeclarationCommunaute.objects.filter(user_id=user_id, jusqu_au__isnull=True).select_related("eglise").first()


def active_membership(user_id) -> FideleEglise | None:
    return FideleEglise.objects.filter(user_id=user_id, jusqu_au__isnull=True).select_related("eglise").first()


def my_profile(user_id) -> dict:
    profile = FideleProfil.objects.filter(user_id=user_id).first()
    if profile is None:
        raise NotFoundError("Fiche de fidèle introuvable.")
    declaration = active_declaration(user_id)
    membership = active_membership(user_id)
    return {
        "nom": profile.nom,
        "postnom": profile.postnom,
        "prenom": profile.prenom,
        "sexe": profile.sexe,
        "annee_naissance": profile.annee_naissance,
        "commune": profile.commune,
        "ville": profile.ville,
        "identite_verifiee": profile.identite_verifiee_le is not None,
        "declaration": declaration_dict(declaration),
        "membre_valide": {"eglise": eglise_resume(membership.eglise), "depuis": j(membership.depuis)} if membership else None,
    }


def declaration_dict(d: DeclarationCommunaute | None) -> dict | None:
    if d is None:
        return None
    return {
        "id": j(d.id),
        "tradition": d.tradition,
        "eglise": eglise_resume(d.eglise),
        "eglise_non_partenaire": d.eglise_non_partenaire,
        "membre_depuis_annee": d.membre_depuis_annee,
        "responsabilite": d.responsabilite,
        "responsabilite_autre": d.responsabilite_autre,
        "departements": [{"id": j(x.id), "libelle": x.libelle} for x in d.departements.all()],
        "profession": d.profession,
        "declaree_le": j(d.declaree_le),
    }


# --- Code de l'Eglise (anti-abus) ------------------------------------------------------------------------


def _assert_not_blocked(user_id) -> None:
    window = now() - datetime.timedelta(minutes=params.get("code_blocage_minutes"))
    last_success = (
        CodeTentative.objects.filter(user_id=user_id, reussie=True, le__gte=window).order_by("-le").values_list("le", flat=True).first()
    )
    failures = CodeTentative.objects.filter(user_id=user_id, reussie=False, le__gte=last_success or window).count()
    if failures >= params.get("code_essais_max"):
        raise CodedError(429, "CODE_TROP_ESSAIS", f"Trop d'essais : réessayez dans {params.get('code_blocage_minutes')} minutes.")


def check_church_code(user_id, code: str) -> Eglise:
    """Eglise ACTIVE de la sous-entree du fidele designee par le code ; 404 sinon, 429 apres trop d'erreurs."""
    _assert_not_blocked(user_id)
    declaration = active_declaration(user_id)
    eglise = Eglise.objects.filter(code_eglise=(code or "").strip().upper(), statut=StatutEglise.ACTIVE).first()
    ok = eglise is not None and declaration is not None and eglise.tradition == declaration.tradition
    ctx = get_context()
    CodeTentative.objects.create(
        user_id=user_id, reussie=ok, ip_empreinte=ip_hash() or "", appareil=describe_device(ctx.user_agent) if ctx else ""
    )
    if not ok:
        raise NotFoundError("Code inconnu, ou communauté non active dans votre sous-entrée.")
    return eglise


def verify_code_preview(user_id, code: str) -> dict:
    eglise = check_church_code(user_id, code)
    declaration = active_declaration(user_id)
    return {
        "eglise": eglise_resume(eglise),
        "differe_de_la_communaute_declaree": declaration.eglise_id != eglise.id,
        "deja_membre_valide": FideleEglise.objects.filter(user_id=user_id, eglise=eglise, jusqu_au__isnull=True).exists(),
    }


# --- Back-office : identite (palier 2), recherche, export -----------------------------------------------


def gcl_fideles(q=None, identite=None) -> list[dict]:
    qs = FideleProfil.objects.select_related("user").order_by("-cree_le")
    if q:
        qs = qs.filter(user__full_name__icontains=q) | qs.filter(user__email__icontains=q)
    if identite == "a_verifier":
        qs = qs.filter(identite_verifiee_le__isnull=True)
    elif identite == "verifiee":
        qs = qs.filter(identite_verifiee_le__isnull=False)
    out = []
    for p in qs[:300]:
        d = active_declaration(p.user_id)
        out.append(
            {
                "user_id": j(p.user_id),
                "nom": p.user.full_name,
                "email": p.user.email,
                "ville": p.ville,
                "sexe": p.sexe,
                "identite_verifiee_le": j(p.identite_verifiee_le),
                "communaute": eglise_resume(d.eglise) if d and d.eglise else None,
                "communaute_non_partenaire": d.eglise_non_partenaire if d else "",
                "projets_en_attente_identite": Projet.objects.filter(porteur_id=p.user_id, statut=StatutProjet.BROUILLON).count(),
            }
        )
    return out


def verify_identity(user_id, verifiee: bool, actor_id) -> dict:
    profile = FideleProfil.objects.filter(user_id=user_id).first()
    if profile is None:
        raise NotFoundError("Fidèle introuvable.")
    profile.identite_verifiee_le = now() if verifiee else None
    profile.identite_verifiee_par_id = actor_id if verifiee else None
    profile.save(update_fields=["identite_verifiee_le", "identite_verifiee_par"])
    write_audit_log(
        user_id=actor_id, action="dcl.identite_verifiee", resource_type="DclFidele", resource_id=user_id, after={"verifiee": verifiee}
    )
    return {"user_id": j(user_id), "identite_verifiee": verifiee}


def export_personal_data(user_id, actor_id) -> dict:
    """Export des donnees personnelles du fidele (demande a protection.donnees@generationcontenulocal.cd)."""
    user = User.objects.filter(id=user_id).first()
    profile = FideleProfil.objects.filter(user_id=user_id).first()
    if user is None or profile is None:
        raise NotFoundError("Fidèle introuvable.")
    write_audit_log(user_id=actor_id, action="dcl.export_donnees", resource_type="DclFidele", resource_id=user_id)
    return {
        "compte": {"nom": user.full_name, "email": user.email, "telephone": user.phone, "cree_le": j(user.created_at)},
        "fiche": {
            "nom": profile.nom,
            "postnom": profile.postnom,
            "prenom": profile.prenom,
            "sexe": profile.sexe,
            "annee_naissance": profile.annee_naissance,
            "commune": profile.commune,
            "ville": profile.ville,
            "telephone_confirme_le": j(profile.telephone_confirme_le),
            "identite_verifiee_le": j(profile.identite_verifiee_le),
        },
        "declarations": [declaration_dict(d) | {"jusqu_au": j(d.jusqu_au)} for d in DeclarationCommunaute.objects.filter(user_id=user_id)],
        "demandes_validation": [
            {
                "eglise": d.eglise.nom,
                "statut": d.statut,
                "soumise_le": j(d.soumise_le),
                "decide_le": j(d.decide_le),
                "motif_refus": d.motif_refus,
            }
            for d in DemandeAdhesion.objects.filter(user_id=user_id).select_related("eglise")
        ],
        "rattachements": [
            {"eglise": m.eglise.nom, "depuis": j(m.depuis), "jusqu_au": j(m.jusqu_au)}
            for m in FideleEglise.objects.filter(user_id=user_id).select_related("eglise")
        ],
        "roles_communaute": [
            {"eglise": r.eglise.nom, "role": r.role, "depuis": j(r.depuis), "revoque_le": j(r.revoque_le)}
            for r in EgliseRole.objects.filter(user_id=user_id).select_related("eglise")
        ],
        "projets": [{"titre": p.titre, "statut": p.statut, "cree_le": j(p.cree_le)} for p in Projet.objects.filter(porteur_id=user_id)],
        "presences": PresenceSession.objects.filter(user_id=user_id).count(),
        "dons": [
            {"projet": d.projet.titre, "montant": j(d.montant), "devise": d.devise, "le": j(d.recu_le)}
            for d in Don.objects.filter(donateur_id=user_id)
        ],
        "responsable_du_traitement": "Incubateur Génération Contenu Local (IGCL-ASBL) : protection.donnees@generationcontenulocal.cd",
    }


def community_name(user_id) -> str | None:
    """`DCL_ASSISTANT_COMMUNITY_RESOLVER` : communaute declaree du fidele (en-tete du plan d'affaires)."""
    declaration = active_declaration(user_id)
    if declaration is None:
        return None
    return declaration.eglise.nom if declaration.eglise_id else declaration.eglise_non_partenaire or None
