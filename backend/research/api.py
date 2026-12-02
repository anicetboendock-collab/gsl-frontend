"""Routes /api/v1 : recherche d'encadreurs et de centres, invitations, espace et administration des centres."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.openapi import api_doc, doc_serializer, envelope
from core.permissions import AUTHENTICATED
from core.validators import LowerEmailField, validate
from core.views import ApiView
from research import schemas as s
from research import services
from research.models import ResearchCenterStatus

SEARCH_RATE_LIMIT = (40, 60)
QUERY_PARAM = OpenApiParameter("q", str, required=True, description="Texte saisi (2 caractères au moins).")


class SupervisorSearchView(ApiView):
    required_permission = "application:create"
    authenticated_rate_limit = SEARCH_RATE_LIMIT

    @api_doc(
        tag=s.TAG_SUPERVISION,
        operation_id="encadreursSearch",
        summary="Rechercher un encadreur",
        description=(
            "Permission `application:create`. Professeurs actifs dont le nom, l'organisation ou le département "
            "contient chaque mot saisi (20 résultats au plus). L'adresse e-mail n'est jamais renvoyée : un encadreur "
            "absent s'invite par e-mail depuis le brouillon de candidature (`supervisorInvite`). 400 si moins de "
            "2 caractères ; 40 requêtes/min."
        ),
        parameters=[QUERY_PARAM],
        responses={200: envelope(s.SupervisorSearchItem, many=True)},
    )
    def get(self, request):
        return Response({"data": services.search_supervisors(request.query_params.get("q"), exclude_user_id=self.auth.user_id)})


class CenterSearchView(ApiView):
    required_permission = "application:create"
    authenticated_rate_limit = SEARCH_RATE_LIMIT

    @api_doc(
        tag=s.TAG_SUPERVISION,
        operation_id="centresRechercheSearch",
        summary="Rechercher un centre de recherche",
        description=(
            "Permission `application:create`. Centres vérifiés (ACTIVE) dont le nom, le sigle, l'université ou la "
            "ville contient chaque mot saisi (20 résultats au plus). Un centre absent s'invite par e-mail depuis le "
            "brouillon (`researchCenterInvite`). 400 si moins de 2 caractères ; 40 requêtes/min."
        ),
        parameters=[QUERY_PARAM],
        responses={200: envelope(s.ResearchCenterSearchItem, many=True)},
    )
    def get(self, request):
        return Response({"data": services.search_centers(request.query_params.get("q"))})


TOKEN_PARAM = OpenApiParameter("token", str, OpenApiParameter.PATH, description="Jeton reçu par e-mail (64 caractères).")


class InvitationView(ApiView):
    public = True
    anonymous_rate_limit = (20, 60)

    @api_doc(
        tag=s.TAG_SUPERVISION,
        operation_id="invitationsRetrieve",
        summary="Consulter une invitation à rejoindre la plateforme",
        description=(
            "Public ; 20 requêtes/min/IP. Invitation encore valide (ni acceptée, ni révoquée, ni expirée), pour "
            "pré-remplir la page d'inscription : le rôle du compte est imposé, l'adresse est masquée. 404 sinon. "
            "L'inscription elle-même passe par POST /auth/register avec `invitationToken`."
        ),
        parameters=[TOKEN_PARAM],
        responses={200: envelope(s.PublicInvitation)},
        errors_=(404,),
    )
    def get(self, request, token):
        return Response({"data": services.public_invitation(token)})


class InvitationAcceptView(ApiView):
    # Tout compte deja inscrit : le jeton et l'adresse e-mail de l'invitation sont verifies par services.accept_invitation_as.
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_SUPERVISION,
        operation_id="invitationsAccept",
        summary="Accepter une invitation avec son compte",
        description=(
            "Compte déjà inscrit dont l'adresse est celle de l'invitation (403 sinon) : le rôle d'encadreur, de "
            "centre de recherche ou d'institution lui est attribué s'il manque (avec le profil de l'institution), et "
            "les demandes en attente lui sont adressées. "
            "Reconnectez-vous ensuite pour que le nouveau rôle figure dans la session."
        ),
        parameters=[TOKEN_PARAM],
        request=None,
        responses={200: envelope(s.InvitationAccepted)},
        errors_=(403, 404),
    )
    def post(self, request, token):
        return Response({"data": services.accept_invitation_as(self.auth.user_id, token)})


# --- Espace du centre de recherche ---------------------------------------------------------------------


class MyCentersView(ApiView):
    required_permission = "supervision:respond"

    @api_doc(
        tag=s.TAG_CENTERS,
        operation_id="centresRechercheMine",
        summary="Mes centres de recherche",
        description="Permission `supervision:respond`. Centres dont l'appelant est membre (liste vide pour un professeur).",
        responses={200: envelope(s.ResearchCenterDetail, many=True)},
    )
    def get(self, request):
        return Response({"data": services.my_centers(self.auth.user_id)})


class CenterUpdateInput(serializers.Serializer):
    name = serializers.CharField(min_length=2, max_length=200, required=False, help_text="Modifiable tant que le centre n'est pas vérifié.")
    acronym = serializers.CharField(max_length=40, required=False, allow_blank=True, allow_null=True)
    university_id = serializers.UUIDField(required=False, allow_null=True, help_text="Modifiable tant que le centre n'est pas vérifié.")
    city = serializers.CharField(max_length=120, required=False, allow_blank=True, allow_null=True)
    province = serializers.CharField(max_length=120, required=False, allow_blank=True, allow_null=True)
    contact_email = LowerEmailField(required=False, allow_blank=True, allow_null=True)
    description = serializers.CharField(max_length=3000, required=False, allow_blank=True, allow_null=True)


CENTER_ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du centre.")


class MyCenterView(ApiView):
    required_permission = "supervision:respond"

    @api_doc(
        tag=s.TAG_CENTERS,
        operation_id="centresRechercheUpdate",
        summary="Modifier la fiche de son centre",
        description=(
            "Permission `supervision:respond`, membre du centre uniquement (404 sinon). Le nom et l'université ne "
            "sont modifiables que tant que le centre n'a pas été vérifié par l'administration (409 ensuite)."
        ),
        parameters=[CENTER_ID],
        request=CenterUpdateInput,
        responses={200: envelope(s.ResearchCenterDetail)},
        errors_=(404, 409),
    )
    def patch(self, request, id):
        data = validate(CenterUpdateInput, request.data)
        return Response({"data": services.update_my_center(self.auth.user_id, id, data)})


# --- Administration ------------------------------------------------------------------------------------------


class ResponsibleInput(serializers.Serializer):
    email = LowerEmailField()
    full_name = serializers.CharField(min_length=2, max_length=200)


class AdminCenterCreateInput(serializers.Serializer):
    name = serializers.CharField(min_length=2, max_length=200)
    acronym = serializers.CharField(max_length=40, required=False, allow_blank=True)
    university_id = serializers.UUIDField(required=False, allow_null=True)
    city = serializers.CharField(max_length=120, required=False, allow_blank=True)
    province = serializers.CharField(max_length=120, required=False, allow_blank=True)
    contact_email = LowerEmailField(required=False, allow_blank=True)
    description = serializers.CharField(max_length=3000, required=False, allow_blank=True)
    responsible = ResponsibleInput(
        required=False, help_text="Responsable à rattacher (compte existant) ou à inviter par e-mail (lien d'inscription)."
    )


class AdminCenterUpdateInput(CenterUpdateInput):
    status = serializers.ChoiceField(choices=ResearchCenterStatus.values, required=False)
    responsible = ResponsibleInput(required=False)


class AdminCenterListView(ApiView):
    required_permission = "research-center:manage"

    @api_doc(
        tag=s.TAG_CENTERS,
        operation_id="adminCentresRechercheList",
        summary="Lister les centres de recherche",
        description="Permission `research-center:manage`. Centres vérifiés et en attente, membres et invitations en cours.",
        parameters=[OpenApiParameter("status", str, enum=ResearchCenterStatus.values, description="Filtre facultatif.")],
        responses={200: envelope(s.AdminResearchCenter, many=True)},
    )
    def get(self, request):
        return Response({"data": services.admin_list_centers(request.query_params.get("status"))})

    @api_doc(
        tag=s.TAG_CENTERS,
        operation_id="adminCentresRechercheCreate",
        summary="Créer un centre de recherche vérifié",
        description=(
            "Permission `research-center:manage`. Le centre est créé ACTIVE (visible des candidats). Avec "
            "`responsible`, le compte existant est rattaché au centre ; sinon une invitation lui est envoyée."
        ),
        request=AdminCenterCreateInput,
        responses={201: OpenApiResponse(envelope(s.ResearchCenterDetail), description="Centre créé.")},
        errors_=(404,),
    )
    def post(self, request):
        data = validate(AdminCenterCreateInput, request.data)
        return Response({"data": services.admin_create_center(data, self.auth.user_id)}, status=201)


class AdminCenterDetailView(ApiView):
    required_permission = "research-center:manage"

    @api_doc(
        tag=s.TAG_CENTERS,
        operation_id="adminCentresRechercheUpdate",
        summary="Modifier ou vérifier un centre de recherche",
        description=(
            "Permission `research-center:manage`. `status: ACTIVE` vérifie le centre (il devient visible dans la "
            "recherche des candidats) ; `PENDING` le retire de la recherche. `responsible` ajoute un responsable."
        ),
        parameters=[CENTER_ID],
        request=AdminCenterUpdateInput,
        responses={200: envelope(s.ResearchCenterDetail)},
        errors_=(404,),
    )
    def patch(self, request, id):
        data = validate(AdminCenterUpdateInput, request.data)
        return Response({"data": services.admin_update_center(id, data, self.auth.user_id)})


# --- Comptes « Institutions » (dossier v3.1, Partie C) : ouverts uniquement par invitation ----------------


class InstitutionInviteInput(serializers.Serializer):
    organization_name = serializers.CharField(min_length=2, max_length=200, help_text="Nom de l'institution.")
    contact_name = serializers.CharField(min_length=2, max_length=200, help_text="Nom de la personne de contact.")
    contact_title = serializers.CharField(max_length=120, required=False, allow_blank=True, help_text="Sa fonction.")
    email = LowerEmailField(help_text="Adresse de la personne de contact : le compte sera créé à cette adresse.")
    institution_type = serializers.ChoiceField(
        choices=["AUTORITE", "ACHETEUR_PUBLIC"],
        required=False,
        help_text="Type d'institution (dossier v7.5) : autorité (défaut) ou acheteur public ; validé ensuite par l'Incubateur.",
    )


INVITATION_ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'invitation.")


class AdminInstitutionInvitationListView(ApiView):
    required_permission = "institution:invite"

    @api_doc(
        tag=s.TAG_INSTITUTIONS,
        operation_id="adminInstitutionsInvitationsList",
        summary="Lister les invitations des institutions",
        description=(
            "Permission `institution:invite` (administration). Invitations du plus récent au plus ancien (500 au plus), "
            "avec leur statut : en attente, acceptée, expirée (30 jours) ou révoquée."
        ),
        parameters=[
            OpenApiParameter("status", str, enum=list(services.INSTITUTION_INVITATION_STATUSES), description="Filtre facultatif.")
        ],
        responses={200: envelope(s.InstitutionInvitation, many=True)},
    )
    def get(self, request):
        return Response({"data": services.admin_list_institution_invitations(request.query_params.get("status"))})

    @api_doc(
        tag=s.TAG_INSTITUTIONS,
        operation_id="adminInstitutionsInvitationsCreate",
        summary="Inviter une institution",
        description=(
            "Permission `institution:invite` (administration) : seul moyen d'ouvrir un compte « Institutions » "
            "(aucune inscription libre). La personne de contact reçoit par e-mail un lien personnel (30 jours, usage "
            "unique) : elle s'inscrit avec le rôle INSTITUTION imposé et l'institution pré-remplie ; si un compte "
            "existe déjà à cette adresse, elle se connecte puis accepte l'invitation avec ce compte (le rôle lui est "
            "alors attribué). 409 si une invitation est déjà en attente pour cette adresse ou si le compte est déjà "
            "une institution."
        ),
        request=InstitutionInviteInput,
        responses={201: OpenApiResponse(envelope(s.InstitutionInvitation), description="Invitation envoyée.")},
        errors_=(409,),
    )
    def post(self, request):
        data = validate(InstitutionInviteInput, request.data)
        return Response({"data": services.admin_invite_institution(data, self.auth.user_id)}, status=201)


class AdminInstitutionInvitationResendView(ApiView):
    required_permission = "institution:invite"

    @api_doc(
        tag=s.TAG_INSTITUTIONS,
        operation_id="adminInstitutionsInvitationsResend",
        summary="Renvoyer l'invitation d'une institution",
        description=(
            "Permission `institution:invite`. Nouveau lien envoyé par e-mail, valable 30 jours (l'ancien cesse de "
            "fonctionner) ; possible aussi pour une invitation expirée. 409 si elle a été acceptée ou révoquée."
        ),
        parameters=[INVITATION_ID],
        request=None,
        responses={200: envelope(s.InstitutionInvitation)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": services.admin_resend_institution_invitation(id, self.auth.user_id)})


class AdminInstitutionInvitationRevokeView(ApiView):
    required_permission = "institution:invite"

    @api_doc(
        tag=s.TAG_INSTITUTIONS,
        operation_id="adminInstitutionsInvitationsRevoke",
        summary="Révoquer l'invitation d'une institution",
        description="Permission `institution:invite`. Le lien cesse de fonctionner. 409 si elle a été acceptée ou déjà révoquée.",
        parameters=[INVITATION_ID],
        request=None,
        responses={200: envelope(s.InstitutionInvitation)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": services.admin_revoke_institution_invitation(id, self.auth.user_id)})


class AdminInstitutionAccountListView(ApiView):
    required_permission = "institution:invite"

    @api_doc(
        tag=s.TAG_INSTITUTIONS,
        operation_id="adminInstitutionsAccountsList",
        summary="Lister les comptes « Institutions »",
        description="Permission `institution:invite`. Comptes portant le rôle INSTITUTION et le nom de leur institution.",
        responses={200: envelope(s.InstitutionAccount, many=True)},
    )
    def get(self, request):
        return Response({"data": services.admin_list_institution_accounts()})


# --- Dossier v7.5 : autorites et acheteurs publics -------------------------------------------------------------

InstitutionTypeState = doc_serializer(
    "InstitutionTypeState",
    {
        "institution_type": serializers.ChoiceField(choices=["AUTORITE", "ACHETEUR_PUBLIC"], allow_null=True),
        "institution_type_validated_at": serializers.DateTimeField(allow_null=True),
        "label": serializers.CharField(),
        "validated": serializers.BooleanField(),
        "buyer_tools": serializers.BooleanField(help_text="Acheteur public valide : outils d'achat du donneur d'ordre."),
        "tools": serializers.ListField(child=serializers.CharField()),
        "notice": serializers.CharField(),
    },
)


class InstitutionTypeInput(serializers.Serializer):
    institution_type = serializers.ChoiceField(choices=["AUTORITE", "ACHETEUR_PUBLIC"])


class MyInstitutionTypeView(ApiView):
    required_permission = "institution:read-aggregates"

    @api_doc(
        tag=s.TAG_INSTITUTIONS,
        operation_id="institutionTypeMine",
        summary="Type de mon institution",
        description="`institution:read-aggregates`. Autorite ou acheteur public, validation par l'Incubateur, outils accessibles.",
        responses={200: envelope(InstitutionTypeState)},
    )
    def get(self, request):
        from research.institution_types import my_classification

        return Response({"data": my_classification(self.auth.user_id)})


class AdminInstitutionTypeView(ApiView):
    required_permission = "institution:invite"

    @api_doc(
        tag=s.TAG_INSTITUTIONS,
        operation_id="adminInstitutionTypeValidate",
        summary="Valider le type d'une institution",
        description=(
            "Permission `institution:invite`. L'Incubateur valide (ou corrige) le type choisi a l'invitation. Un acheteur public "
            "valide recoit le role PUBLIC_BUYER (outils d'achat du donneur d'ordre) ; une autorite le perd."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Compte INSTITUTION.")],
        request=InstitutionTypeInput,
        responses={200: envelope(InstitutionTypeState)},
        errors_=(404,),
    )
    def post(self, request, id):
        from research.institution_types import validate_type

        data = validate(InstitutionTypeInput, request.data)
        return Response({"data": validate_type(self.auth.user_id, id, data["institution_type"])})
