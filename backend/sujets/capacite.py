"""
Cote MPME et start-up du module Sujets (Lot 2b) : declaration « Services et compétences », routage, « Nous pouvons
réaliser ce sujet », liste d'attente, mise en relation avec un jeune chercheur, notification d'ouverture.

References : GCL-SPEC-VAL-2026-01 §5 (5.1, 5.2, 5.4), §8, §9.2, §9.5 ; GCL-SPEC-DASH-2026-01 §4.4 et §6 ; plan
d'integration §4 (ligne MPME), §7.4 a §7.6, decision Q10 (invitation, puis conversation dans la messagerie).

Regles :
- chaque action est verifiee ici, cote serveur, objet par objet (la permission de la vue ne suffit pas) ;
- guichet sensible (DSEC, decision Q4) : fiche visible, AUCUNE action en ligne (409 `SUJET_HORS_LIGNE`) ;
- la mise en relation n'expose aucune coordonnee : la MPME voit un profil resume des etudiants-chercheurs qui suivent
  le sujet et leur envoie une invitation ; acceptee, l'invitation ouvre une conversation `BINOME` lisible des deux
  seuls participants (regles d'acces, chiffrement et notifications de `messagerie`) ;
- textes de confirmation de doc 2 §9.5 a l'identique, le tiret long remplace par deux-points (decision Q15).
"""

from __future__ import annotations

import datetime
import uuid

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count, Q, QuerySet
from django.utils import timezone

from contact.catalog import PROVINCES
from core.audit import write_audit_log
from core.enums import NotificationChannel, NotificationType
from core.errors import CodedError, ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.ratelimit import check_rate_limit
from core.serialization import to_json_value
from matching import domains as dom
from sujets import access
from sujets.models import (
    InvitationBinome,
    InvitationStatut,
    ManifestationCapacite,
    ManifestationStatut,
    NiveauInvestissement,
    Porteurs,
    ProfilCapacite,
    SuiviSujet,
    Sujet,
    SujetStatut,
)

# --- Textes (doc 2 §9.5, sans tiret long : decision Q15) ---------------------------------------------------------------
MESSAGE_CAPACITE = "Votre entreprise figure parmi celles qui peuvent réaliser ce sujet. Vous serez prévenu dès son ouverture."
MESSAGE_ACCUEIL = "Votre entreprise est inscrite comme entreprise d'accueil de ce sujet. L'étudiant retenu pourra la choisir."
MESSAGE_OUVERT = "Bonne nouvelle : le sujet {code} : {titre} est financé et ouvert. Les candidatures sont reçues jusqu'au {date}."
MESSAGE_PROGRAMME = (
    "Le sujet {code} : {titre} est validé. Son ouverture est prévue sur l'exercice suivant, dans la limite des ressources "
    "disponibles : vous serez prévenu dès son ouverture."
)
CLOSED_REASON = "La mise en relation a pris fin : la conversation reste consultable, en lecture seule."

# Porteurs admis qui comprennent les MPME et start-up (barème : moyen = mixte, lourd = entreprises prioritaires).
PORTEURS_MPME = (Porteurs.MIXTE, Porteurs.ENTREPRISES_PRIORITAIRES)
# Avant l'ouverture : la MPME peut se declarer capable (« avant même la validation »).
STATUTS_AVANT_OUVERTURE = (
    SujetStatut.A_VALIDER,
    SujetStatut.PROPOSE_ENTREPRISE,
    SujetStatut.VALIDATION_RECUE,
    SujetStatut.A_MODIFIER,
    SujetStatut.VALIDE,
    SujetStatut.VALIDE_PROGRAMME,
    SujetStatut.OUVERTURE_PROGRAMMEE,
)
STATUTS_TERMINES = (SujetStatut.ATTRIBUE, SujetStatut.EN_COURS, SujetStatut.TERMINE, SujetStatut.NON_CONFIRME)
CHERCHEUR_ROLES = ("STUDENT", "RESEARCHER")
INVITATION_LIMIT = (30, 24 * 3600)
DEFAULT_DELAI_CANDIDATURE = 30  # jours (decision Q13, valeur par defaut)

MOIS = ("janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre")


def _uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError, AttributeError):
        return None


def date_fr(day: datetime.date) -> str:
    return f"{day.day} {MOIS[day.month - 1]} {day.year}"


def require_mpme(auth: AuthContext | None) -> AuthContext:
    if not access.has(auth, access.CAPACITY):
        raise ForbiddenError("Action réservée aux MPME et start-up.")
    return auth


def assert_en_ligne(sujet: Sujet) -> None:
    """Guichet sensible (DSEC, decision Q4) : aucune action en ligne."""
    if sujet.hors_ligne:
        raise CodedError(
            409,
            "SUJET_HORS_LIGNE",
            "Ce sujet relève du guichet DSEC : la validation et la candidature suivent la procédure hors ligne du guichet.",
        )


def get_visible(auth: AuthContext | None, code: str) -> Sujet:
    sujet = access.visible_queryset(auth).select_related("guichet", "version_courante").filter(code=code).first()
    if sujet is None:
        raise NotFoundError("Sujet introuvable.")
    return sujet


def titre(sujet: Sujet) -> str:
    return sujet.version_courante.titre if sujet.version_courante_id else sujet.code


def porteurs_mpme(sujet: Sujet) -> bool:
    return sujet.porteurs_code in PORTEURS_MPME and sujet.niveau in (NiveauInvestissement.MOYEN, NiveauInvestissement.LOURD)


def entreprise_accueil(sujet: Sujet) -> bool:
    """Sujets legers : la MPME peut seulement se declarer entreprise d'accueil (doc 2 §5.1 et §5.4)."""
    return sujet.niveau == NiveauInvestissement.LEGER


