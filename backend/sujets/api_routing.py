"""
Routes /api/v1 du Lot 2a : routage des sujets vers les tableaux de bord (GCL-SPEC-DASH-2026-01 §4, §6, §7).

Toutes heritent de `SujetsView` : 404 `SUJETS_DISABLED` tant que le module est ferme (controle avant l'authentification).

- GET /sujets-routage/{espace} : sujets proposes par defaut dans l'espace (etudiant, chercheur, professeur,
  centre-recherche, guichet, partenaire), calcules par `sujets.routing` (filtre deterministe), CLASSES par
  `matching.engine.score_sujet` (le classement n'ajoute ni ne retire aucun sujet). `elargir=true` : tout le catalogue
  lisible, avec les memes cartes. Etudiant et chercheur : `autresNiveaux` = sujets de leur formation d'un autre
  niveau, affiches grises avec le motif (hors routage).
- GET /sujets-routage/admin/portefeuilles : tous les sujets regroupes par responsable de suivi (doc 1 §4.9).
- POST /sujets-routage/{code}/candidature : candidature d'un etudiant ou d'un chercheur a un sujet ouvert ; c'est une
  `applications.Application` (brouillon, champ `sujet` renseigne) completee et soumise par le circuit existant.
  Controle d'age (moins de 40 ans) et de niveau : seulement pour les candidatures a un sujet.
- PUT et DELETE /sujets-routage/{code}/appui/{nature} : se proposer comme encadreur, porter, co-porter, accueillir les
  essais, contribuer (partenaire). La liste d'attente (« Suivre ») est celle du Lot 2b (POST /sujets/{code}/suivi).
- GET, POST /admin/sujets-partenaires et DELETE /admin/sujets-partenaires/{id} : perimetre des partenaires
  (`SujetPartenaire` : sujet designe, guichet ou filiere), `sujet:manage`.
"""

from __future__ import annotations

from django.db import IntegrityError, transaction
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework import serializers
from rest_framework.response import Response

from contact.inputs import StrictSerializer
from core.audit import write_audit_log
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.openapi import api_doc, doc_serializer, envelope
from core.validators import validate
from matching import domains as dom
from matching.engine import rank_sujets
from matching.profiles import DomainSet
from sujets import access, presenters, routing
from sujets.api import SujetsView
from sujets.models import Sujet, SujetPartenaire, SujetStatut
from sujets.routage_models import NatureAppui, PropositionAppui, StatutAppui
from sujets.schemas import _SUMMARY

TAG = "Sujets (tableaux de bord)"
MAX_PAGE_SIZE = 100
TRL_EXTRAIT = 280
HORS_LIGNE = "Guichet DSEC : validation et candidature selon la procédure hors ligne du guichet, aucune action en ligne."
ACCUEIL_MPME = (
    "Votre compte est celui d'une MPME : pour accueillir ce projet, utilisez « Proposer d'accueillir le projet » "
    "dans votre espace MPME (rubrique « Sujets pour votre entreprise »)."
)
STATUTS_CLOS = (SujetStatut.TERMINE, SujetStatut.NON_CONFIRME)
CONTRIBUTIONS = {
    "PLATEAU": "Plateau technique",
    "DONNEES": "Données",
    "DEBOUCHE": "Débouché commercial",
    "COFINANCEMENT": "Cofinancement",
    "ACCUEIL": "Accueil",
}
# Nature d'appui -> roles admis (doc 1 §4.2, §4.3, §4.8 ; doc 2 §6).
NATURES_PAR_ROLE: dict[str, tuple[str, ...]] = {
    NatureAppui.ENCADRER: ("PROFESSOR", "EXPERT", "RESEARCH_CENTER"),
    NatureAppui.PORTER: ("RESEARCH_CENTER",),
    NatureAppui.CO_PORTER: ("RESEARCH_CENTER",),
    NatureAppui.ACCUEILLIR_ESSAIS: ("RESEARCH_CENTER",),
    NatureAppui.CONTRIBUER: ("PARTNER",),
}
ESPACE = OpenApiParameter("espace", OpenApiTypes.STR, OpenApiParameter.PATH, enum=list(routing.ESPACES), description="Tableau de bord.")
CODE = OpenApiParameter("code", OpenApiTypes.STR, OpenApiParameter.PATH, description="Code du sujet (ex. MPE-BOI-02).")
NATURE = OpenApiParameter("nature", OpenApiTypes.STR, OpenApiParameter.PATH, enum=NatureAppui.values)
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH)
LIST_PARAMS = [
    OpenApiParameter("elargir", bool, description="Élargir à tout le catalogue lisible (défaut : faux)."),
    OpenApiParameter("q", str, description="Mot-clé (code ou titre)."),
    OpenApiParameter("guichet", str, description="Espace guichet, personnel interne : un guichet (GCL-MVCS)."),
    OpenApiParameter("page", int, description="Défaut : 1."),
    OpenApiParameter("pageSize", int, description="Défaut : 25, au plus 100."),
]


