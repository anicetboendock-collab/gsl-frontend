"""Routes /api/v1/tco — calculateurs TCO : formulaires, calcul, dossiers versionnes, Jury Special, exports."""

import json

from django.conf import settings
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.errors import NotFoundError
from core.openapi import api_doc, envelope
from core.permissions import AUTHENTICATED
from core.serialization import to_json_value
from core.validators import validate
from core.views import ApiView
from tco import access, engine, services, sharing
from tco import schemas as s
from tco.engine.finance import DEFAULT_FINANCES
from tco.engine.jsnum import num_out
from tco.exports import build_csv, export_filename
from tco.models import (
    Currency,
    ExchangeRate,
    RateSource,
    ReferenceParameterSet,
    ReviewDecision,
    TcoDossier,
    TcoTab,
    TcoTool,
    TcoVersion,
)
from tco.pdf import build_pdf

PUBLIC_LIMIT = (60, 60)
CALC_LIMIT = (120, 60)
MAX_HYPOTHESES_BYTES = 100_000

# Plafonds d'acces des vues (refus par defaut, audit du 9 novembre 2026, F1). Le perimetre objet reste dans
# `tco.access.can_view` (porteur, Jury sur dossier soumis, encadrement accepte, partage non revoque) et les
# services (porteur seul pour ecrire, permission de l'outil du dossier).
TCO_USE = ("tco:use-etu", "tco:use-do", "tco:use-pme")
# Commentaire : porteur, Jury Special, encadrement, destinataire d'un partage (donneur d'ordre : `tco:use-do`).
TCO_COMMENT = (*TCO_USE, "tco:review", "tco:read-supervised")
TCO_READ = (*TCO_COMMENT, "tco:read-all")

DOSSIER_ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du dossier.")
VERSION_NUMBER = OpenApiParameter("number", OpenApiTypes.INT, OpenApiParameter.PATH, description="Numero de version (1, 2...).")
TOOL = OpenApiParameter("tool", str, OpenApiParameter.PATH, enum=TcoTool.values, description="Outil : DO, PME ou ETU.")
TAB = OpenApiParameter("tab", str, OpenApiParameter.PATH, enum=TcoTab.values, description="Onglet de l'outil.")


# --- Entrees ----------------------------------------------------------------------------------------------


class TcoFinancesInput(serializers.Serializer):
    r = serializers.FloatField(min_value=0, max_value=80, default=DEFAULT_FINANCES["r"])
    g = serializers.FloatField(min_value=0, max_value=80, default=DEFAULT_FINANCES["g"])
    # Inflation des couts locaux (v2026.10) ; absente, elle reprend `g` (moteur : normalize_finances).
    gl = serializers.FloatField(min_value=0, max_value=80, required=False)
    pay = serializers.ChoiceField(choices=s.PAY_VALUES, default="USD")
    dep = serializers.FloatField(min_value=0, max_value=200, default=DEFAULT_FINANCES["dep"])


def _check_hypotheses(value):
    if not isinstance(value, dict):
        raise serializers.ValidationError("Objet attendu.")
    if len(json.dumps(value, ensure_ascii=False)) > MAX_HYPOTHESES_BYTES:
        raise serializers.ValidationError("Hypotheses trop volumineuses.")
    return value


class TcoCalcInput(serializers.Serializer):
    tool = serializers.ChoiceField(choices=TcoTool.values)
    tab = serializers.ChoiceField(choices=TcoTab.values)
    hypotheses = serializers.JSONField(validators=[_check_hypotheses])
    finances = TcoFinancesInput(required=False)
    currency = serializers.ChoiceField(choices=Currency.values, default=Currency.USD)
    exchange_rate_id = serializers.UUIDField(required=False, allow_null=True)