def statut_mpme(sujet: Sujet) -> tuple[str, str]:
    """Statut affiche clairement a la MPME (doc 2 §5.1) : « à valider » ou « financé et ouvert », et les autres cas."""
    if sujet.statut == SujetStatut.OUVERT:
        return "OUVERT", "Financé et ouvert"
    if sujet.statut in (SujetStatut.VALIDE, SujetStatut.VALIDE_PROGRAMME, SujetStatut.OUVERTURE_PROGRAMMEE):
        return "VALIDE", "Validé : ouverture prochaine"
    if sujet.statut in (SujetStatut.ATTRIBUE, SujetStatut.EN_COURS, SujetStatut.TERMINE):
        return "ATTRIBUE", "Attribué"
    if sujet.statut == SujetStatut.NON_CONFIRME:
        return "NON_CONFIRME", "Non confirmé"
    return "A_VALIDER", "À valider"


# --- Entreprise et declaration « Services et compétences » ------------------------------------------------------------


def entite_mpme(user_id):
    from arbitrage.models import EntityKind, EvaluatedEntity

    return EvaluatedEntity.objects.filter(owner_id=user_id, kind=EntityKind.SME).order_by("created_at").first()


def entreprise_nom(user_id) -> str:
    entity = entite_mpme(user_id)
    if entity is not None and entity.name:
        return entity.name
    from accounts.models import User

    return User.objects.filter(id=user_id).values_list("full_name", flat=True).first() or ""


def _guichets_valides() -> dict[str, str]:
    from guichets.models import Guichet

    return {g.code: g.name for g in Guichet.objects.filter(is_sensitive=False).only("code", "name")}


def profil_dict(user_id) -> dict:
    profil = ProfilCapacite.objects.filter(user_id=user_id).first()
    entity = entite_mpme(user_id)
    domaines, guichets, provinces, source = cles_routage(user_id, profil=profil, entity=entity)
    return {
        "declare": profil is not None,
        "domaines": list(profil.domaines) if profil else [],
        "guichets": list(profil.guichets) if profil else [],
        "provinces": list(profil.provinces) if profil else [],
        "services": profil.services if profil else "",
        "equipements": profil.equipements if profil else "",
        "effectif": profil.effectif if profil else None,
        "references": profil.references if profil else "",
        "updated_at": to_json_value(profil.updated_at) if profil else None,
        # Ce que le routage utilise effectivement (declaration, sinon secteur de la fiche entreprise).
        "routage": {"source": source, "domaines": domaines, "guichets": guichets, "provinces": provinces},
        "entreprise": {
            "nom": entity.name if entity else entreprise_nom(user_id),
            "secteur": entity.sector if entity else "",
            "territoire": entity.territory if entity else "",
            "rccm": entity.rccm if entity else "",
        },
    }


def save_profil(auth: AuthContext, data: dict) -> dict:
    require_mpme(auth)
    domaines = list(dict.fromkeys(data.get("domaines") or []))
    unknown = [d for d in domaines if d not in dom.CODES]
    if unknown:
        raise ValidationError("Domaine inconnu du référentiel.", {"domaines": unknown})
    guichets = [g.upper() if g.upper().startswith("GCL-") else f"GCL-{g.upper()}" for g in data.get("guichets") or []]
    guichets = list(dict.fromkeys(guichets))
    valides = _guichets_valides()
    if any(g not in valides for g in guichets):
        raise ValidationError("Guichet inconnu ou non ouvert en ligne.", {"guichets": [g for g in guichets if g not in valides]})
    provinces = list(dict.fromkeys(data.get("provinces") or []))
    if any(p not in PROVINCES for p in provinces):
        raise ValidationError("Province inconnue.", {"provinces": [p for p in provinces if p not in PROVINCES]})
    values = {
        "domaines": domaines,
        "guichets": guichets,
        "provinces": provinces,
        "services": data.get("services", ""),
        "equipements": data.get("equipements", ""),
        "effectif": data.get("effectif"),
        "references": data.get("references", ""),
    }
    with transaction.atomic():
        profil, created = ProfilCapacite.objects.update_or_create(user_id=auth.user_id, defaults=values)
        write_audit_log(
            user_id=auth.user_id,
            action="sujet.profil_capacite_" + ("create" if created else "update"),
            resource_type="ProfilCapacite",
            resource_id=auth.user_id,
            after={"domaines": domaines, "guichets": guichets, "provinces": provinces},
        )
    return profil_dict(auth.user_id)


def cles_routage(user_id, *, profil=None, entity=None) -> tuple[list[str], list[str], list[str], str]:
    """
    Domaines, guichets et provinces utilises pour router les sujets vers la MPME. Declaration facultative : sans
    declaration, repli sur le secteur et le territoire de la fiche entreprise existante (aucune donnee invalidee).
    """
    profil = profil if profil is not None else ProfilCapacite.objects.filter(user_id=user_id).first()
    if profil is not None and (profil.domaines or profil.guichets):
        return list(profil.domaines), list(profil.guichets), list(profil.provinces), "DECLARATION"
    entity = entity if entity is not None else entite_mpme(user_id)
    if entity is None:
        return [], [], list(profil.provinces) if profil else [], "AUCUNE"
    domaines = dom.infer(entity.sector)
    provinces = list(profil.provinces) if profil and profil.provinces else [p for p in PROVINCES if p in (entity.territory or "")]
    return domaines, [], provinces, "FICHE_ENTREPRISE" if domaines else "AUCUNE"