# --- Entrees ------------------------------------------------------------------------------------------------------------


class AppuiInput(StrictSerializer):
    message = serializers.CharField(required=False, allow_blank=True, default="", max_length=2000)
    contributions = serializers.ListField(
        child=serializers.ChoiceField(choices=list(CONTRIBUTIONS)), required=False, default=list, max_length=len(CONTRIBUTIONS)
    )


class CandidatureInput(StrictSerializer):
    motivation = serializers.CharField(required=False, allow_blank=True, default="", max_length=5000)


class PartenaireInput(StrictSerializer):
    partner_id = serializers.UUIDField()
    portee = serializers.ChoiceField(choices=["SUJET", "GUICHET", "FILIERE"])
    valeur = serializers.CharField(max_length=40, help_text="Code du sujet, du guichet (GCL-MVCS) ou de la filière (TEXTILE).")


ACTION_NAMES = ("candidater", "suivre", *NatureAppui.values)

# --- Documentation ------------------------------------------------------------------------------------------------------

Choice = doc_serializer("SujetRoutageChoice", {"value": serializers.CharField(), "label": serializers.CharField()})
Raison = doc_serializer(
    "SujetRoutageRaison", {"code": serializers.CharField(), "label": serializers.CharField(), "points": serializers.IntegerField()}
)
CandidatureRef = doc_serializer(
    "SujetRoutageCandidatureRef",
    {"id": serializers.UUIDField(), "status": serializers.CharField(), "sujetId": serializers.UUIDField()},
)
Card = doc_serializer(
    "SujetRoutageCard",
    {
        **_SUMMARY,
        "sujetId": serializers.UUIDField(),
        "score": serializers.IntegerField(allow_null=True),
        "raisons": Raison(many=True),
        "eligible": serializers.BooleanField(help_text="Faux : carte grisée (niveau d'études hors des niveaux admis)."),
        "motif": serializers.CharField(allow_null=True),
        "horsLigneMessage": serializers.CharField(allow_null=True),
        "trl": serializers.CharField(allow_null=True, help_text="Extrait des critères TRL du cahier (espace guichet)."),
        "actions": doc_serializer(
            "SujetRoutageActions", {n: serializers.BooleanField() for n in ("candidater", "suivre", *NatureAppui.values)}
        )(),
        "etat": doc_serializer(
            "SujetRoutageEtat",
            {
                "suivi": serializers.BooleanField(),
                "appuis": serializers.ListField(child=serializers.CharField()),
                "candidature": CandidatureRef(allow_null=True),
            },
        )(),
    },
    "Carte d'un sujet dans un tableau de bord : toujours le même objet (projection, jamais de copie).",
)
Profil = doc_serializer(
    "SujetRoutageProfil",
    {
        "domaines": Choice(many=True),
        "niveaux": Choice(many=True),
        "source": serializers.CharField(),
        "manquants": serializers.ListField(child=serializers.CharField()),
        "ficheHref": serializers.CharField(),
    },
)
RoutageList = doc_serializer(
    "SujetRoutageList",
    {
        "espace": serializers.CharField(),
        "elargi": serializers.BooleanField(),
        "regle": serializers.CharField(),
        "profil": Profil(allow_null=True),
        "items": Card(many=True),
        "total": serializers.IntegerField(),
        "page": serializers.IntegerField(),
        "pageSize": serializers.IntegerField(),
        "autresNiveaux": Card(many=True),
        "guichets": Choice(many=True),
    },
)
PortefeuilleSujet = doc_serializer(
    "SujetPortefeuilleItem",
    {
        "sujetId": serializers.UUIDField(),
        "code": serializers.CharField(),
        "titre": serializers.CharField(),
        "guichetCode": serializers.CharField(),
        "guichet": serializers.CharField(allow_null=True),
        "niveau": serializers.CharField(),
        "statut": serializers.CharField(),
        "statutLabel": serializers.CharField(),
        "phase": serializers.CharField(),
        "phaseLabel": serializers.CharField(),
        "publie": serializers.BooleanField(),
    },
)
Portefeuille = doc_serializer(
    "SujetPortefeuille",
    {
        "responsable": doc_serializer("SujetPortefeuilleResponsable", {"id": serializers.UUIDField(), "fullName": serializers.CharField()})(
            allow_null=True
        ),
        "guichets": serializers.ListField(child=serializers.CharField()),
        "total": serializers.IntegerField(),
        "parPhase": doc_serializer(
            "SujetPortefeuilleCompte", {"phase": serializers.CharField(), "label": serializers.CharField(), "nombre": serializers.IntegerField()}
        )(many=True),
        "sujets": PortefeuilleSujet(many=True),
    },
)
Appui = doc_serializer(
    "SujetAppui",
    {
        "code": serializers.CharField(),
        "nature": serializers.ChoiceField(choices=NatureAppui.values),
        "statut": serializers.ChoiceField(choices=StatutAppui.values),
        "contributions": serializers.ListField(child=serializers.CharField()),
        "message": serializers.CharField(),
    },
)
CandidatureSujet = doc_serializer(
    "SujetCandidatureEtudiant",
    {
        "applicationId": serializers.UUIDField(),
        "sujetId": serializers.UUIDField(),
        "code": serializers.CharField(),
        "status": serializers.CharField(),
        "href": serializers.CharField(help_text="Brouillon à compléter et soumettre dans « Mes candidatures »."),
    },
)
PartenaireItem = doc_serializer(
    "SujetPartenaireItem",
    {
        "id": serializers.UUIDField(),
        "partnerId": serializers.UUIDField(),
        "partnerName": serializers.CharField(),
        "portee": serializers.CharField(),
        "valeur": serializers.CharField(),
        "valeurLabel": serializers.CharField(),
    },
)