class TcoVersionInput(serializers.Serializer):
    base_version = serializers.IntegerField(min_value=0, help_text="Numero de la derniere version connue du client (0 si aucune).")
    hypotheses = serializers.JSONField(validators=[_check_hypotheses])
    finances = TcoFinancesInput()
    currency = serializers.ChoiceField(choices=Currency.values, default=Currency.USD)
    exchange_rate_id = serializers.UUIDField(required=False, allow_null=True)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    organisation = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class TcoDossierInput(serializers.Serializer):
    tool = serializers.ChoiceField(choices=TcoTool.values)
    tab = serializers.ChoiceField(choices=TcoTab.values)
    title = serializers.CharField(min_length=2, max_length=200)
    application_id = serializers.UUIDField(required=False, allow_null=True)
    hypotheses = serializers.JSONField(required=False, validators=[_check_hypotheses], help_text="Facultatif : cree aussi la version 1.")
    finances = TcoFinancesInput(required=False)
    currency = serializers.ChoiceField(choices=Currency.values, default=Currency.USD)
    exchange_rate_id = serializers.UUIDField(required=False, allow_null=True)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    organisation = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class TcoSubmitInput(serializers.Serializer):
    version = serializers.IntegerField(min_value=1, help_text="Doit etre la derniere version enregistree.")
    declaration = serializers.BooleanField(help_text="Doit valoir true : le porteur certifie la sincerite des hypotheses.")

    def validate_declaration(self, value):
        if value is not True:
            raise serializers.ValidationError("La declaration doit etre acceptee.")
        return value


class TcoCommentInput(serializers.Serializer):
    body = serializers.CharField(min_length=2, max_length=4000)
    version = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    field_path = serializers.RegexField(
        r"^[A-Za-z0-9_.\[\]]{1,120}$", required=False, allow_null=True, help_text="Champ commente, ex. `hypotheses.offers[1].prix`."
    )


class TcoDecisionInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=ReviewDecision.values)
    comment = serializers.CharField(
        max_length=4000, required=False, allow_blank=True, default="", help_text="Obligatoire (10 caracteres au moins) pour REQUEST_CHANGES."
    )


class TcoRangeItemInput(serializers.Serializer):
    key = serializers.CharField(max_length=4)
    label = serializers.CharField(min_length=2, max_length=200)
    lo = serializers.FloatField(min_value=0, max_value=200)
    hi = serializers.FloatField(min_value=0, max_value=200)
    source = serializers.CharField(min_length=2, max_length=100)
    note = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if attrs["lo"] > attrs["hi"]:
            raise serializers.ValidationError("Borne basse superieure a la borne haute.")
        return attrs


class TcoLoHiInput(serializers.Serializer):
    lo = serializers.FloatField(min_value=0, max_value=50)
    hi = serializers.FloatField(min_value=0, max_value=50)


class TcoParameterValuesInput(serializers.Serializer):
    factors = TcoRangeItemInput(many=True)
    local_risks = TcoRangeItemInput(many=True)
    ivp_threshold = serializers.FloatField(min_value=0.01, max_value=5)
    ivp_bonus_coefficient = serializers.FloatField(min_value=0, max_value=100)
    non_resident_withholding = serializers.FloatField(min_value=0, max_value=50)
    default_uncertainty = serializers.FloatField(min_value=0, max_value=100)
    default_learning_rate = serializers.FloatField(min_value=50, max_value=99)
    etu_risk_discount = TcoLoHiInput()

    def validate_factors(self, value):
        if [item["key"] for item in value] != [f"f{i}" for i in range(1, 11)]:
            raise serializers.ValidationError("Les facteurs f1 a f10 sont attendus, dans l'ordre.")
        return value

    def validate_local_risks(self, value):
        if [item["key"] for item in value] != ["r1", "r2", "r3", "r4"]:
            raise serializers.ValidationError("Les risques r1 a r4 sont attendus, dans l'ordre.")
        return value


class TcoParameterSetInput(serializers.Serializer):
    values = TcoParameterValuesInput()
    note = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")


class TcoRateInput(serializers.Serializer):
    date = serializers.DateField()
    rate = serializers.DecimalField(max_digits=18, decimal_places=6, min_value=1, max_value=1_000_000, help_text="CDF pour 1 USD.")
    note = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")


# --- Mise en forme ----------------------------------------------------------------------------------------


def _iso(value):
    return None if value is None else to_json_value(value)