def filtre_mpme(user_id) -> Q:
    """
    Regle de routage MPME (GCL-SPEC-DASH-2026-01 §4.4, plan §4) : competences du sujet ∩ competences declarees, ou
    guichet du sujet parmi les guichets declares ; province : sujet « toutes provinces » ou province declaree. Tous les
    niveaux sont proposes : les legers avec la mention « entreprise d'accueil ».
    """
    domaines, guichets, provinces, _ = cles_routage(user_id)
    if not domaines and not guichets:
        return Q(pk__in=[])
    secteur = Q()
    for code in domaines:
        secteur |= Q(competences__contains=[code])
    if guichets:
        secteur |= Q(guichet__code__in=guichets)
    if provinces:
        return secteur & (Q(province="") | Q(province__in=provinces))
    return secteur


# --- Presentation -------------------------------------------------------------------------------------------------------


def manifestation_dict(m: ManifestationCapacite, *, with_pieces: bool = True) -> dict:
    data = {
        "id": str(m.id),
        "sujet_code": m.sujet.code,
        "nature": "ACCUEIL" if entreprise_accueil(m.sujet) else "REALISATION",
        "entreprise_nom": m.entreprise_nom,
        "description": m.description,
        "equipements": m.equipements,
        "personnel": m.personnel,
        "references": m.references,
        "accord_transmission": m.accord_transmission,
        "statut": m.statut,
        "created_at": to_json_value(m.created_at),
        "updated_at": to_json_value(m.updated_at),
    }
    if with_pieces:
        data["pieces"] = [{"id": str(d.id), "name": d.original_name} for d in m.pieces.all()]
    return data


def compte_capacites(sujet: Sujet) -> int:
    return ManifestationCapacite.objects.filter(sujet=sujet, statut=ManifestationStatut.ACTIVE).count()


def actions_mpme(auth: AuthContext, sujet: Sujet, *, manifestation=None, candidature=None) -> dict:
    """Actions de la MPME sur ce sujet (chaque route les verifie de nouveau)."""
    en_ligne = not sujet.hors_ligne and sujet.publie
    accueil = entreprise_accueil(sujet)
    active = manifestation is not None and manifestation.statut == ManifestationStatut.ACTIVE
    from sujets import candidatures

    return {
        "realiser": en_ligne and not accueil and sujet.statut in STATUTS_AVANT_OUVERTURE and not active,
        "accueillir": en_ligne and accueil and sujet.statut not in STATUTS_TERMINES and not active,
        "retirer": en_ligne and active,
        "inviter": en_ligne and porteurs_mpme(sujet) and sujet.statut not in STATUTS_TERMINES,
        "candidater": candidature is None and candidatures.peut_candidater(auth, sujet)[0],
        # Une MPME peut aussi etre donneur d'ordre (GCL-SPEC-DASH-2026-01 §4.4) : la validation est au Lot 1.
        "valider": access.can_validate(auth, sujet),
    }


def mpme_summary(auth: AuthContext, sujet: Sujet, *, manifestations: dict, candidatures_: dict, compte: dict) -> dict:
    from sujets import presenters

    code, label = statut_mpme(sujet)
    manifestation = manifestations.get(sujet.id)
    candidature = candidatures_.get(sujet.id)
    return {
        **presenters.summary(sujet),
        "statut_mpme": code,
        "statut_mpme_label": label,
        "entreprise_accueil": entreprise_accueil(sujet),
        "porteurs_mpme": porteurs_mpme(sujet),
        "entreprises_capables": compte.get(sujet.id, 0),
        "ma_capacite": manifestation_dict(manifestation, with_pieces=False) if manifestation else None,
        "ma_candidature": {"id": str(candidature.id), "status": candidature.status} if candidature else None,
        "actions_mpme": actions_mpme(auth, sujet, manifestation=manifestation, candidature=candidature),
    }


def _context(auth: AuthContext, sujets: list[Sujet]) -> dict:
    from applications.models import Application
    from core.enums import ApplicationStatus

    ids = [s.id for s in sujets]
    manifestations = {
        m.sujet_id: m for m in ManifestationCapacite.objects.select_related("sujet").filter(user_id=auth.user_id, sujet_id__in=ids)
    }
    candidatures_ = {
        a.sujet_id: a for a in Application.objects.filter(user_id=auth.user_id, sujet_id__in=ids).exclude(status=ApplicationStatus.REJECTED)
    }
    compte = dict(
        ManifestationCapacite.objects.filter(sujet_id__in=ids, statut=ManifestationStatut.ACTIVE)
        .values("sujet_id")
        .annotate(n=Count("id"))
        .values_list("sujet_id", "n")
    )
    return {"manifestations": manifestations, "candidatures_": candidatures_, "compte": compte}


def list_for_mpme(auth: AuthContext, params) -> dict:
    """« Sujets pour votre entreprise » : routage (ou tout le catalogue publie si `elargir`), filtres, pagination."""
    from sujets import routing

    require_mpme(auth)
    elargir = (params.get("elargir") or "").lower() in ("1", "true", "oui")
    qs: QuerySet[Sujet] = routing.published() if elargir else routing.for_sme(auth)
    qs = qs.select_related("guichet", "version_courante")
    if params.get("q"):
        term = params["q"].strip()[:100]
        qs = qs.filter(Q(code__icontains=term) | Q(version_courante__titre__icontains=term))
    if params.get("niveau") in NiveauInvestissement.values:
        qs = qs.filter(niveau=params["niveau"])
    if params.get("guichet"):
        code = params["guichet"].upper()
        qs = qs.filter(guichet__code=code if code.startswith("GCL-") else f"GCL-{code}")
    if params.get("province"):
        qs = qs.filter(Q(province=params["province"]) | Q(province=""))
    statut = params.get("statut")
    if statut == "OUVERT":
        qs = qs.filter(statut=SujetStatut.OUVERT)
    elif statut == "A_VALIDER":
        qs = qs.filter(statut__in=access.VALIDATION_STATUTS)
    try:
        page = max(1, int(params.get("page") or 1))
        size = min(100, max(1, int(params.get("pageSize") or 25)))
    except ValueError:
        page, size = 1, 25
    total = qs.count()
    # Moyens et lourds d'abord (sujets ouverts aux entreprises), puis legers (entreprise d'accueil).
    rows = _ordered(qs, page, size)
    ctx = _context(auth, rows)
    domaines, guichets, provinces, source = cles_routage(auth.user_id)
    return {
        "items": [mpme_summary(auth, s, **ctx) for s in rows],
        "total": total,
        "page": page,
        "page_size": size,
        "elargi": elargir,
        "routage": {"source": source, "domaines": domaines, "guichets": guichets, "provinces": provinces},
    }