# --- Cartes -------------------------------------------------------------------------------------------------------------


def _data(value, status=200):
    return Response({"data": value}, status=status)


def _int(value, default: int, maximum: int | None = None) -> int:
    try:
        number = max(1, int(value)) if value else default
    except (TypeError, ValueError):
        number = default
    return min(number, maximum) if maximum else number


def _roles(auth) -> set[str]:
    return set(auth.roles) if auth else set()


def can_appui(auth, sujet: Sujet, nature: str, *, perimetre_partenaire: set | None = None) -> bool:
    """Proposition d'appui : role admis, sujet publie, en ligne (jamais DSEC), non clos ; partenaire : son perimetre."""
    if not (_roles(auth) & set(NATURES_PAR_ROLE.get(nature, ()))):
        return False
    if not sujet.publie or sujet.hors_ligne or sujet.statut in STATUTS_CLOS:
        return False
    if nature == NatureAppui.CONTRIBUER:
        ids = perimetre_partenaire if perimetre_partenaire is not None else set(routing.for_partner(auth).values_list("pk", flat=True))
        return sujet.pk in ids
    return True


class Contexte:
    """Etat de l'acteur sur un lot de sujets (suivis, appuis, candidatures), lu en trois requetes."""

    def __init__(self, auth, sujets: list[Sujet]):
        from applications.models import Application
        from core.enums import ApplicationStatus
        from sujets.models import SuiviSujet

        ids = [s.pk for s in sujets]
        self.auth = auth
        self.suivis = set(SuiviSujet.objects.filter(user_id=auth.user_id, sujet_id__in=ids).values_list("sujet_id", flat=True))
        self.appuis: dict = {}
        for sid, nature in PropositionAppui.objects.filter(user_id=auth.user_id, sujet_id__in=ids, statut=StatutAppui.ACTIVE).values_list(
            "sujet_id", "nature"
        ):
            self.appuis.setdefault(sid, []).append(nature)
        self.candidatures = {
            a.sujet_id: a for a in Application.objects.filter(user_id=auth.user_id, sujet_id__in=ids).exclude(status=ApplicationStatus.REJECTED)
        }
        self.perimetre = set(routing.for_partner(auth).values_list("pk", flat=True)) if "PARTNER" in _roles(auth) else set()


def card(sujet: Sujet, ctx: Contexte, *, score=None, niveaux: list[str] | None = None, avec_trl: bool = False) -> dict:
    eligible, motif = True, None
    if niveaux is not None and not routing.niveau_compatible(sujet, niveaux):
        eligible, motif = False, routing.motif_niveau(sujet, niveaux)
    application = ctx.candidatures.get(sujet.pk)
    actions = {
        "candidater": eligible and application is None and access.can_apply(ctx.auth, sujet),
        "suivre": access.can_follow(ctx.auth, sujet),
        **{n: can_appui(ctx.auth, sujet, n, perimetre_partenaire=ctx.perimetre) for n in NatureAppui.values},
    }
    version = sujet.version_courante
    trl = (version.criteres_trl or "")[:TRL_EXTRAIT] if avec_trl and version else None
    return {
        **presenters.summary(sujet),
        "sujet_id": str(sujet.pk),
        "score": score.score if score is not None else None,
        "raisons": score.reasons if score is not None else [],
        "eligible": eligible,
        "motif": motif,
        "hors_ligne_message": HORS_LIGNE if sujet.hors_ligne else None,
        "trl": trl or None,
        "actions": actions,
        "etat": {
            "suivi": sujet.pk in ctx.suivis,
            "appuis": ctx.appuis.get(sujet.pk, []),
            "candidature": {"id": str(application.id), "status": application.status, "sujet_id": str(sujet.pk)} if application else None,
        },
    }