def _clean(value):
    """Nombres entiers ecrits sans decimale (valeurs de parametres saisies en flottants)."""
    if isinstance(value, dict):
        return {k: _clean(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_clean(v) for v in value]
    return num_out(value) if isinstance(value, float) else value


def signature_json(sig, number: int) -> dict:
    return {
        "version_number": number,
        "signer_name": sig.signer_name,
        "signer_organisation": sig.signer_organisation,
        "signed_at": _iso(sig.signed_at),
        "fingerprint": sig.fingerprint,
        "declaration": sig.declaration,
    }


def version_json(v: TcoVersion, *, full: bool) -> dict:
    sig = v.signature if services._has_signature(v) else None
    data = {
        "id": str(v.id),
        "number": v.number,
        "created_at": _iso(v.created_at),
        "created_by": str(v.created_by_id),
        "author_name": v.author_name,
        "author_organisation": v.author_organisation,
        "note": v.note,
        "currency": v.currency,
        "exchange_rate": None
        if v.exchange_rate_value is None
        else {
            "id": str(v.exchange_rate_id) if v.exchange_rate_id else None,
            "rate": services._decimal_str(v.exchange_rate_value),
            "date": v.exchange_rate_date.isoformat() if v.exchange_rate_date else None,
            "source": v.exchange_rate_source,
        },
        "params_version": v.params_version,
        "fingerprint": v.fingerprint,
        "changes_count": len(v.changes or []),
        "signature": signature_json(sig, v.number) if sig else None,
    }
    if full:
        data.update({"hypotheses": v.hypotheses, "finances": v.finances, "results": v.results, "changes": v.changes})
    return data


def dossier_summary(d: TcoDossier, latest_number=None) -> dict:
    return {
        "id": str(d.id),
        "tool": d.tool,
        "tab": d.tab,
        "tool_label": engine.TOOL_LABELS[d.tool],
        "tab_label": engine.TAB_LABELS[d.tab],
        "title": d.title,
        "status": d.status,
        "owner_id": str(d.owner_id),
        "owner_name": d.owner.full_name,
        "application_id": str(d.application_id) if d.application_id else None,
        "latest_version_number": latest_number,
        "submitted_at": _iso(d.submitted_at),
        "created_at": _iso(d.created_at),
        "updated_at": _iso(d.updated_at),
    }


def dossier_detail(auth, d: TcoDossier) -> dict:
    latest = services.latest_version(d)
    versions = list(d.versions.select_related("signature").order_by("number"))
    data = dossier_summary(d, latest.number if latest else None)
    data.update(
        {
            "versions_count": len(versions),
            "latest_version": version_json(latest, full=True) if latest else None,
            "signatures": [signature_json(v.signature, v.number) for v in versions if services._has_signature(v)],
            "reviews": [
                {
                    "version_number": r.version.number,
                    "decision": r.decision,
                    "comment": r.comment,
                    "decided_by_name": r.decided_by.full_name,
                    "created_at": _iso(r.created_at),
                }
                for r in d.reviews.select_related("version", "decided_by").order_by("created_at")
            ],
        }
    )
    data.update(services.flags(auth, d, latest))
    owner = str(d.owner_id) == auth.user_id
    data["prefill"] = None
    if owner and latest is None and data["can_edit"]:
        from tco.prefill import prefill

        data["prefill"] = prefill(d.owner, d.tool, d.tab, d.application)
    data["can_share"] = owner and d.tool in sharing.SHAREABLE_TOOLS
    data["shares"] = [sharing.share_json(sh) for sh in d.shares.filter(revoked_at__isnull=True).order_by("-created_at")] if owner else []
    data["shared_with_me"] = not owner and access.is_shared_with(auth, d)
    return data


def comment_json(c) -> dict:
    return {
        "id": str(c.id),
        "version_number": c.version.number if c.version_id else None,
        "author_id": str(c.author_id),
        "author_name": c.author.full_name,
        "author_role_label": c.author_role_label,
        "body": c.body,
        "field_path": c.field_path,
        "created_at": _iso(c.created_at),
    }


def parameter_set_json(p: ReferenceParameterSet) -> dict:
    return {
        "id": str(p.id),
        "version": p.version,
        "values": p.values,
        "note": p.note,
        "created_by": str(p.created_by_id) if p.created_by_id else None,
        "created_by_name": p.created_by.full_name if p.created_by_id else None,
        "created_at": _iso(p.created_at),
        "is_active": p.is_active,
    }


# --- Outils, formulaires, calcul --------------------------------------------------------------------------


class ToolsView(ApiView):
    required_permission = AUTHENTICATED  # ses propres outils (`services.allowed_tools`), liste vide sans permission d'outil
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoTools",
        summary="Outils TCO accessibles",
        description="Outils et onglets que l'appelant peut utiliser (`tco:use-do`, `tco:use-pme`, `tco:use-etu`) ; liste vide sinon.",
        responses={200: envelope(s.Tool, many=True)},
    )
    def get(self, request):
        return Response(
            {
                "data": [
                    {
                        "tool": tool,
                        "label": engine.TOOL_LABELS[tool],
                        "tabs": [{"tab": tab, "label": engine.TAB_LABELS[tab]} for tab in engine.TOOLS[tool]],
                    }
                    for tool in services.allowed_tools(self.auth)
                ]
            }
        )