def _ordered(qs: QuerySet[Sujet], page: int, size: int) -> list[Sujet]:
    from django.db.models import Case, IntegerField, Value, When

    rank = Case(
        When(niveau=NiveauInvestissement.LOURD, then=Value(0)),
        When(niveau=NiveauInvestissement.MOYEN, then=Value(1)),
        default=Value(2),
        output_field=IntegerField(),
    )
    return list(qs.annotate(rang_mpme=rank).order_by("rang_mpme", "code")[(page - 1) * size : page * size])


def detail_for_mpme(auth: AuthContext, code: str) -> dict:
    from sujets import presenters

    require_mpme(auth)
    sujet = get_visible(auth, code)
    ctx = _context(auth, [sujet])
    manifestation = ctx["manifestations"].get(sujet.id)
    data = mpme_summary(auth, sujet, **ctx)
    data["fiche"] = presenters.detail(sujet, auth)
    if manifestation is not None:
        data["ma_capacite"] = manifestation_dict(manifestation)
    data["mes_invitations"] = [
        invitation_dict(i, auth.user_id)
        for i in InvitationBinome.objects.select_related("sujet", "chercheur", "entreprise", "sujet__version_courante").filter(
            sujet=sujet, entreprise_id=auth.user_id
        )
    ]
    data["message_capacite"] = MESSAGE_ACCUEIL if entreprise_accueil(sujet) else MESSAGE_CAPACITE
    return data


# --- « Nous pouvons réaliser ce sujet » (doc 2 §5.2) et « Proposer d'accueillir le projet » (§5.4) --------------------


def _pieces(auth: AuthContext, ids) -> list:
    from documents.models import Document

    ids = list(dict.fromkeys(str(i) for i in ids or []))
    if not ids:
        return []
    docs = list(Document.objects.filter(id__in=[_uuid(i) for i in ids if _uuid(i)], owner_id=auth.user_id))
    if len(docs) != len(ids):
        raise ValidationError("Un ou plusieurs documents référencés sont invalides.")
    if any(not d.is_usable for d in docs):
        raise ValidationError("Un ou plusieurs documents n'ont pas été validés par l'analyse antivirale (analyse en cours ou fichier bloqué).")
    return docs


def declarer_capacite(auth: AuthContext, code: str, data: dict) -> dict:
    require_mpme(auth)
    sujet = get_visible(auth, code)
    assert_en_ligne(sujet)
    accueil = entreprise_accueil(sujet)
    if accueil and sujet.statut in STATUTS_TERMINES:
        raise ConflictError("Ce sujet n'accepte plus d'entreprise d'accueil.")
    if not accueil and sujet.statut not in STATUTS_AVANT_OUVERTURE:
        raise ConflictError(
            "Ce sujet est déjà ouvert : déposez directement votre candidature."
            if sujet.statut == SujetStatut.OUVERT
            else "Ce sujet n'accepte plus de déclaration de capacité."
        )
    pieces = _pieces(auth, data.get("piece_ids"))
    values = {
        "entreprise_nom": entreprise_nom(auth.user_id)[:200],
        "description": data["description"],
        "equipements": data.get("equipements", ""),
        "personnel": data.get("personnel", ""),
        "references": data.get("references", ""),
        "accord_transmission": bool(data.get("accord_transmission")),
        "statut": ManifestationStatut.ACTIVE,
    }
    with transaction.atomic():
        manifestation, created = ManifestationCapacite.objects.select_for_update().get_or_create(
            sujet=sujet, user_id=auth.user_id, defaults=values
        )
        if not created:
            for name, value in values.items():
                setattr(manifestation, name, value)
            manifestation.save()
        manifestation.pieces.set(pieces)
        write_audit_log(
            user_id=auth.user_id,
            action="sujet.capacite_" + ("accueil" if accueil else "declare"),
            resource_type="ManifestationCapacite",
            resource_id=manifestation.id,
            after={"sujet": sujet.code, "accordTransmission": manifestation.accord_transmission, "pieces": len(pieces)},
        )
    manifestation = ManifestationCapacite.objects.select_related("sujet").get(id=manifestation.id)
    return {
        "manifestation": manifestation_dict(manifestation),
        "message": MESSAGE_ACCUEIL if accueil else MESSAGE_CAPACITE,
        "entreprises_capables": compte_capacites(sujet),
    }


def retirer_capacite(auth: AuthContext, code: str) -> dict:
    require_mpme(auth)
    sujet = get_visible(auth, code)
    with transaction.atomic():
        manifestation = (
            ManifestationCapacite.objects.select_for_update()
            .filter(sujet=sujet, user_id=auth.user_id, statut=ManifestationStatut.ACTIVE)
            .first()
        )
        if manifestation is None:
            raise NotFoundError("Aucune déclaration en cours pour ce sujet.")
        manifestation.statut = ManifestationStatut.RETIREE
        manifestation.save(update_fields=["statut", "updated_at"])
        write_audit_log(
            user_id=auth.user_id, action="sujet.capacite_retire", resource_type="ManifestationCapacite", resource_id=manifestation.id
        )
    return {"entreprises_capables": compte_capacites(sujet)}


