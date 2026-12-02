"""
Routes /api/v1 du module Sujets (Lot 0 : lecture et administration du routage).

Public (session facultative) : GET /sujets (catalogue filtrable), GET /sujets/referentiels, GET /sujets/<code>
(fiche et cahier des charges courant). Administration (`sujet:manage`) : PATCH /admin/sujets/<code> (guichet de
rattachement, validation institutionnelle), table filiere -> guichet, regles institutionnelles, responsables de suivi.
Historique d'un sujet : personnel interne (`sujet:manage`, `sujet:read-all`, `sujet:officer`, `sujet:committee`).

Toute route repond 404 `SUJETS_DISABLED` tant que `SUJETS_ENABLED` est faux (controle avant toute autre verification).
Les routes d'action (validation, candidature, suivi...) appartiennent aux Lots 1 et 2.
"""

import datetime

from django.db.models import OuterRef, Q, Subquery
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework.response import Response

from core.errors import ForbiddenError, NotFoundError
from core.openapi import api_doc, envelope
from core.permissions import AllowAny, IsAuthenticated
from core.validators import validate
from core.views import ApiView
from sujets import access, administration, presenters
from sujets import referentiels as ref
from sujets import schemas as s
from sujets.models import SujetHistorique, SujetStatut

PUBLIC_READ_LIMIT = (120, 60)
MAX_PAGE_SIZE = 100
CODE = OpenApiParameter("code", OpenApiTypes.STR, OpenApiParameter.PATH, description="Code du sujet (ex. MPE-BOI-02).")
FILIERE = OpenApiParameter("filiere", OpenApiTypes.STR, OpenApiParameter.PATH, description="Code de filière, ou TRANSVERSAL.")
GUICHET = OpenApiParameter("guichetCode", OpenApiTypes.STR, OpenApiParameter.PATH, description="Code du guichet (GCL-MVCS).")

LIST_FILTERS = [
    OpenApiParameter("q", str, description="Mot-clé (code ou titre)."),
    OpenApiParameter("guichet", str, description="Guichet de suivi (GCL-MVCS ou MVCS)."),
    OpenApiParameter("guichetCode", str, description="Code guichet du catalogue (dont TRANSVERSAL)."),
    OpenApiParameter("filiere", str, description="Code de filière (matching.domains.FILIERES)."),
    OpenApiParameter("domaine", str, description="Code de domaine du référentiel unique."),
    OpenApiParameter("province", str, description="Province : sujets de cette province et sujets « toutes provinces »."),
    OpenApiParameter("niveau", str, enum=["LEGER", "MOYEN", "LOURD"]),
    OpenApiParameter("nature", str, enum=["ETUDE", "PROTOTYPE_PILOTE"]),
    OpenApiParameter("porteurs", str, enum=["ETUDIANTS", "MIXTE", "ENTREPRISES_PRIORITAIRES"]),
    OpenApiParameter("recueil", str, enum=["R189", "R275", "PROPOSITION"]),
    OpenApiParameter("statut", str, description="Code de statut (GCL-SPEC-VAL-2026-01 §3)."),
    OpenApiParameter("phase", str, description="Phase affichée (GCL-SPEC-DASH-2026-01 §5)."),
    OpenApiParameter("institutionRequise", bool),
    OpenApiParameter("horsLigne", bool),
    OpenApiParameter("page", int, description="Défaut : 1."),
    OpenApiParameter("pageSize", int, description="Défaut : 25, au plus 100."),
]


# Catalogue public seulement (les autres listes reprennent LIST_FILTERS sans ce filtre).
ECHEANCE = OpenApiParameter(
    "echeance",
    str,
    enum=list(ref.ECHEANCES),
    description="Date limite des candidatures (fixée à l'ouverture) : ouverte, sous 7 ou 30 jours, dépassée, aucune.",
)


class SujetsView(ApiView):
    """Drapeau `SUJETS_ENABLED` verifie avant l'authentification, les permissions et la limite de debit."""

    def initial(self, request, *args, **kwargs):
        access.assert_enabled()
        super().initial(request, *args, **kwargs)


class PublicSujetsView(SujetsView):
    anonymous_rate_limit = PUBLIC_READ_LIMIT

    def get_permissions(self):
        return [AllowAny()] if self.request.method == "GET" else [IsAuthenticated()]


def _bool(value: str | None) -> bool | None:
    if value is None or value == "":
        return None
    return value.lower() in ("1", "true", "oui", "yes")


def _int(value: str | None, default: int, maximum: int | None = None) -> int:
    try:
        number = max(1, int(value)) if value else default
    except ValueError:
        number = default
    return min(number, maximum) if maximum else number


def _date_limite():
    """Date limite des candidatures du sujet : engagement d'apport confirme (Lot 3a, `candidatures.date_limite_candidature`)."""
    from sujets.apport_models import ApportEngagement, EngagementStatut

    return ApportEngagement.objects.filter(sujet_id=OuterRef("pk"), statut=EngagementStatut.CONFIRME).values("date_limite_candidature")[:1]