_REGLE_CANDIDAT = (
    "Sujets dont les domaines (filière et disciplines) recoupent votre formation déclarée et dont le niveau admis correspond au vôtre."
)
REGLES = {
    "etudiant": _REGLE_CANDIDAT,
    "chercheur": _REGLE_CANDIDAT,
    "professeur": "Sujets dont les disciplines recoupent votre spécialité déclarée.",
    "centre-recherche": "Sujets dont la filière ou les domaines de recherche correspondent aux domaines déclarés de votre structure.",
    "guichet": "Tous les sujets rattachés à vos guichets, avec leur nature et leurs critères de maturité technologique (TRL).",
    "partenaire": "Sujets de votre périmètre de partenariat : sujets désignés, guichets ou filières associés.",
}


def _profil_for(espace: str, auth):
    if espace in ("etudiant", "chercheur"):
        return routing.profil_candidat(auth)
    if espace == "professeur":
        return routing.profil_professeur(auth)
    if espace == "centre-recherche":
        return routing.profil_centre(auth)
    return None


def _vue_globale(auth) -> bool:
    """Tous les sujets et tous les guichets : administration, coordination, comite technique (pas le responsable de suivi)."""
    return any(access.has(auth, p) for p in (access.MANAGE, access.READ_ALL, access.COMMITTEE))


def _routed(espace: str, auth, profil, guichet: str | None):
    if espace in ("etudiant", "chercheur"):
        return routing.for_student_profile(profil)
    if espace == "professeur":
        return routing.for_professor(auth)
    if espace == "centre-recherche":
        return routing.for_research_center(auth)
    if espace == "guichet":
        # Vue globale : administration et coordination ; un responsable de suivi reste borne a SES guichets, meme
        # s'il demande un autre guichet en parametre (aucun elargissement par la requete).
        base = Sujet.objects.all() if _vue_globale(auth) else routing.for_guichet(auth)
        if guichet:
            code = guichet.upper()
            base = base.filter(guichet__code=code if code.startswith("GCL-") else f"GCL-{code}")
        return base
    return routing.for_partner(auth)


def list_espace(auth, espace: str, params) -> dict:
    if espace not in routing.ESPACES:
        raise NotFoundError("Tableau de bord inconnu.")
    staff_guichet = espace == "guichet" and access.is_staff(auth)
    if not (_roles(auth) & set(routing.ESPACES[espace])) and not staff_guichet:
        raise ForbiddenError("Ce tableau de bord n'est pas celui de votre compte.")
    elargir = str(params.get("elargir", "")).lower() in ("1", "true", "oui", "yes")
    profil = _profil_for(espace, auth)
    qs = access.visible_queryset(auth) if elargir else _routed(espace, auth, profil, params.get("guichet"))
    if params.get("q"):
        from django.db.models import Q

        term = params["q"].strip()[:100]
        qs = qs.filter(Q(code__icontains=term) | Q(version_courante__titre__icontains=term))
    sujets = list(qs.select_related("guichet", "version_courante"))
    if profil is not None:
        ranked = rank_sujets(DomainSet(principal=(profil.domaines or [None])[0], others=profil.domaines[1:]), sujets, words=profil.mots)
    else:
        ranked = [(s, None) for s in sorted(sujets, key=lambda s: s.code)]
    page, size = _int(params.get("page"), 1), _int(params.get("pageSize"), 25, MAX_PAGE_SIZE)
    window = ranked[(page - 1) * size : page * size]
    autres = []
    if espace in ("etudiant", "chercheur") and not elargir and page == 1:
        autres = list(routing.same_domain_other_level(profil).select_related("guichet", "version_courante").order_by("code")[:MAX_PAGE_SIZE])
    ctx = Contexte(auth, [s for s, _ in window] + autres)
    niveaux = profil.niveaux if espace in ("etudiant", "chercheur") else None
    guichets = []
    if espace == "guichet":
        from guichets.models import Guichet

        ids = routing.guichets_suivis(auth)
        rows = Guichet.objects.all() if _vue_globale(auth) else Guichet.objects.filter(id__in=ids)
        guichets = [{"value": g.code, "label": g.name} for g in rows.order_by("order")]
    return {
        "espace": espace,
        "elargi": elargir,
        "regle": REGLES[espace],
        "profil": profil.as_dict() if profil is not None else None,
        "items": [card(s, ctx, score=sc, niveaux=niveaux, avec_trl=espace == "guichet") for s, sc in window],
        "total": len(ranked),
        "page": page,
        "page_size": size,
        "autres_niveaux": [card(s, ctx, niveaux=niveaux) for s in autres],
        "guichets": guichets,
    }