def compte_public(auth: AuthContext, code: str) -> dict:
    """Nombre d'entreprises capables, indique aux donneurs d'ordre sur la fiche (§5.2) ; sans aucune identite."""
    sujet = get_visible(auth, code)
    return {"code": sujet.code, "entreprises_capables": compte_capacites(sujet)}


def list_capacites_staff(auth: AuthContext, code: str) -> list[dict]:
    """Personnel de l'Incubateur : declarations du sujet ; l'accord de transmission dit si le profil peut etre transmis."""
    if not access.is_staff(auth):
        raise ForbiddenError("Liste réservée au personnel de l'Incubateur.")
    sujet = get_visible(auth, code)
    rows = ManifestationCapacite.objects.select_related("sujet").prefetch_related("pieces").filter(sujet=sujet).order_by("created_at")
    write_audit_log(user_id=auth.user_id, action="sujet.capacites_read", resource_type="Sujet", resource_id=sujet.id)
    return [manifestation_dict(m) for m in rows]


# --- Liste d'attente (« Suivre ce sujet ») -------------------------------------------------------------------------------


def suivre(auth: AuthContext, code: str) -> dict:
    if not access.has(auth, access.FOLLOW):
        raise ForbiddenError("Action réservée aux étudiants-chercheurs, encadreurs et laboratoires.")
    sujet = get_visible(auth, code)
    assert_en_ligne(sujet)
    if sujet.statut in STATUTS_TERMINES:
        raise ConflictError("Ce sujet n'a plus de liste d'attente.")
    with transaction.atomic():
        suivi, created = SuiviSujet.objects.get_or_create(sujet=sujet, user_id=auth.user_id)
        if created:
            write_audit_log(
                user_id=auth.user_id, action="sujet.suivre", resource_type="SuiviSujet", resource_id=suivi.id, after={"sujet": sujet.code}
            )
    return {"suivi": True, "code": sujet.code}


def ne_plus_suivre(auth: AuthContext, code: str) -> dict:
    sujet = get_visible(auth, code)
    deleted, _ = SuiviSujet.objects.filter(sujet=sujet, user_id=auth.user_id).delete()
    if deleted:
        write_audit_log(user_id=auth.user_id, action="sujet.ne_plus_suivre", resource_type="Sujet", resource_id=sujet.id)
    return {"suivi": False, "code": sujet.code}


# --- Mise en relation (doc 2 §5.4, §6 ; decision Q10) ---------------------------------------------------------------------


def _fiche_etudiant(user_id) -> dict:
    from registration.models import RegistrationFiche

    fiche = RegistrationFiche.objects.filter(user_id=user_id, kind="ETUDIANT").order_by("-updated_at").first()
    return fiche.answers if fiche and isinstance(fiche.answers, dict) else {}


STATUT_ACADEMIQUE = {"LICENCE": "Licence", "MASTER": "Master", "DOCTORAT": "Doctorat", "DIPLOME": "Chercheur indépendant"}


def profil_resume(user) -> dict:
    """Profil resume d'un etudiant-chercheur, SANS coordonnees (ni courriel, ni telephone, ni adresse)."""
    answers = _fiche_etudiant(user.id)
    roles = set(user.roles.values_list("role", flat=True))
    domaines = [answers.get("domaine")] + list(answers.get("domaines_secondaires") or [])
    return {
        "id": str(user.id),
        "full_name": user.full_name,
        "profil": "Chercheur" if "RESEARCHER" in roles and "STUDENT" not in roles else "Étudiant-chercheur",
        "niveau": STATUT_ACADEMIQUE.get(answers.get("statut_academique") or "", None),
        "filiere": (answers.get("filiere") or "")[:200] or None,
        "domaines": [dom.label(d) for d in domaines if d and d in dom.CODES],
    }


def chercheurs_du_sujet(auth: AuthContext, code: str) -> list[dict]:
    """Etudiants-chercheurs qui suivent le sujet : la MPME peut les inviter (profil resume, sans coordonnees)."""
    require_mpme(auth)
    sujet = get_visible(auth, code)
    assert_en_ligne(sujet)
    if not porteurs_mpme(sujet):
        raise ConflictError("Ce sujet n'est pas ouvert aux MPME en binôme avec un jeune chercheur.")
    suivis = (
        SuiviSujet.objects.select_related("user")
        .filter(sujet=sujet, user__status="ACTIVE", user__roles__role__in=CHERCHEUR_ROLES)
        .exclude(user_id=auth.user_id)
        .distinct()
        .order_by("created_at")
    )
    invitations = {
        str(i.chercheur_id): i.statut for i in InvitationBinome.objects.filter(sujet=sujet, entreprise_id=auth.user_id).order_by("created_at")
    }
    return [{**profil_resume(s.user), "invitation": invitations.get(str(s.user_id))} for s in suivis]


