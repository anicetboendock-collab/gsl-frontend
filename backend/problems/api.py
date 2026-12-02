"""
Routes /api/v1/problematiques — meme contrat que l'ancienne API Node
(reponses, codes, limites de debit, validations Zod de `modules/problems/schemas.ts`).
"""
import re

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.errors import ForbiddenError
from core.openapi import api_doc, envelope
from core.permissions import AUTHENTICATED, PUBLIC, AllowAny, IsAuthenticated
from core.validators import validate
from core.views import ApiView
from problems import identity, services
from problems import schemas as s

PUBLIC_READ_LIMIT = (120, 60)

# z.string().datetime() : ISO 8601 en UTC (suffixe Z obligatoire), fraction de seconde optionnelle.
ZOD_DATETIME_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?Z$")


# --- Champs stricts : Zod ne fait aucune coercition de type ------------------------


class StrictCharField(serializers.CharField):
    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail("invalid")
        return super().to_internal_value(data)


class StrictNumberField(serializers.FloatField):
    def to_internal_value(self, data):
        if isinstance(data, bool) or not isinstance(data, int | float):
            self.fail("invalid")
        return super().to_internal_value(data)


class ZodDateTimeField(serializers.DateTimeField):
    def to_internal_value(self, value):
        if not isinstance(value, str) or not ZOD_DATETIME_RE.match(value):
            self.fail("invalid", format="ISO 8601 UTC")
        return super().to_internal_value(value)


class StrictUUIDField(serializers.UUIDField):
    def to_internal_value(self, data):
        if not isinstance(data, str) or not re.fullmatch(r"[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}", data):
            self.fail("invalid", value=data)
        return super().to_internal_value(data)


class PublicGetView(ApiView):
    """GET public (limite anonyme 120/60 s), autres methodes authentifiees."""

    anonymous_rate_limit = PUBLIC_READ_LIMIT
    required_permission = {"GET": PUBLIC}

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]


# --- Schemas ---------------------------------------------------------------------


class CreateProblemInput(serializers.Serializer):
    guichet_id = StrictUUIDField()
    title = StrictCharField(min_length=5, max_length=220)
    description = StrictCharField(min_length=20, max_length=5000)
    challenge = StrictCharField(min_length=20, max_length=5000)
    constraints = StrictCharField(max_length=3000, required=False, allow_blank=True)
    required_skills = serializers.ListField(
        child=StrictCharField(max_length=100, allow_blank=True), max_length=30, required=False
    )
    deliverables = StrictCharField(max_length=3000, required=False, allow_blank=True)
    location = StrictCharField(max_length=200, required=False, allow_blank=True)
    budget_indicative = StrictNumberField(max_value=100_000_000, required=False)
    deadline = ZodDateTimeField(required=False)
    confidentiality = serializers.ChoiceField(choices=["PUBLIC", "RESTRICTED", "CONFIDENTIAL"], default="PUBLIC")
    document_ids = serializers.ListField(child=StrictUUIDField(), max_length=10, default=list)
    is_anonymous = serializers.BooleanField(
        default=False,
        help_text=(
            "« Publier sans le nom de l'entreprise » : l'entreprise reste identifiée auprès du Programme, mais son nom, "
            "son identifiant et son RCCM ne sont jamais affichés hors administration et propriétaire (« Entreprise "
            "confidentielle »)."
        ),
    )

    is_public_institution = serializers.BooleanField(
        default=False,
        help_text=(
            "Case « institution publique » de la fiche FE-GCL-DONNEUR-ORDRES-2026 (ministere, regulateur, organisme ou "
            "entreprise publics). Toujours vraie pour un compte INSTITUTION, quelle que soit la valeur transmise."
        ),
    )

    def validate_budget_indicative(self, value):
        if value <= 0:  # z.number().positive()
            raise serializers.ValidationError("Doit etre strictement positif.")
        return value


class UpdateProblemInput(serializers.Serializer):
    is_anonymous = serializers.BooleanField(help_text="Publier (ou non) le verrou sans le nom de l'entreprise.")


class UndertakingInput(serializers.Serializer):
    signature_name = StrictCharField(min_length=2, max_length=200, help_text="Nom complet saisi, valant signature.")
    accept = serializers.BooleanField(help_text="Doit valoir `true`.")

    def validate_accept(self, value):
        if value is not True:
            raise serializers.ValidationError("L'engagement doit être accepté.")
        return value


class ReviewProblemInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["UNDER_REVIEW", "PUBLISHED", "REJECTED", "CLOSED"])
    comment = StrictCharField(max_length=2000, required=False, allow_blank=True)


# --- Vues ------------------------------------------------------------------------


class ProblemListView(PublicGetView):
    required_permission = {"GET": PUBLIC, "POST": "problem:create-own"}

    @api_doc(
        tag=s.TAG_PROBLEMS,
        operation_id="problematiquesList",
        summary="Lister les problematiques",
        description=(
            "`scope=public` (defaut) : problematiques PUBLISHED et PUBLIC, filtrables par `guichetId`, sans session. "
            "`scope=own` (session requise, sinon repli sur public) : problematiques de l'entreprise de l'appelant ; "
            "400 si son profil entreprise est absent. `scope=review` (`problem:review-all` ou `problem:review-scoped`, "
            "sinon repli sur public) : problematiques SUBMITTED/UNDER_REVIEW des guichets attribues. 120 requetes/min/IP."
        ),
        parameters=[
            OpenApiParameter("scope", str, enum=["public", "own", "review"], description="Defaut : public."),
            OpenApiParameter("guichetId", OpenApiTypes.UUID, description="Filtre par guichet (scopes public et review)."),
        ],
        responses={200: envelope(s.ProblemListItem, many=True)},
        errors_=(400,),
    )
    def get(self, request):
        scope = request.query_params.get("scope", "public")
        guichet_id = request.query_params.get("guichetId") or None
        auth = self.auth
        if scope == "own" and auth:
            return Response({"data": services.list_own_problems(auth.user_id)})
        if scope == "review" and auth and (auth.has("problem:review-all") or auth.has("problem:review-scoped")):
            return Response({"data": services.list_problems_for_review(auth, guichet_id)})
        return Response({"data": services.list_published_problems(guichet_id)})

    @api_doc(
        tag=s.TAG_PROBLEMS,
        operation_id="problematiquesCreate",
        summary="Soumettre une problematique",
        description=(
            "Permission `problem:create-own` : entreprise (COMPANY), donneur d'ordre (PRINCIPAL) ou institution publique "
            "(INSTITUTION) disposant d'un profil entreprise. Le guichet cible doit etre ACTIVE et non sensible. La "
            "problematique est creee au statut SUBMITTED ; `isPublicInstitution` est force a vrai pour une institution."
        ),
        request=CreateProblemInput,
        responses={201: OpenApiResponse(envelope(s.ProblemSchema), description="Problematique creee.")},
        errors_=(404,),
    )
    def post(self, request):
        data = validate(CreateProblemInput, request.data)
        if "INSTITUTION" in self.auth.roles:
            data["is_public_institution"] = True
        return Response({"data": services.create_problem(self.auth.user_id, data)}, status=201)