def portefeuilles_dict(auth, guichet: str | None = None) -> list[dict]:
    if not _vue_globale(auth):
        raise ForbiddenError("Vue réservée au personnel de l'Incubateur.")
    qs = routing.for_admin(auth)
    if guichet:
        code = guichet.upper()
        qs = qs.filter(guichet__code=code if code.startswith("GCL-") else f"GCL-{code}")
    from sujets.models import SujetPhase

    out = []
    for g in routing.portefeuilles(qs):
        out.append(
            {
                "responsable": g["responsable"],
                "guichets": g["guichets"],
                "total": len(g["sujets"]),
                "par_phase": [
                    {"phase": value, "label": label, "nombre": g["par_phase"][value]}
                    for value, label in SujetPhase.choices
                    if g["par_phase"].get(value)
                ],
                "sujets": [
                    {
                        "sujet_id": str(s.pk),
                        "code": s.code,
                        "titre": s.version_courante.titre if s.version_courante_id else "",
                        "guichet_code": s.guichet_code,
                        "guichet": s.guichet.code if s.guichet_id else None,
                        "niveau": s.niveau,
                        "statut": s.statut,
                        "statut_label": SujetStatut(s.statut).label,
                        "phase": s.phase,
                        "phase_label": SujetPhase(s.phase).label,
                        "publie": s.publie,
                    }
                    for s in g["sujets"]
                ],
            }
        )
    return out


# --- Actions ------------------------------------------------------------------------------------------------------------


def _sujet_lisible(auth, code: str) -> Sujet:
    sujet = access.visible_queryset(auth).select_related("guichet", "version_courante").filter(code=code).first()
    if sujet is None:
        raise NotFoundError("Sujet introuvable.")
    return sujet


def candidater(auth, code: str, data: dict) -> dict:
    """
    Candidature d'un etudiant ou d'un chercheur a un sujet ouvert : brouillon `applications.Application` (guichet de suivi
    du sujet, `sujet` renseigne), complete puis soumis par le circuit existant (formulaire du guichet, accords
    d'encadrement, pieces). Controles propres aux sujets : niveau d'etudes dans les niveaux admis, moins de 40 ans.
    """
    from applications.models import Application
    from applications.services import create_draft_application
    from sujets.candidatures import jeune_chercheur_eligible

    sujet = _sujet_lisible(auth, code)
    if not (_roles(auth) & {"STUDENT", "RESEARCHER"}):
        raise ForbiddenError("Candidature réservée aux étudiants-chercheurs et aux chercheurs.")
    if sujet.hors_ligne:
        raise ConflictError(HORS_LIGNE)
    if not access.can_apply(auth, sujet):
        raise ConflictError("Les candidatures s'ouvrent quand le sujet est financé et ouvert.")
    from sujets.candidatures import candidatures_closes

    motif = candidatures_closes(sujet, timezone.localdate())
    if motif:
        raise ConflictError(motif)
    niveaux = routing.niveaux_profil(auth.user_id, auth.roles)
    if not routing.niveau_compatible(sujet, niveaux):
        raise ValidationError(routing.motif_niveau(sujet, niveaux))
    ok, motif = jeune_chercheur_eligible(auth.user_id, timezone.localdate())
    if not ok:
        raise ValidationError(f"Candidature impossible : {motif}. Vous devez avoir moins de 40 ans à la date du dépôt.")
    try:
        with transaction.atomic():
            draft = create_draft_application(auth.user_id, {"guichet_id": sujet.guichet_id, "motivation": data.get("motivation") or None})
            Application.objects.filter(id=draft["id"]).update(sujet=sujet)
    except IntegrityError as exc:
        raise ConflictError("Vous avez déjà une candidature en cours pour ce sujet.") from exc
    write_audit_log(
        user_id=auth.user_id,
        action="sujet.candidature",
        resource_type="Application",
        resource_id=draft["id"],
        after={"sujet": sujet.code, "status": draft["status"]},
    )
    base = "/chercheur" if "RESEARCHER" in auth.roles and "STUDENT" not in auth.roles else "/etudiant"
    return {
        "application_id": str(draft["id"]),
        "sujet_id": str(sujet.pk),
        "code": sujet.code,
        "status": draft["status"],
        "href": f"{base}/candidatures/{draft['id']}",
    }