class FormView(ApiView):
    required_permission = TCO_READ
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoForm",
        summary="Formulaire d'un onglet",
        description=(
            "Schema du formulaire (rendu generique), saisie vierge, exemple(s) du prototype et version des parametres de reference actifs. "
            "Les exemples (raisons sociales et chiffres fictifs) ne sont servis que si `DEMO_FEATURES_ENABLED` est actif (serveur de "
            "demonstration) ; `examples` est vide sinon. "
            "Ouvert a tout utilisateur authentifie (le Jury et l'encadrement en ont besoin pour lire un dossier)."
        ),
        parameters=[TOOL, TAB],
        responses={200: envelope(s.FormBundle)},
        errors_=(404,),
    )
    def get(self, request, tool, tab):
        if not engine.is_valid(tool, tab):
            raise NotFoundError("Outil ou onglet inconnu.")
        pset = services.active_parameter_set()
        params = services.params_of(pset)
        variants = engine.VARIANTS.get((tool, tab))
        examples = {v: engine.example(tool, tab, params, v) for v in variants} if variants else {"default": engine.example(tool, tab, params)}
        if not settings.DEMO_FEATURES_ENABLED:
            # Les exemples fictifs des fichiers de reference n'apparaissent jamais pour un utilisateur reel.
            examples = {}
        return Response(
            {
                "data": {
                    "tool": tool,
                    "tab": tab,
                    "schema": engine.form_schema(tool, tab, params),
                    "blank": engine.blank(tool, tab, params),
                    "examples": examples,
                    "finances_default": DEFAULT_FINANCES,
                    "params_version": pset.version,
                }
            }
        )


class CalcView(ApiView):
    required_permission = TCO_USE
    authenticated_rate_limit = CALC_LIMIT

    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoCalculate",
        summary="Calculer sans enregistrer",
        description=(
            "Apercu sans etat : le serveur normalise la saisie (comme le `n()` des prototypes), convertit les montants saisis en CDF au taux "
            "choisi (ou au plus recent) et renvoie resultats, lignes CSV et blocs de rapport. Permission de l'outil requise. "
            "Limite propre : 120 requetes/min."
        ),
        request=TcoCalcInput,
        responses={200: envelope(s.Calculation)},
        errors_=(403, 404),
    )
    def post(self, request):
        data = validate(TcoCalcInput, request.data)
        return Response({"data": services.preview(self.auth, data)})


# --- Dossiers ---------------------------------------------------------------------------------------------


class DossierListView(ApiView):
    required_permission = {"GET": TCO_READ, "POST": TCO_USE}
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoDossiersList",
        summary="Lister les dossiers TCO",
        description=(
            "`scope=own` (defaut) : les dossiers de l'appelant. `scope=jury` : dossiers soumis, en correction ou acceptes (`tco:review` ou "
            "`tco:read-all`). `scope=supervised` : dossiers rattaches aux candidatures encadrees (`tco:read-supervised`). "
            "`scope=shared` : argumentaires que des MPME ont partages avec l'appelant. 200 au plus."
        ),
        parameters=[
            OpenApiParameter("scope", str, enum=["own", "jury", "supervised", "shared"], description="Perimetre."),
            OpenApiParameter("status", str, enum=["DRAFT", "SUBMITTED", "CHANGES_REQUESTED", "ACCEPTED"], description="Filtre par statut."),
        ],
        responses={200: envelope(s.DossierSummary, many=True)},
        errors_=(400, 403),
    )
    def get(self, request):
        qs = services.list_dossiers(self.auth, request.query_params.get("scope") or "own")
        if request.query_params.get("status"):
            qs = qs.filter(status=request.query_params["status"])
        return Response({"data": [dossier_summary(d, d.latest_number) for d in qs.order_by("-updated_at")[:200]]})

    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoDossiersCreate",
        summary="Creer un dossier TCO",
        description=(
            "Permission de l'outil requise. `applicationId` rattache le dossier a une candidature dont l'appelant est titulaire (403 sinon). "
            "Si `hypotheses` est fourni, la version 1 est enregistree dans la meme requete."
        ),
        request=TcoDossierInput,
        responses={201: envelope(s.DossierDetail)},
        errors_=(403, 404),
    )
    def post(self, request):
        data = validate(TcoDossierInput, request.data)
        dossier = services.create_dossier(self.auth, data)
        return Response({"data": dossier_detail(self.auth, services.get_dossier(self.auth, dossier.id))}, status=201)