def invitation_dict(invitation: InvitationBinome, user_id) -> dict:
    mine = str(invitation.entreprise_id) == str(user_id)
    sujet = invitation.sujet
    return {
        "id": str(invitation.id),
        "sujet": {"code": sujet.code, "titre": titre(sujet), "niveau": sujet.niveau, "statut": sujet.statut},
        "entreprise": {"id": str(invitation.entreprise_id), "nom": entreprise_nom(invitation.entreprise_id)},
        "chercheur": profil_resume(invitation.chercheur)
        if mine
        else {"id": str(invitation.chercheur_id), "full_name": invitation.chercheur.full_name},
        "message": invitation.message,
        "statut": invitation.statut,
        "conversation_id": str(invitation.conversation_id)
        if invitation.conversation_id and invitation.statut == InvitationStatut.ACCEPTED
        else None,
        "created_at": to_json_value(invitation.created_at),
        "decided_at": to_json_value(invitation.decided_at) if invitation.decided_at else None,
    }


def _invitations_qs():
    return InvitationBinome.objects.select_related("sujet__version_courante", "entreprise", "chercheur")


def inviter(auth: AuthContext, code: str, data: dict) -> dict:
    from accounts.models import User

    require_mpme(auth)
    sujet = get_visible(auth, code)
    assert_en_ligne(sujet)
    if not porteurs_mpme(sujet):
        raise ConflictError("Ce sujet n'est pas ouvert aux MPME en binôme avec un jeune chercheur.")
    if sujet.statut in STATUTS_TERMINES:
        raise ConflictError("Ce sujet n'accepte plus de mise en relation.")
    chercheur_id = _uuid(data.get("chercheur_id"))
    # Seuls les etudiants-chercheurs qui suivent le sujet peuvent etre invites : aucune recherche de comptes.
    suit = (
        chercheur_id
        and SuiviSujet.objects.filter(sujet=sujet, user_id=chercheur_id, user__status="ACTIVE", user__roles__role__in=CHERCHEUR_ROLES).exists()
    )
    if not suit or str(chercheur_id) == str(auth.user_id):
        raise NotFoundError("Étudiant-chercheur introuvable parmi ceux qui suivent ce sujet.")
    check_rate_limit(f"sujets:binome:{auth.user_id}", *INVITATION_LIMIT)
    chercheur = User.objects.get(id=chercheur_id)
    try:
        with transaction.atomic():
            invitation = InvitationBinome.objects.create(
                sujet=sujet, entreprise_id=auth.user_id, chercheur=chercheur, message=data.get("message", "")
            )
            write_audit_log(
                user_id=auth.user_id,
                action="sujet.binome_invite",
                resource_type="InvitationBinome",
                resource_id=invitation.id,
                after={"sujet": sujet.code, "chercheurId": str(chercheur.id)},
            )
            _notify_invitation(invitation)
    except IntegrityError as exc:
        raise ConflictError("Une invitation est déjà en cours ou acceptée avec cet étudiant-chercheur pour ce sujet.") from exc
    return invitation_dict(_invitations_qs().get(id=invitation.id), auth.user_id)


def _space(user_id) -> str:
    from accounts.models import UserRoleAssignment

    roles = set(UserRoleAssignment.objects.filter(user_id=user_id).values_list("role", flat=True))
    return "/chercheur" if "RESEARCHER" in roles and "STUDENT" not in roles else "/etudiant"


def _notify(user_id, *, type, title, body, metadata, channel=NotificationChannel.EMAIL) -> None:
    from notifications.services import enqueue_notification

    enqueue_notification(user_id=user_id, type=type, channel=channel, title=title[:200], body=body, metadata=metadata)


def _notify_invitation(invitation: InvitationBinome) -> None:
    sujet = invitation.sujet
    nom = entreprise_nom(invitation.entreprise_id)
    link = f"{settings.APP_URL}{_space(invitation.chercheur_id)}/sujets"
    _notify(
        invitation.chercheur_id,
        type=NotificationType.SUJET_INVITATION_BINOME,
        title="Invitation à former un binôme",
        body=(
            f"{nom} vous invite à former un binôme pour le sujet {sujet.code} : {titre(sujet)}. "
            f"Acceptez ou refusez l'invitation depuis votre espace ; une fois acceptée, une conversation s'ouvre dans votre "
            f"messagerie. {link}"
        ),
        metadata={"kind": "sujet_binome_invitation", "invitationId": str(invitation.id), "sujet": sujet.code, "link": link},
    )


def invitations_recues(auth: AuthContext) -> list[dict]:
    if not auth or not set(auth.roles) & set(CHERCHEUR_ROLES):
        raise ForbiddenError("Invitations réservées aux étudiants-chercheurs.")
    rows = _invitations_qs().filter(chercheur_id=auth.user_id).exclude(statut=InvitationStatut.CANCELLED)
    return [invitation_dict(i, auth.user_id) for i in rows]


def invitations_envoyees(auth: AuthContext) -> list[dict]:
    require_mpme(auth)
    return [invitation_dict(i, auth.user_id) for i in _invitations_qs().filter(entreprise_id=auth.user_id)]