def _appui_dict(p: PropositionAppui) -> dict:
    return {"code": p.sujet.code, "nature": p.nature, "statut": p.statut, "contributions": list(p.contributions), "message": p.message}


def proposer_appui(auth, code: str, nature: str, data: dict) -> dict:
    if nature not in NatureAppui.values:
        raise NotFoundError("Action inconnue.")
    sujet = _sujet_lisible(auth, code)
    if sujet.hors_ligne:
        raise ConflictError(HORS_LIGNE)
    if not can_appui(auth, sujet, nature):
        raise ForbiddenError("Cette action n'est pas ouverte à votre compte pour ce sujet.")
    contributions = data.get("contributions") or []
    # Une seule voie pour qu'une entreprise accueille un projet : « Proposer d'accueillir le projet » du Lot 2b
    # (`ManifestationCapacite`). L'« accueil » du partenaire (doc 1 §4.8) reste ouvert aux partenaires sans compte MPME.
    if nature == NatureAppui.CONTRIBUER and "ACCUEIL" in contributions and access.has(auth, access.CAPACITY):
        raise ValidationError(ACCUEIL_MPME)
    if nature == NatureAppui.CONTRIBUER and not contributions:
        raise ValidationError("Choisissez au moins une contribution (plateau technique, données, débouché, cofinancement, accueil).")
    with transaction.atomic():
        p, created = PropositionAppui.objects.select_for_update().get_or_create(
            sujet=sujet, user_id=auth.user_id, nature=nature, defaults={"message": data.get("message", ""), "contributions": contributions}
        )
        if not created:
            p.message, p.contributions, p.statut = data.get("message", ""), contributions, StatutAppui.ACTIVE
            p.save(update_fields=["message", "contributions", "statut", "updated_at"])
    write_audit_log(
        user_id=auth.user_id,
        action="sujet.appui",
        resource_type="PropositionAppui",
        resource_id=p.id,
        after={"sujet": sujet.code, "nature": nature},
    )
    return _appui_dict(p)


def retirer_appui(auth, code: str, nature: str) -> dict:
    sujet = _sujet_lisible(auth, code)
    p = PropositionAppui.objects.select_related("sujet").filter(sujet=sujet, user_id=auth.user_id, nature=nature).first()
    if p is None:
        raise NotFoundError("Aucune proposition à retirer.")
    if p.statut != StatutAppui.RETIREE:
        p.statut = StatutAppui.RETIREE
        p.save(update_fields=["statut", "updated_at"])
        write_audit_log(user_id=auth.user_id, action="sujet.appui_retire", resource_type="PropositionAppui", resource_id=p.id)
    return _appui_dict(p)


# --- Perimetre des partenaires (administration) ---------------------------------------------------------------------------


def _partenaire_dict(row: SujetPartenaire) -> dict:
    if row.portee == "SUJET":
        valeur, label = row.sujet.code, (row.sujet.version_courante.titre if row.sujet.version_courante_id else row.sujet.code)
    elif row.portee == "GUICHET":
        valeur, label = row.guichet.code, row.guichet.name
    else:
        valeur, label = row.filiere, dom.filiere_label(row.filiere)
    return {
        "id": str(row.id),
        "partner_id": str(row.partner_id),
        "partner_name": row.partner.name,
        "portee": row.portee,
        "valeur": valeur,
        "valeur_label": label,
    }


def list_partenaires() -> list[dict]:
    rows = SujetPartenaire.objects.select_related("partner", "sujet__version_courante", "guichet").order_by("partner__name", "portee", "cree_le")
    return [_partenaire_dict(r) for r in rows]