class DossierDetailView(ApiView):
    required_permission = TCO_READ
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoDossierRead",
        summary="Lire un dossier TCO",
        description="Dossier, derniere version complete, signatures, decisions et droits de l'appelant. 404 hors perimetre.",
        parameters=[DOSSIER_ID],
        responses={200: envelope(s.DossierDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": dossier_detail(self.auth, services.get_dossier(self.auth, id))})


class VersionListView(ApiView):
    required_permission = {"GET": TCO_READ, "POST": TCO_USE}
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoVersionsList",
        summary="Lister les versions d'un dossier",
        parameters=[DOSSIER_ID],
        responses={200: envelope(s.VersionSummary, many=True)},
        errors_=(404,),
    )
    def get(self, request, id):
        dossier = services.get_dossier(self.auth, id)
        return Response({"data": [version_json(v, full=False) for v in dossier.versions.select_related("signature").order_by("-number")]})

    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoVersionsCreate",
        summary="Enregistrer une nouvelle version",
        description=(
            "Chaque enregistrement cree une version (jamais de modification). Concurrence optimiste : `baseVersion` doit etre le numero de "
            "la derniere version (0 pour la premiere), sinon 409 avec `error.details.latestVersion`. 409 aussi si le dossier est soumis ou "
            "accepte. Taux de change obligatoire (le plus recent par defaut) si `currency` = CDF ou si l'offre locale est payee en CDF."
        ),
        parameters=[DOSSIER_ID],
        request=TcoVersionInput,
        responses={201: envelope(s.Version)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(TcoVersionInput, request.data)
        version = services.save_version(self.auth, id, data)
        return Response({"data": version_json(version, full=True)}, status=201)


class VersionDetailView(ApiView):
    required_permission = TCO_READ
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoVersionRead",
        summary="Lire une version",
        description="Version figee : hypotheses telles que saisies, resultats tels que calcules alors, version des parametres utilisee.",
        parameters=[DOSSIER_ID, VERSION_NUMBER],
        responses={200: envelope(s.Version)},
        errors_=(404,),
    )
    def get(self, request, id, number):
        dossier = services.get_dossier(self.auth, id)
        return Response({"data": version_json(services.get_version(dossier, number), full=True)})


class HistoryView(ApiView):
    required_permission = TCO_READ
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoDossierHistory",
        summary="Historique des modifications",
        description="Chaque champ modifie, version par version : qui, quand, ancienne et nouvelle valeur. Le plus recent d'abord.",
        parameters=[DOSSIER_ID],
        responses={200: envelope(s.HistoryEntry, many=True)},
        errors_=(404,),
    )
    def get(self, request, id):
        dossier = services.get_dossier(self.auth, id)
        return Response({"data": [{**entry, "at": _iso(entry["at"])} for entry in services.history(dossier)]})