class ProblemDetailView(PublicGetView):
    # PATCH : entreprise proprietaire seulement (controle objet dans services.set_problem_anonymity).
    required_permission = {"GET": PUBLIC, "PATCH": "problem:create-own"}

    @api_doc(
        tag=s.TAG_PROBLEMS,
        operation_id="problematiquesRetrieve",
        summary="Detail d'une problematique",
        description=(
            "Sans session : uniquement si PUBLISHED et PUBLIC (hors guichet sensible). Sinon reserve a l'entreprise "
            "proprietaire ou a un evaluateur ayant autorite sur le guichet. Pour l'entreprise proprietaire, "
            "`candidatures` liste les candidats retenus (candidatures VALIDATED rattachees), en champs limites. "
            "120 requetes/min/IP."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la problematique.")],
        responses={200: envelope(s.ProblemDetail)},
        errors_=(403, 404),
    )
    def get(self, request, id):
        return Response({"data": services.get_problem_detail(id, self.auth)})

    @api_doc(
        tag=s.TAG_PROBLEMS,
        operation_id="problematiquesUpdate",
        summary="Modifier une problematique (anonymat)",
        description=(
            "Entreprise proprietaire uniquement (403 sinon) : choisit de publier le verrou sans le nom de l'entreprise "
            "(`isAnonymous`). Journalise. L'identification aupres du Programme reste obligatoire."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la problematique.")],
        request=UpdateProblemInput,
        responses={200: OpenApiResponse(envelope(s.ProblemSchema), description="Problematique modifiee.")},
        errors_=(403, 404),
    )
    def patch(self, request, id):
        data = validate(UpdateProblemInput, request.data)
        return Response({"data": services.set_problem_anonymity(id, self.auth.user_id, data["is_anonymous"])})


PROBLEM_ID_PARAM = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la problematique.")


class ProblemIdentityStatusView(ApiView):
    # Etat de l'acces de l'APPELANT seulement (eligibilite, engagement), jamais l'identite : toute session.
    required_permission = AUTHENTICATED
    @api_doc(
        tag=s.TAG_PROBLEMS,
        operation_id="problematiquesIdentityStatus",
        summary="Acces a l'identite d'une entreprise anonyme (etat)",
        description=(
            "Session requise. Indique si l'appelant peut acceder a l'identite de l'entreprise d'un verrou anonyme "
            "(encadreur ou centre de recherche ayant accepte un candidat retenu sur ce verrou) et renvoie le texte de "
            "l'engagement de confidentialite a signer. Ne renvoie jamais l'identite elle-meme."
        ),
        parameters=[PROBLEM_ID_PARAM],
        responses={200: envelope(s.IdentityAccessStatus)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": identity.access_status(self.auth, id)})


class ProblemIdentityUndertakingView(ApiView):
    # Encadreur ou centre de recherche d'un candidat retenu (identity.capacity_for) : `supervision:respond`.
    required_permission = "supervision:respond"
    @api_doc(
        tag=s.TAG_PROBLEMS,
        operation_id="problematiquesIdentityUndertaking",
        summary="Signer l'engagement de confidentialite (identite d'une entreprise anonyme)",
        description=(
            "Encadreur ou centre de recherche d'un candidat retenu (403 sinon ; 409 si le verrou n'est pas anonyme). "
            "Enregistre l'engagement (ajout seul : nom saisi, date, empreinte de l'IP, version du texte)."
        ),
        parameters=[PROBLEM_ID_PARAM],
        request=UndertakingInput,
        responses={200: envelope(s.IdentityAccessStatus)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(UndertakingInput, request.data)
        return Response({"data": identity.sign_undertaking(self.auth, id, data["signature_name"])})


class ProblemIdentityRevealView(ApiView):
    # Encadreur ou centre de recherche d'un candidat retenu (identity.capacity_for) : `supervision:respond`.
    required_permission = "supervision:respond"
    @api_doc(
        tag=s.TAG_PROBLEMS,
        operation_id="problematiquesIdentityReveal",
        summary="Consulter l'identite d'une entreprise anonyme",
        description=(
            "Apres signature de l'engagement (403 sinon). Chaque consultation est nominative et enregistree "
            "(charte de confidentialite §3) puis journalisee. Aucun corps."
        ),
        parameters=[PROBLEM_ID_PARAM],
        request=None,
        responses={200: envelope(s.IdentityReveal)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        return Response({"data": identity.reveal_identity(self.auth, id)})


class ProblemIdentityLogView(ApiView):
    # Entreprise proprietaire (controle objet ci-dessous) ou administration.
    required_permission = ("problem:read-own", "problem:review-all")
    @api_doc(
        tag=s.TAG_PROBLEMS,
        operation_id="problematiquesIdentityLog",
        summary="Journal des acces a l'identite d'une entreprise anonyme",
        description="Entreprise proprietaire ou `problem:review-all` (403 sinon) : qui a consulte l'identite, quand, en quelle qualite.",
        parameters=[PROBLEM_ID_PARAM],
        responses={200: envelope(s.IdentityAccessLogItem, many=True)},
        errors_=(403, 404),
    )
    def get(self, request, id):
        problem = identity._problem(id)
        if str(problem.company.user_id) != self.auth.user_id and not self.auth.has("problem:review-all"):
            raise ForbiddenError()
        return Response({"data": identity.access_log(id)})


class ProblemReviewView(ApiView):
    # Le guichet du verrou est recoupe avec `guichetScopes` pour `problem:review-scoped` (services._can_review).
    required_permission = ("problem:review-all", "problem:review-scoped")
    """Authentification requise, pas de permission fixe : l'habilitation sur le guichet est verifiee par le service."""

    @api_doc(
        tag=s.TAG_PROBLEMS,
        operation_id="problematiquesReview",
        summary="Evaluer une problematique (decision)",
        description="`problem:review-all` ou `problem:review-scoped` (guichets attribues), verifie par le service.",
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la problematique.")],
        request=ReviewProblemInput,
        responses={200: OpenApiResponse(envelope(s.ProblemSchema), description="Decision enregistree.")},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(ReviewProblemInput, request.data)
        problem = services.review_problem(id, self.auth, data["decision"], data.get("comment"))
        return Response({"data": problem})