def _filtre_echeance(qs, echeance: str | None):
    if not echeance:
        return qs
    today = timezone.localdate()
    ouvert = Q(statut=SujetStatut.OUVERT, date_limite__gte=today)
    filtres = {
        "OUVERTE": ouvert,
        "SOUS_7_JOURS": ouvert & Q(date_limite__lte=today + datetime.timedelta(days=7)),
        "SOUS_30_JOURS": ouvert & Q(date_limite__lte=today + datetime.timedelta(days=30)),
        "DEPASSEE": Q(date_limite__lt=today),
        "SANS": Q(date_limite__isnull=True),
    }
    condition = filtres.get(echeance.upper())
    return qs.filter(condition) if condition is not None else qs


class SujetListView(PublicSujetsView):
    @api_doc(
        tag=s.TAG,
        operation_id="sujetsList",
        summary="Catalogue des sujets",
        description=(
            "Sans session : sujets publiés, hors guichet sensible (DSEC). Avec session : sujets publiés, DSEC compris (fiche "
            "visible, aucune action en ligne). Personnel interne : tous les sujets. Tri par code ; 120 requêtes/min/IP sans session. "
            "Le routage par tableau de bord (sujets proposés par défaut) est livré au Lot 2."
        ),
        parameters=[*LIST_FILTERS, ECHEANCE],
        responses={200: envelope(s.SujetList)},
    )
    def get(self, request):
        p = request.query_params
        qs = access.visible_queryset(self.auth).select_related("guichet", "version_courante")
        if p.get("q"):
            term = p["q"].strip()[:100]
            qs = qs.filter(Q(code__icontains=term) | Q(version_courante__titre__icontains=term))
        if p.get("guichet"):
            code = p["guichet"].upper()
            qs = qs.filter(guichet__code=code if code.startswith("GCL-") else f"GCL-{code}")
        if p.get("guichetCode"):
            qs = qs.filter(guichet_code=p["guichetCode"].upper())
        if p.get("domaine"):
            qs = qs.filter(domaines__contains=[p["domaine"]])
        if p.get("province"):
            qs = qs.filter(Q(province=p["province"]) | Q(province=""))
        for param, field in (
            ("filiere", "filiere"),
            ("niveau", "niveau"),
            ("nature", "nature"),
            ("porteurs", "porteurs_code"),
            ("recueil", "recueil"),
            ("statut", "statut"),
            ("phase", "phase"),
        ):
            if p.get(param):
                qs = qs.filter(**{field: p[param]})
        for param, field in (("institutionRequise", "institution_requise"), ("horsLigne", "hors_ligne")):
            value = _bool(p.get(param))
            if value is not None:
                qs = qs.filter(**{field: value})
        qs = _filtre_echeance(qs.annotate(date_limite=Subquery(_date_limite())), p.get("echeance"))
        page, size = _int(p.get("page"), 1), _int(p.get("pageSize"), 25, MAX_PAGE_SIZE)
        total = qs.count()
        rows = qs.order_by("code")[(page - 1) * size : page * size]
        items = [{**presenters.summary(x), "date_limite_candidature": x.date_limite.isoformat() if x.date_limite else None} for x in rows]
        return Response({"data": {"items": items, "total": total, "page": page, "page_size": size}})


class ReferentielsView(PublicSujetsView):
    @api_doc(
        tag=s.TAG,
        operation_id="sujetsReferentiels",
        summary="Référentiels du catalogue des sujets",
        description="Public. Filières, guichets, domaines, niveaux, natures, porteurs, recueils, statuts, phases, niveaux d'études, provinces.",
        responses={200: envelope(s.Referentiels)},
    )
    def get(self, request):
        return Response({"data": presenters.referentiels()})


def _visible(auth, code: str):
    sujet = access.visible_queryset(auth).select_related("guichet", "version_courante").filter(code=code).first()
    if sujet is None:
        raise NotFoundError("Sujet introuvable.")
    return sujet


class SujetDetailView(PublicSujetsView):
    @api_doc(
        tag=s.TAG,
        operation_id="sujetsRetrieve",
        summary="Fiche d'un sujet et cahier des charges courant",
        description=(
            "Mêmes règles de visibilité que le catalogue (404 sinon). Le cahier des charges est celui de la version courante, "
            "avec son empreinte SHA-256 ; `actions` indique ce que l'appelant peut faire. Le responsable de suivi n'est "
            "renvoyé qu'au personnel interne."
        ),
        parameters=[CODE],
        responses={200: envelope(s.SujetDetail)},
        errors_=(404,),
    )
    def get(self, request, code):
        return Response({"data": presenters.detail(_visible(self.auth, code), self.auth)})