class SubmitView(ApiView):
    required_permission = TCO_USE
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoDossierSubmit",
        summary="Soumettre et signer la derniere version",
        description=(
            "Le porteur certifie la sincerite des hypotheses (`declaration` = true). Le serveur recalcule l'empreinte de la version, la "
            "compare a celle enregistree, cree la signature, fige le dossier (SUBMITTED) et previent le Jury Special. 409 si la version "
            "n'est pas la derniere, si le dossier est deja soumis ou si l'empreinte ne correspond plus."
        ),
        parameters=[DOSSIER_ID],
        request=TcoSubmitInput,
        responses={200: envelope(s.DossierDetail)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(TcoSubmitInput, request.data)
        services.submit(self.auth, id, data["version"])
        return Response({"data": dossier_detail(self.auth, services.get_dossier(self.auth, id))})


class CommentListView(ApiView):
    required_permission = {"GET": TCO_READ, "POST": TCO_COMMENT}
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoCommentsList",
        summary="Lire les commentaires d'un dossier",
        parameters=[DOSSIER_ID],
        responses={200: envelope(s.Comment, many=True)},
        errors_=(404,),
    )
    def get(self, request, id):
        dossier = services.get_dossier(self.auth, id)
        return Response({"data": [comment_json(c) for c in dossier.comments.select_related("author", "version").order_by("created_at")]})

    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoCommentsCreate",
        summary="Commenter un dossier",
        description=(
            "Porteur, Jury Special (dossier soumis, en correction ou accepte) et encadrement. Un commentaire peut viser une version et un "
            "champ (`fieldPath`). Le destinataire est prevenu (TCO_COMMENTED)."
        ),
        parameters=[DOSSIER_ID],
        request=TcoCommentInput,
        responses={201: envelope(s.Comment)},
        errors_=(403, 404),
    )
    def post(self, request, id):
        data = validate(TcoCommentInput, request.data)
        comment = services.add_comment(self.auth, id, data)
        return Response({"data": comment_json(comment)}, status=201)


class DecisionView(ApiView):
    required_permission = "tco:review"

    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoDossierDecide",
        summary="Decision du Jury Special",
        description=(
            "`tco:review`. REQUEST_CHANGES (motif obligatoire) rouvre le dossier au porteur (CHANGES_REQUESTED), ACCEPT l'accepte. 409 si le "
            "dossier n'est pas soumis."
        ),
        parameters=[DOSSIER_ID],
        request=TcoDecisionInput,
        responses={200: envelope(s.DossierDetail)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(TcoDecisionInput, request.data)
        services.decide(self.auth, id, data["decision"], data["comment"])
        return Response({"data": dossier_detail(self.auth, services.get_dossier(self.auth, id))})


class TcoDuplicateInput(serializers.Serializer):
    version = serializers.IntegerField(min_value=1, help_text="Version de depart.")
    title = serializers.CharField(min_length=2, max_length=200)


class TcoShareInput(serializers.Serializer):
    recipient_id = serializers.UUIDField(help_text="Compte donneur d'ordre ou entreprise (GET /tco/destinataires).")


class DuplicateView(ApiView):
    required_permission = TCO_USE
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoDossierDuplicate",
        summary="Dupliquer un dossier a partir d'une version",
        description=(
            "Porteur du dossier et permission de l'outil. Cree un nouveau dossier (meme outil, meme onglet, meme candidature) dont la "
            "version 1 reprend les hypotheses, parametres financiers, devise et taux de la version choisie."
        ),
        parameters=[DOSSIER_ID],
        request=TcoDuplicateInput,
        responses={201: envelope(s.DossierDetail)},
        errors_=(403, 404),
    )
    def post(self, request, id):
        data = validate(TcoDuplicateInput, request.data)
        copy = sharing.duplicate(self.auth, id, data["version"], data["title"])
        return Response({"data": dossier_detail(self.auth, services.get_dossier(self.auth, copy.id))}, status=201)


class CompareView(ApiView):
    required_permission = TCO_READ
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoVersionsCompare",
        summary="Comparer deux versions",
        description=(
            "Hypotheses modifiees (ancienne et nouvelle valeur) et resultats cles des deux versions, cote a cote. Meme perimetre "
            "que la lecture."
        ),
        parameters=[
            DOSSIER_ID,
            OpenApiParameter("a", OpenApiTypes.INT, required=True, description="Premiere version."),
            OpenApiParameter("b", OpenApiTypes.INT, required=True, description="Seconde version."),
        ],
        responses={200: envelope(s.Comparison)},
        errors_=(400, 404),
    )
    def get(self, request, id):
        try:
            a, b = int(request.query_params.get("a", "")), int(request.query_params.get("b", ""))
        except ValueError as exc:
            from core.errors import ValidationError

            raise ValidationError("Indiquez les deux versions a comparer (a et b).") from exc
        dossier = services.get_dossier(self.auth, id)
        return Response({"data": sharing.compare(dossier, a, b)})