def add_partenaire(auth, data: dict) -> dict:
    from finance.models import Partner
    from guichets.models import Guichet

    partner = Partner.objects.filter(id=data["partner_id"]).first()
    if partner is None:
        raise ValidationError("Partenaire inconnu.")
    portee, valeur = data["portee"], data["valeur"].strip().upper()
    fields: dict = {"partner": partner, "portee": portee, "cree_par_id": auth.user_id}
    if portee == "SUJET":
        fields["sujet"] = Sujet.objects.filter(code=valeur).first()
        if fields["sujet"] is None:
            raise ValidationError("Sujet inconnu.")
    elif portee == "GUICHET":
        fields["guichet"] = Guichet.objects.filter(code=valeur if valeur.startswith("GCL-") else f"GCL-{valeur}").first()
        if fields["guichet"] is None:
            raise ValidationError("Guichet inconnu.")
    else:
        if valeur not in dom.FILIERES and valeur != "TRANSVERSAL":
            raise ValidationError("Filière inconnue.")
        fields["filiere"] = valeur
    lookup = {k: v for k, v in fields.items() if k != "cree_par_id"}
    row = SujetPartenaire.objects.filter(**lookup).first() or SujetPartenaire.objects.create(**fields)
    write_audit_log(
        user_id=auth.user_id,
        action="sujet.partenaire_associe",
        resource_type="SujetPartenaire",
        resource_id=row.id,
        after={"partner": str(partner.id), "portee": portee, "valeur": valeur},
    )
    return _partenaire_dict(SujetPartenaire.objects.select_related("partner", "sujet__version_courante", "guichet").get(id=row.id))


def remove_partenaire(auth, row_id) -> None:
    row = SujetPartenaire.objects.filter(id=row_id).first()
    if row is None:
        raise NotFoundError("Association introuvable.")
    write_audit_log(user_id=auth.user_id, action="sujet.partenaire_retire", resource_type="SujetPartenaire", resource_id=row.id)
    row.delete()


# --- Vues ---------------------------------------------------------------------------------------------------------------
# Acces declare cote serveur, vue par vue (refus par defaut) : session obligatoire (`SujetsView`), puis `allowed_roles`
# (au moins un role de la liste) et, le cas echeant, `required_permission`. Les regles plus fines (espace du role,
# perimetre du partenaire, propriete de la proposition ou de la candidature) sont verifiees ensuite par chaque action.
STAFF_ROLES = frozenset({"ADMIN", "COORDINATOR", "TECH_COMMITTEE", "FOLLOWUP_OFFICER"})
ESPACE_ROLES = frozenset(r for roles in routing.ESPACES.values() for r in roles) | STAFF_ROLES
CANDIDATE_ROLES = frozenset({"STUDENT", "RESEARCHER"})
APPUI_ROLES = frozenset(r for roles in NATURES_PAR_ROLE.values() for r in roles)


class RoutageView(SujetsView):
    """Vue du Lot 2a : refusee (403) a tout compte qui n'a aucun des roles `allowed_roles` declares."""

    allowed_roles: frozenset[str] = frozenset()

    def check_permissions(self, request):
        super().check_permissions(request)
        if not (_roles(self.auth) & self.allowed_roles):
            raise ForbiddenError("Cette action n'est pas ouverte à votre compte.")


class RoutageListView(RoutageView):
    allowed_roles = ESPACE_ROLES
    required_permission = tuple(sorted(f"role:{r}" for r in ESPACE_ROLES))

    @api_doc(
        tag=TAG,
        operation_id="sujetsRoutageList",
        summary="Sujets proposés dans un tableau de bord",
        description=(
            "Session obligatoire ; l'espace doit être celui d'un rôle de l'appelant (espace guichet : aussi le personnel interne). "
            "Visibilité déterministe (`sujets.routing`), classement explicable par le matching (aucun sujet ajouté ni retiré). "
            "Étudiant et chercheur : domaines ∩ formation ET niveau admis ; `autresNiveaux` : sujets de la formation d'un autre "
            "niveau, grisés avec le motif. Professeur : disciplines ∩ spécialité. Centre : (filière ∪ domaines) ∩ domaines déclarés. "
            "Guichet : sujets des guichets de l'appelant (portée du rôle ou responsable de suivi). Partenaire : périmètre déclaré. "
            "DSEC : carte visible, aucune action en ligne."
        ),
        parameters=[ESPACE, *LIST_PARAMS],
        responses={200: envelope(RoutageList)},
        errors_=(403, 404),
    )
    def get(self, request, espace):
        return _data(list_espace(self.auth, espace, request.query_params))