def repondre(auth: AuthContext, invitation_id, decision: str) -> dict:
    """Le chercheur invite accepte ou refuse ; acceptee, l'invitation ouvre (ou rouvre) la conversation BINOME."""
    pk = _uuid(invitation_id)
    with transaction.atomic():
        invitation = InvitationBinome.objects.select_for_update().filter(id=pk, chercheur_id=auth.user_id).first() if pk else None
        if invitation is None:
            raise NotFoundError("Invitation introuvable.")
        if invitation.statut != InvitationStatut.PENDING:
            raise ConflictError("Cette invitation a déjà reçu une réponse ou a été annulée.")
        sujet = Sujet.objects.select_related("version_courante").get(id=invitation.sujet_id)
        if decision == "ACCEPT":
            assert_en_ligne(sujet)
            invitation.statut = InvitationStatut.ACCEPTED
            invitation.conversation = ouvrir_conversation(invitation, sujet)
        else:
            invitation.statut = InvitationStatut.DECLINED
        invitation.decided_at = timezone.now()
        invitation.save(update_fields=["statut", "conversation", "decided_at", "updated_at"])
        write_audit_log(
            user_id=auth.user_id,
            action="sujet.binome_" + ("accept" if decision == "ACCEPT" else "decline"),
            resource_type="InvitationBinome",
            resource_id=invitation.id,
            after={"sujet": sujet.code, "conversationId": str(invitation.conversation_id) if invitation.conversation_id else None},
        )
        accepted = invitation.statut == InvitationStatut.ACCEPTED
        link = f"{settings.APP_URL}/tableau-de-bord/pme/sujets/" + (f"messages/{invitation.conversation_id}" if accepted else sujet.code)
        _notify(
            invitation.entreprise_id,
            type=NotificationType.SUJET_INVITATION_BINOME,
            title="Invitation acceptée" if accepted else "Invitation refusée",
            body=(
                f"{auth_name(auth)} a accepté votre invitation à former un binôme pour le sujet {sujet.code}. "
                f"La conversation est ouverte dans votre messagerie. {link}"
                if accepted
                else f"{auth_name(auth)} a décliné votre invitation à former un binôme pour le sujet {sujet.code}."
            ),
            metadata={"kind": "sujet_binome_reponse", "invitationId": str(invitation.id), "sujet": sujet.code, "link": link},
        )
    return invitation_dict(_invitations_qs().get(id=invitation.id), auth.user_id)


def auth_name(auth: AuthContext) -> str:
    from accounts.models import User

    return User.objects.filter(id=auth.user_id).values_list("full_name", flat=True).first() or ""


def annuler(auth: AuthContext, invitation_id) -> dict:
    """La MPME annule une invitation en attente, ou met fin a un binome accepte qui n'est engage dans aucune candidature."""
    require_mpme(auth)
    pk = _uuid(invitation_id)
    with transaction.atomic():
        invitation = InvitationBinome.objects.select_for_update().filter(id=pk, entreprise_id=auth.user_id).first() if pk else None
        if invitation is None:
            raise NotFoundError("Invitation introuvable.")
        if invitation.statut not in (InvitationStatut.PENDING, InvitationStatut.ACCEPTED):
            raise ConflictError("Cette invitation n'est plus en cours.")
        from core.enums import ApplicationStatus

        if invitation.candidatures.exclude(application__status=ApplicationStatus.REJECTED).exists():
            raise ConflictError("Ce jeune chercheur est associé à votre candidature : le binôme ne peut plus être annulé.")
        was_accepted = invitation.statut == InvitationStatut.ACCEPTED
        invitation.statut = InvitationStatut.CANCELLED
        invitation.decided_at = timezone.now()
        invitation.save(update_fields=["statut", "decided_at", "updated_at"])
        if was_accepted:
            fermer_conversation_si_inactive(invitation)
        write_audit_log(user_id=auth.user_id, action="sujet.binome_cancel", resource_type="InvitationBinome", resource_id=invitation.id)
    return invitation_dict(_invitations_qs().get(id=invitation.id), auth.user_id)


# --- Conversation BINOME (messagerie existante) ---------------------------------------------------------------------------


def _subject(sujet: Sujet) -> str:
    return f"Binôme sur le sujet {sujet.code} : {titre(sujet)}"[:300]


def ouvrir_conversation(invitation: InvitationBinome, sujet: Sujet):
    """
    Une conversation BINOME par paire (jeune chercheur, MPME) : creee a la premiere acceptation, rouverte et renommee
    pour un autre sujet. `candidate` = jeune chercheur, `professor` = compte de la MPME (deux participants seulement).
    """
    from messagerie.models import Conversation, ConversationKind, ConversationStatus, ParticipantState

    conversation = (
        Conversation.objects.select_for_update()
        .filter(kind=ConversationKind.BINOME, candidate_id=invitation.chercheur_id, professor_id=invitation.entreprise_id)
        .first()
    )
    subject = _subject(sujet)
    if conversation is None:
        conversation = Conversation.objects.create(
            kind=ConversationKind.BINOME, candidate_id=invitation.chercheur_id, professor_id=invitation.entreprise_id, subject=subject
        )
        write_audit_log(
            user_id=None,
            action="messagerie.conversation_open",
            resource_type="ChatConversation",
            resource_id=conversation.id,
            after={"kind": ConversationKind.BINOME, "candidateId": str(invitation.chercheur_id), "professorId": str(invitation.entreprise_id)},
        )
    else:
        reopened = conversation.status == ConversationStatus.CLOSED
        conversation.status = ConversationStatus.OPEN
        conversation.closed_at = None
        conversation.closed_reason = ""
        conversation.subject = subject
        conversation.save(update_fields=["status", "closed_at", "closed_reason", "subject", "updated_at"])
        if reopened:
            write_audit_log(user_id=None, action="messagerie.conversation_reopen", resource_type="ChatConversation", resource_id=conversation.id)
    for user_id in conversation.participant_ids():
        ParticipantState.objects.get_or_create(conversation=conversation, user_id=user_id)
    return conversation


def fermer_conversation_si_inactive(invitation: InvitationBinome) -> None:
    """Plus aucun binome accepte entre les deux comptes : la conversation passe en lecture seule."""
    from messagerie.models import ConversationStatus

    conversation = invitation.conversation
    if conversation is None or conversation.status != ConversationStatus.OPEN:
        return
    still = InvitationBinome.objects.filter(
        entreprise_id=invitation.entreprise_id, chercheur_id=invitation.chercheur_id, statut=InvitationStatut.ACCEPTED
    ).exists()
    if still:
        return
    conversation.status = ConversationStatus.CLOSED
    conversation.closed_at = timezone.now()
    conversation.closed_reason = CLOSED_REASON
    conversation.save(update_fields=["status", "closed_at", "closed_reason", "updated_at"])
    write_audit_log(user_id=None, action="messagerie.conversation_close", resource_type="ChatConversation", resource_id=conversation.id)