class ShareListView(ApiView):
    required_permission = TCO_USE
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoSharesList",
        summary="Partages d'un dossier",
        description="Porteur du dossier : partages en cours et revoques.",
        parameters=[DOSSIER_ID],
        responses={200: envelope(s.Share, many=True)},
        errors_=(403, 404),
    )
    def get(self, request, id):
        return Response({"data": [sharing.share_json(sh) for sh in sharing.list_shares(self.auth, id)]})

    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoSharesCreate",
        summary="Partager un argumentaire avec un donneur d'ordre",
        description=(
            "Porteur d'un argumentaire TCO de MPME : le donneur d'ordre choisi lit le dossier et peut le commenter, sans le modifier. "
            "Journalise (`tco.shared`) ; le destinataire est prevenu. 409 si le partage existe deja."
        ),
        parameters=[DOSSIER_ID],
        request=TcoShareInput,
        responses={201: envelope(s.Share)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(TcoShareInput, request.data)
        return Response({"data": sharing.share_json(sharing.share(self.auth, id, data["recipient_id"]))}, status=201)


class ShareRevokeView(ApiView):
    required_permission = TCO_USE
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoShareRevoke",
        summary="Revoquer un partage",
        description="Porteur du dossier. Le destinataire perd immediatement l'acces ; journalise (`tco.share_revoked`).",
        parameters=[DOSSIER_ID, OpenApiParameter("share_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du partage.")],
        request=None,
        responses={200: envelope(s.Share)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id, share_id):
        return Response({"data": sharing.share_json(sharing.revoke_share(self.auth, id, share_id))})


class RecipientsView(ApiView):
    required_permission = "tco:use-pme"
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoShareRecipients",
        summary="Rechercher un donneur d'ordre destinataire",
        description="Comptes donneurs d'ordre ou entreprises actifs, par raison sociale (2 caracteres au moins, 10 resultats au plus).",
        parameters=[OpenApiParameter("q", str, required=True, description="Fragment de raison sociale.")],
        responses={200: envelope(s.Recipient, many=True)},
    )
    def get(self, request):
        return Response({"data": sharing.search_recipients(self.auth, request.query_params.get("q", ""))})


# --- Exports ----------------------------------------------------------------------------------------------


def _file_response(content: bytes, content_type: str, filename: str) -> HttpResponse:
    response = HttpResponse(content, content_type=content_type)
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


def verification_url(fingerprint: str) -> str:
    return f"{settings.APP_URL.rstrip('/')}/tco/verification/{fingerprint}"


class CsvExportView(ApiView):
    required_permission = TCO_READ
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoVersionCsv",
        summary="Exporter une version en CSV (Excel)",
        description="Point-virgule, UTF-8 avec BOM, virgule decimale, CRLF : memes sections que l'export des prototypes.",
        parameters=[DOSSIER_ID, VERSION_NUMBER],
        responses={(200, "text/csv"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier CSV (piece jointe).")},
        errors_=(404,),
    )
    def get(self, request, id, number):
        dossier = services.get_dossier(self.auth, id)
        version = services.get_version(dossier, number)
        content = build_csv(version, engine.resolve(version.parameter_set.values))
        return _file_response(content.encode("utf-8"), "text/csv; charset=utf-8", export_filename(version, "csv"))


class PdfExportView(ApiView):
    required_permission = TCO_READ
    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoVersionPdf",
        summary="Exporter une version en PDF",
        description=(
            "Rapport complet : empreinte SHA-256, signataire (ou « Version non signee »), version des parametres, taux de change, blocs "
            "du rapport, hypotheses et QR code de verification."
        ),
        parameters=[DOSSIER_ID, VERSION_NUMBER],
        responses={(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="Rapport PDF (piece jointe).")},
        errors_=(404,),
    )
    def get(self, request, id, number):
        dossier = services.get_dossier(self.auth, id)
        version = services.get_version(dossier, number)
        content = build_pdf(
            version,
            engine.resolve(version.parameter_set.values),
            verification_url=verification_url(version.fingerprint),
            owner_name=dossier.owner.full_name,
            total_versions=dossier.versions.count(),
        )
        return _file_response(content, "application/pdf", export_filename(version, "pdf"))


# --- Verification publique --------------------------------------------------------------------------------