class PortefeuillesView(RoutageView):
    allowed_roles = frozenset({"ADMIN", "COORDINATOR", "TECH_COMMITTEE"})
    required_permission = (access.MANAGE, access.READ_ALL, access.COMMITTEE)

    @api_doc(
        tag=TAG,
        operation_id="sujetsRoutagePortefeuilles",
        summary="Sujets regroupés par responsable de suivi",
        description=(
            "Administration, coordination et comité technique (`sujet:manage`, `sujet:read-all`, `sujet:committee`). "
            "Tous les sujets, publiés ou non, "
            "sous le responsable de suivi et validation (surcharge du sujet, sinon responsable du guichet), avec le nombre de sujets par état."
        ),
        parameters=[OpenApiParameter("guichet", str, description="Filtre : un guichet (GCL-MVCS).")],
        responses={200: envelope(Portefeuille, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        return _data(portefeuilles_dict(self.auth, request.query_params.get("guichet")))


class CandidatureSujetView(RoutageView):
    allowed_roles = CANDIDATE_ROLES
    required_permission = "application:create"

    @api_doc(
        tag=TAG,
        operation_id="sujetsRoutageCandidater",
        summary="Candidater à un sujet (étudiant ou chercheur)",
        description=(
            "STUDENT ou RESEARCHER. Sujet financé et ouvert, rattaché à un guichet, en ligne (jamais DSEC). Contrôles propres aux "
            "sujets : niveau d'études parmi les niveaux admis du cahier ; moins de 40 ans à la date du dépôt. Crée le brouillon de "
            "candidature (circuit existant, `sujetId` renseigné) à compléter et soumettre dans « Mes candidatures ». 409 si une "
            "candidature non rejetée existe déjà pour ce sujet."
        ),
        parameters=[CODE],
        request=CandidatureInput,
        responses={201: envelope(CandidatureSujet)},
        errors_=(400, 403, 404, 409),
    )
    def post(self, request, code):
        data = validate(CandidatureInput, request.data)
        return _data(candidater(self.auth, code, data), status=201)


class AppuiView(RoutageView):
    allowed_roles = APPUI_ROLES
    required_permission = tuple(sorted(f"role:{r}" for r in APPUI_ROLES))

    @api_doc(
        tag=TAG,
        operation_id="sujetsRoutageAppui",
        summary="Se proposer comme encadreur, porter, co-porter, accueillir les essais ou contribuer",
        description=(
            "ENCADRER : professeur, encadreur ou centre de recherche. PORTER, CO_PORTER, ACCUEILLIR_ESSAIS : centre de recherche. "
            "CONTRIBUER : partenaire, sujets de son périmètre, au moins une contribution. Sujet publié, en ligne, non clos. "
            "Une proposition par nature (nouvel envoi : mise à jour). N'attribue rien : alimente la liste des encadreurs "
            "et laboratoires disponibles."
        ),
        parameters=[CODE, NATURE],
        request=AppuiInput,
        responses={200: envelope(Appui)},
        errors_=(400, 403, 404, 409),
    )
    def put(self, request, code, nature):
        data = validate(AppuiInput, request.data)
        return _data(proposer_appui(self.auth, code, nature, data))

    @api_doc(
        tag=TAG,
        operation_id="sujetsRoutageAppuiRetirer",
        summary="Retirer une proposition d'appui",
        description="Auteur de la proposition.",
        parameters=[CODE, NATURE],
        responses={200: envelope(Appui)},
        errors_=(404,),
    )
    def delete(self, request, code, nature):
        return _data(retirer_appui(self.auth, code, nature))


class PartenaireListView(RoutageView):
    allowed_roles = frozenset({"ADMIN"})
    required_permission = access.MANAGE

    @api_doc(
        tag=TAG,
        operation_id="sujetsPartenairesList",
        summary="Périmètre des partenaires (sujets, guichets, filières)",
        description="`sujet:manage`. Associations qui déterminent les sujets de l'espace partenaire.",
        responses={200: envelope(PartenaireItem, many=True)},
    )
    def get(self, request):
        return _data(list_partenaires())

    @api_doc(
        tag=TAG,
        operation_id="sujetsPartenairesAdd",
        summary="Associer un partenaire à un sujet, un guichet ou une filière",
        description="`sujet:manage`. Idempotent : une association existante est renvoyée telle quelle.",
        request=PartenaireInput,
        responses={201: envelope(PartenaireItem)},
        errors_=(400,),
    )
    def post(self, request):
        data = validate(PartenaireInput, request.data)
        return _data(add_partenaire(self.auth, data), status=201)


class PartenaireView(RoutageView):
    allowed_roles = frozenset({"ADMIN"})
    required_permission = access.MANAGE

    @api_doc(
        tag=TAG,
        operation_id="sujetsPartenairesRemove",
        summary="Retirer une association de partenaire",
        description="`sujet:manage`.",
        parameters=[ID],
        responses={204: None},
        errors_=(404,),
    )
    def delete(self, request, id):  # noqa: A002 (nom du parametre de route)
        remove_partenaire(self.auth, id)
        return Response(status=204)