# --- Mes sujets : la meme entreprise, porteur et donneur d'ordre (GCL-SPEC-DASH-2026-01 §4.4) ----------------------------


def mes_sujets(auth: AuthContext) -> dict:
    from applications.models import Application

    require_mpme(auth)
    manifestations = ManifestationCapacite.objects.select_related("sujet__version_courante", "sujet__guichet").filter(user_id=auth.user_id)
    applications = (
        Application.objects.select_related("sujet__version_courante", "sujet__guichet")
        .filter(user_id=auth.user_id, sujet__isnull=False)
        .order_by("-created_at")
    )
    return {
        "capacites": [
            {**manifestation_dict(m, with_pieces=False), "sujet_titre": titre(m.sujet), "sujet_statut": statut_mpme(m.sujet)[1]}
            for m in manifestations.order_by("-updated_at")
        ],
        "candidatures": [
            {
                "id": str(a.id),
                "sujet_code": a.sujet.code,
                "sujet_titre": titre(a.sujet),
                "status": a.status,
                "submitted_at": to_json_value(a.submitted_at) if a.submitted_at else None,
            }
            for a in applications
        ],
        "invitations": invitations_envoyees(auth),
        # Vue « donneur d'ordre » : la validation (Lot 1) est accessible si le compte a aussi ce role.
        "donneur_ordre": {
            "peut_valider": access.has(auth, access.VALIDATE),
            "lien": _lien_validation(auth),
        },
    }


def _lien_validation(auth: AuthContext) -> str | None:
    if not access.has(auth, access.VALIDATE):
        return None
    roles = set(auth.roles)
    if "PRINCIPAL" in roles:
        return "/tableau-de-bord/donneur-ordre/sujets"
    if "COMPANY" in roles:
        return "/entreprise/sujets"
    return "/institution/sujets"


# --- Notification d'ouverture (scenario 8) ---------------------------------------------------------------------------------


def on_historique(row) -> None:
    """Appele a chaque ligne du journal des etats : ouverture, ou ouverture programmee sur l'exercice suivant."""
    if row.vers_statut == row.de_statut:
        return
    if row.vers_statut == SujetStatut.OUVERT:
        notifier_ouverture(row.sujet_id)
    elif row.vers_statut == SujetStatut.OUVERTURE_PROGRAMMEE:
        notifier_programmee(row.sujet_id)


def date_limite(day: datetime.date | None = None) -> datetime.date:
    days = int(getattr(settings, "SUJETS_DELAI_CANDIDATURE_JOURS", DEFAULT_DELAI_CANDIDATURE))
    return (day or timezone.localdate()) + datetime.timedelta(days=days)


def notifier_ouverture(sujet_id) -> int:
    """
    « Sujet financé et ouvert » (doc 2 §8) : les MPME declarees capables d'abord (« prévenue en premier », §5.2), puis
    la liste d'attente (etudiants-chercheurs, encadreurs, laboratoires). Une seule fois par destinataire.
    """
    sujet = Sujet.objects.select_related("version_courante").get(id=sujet_id)
    body = MESSAGE_OUVERT.format(code=sujet.code, titre=titre(sujet), date=date_fr(date_limite()))
    now = timezone.now()
    sent = 0
    capables = ManifestationCapacite.objects.filter(sujet=sujet, statut=ManifestationStatut.ACTIVE, notifiee_ouverture_le__isnull=True)
    for m in capables.order_by("created_at"):
        _notify(
            m.user_id,
            type=NotificationType.SUJET_OUVERT,
            title=f"Sujet ouvert : {sujet.code}",
            body=body,
            metadata={
                "kind": "sujet_ouvert",
                "sujet": sujet.code,
                "link": f"{settings.APP_URL}/tableau-de-bord/pme/sujets/{sujet.code}",
                "priorite": True,
            },
        )
        sent += 1
    capables.update(notifiee_ouverture_le=now)
    suivis = SuiviSujet.objects.filter(sujet=sujet, notifie_ouverture_le__isnull=True).exclude(
        user_id__in=ManifestationCapacite.objects.filter(sujet=sujet, statut=ManifestationStatut.ACTIVE).values("user_id")
    )
    for s in suivis.order_by("created_at"):
        _notify(
            s.user_id,
            type=NotificationType.SUJET_OUVERT,
            title=f"Sujet ouvert : {sujet.code}",
            body=body,
            metadata={"kind": "sujet_ouvert", "sujet": sujet.code},
        )
        sent += 1
    suivis.update(notifie_ouverture_le=now)
    return sent


def notifier_programmee(sujet_id) -> int:
    """« Ouverture prévue sur l'exercice suivant » : entreprises et etudiants interesses (doc 2 §8)."""
    sujet = Sujet.objects.select_related("version_courante").get(id=sujet_id)
    body = MESSAGE_PROGRAMME.format(code=sujet.code, titre=titre(sujet))
    users = set(ManifestationCapacite.objects.filter(sujet=sujet, statut=ManifestationStatut.ACTIVE).values_list("user_id", flat=True))
    users |= set(SuiviSujet.objects.filter(sujet=sujet).values_list("user_id", flat=True))
    for user_id in users:
        _notify(
            user_id,
            type=NotificationType.SUJET_OUVERTURE_PROGRAMMEE,
            title=f"Ouverture prévue : {sujet.code}",
            body=body,
            metadata={"kind": "sujet_ouverture_programmee", "sujet": sujet.code},
        )
    return len(users)