class SujetHistoryView(SujetsView):
    required_permission = access.STAFF_PERMISSIONS

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="sujetsHistory",
        summary="Historique d'un sujet",
        description="Personnel interne (`sujet:manage`, `sujet:read-all`, `sujet:officer`, `sujet:committee`). Journal en ajout seul.",
        parameters=[CODE],
        responses={200: envelope(s.HistoryItem, many=True)},
        errors_=(403, 404),
    )
    def get(self, request, code):
        if not access.is_staff(self.auth):
            raise ForbiddenError("Historique réservé au personnel de l'Incubateur.")
        sujet = administration.get_sujet(code)
        rows = SujetHistorique.objects.filter(sujet=sujet).select_related("version", "acteur").order_by("cree_le")
        return Response({"data": [presenters.history_dict(r) for r in rows]})


class AdminSujetView(SujetsView):
    required_permission = "sujet:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="sujetsAdminCorrect",
        summary="Corriger le guichet ou la validation institutionnelle d'un sujet",
        description=(
            "Permission `sujet:manage`. `guichetCode` : rattachement manuel (prioritaire, jamais écrasé par un ré-import) ou null "
            "(retour au rattachement automatique). `institutionRequise` : correction manuelle ou null (retour aux règles). "
            "`motif` obligatoire ; historique du sujet et journal d'audit."
        ),
        parameters=[CODE],
        request=s.SujetCorrectionInput,
        responses={200: envelope(s.SujetDetail)},
        errors_=(404,),
    )
    def patch(self, request, code):
        data = validate(s.SujetCorrectionInput, request.data)
        sujet = administration.corriger_sujet(code, data, self.auth.user_id)
        return Response({"data": presenters.detail(administration.get_sujet(sujet.code), self.auth)})


class FiliereGuichetListView(SujetsView):
    required_permission = "sujet:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="sujetsRattachementsList",
        summary="Table filière vers guichet (sujets TRANSVERSAL)",
        description="Permission `sujet:manage`. Une ligne par filière, plus la clé TRANSVERSAL (sujets sans filière reconnue).",
        responses={200: envelope(s.FiliereGuichetItem, many=True)},
    )
    def get(self, request):
        return Response({"data": administration.list_filiere_guichets()})


class FiliereGuichetView(SujetsView):
    required_permission = "sujet:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="sujetsRattachementsUpdate",
        summary="Modifier le guichet d'une filière",
        description="Permission `sujet:manage`. Les sujets rattachés par la table sont recalculés (les corrections manuelles restent).",
        parameters=[FILIERE],
        request=s.FiliereGuichetInput,
        responses={200: envelope(s.Recalcul)},
        errors_=(400,),
    )
    def put(self, request, filiere):
        data = validate(s.FiliereGuichetInput, request.data)
        changed = administration.set_filiere_guichet(filiere.upper(), data["guichet_code"], self.auth.user_id)
        return Response({"data": {"sujets_modifies": changed}})


class RegleListView(SujetsView):
    required_permission = "sujet:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="sujetsReglesInstitutionnellesList",
        summary="Règles de validation institutionnelle requise",
        description="Permission `sujet:manage`. Par filière ou par guichet (décision Q2 du 8 novembre 2026).",
        responses={200: envelope(s.RegleItem, many=True)},
    )
    def get(self, request):
        return Response({"data": administration.list_regles()})

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="sujetsReglesInstitutionnellesUpsert",
        summary="Ajouter, modifier ou désactiver une règle",
        description="Permission `sujet:manage`. Les sujets non corrigés à la main sont recalculés.",
        request=s.RegleInstitutionnelleInput,
        responses={200: envelope(s.Recalcul)},
        errors_=(400,),
    )
    def put(self, request):
        data = validate(s.RegleInstitutionnelleInput, request.data)
        return Response({"data": {"sujets_modifies": administration.set_regle(data, self.auth.user_id)}})


class ResponsableListView(SujetsView):
    required_permission = "sujet:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="sujetsResponsablesList",
        summary="Responsables de suivi et validation par guichet",
        description="Permission `sujet:manage`. Un compte FOLLOWUP_OFFICER par guichet (aucun rôle nouveau).",
        responses={200: envelope(s.ResponsableItem, many=True)},
    )
    def get(self, request):
        return Response({"data": administration.list_responsables()})


class ResponsableView(SujetsView):
    required_permission = "sujet:manage"

    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="sujetsResponsablesAssign",
        summary="Affecter le responsable de suivi d'un guichet",
        description="Permission `sujet:manage`. `userId` : compte actif FOLLOWUP_OFFICER ; null : retire l'affectation.",
        parameters=[GUICHET],
        request=s.ResponsableInput,
        responses={200: envelope(s.ResponsableItem, many=True)},
        errors_=(400,),
    )
    def put(self, request, guichetCode):  # noqa: N803 (nom du parametre de route)
        data = validate(s.ResponsableInput, request.data)
        administration.set_responsable(guichetCode, data["user_id"], self.auth.user_id)
        return Response({"data": administration.list_responsables()})