class VerificationView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoVerify",
        summary="Verifier une version par son empreinte",
        description=(
            "Public (QR code du rapport PDF) ; 60 requetes/min/IP. N'expose que l'outil, l'onglet, le numero de version, la signature et le "
            "statut du dossier : ni hypotheses ni resultats."
        ),
        parameters=[OpenApiParameter("fingerprint", str, OpenApiParameter.PATH, description="Empreinte SHA-256 (64 caracteres hexadecimaux).")],
        responses={200: envelope(s.PublicVerification)},
        errors_=(404,),
    )
    def get(self, request, fingerprint):
        if len(fingerprint) != 64 or any(c not in "0123456789abcdefABCDEF" for c in fingerprint):
            raise NotFoundError("Aucune version ne correspond à cette empreinte.")
        version = services.verify(fingerprint)
        sig = version.signature if services._has_signature(version) else None
        d = version.dossier
        return Response(
            {
                "data": {
                    "fingerprint": version.fingerprint,
                    "tool": d.tool,
                    "tool_label": engine.TOOL_LABELS[d.tool],
                    "tab": d.tab,
                    "tab_label": engine.TAB_LABELS[d.tab],
                    "version": version.number,
                    "signed": sig is not None,
                    "signed_at": _iso(sig.signed_at) if sig else None,
                    "signer_name": sig.signer_name if sig else None,
                    "status": d.status,
                }
            }
        )


# --- Administration -----------------------------------------------------------------------------------------


class ParameterSetView(ApiView):
    required_permission = "tco:configure"

    @api_doc(
        tag=s.TAG_TCO_ADMIN,
        operation_id="tcoParametersList",
        summary="Versions des parametres de reference",
        description="`tco:configure`. Toutes les versions, la plus recente d'abord ; une seule est active.",
        responses={200: envelope(s.ParameterSet, many=True)},
    )
    def get(self, request):
        sets = ReferenceParameterSet.objects.select_related("created_by").order_by("-version")
        return Response({"data": [parameter_set_json(p) for p in sets]})

    @api_doc(
        tag=s.TAG_TCO_ADMIN,
        operation_id="tcoParametersPublish",
        summary="Publier une nouvelle version des parametres",
        description=(
            "`tco:configure`. Cree la version suivante et l'active ; les precedentes restent consultables et ne sont jamais modifiees. Les "
            "dossiers deja calcules gardent la version qu'ils ont utilisee ; les nouvelles versions de dossier utilisent la version active."
        ),
        request=TcoParameterSetInput,
        responses={201: envelope(s.ParameterSet)},
    )
    def post(self, request):
        data = validate(TcoParameterSetInput, request.data)
        values = _clean(dict(data["values"]))
        values["factors"] = [dict(f) for f in values["factors"]]
        values["local_risks"] = [dict(r) for r in values["local_risks"]]
        values["etu_risk_discount"] = dict(values["etu_risk_discount"])
        pset = services.publish_parameters(self.auth, _clean(values), data["note"])
        return Response({"data": parameter_set_json(pset)}, status=201)


class ExchangeRateView(ApiView):
    required_permission = {"GET": (*TCO_READ, "tco:configure"), "POST": "tco:configure"}

    @api_doc(
        tag=s.TAG_TCO,
        operation_id="tcoExchangeRatesList",
        summary="Taux de change BCC",
        description="Ouvert a tout utilisateur authentifie (choix du taux de saisie en CDF). 60 taux au plus, les plus recents d'abord.",
        responses={200: envelope(s.RateList)},
    )
    def get(self, request):
        items = list(ExchangeRate.objects.order_by("-date", "-created_at")[:60])
        return Response({"data": {"latest": services.rate_json(items[0]) if items else None, "items": [services.rate_json(r) for r in items]}})

    @api_doc(
        tag=s.TAG_TCO_ADMIN,
        operation_id="tcoExchangeRatesCreate",
        summary="Saisir le taux BCC du jour",
        description=(
            "`tco:configure`. Taux publie par la Banque Centrale du Congo (CDF pour 1 USD). 409 si un taux manuel existe deja a cette date."
        ),
        request=TcoRateInput,
        responses={201: envelope(s.Rate)},
        errors_=(409,),
    )
    def post(self, request):
        data = validate(TcoRateInput, request.data)
        rate = services.record_rate(
            date=data["date"], rate=data["rate"], source=RateSource.BCC_MANUAL, note=data["note"], user_id=self.auth.user_id
        )
        return Response({"data": services.rate_json(rate)}, status=201)
