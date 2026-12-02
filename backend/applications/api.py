"""Routes /api/v1/candidatures/* — meme contrat que l'ancienne API (reponses, codes, messages)."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.exceptions import ParseError
from rest_framework.response import Response

from applications import endorsements, services
from applications import schemas as s
from applications.models import EndorsementStatus
from core.openapi import api_doc, envelope
from core.validators import LowerEmailField, validate
from core.views import ApiView

# Meme tolerance que `z.string().uuid()` (zod 3.23) : 8-4-4-4-12 hexadecimal, sans contrainte de version.
# Plafond de lecture : le candidat (ses dossiers) et les evaluateurs ; le service filtre ensuite par proprietaire ou guichet.
_READERS = ("application:read-own", "application:review-all", "application:review-scoped")
_OWNERS = ("application:create", "application:read-own")

UUID_RE = r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"


class StrictCharField(serializers.CharField):
    """Comme `z.string()` : refuse les nombres (DRF les convertit sinon silencieusement en chaine)."""

    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail("invalid")
        return super().to_internal_value(data)


class UuidStringField(serializers.RegexField):
    def __init__(self, **kwargs):
        super().__init__(UUID_RE, **kwargs)

    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail("invalid")
        return super().to_internal_value(data)


class StrictIntegerField(serializers.IntegerField):
    """Comme `z.number().int()` : un nombre JSON entier, jamais une chaine ni un booleen."""

    def to_internal_value(self, data):
        if isinstance(data, bool) or not isinstance(data, int | float) or (isinstance(data, float) and not data.is_integer()):
            self.fail("invalid")
        return super().to_internal_value(int(data))


class SupervisorInviteInput(serializers.Serializer):
    email = LowerEmailField()
    full_name = StrictCharField(min_length=2, max_length=200)


class ResearchCenterInviteInput(serializers.Serializer):
    name = StrictCharField(min_length=2, max_length=200, help_text="Nom du centre de recherche.")
    acronym = StrictCharField(max_length=40, required=False, allow_blank=True)
    email = LowerEmailField(help_text="Adresse du responsable du centre, qui recevra le lien d'inscription.")
    contact_name = StrictCharField(min_length=2, max_length=200, required=False, help_text="Nom du responsable (facultatif).")


class EndorsementChoicesInput(serializers.Serializer):
    """Encadrement du memoire : encadreur et centre de recherche, choisis ou invites."""

    supervisor_id = UuidStringField(
        required=False, allow_null=True, help_text="Encadreur deja inscrit (GET /encadreurs) ; `null` retire l'encadreur choisi."
    )
    supervisor_invite = SupervisorInviteInput(
        required=False, help_text="Encadreur sans compte : invitation par e-mail (exclusif de `supervisorId`)."
    )
    research_center_id = UuidStringField(
        required=False,
        allow_null=True,
        help_text="Centre de recherche verifie (GET /centres-recherche) ; `null` retire le centre choisi.",
    )
    research_center_invite = ResearchCenterInviteInput(
        required=False, help_text="Centre absent : invitation de son responsable par e-mail (exclusif de `researchCenterId`)."
    )

    def validate(self, attrs):
        if attrs.get("supervisor_id") and attrs.get("supervisor_invite"):
            raise serializers.ValidationError({"supervisor_invite": "Choisissez un encadreur inscrit OU invitez-en un."})
        if attrs.get("research_center_id") and attrs.get("research_center_invite"):
            raise serializers.ValidationError({"research_center_invite": "Choisissez un centre inscrit OU invitez-en un."})
        return attrs


class CreateApplicationInput(EndorsementChoicesInput):
    guichet_id = UuidStringField(
        required=False, help_text="Guichet vise. Facultatif si `problemId` est fourni (le guichet est alors celui de la problematique)."
    )
    problem_id = UuidStringField(
        required=False,
        help_text="Problematique publiee a laquelle le memoire repond (facultatif : sans elle, candidature libre au guichet).",
    )
    motivation = StrictCharField(max_length=3000, required=False, allow_blank=True)
    form_data = serializers.DictField(required=False, default=dict)

    def validate(self, attrs):
        if not attrs.get("guichet_id") and not attrs.get("problem_id"):
            raise serializers.ValidationError({"guichet_id": "Un guichet ou une problematique est requis."})
        return super().validate(attrs)


class UpdateApplicationDraftInput(EndorsementChoicesInput):
    motivation = StrictCharField(max_length=3000, required=False, allow_blank=True)
    form_data = serializers.DictField(required=False)
    problem_id = UuidStringField(
        required=False, allow_null=True, help_text="Problematique du meme guichet ; `null` revient a une candidature libre."
    )


class SubmitApplicationInput(serializers.Serializer):
    document_ids = serializers.ListField(child=UuidStringField(), max_length=10, required=False, default=list)


class ReviewApplicationInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["UNDER_REVIEW", "INCOMPLETE", "VALIDATED", "REJECTED"])
    decision_comment = StrictCharField(max_length=3000, required=False, allow_blank=True)
    score = StrictIntegerField(min_value=0, max_value=100, required=False)


class ApplicationListView(ApiView):
    """GET : `?scope=own` (defaut) ou `?scope=review` (si application:review-all/-scoped). POST : brouillon."""

    required_permission = {"GET": _READERS, "POST": "application:create"}

    @api_doc(
        tag=s.TAG_APPLICATIONS,
        operation_id="candidaturesList",
        summary="Lister les candidatures",
        description=(
            "`scope=own` (defaut) : candidatures de l'utilisateur connecte (`ApplicationOwn`). `scope=review` avec "
            "`application:review-all` ou `application:review-scoped` : candidatures SUBMITTED/UNDER_REVIEW/INCOMPLETE "
            "des guichets sur lesquels l'appelant a autorite (`ApplicationForReview`), filtrables par `guichetId`. "
            "Sans l'une de ces permissions, `scope=review` retombe sur `own`."
        ),
        parameters=[
            OpenApiParameter("scope", str, enum=["own", "review"], description="Defaut : own."),
            OpenApiParameter("guichetId", OpenApiTypes.UUID, description="Filtre, pris en compte seulement avec scope=review."),
        ],
        responses={200: envelope(s.ApplicationListItem, name="ApplicationListResponse")},
    )
    def get(self, request):
        auth = self.auth
        scope = request.query_params.get("scope", "own")
        if scope == "review" and (auth.has("application:review-all") or auth.has("application:review-scoped")):
            return Response({"data": services.list_applications_for_review(auth, request.query_params.get("guichetId"))})
        return Response({"data": services.list_own_applications(auth.user_id)})

    @api_doc(
        tag=s.TAG_APPLICATIONS,
        operation_id="candidaturesCreate",
        summary="Creer un brouillon de candidature",
        description=(
            "Permission `application:create`. Le guichet cible doit etre ACTIVE et non sensible. Avec `problemId`, la "
            "candidature repond a une problematique PUBLISHED et PUBLIC du meme guichet (404 si elle n'est pas visible, "
            "400 si elle releve d'un autre guichet, 409 si l'etudiant a deja une candidature non rejetee pour elle). "
            "Sans `problemId` : candidature libre au guichet. Le profil du candidat (`applicantProfile` : STUDENT ou "
            "RESEARCHER) est fixe a la creation. Encadrement facultatif des la creation (`supervisorId` ou "
            "`supervisorInvite`, `researchCenterId` ou `researchCenterInvite`) : les demandes partent aussitot."
        ),
        request=CreateApplicationInput,
        responses={201: OpenApiResponse(envelope(s.ApplicationSchema), description="Candidature (brouillon) creee.")},
        errors_=(404, 409),
    )
    def post(self, request):
        data = validate(CreateApplicationInput, request.data)
        return Response({"data": services.create_draft_application(self.auth.user_id, data)}, status=201)


class ApplicationDetailView(ApiView):
    """Detail (proprietaire ou evaluateur habilite) et mise a jour d'un brouillon (proprietaire)."""

    # Appartenance (PATCH) et portee de guichet (GET) verifiees par le service.
    required_permission = {"GET": _READERS, "PATCH": _OWNERS}

    @api_doc(
        tag=s.TAG_APPLICATIONS,
        operation_id="candidaturesRetrieve",
        summary="Detail d'une candidature",
        description=(
            "Proprietaire de la candidature, ou evaluateur ayant autorite sur le guichet "
            "(`application:review-all` ou `application:review-scoped`)."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la candidature.")],
        responses={200: envelope(s.ApplicationDetail)},
        errors_=(403, 404),
    )
    def get(self, request, id):
        return Response({"data": services.get_application_detail(id, self.auth)})

    @api_doc(
        tag=s.TAG_APPLICATIONS,
        operation_id="candidaturesUpdate",
        summary="Modifier un brouillon de candidature",
        description=(
            "Proprietaire uniquement, tant que la candidature est au statut DRAFT. `formData` est fusionne avec "
            "l'existant. `problemId` rattache le brouillon a une problematique publiee du meme guichet (memes regles "
            "qu'a la creation) ; `problemId: null` le detache (un changement de problematique redemande les accords "
            "d'encadrement en cours). Encadrement : `supervisorId` / `supervisorInvite` et `researchCenterId` / "
            "`researchCenterInvite` envoient les demandes (notification et e-mail a l'encadreur et aux membres du "
            "centre, ou invitation a rejoindre la plateforme) ; `null` retire le choix ; changer de choix annule la "
            "demande precedente. 404 si l'encadreur ou le centre n'existe pas, 409 si ce choix a deja decline."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la candidature.")],
        request=UpdateApplicationDraftInput,
        responses={200: envelope(s.ApplicationSchema)},
        errors_=(403, 404, 409),
    )
    def patch(self, request, id):
        data = validate(UpdateApplicationDraftInput, request.data)
        return Response({"data": services.update_draft_application(id, self.auth.user_id, data)})


class ApplicationSubmitView(ApiView):
    """DRAFT -> SUBMITTED apres controle de completude ; le corps est facultatif."""

    required_permission = _OWNERS  # appartenance verifiee par le service

    @api_doc(
        tag=s.TAG_APPLICATIONS,
        operation_id="candidaturesSubmit",
        summary="Soumettre une candidature",
        description=(
            "Proprietaire uniquement. Valide le formulaire dynamique contre le schema du guichet (champs du profil du "
            "candidat), verifie que les `documentIds` appartiennent a l'appelant, exige les accords d'encadrement "
            "(etudiant : encadreur ET centre de recherche ; chercheur : centre de recherche, et l'encadreur s'il en a "
            "designe un), puis passe la candidature de DRAFT a SUBMITTED. 409 ENDORSEMENT_REQUIRED tant qu'un accord "
            "manque (`error.details.missing`). Corps facultatif."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la candidature.")],
        request=SubmitApplicationInput,
        responses={200: OpenApiResponse(envelope(s.ApplicationSchema), description="Candidature soumise.")},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        try:
            body = request.data
        except ParseError:
            body = {}  # `req.json().catch(() => ({}))`
        data = validate(SubmitApplicationInput, body if body is not None else {})
        return Response({"data": services.submit_application(id, self.auth.user_id, data["document_ids"])})


class ApplicationReviewView(ApiView):
    """Decision d'evaluation ; l'habilitation sur le guichet est verifiee par le service."""

    required_permission = ("application:review-all", "application:review-scoped")

    @api_doc(
        tag=s.TAG_APPLICATIONS,
        operation_id="candidaturesReview",
        summary="Evaluer une candidature (decision)",
        description=(
            "`application:review-all` (toute candidature) ou `application:review-scoped` (guichets attribues), "
            "verifie par le service. Une candidature en brouillon ne peut pas etre evaluee (409)."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la candidature.")],
        request=ReviewApplicationInput,
        responses={200: OpenApiResponse(envelope(s.ApplicationSchema), description="Decision enregistree.")},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        data = validate(ReviewApplicationInput, request.data)
        return Response({"data": services.review_application(id, self.auth, data)})


# --- Demandes d'encadrement (encadreur et centre de recherche) ----------------------------------------------

ENDORSEMENT_ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la demande.")


class EndorsementDecisionInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=[EndorsementStatus.ACCEPTED, EndorsementStatus.DECLINED])
    comment = StrictCharField(max_length=2000, required=False, allow_blank=True)


class EndorsementRequestListView(ApiView):
    required_permission = "supervision:respond"

    @api_doc(
        tag=s.TAG_SUPERVISION,
        operation_id="encadrementsList",
        summary="Demandes d'encadrement reçues",
        description=(
            "Permission `supervision:respond`. Professeur : demandes qui le designent comme encadreur ; centre de "
            "recherche : demandes adressees a ses centres. Resume de la candidature limite au necessaire (nom et "
            "profil du candidat, informations academiques declarees, problematique, guichet, motivation, noms des "
            "pieces jointes) : jamais ses coordonnees."
        ),
        parameters=[OpenApiParameter("status", str, enum=["PENDING", "ACCEPTED", "DECLINED"], description="Filtre facultatif.")],
        responses={200: envelope(s.EndorsementRequest, many=True)},
    )
    def get(self, request):
        return Response({"data": endorsements.list_requests(self.auth, request.query_params.get("status"))})


class EndorsementRequestDetailView(ApiView):
    required_permission = "supervision:respond"

    @api_doc(
        tag=s.TAG_SUPERVISION,
        operation_id="encadrementsRetrieve",
        summary="Détail d'une demande d'encadrement",
        description="Permission `supervision:respond` ; destinataire de la demande uniquement (404 sinon).",
        parameters=[ENDORSEMENT_ID],
        responses={200: envelope(s.EndorsementRequest)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": endorsements.get_request(self.auth, id)})


class EndorsementDecisionView(ApiView):
    required_permission = "supervision:respond"

    @api_doc(
        tag=s.TAG_SUPERVISION,
        operation_id="encadrementsDecide",
        summary="Accepter ou décliner une demande d'encadrement",
        description=(
            "Permission `supervision:respond` ; destinataire de la demande uniquement (404 sinon). Demande en "
            "attente d'une candidature encore en brouillon (409 sinon). Le candidat est notifie (application et "
            "e-mail), avec le commentaire."
        ),
        parameters=[ENDORSEMENT_ID],
        request=EndorsementDecisionInput,
        responses={200: envelope(s.EndorsementRequest)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(EndorsementDecisionInput, request.data)
        return Response({"data": endorsements.decide_request(self.auth, id, data["decision"], data.get("comment"))})
