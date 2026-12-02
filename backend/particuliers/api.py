"""Routes /api/v1/particulier/* (profil Particuliers) et /api/v1/admin/particuliers/* (Incubateur)."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework import serializers
from rest_framework.response import Response

from core.openapi import api_doc, doc_serializer, envelope
from core.validators import validate
from core.views import ApiView
from particuliers import services
from particuliers.models import (
    AgeRange,
    AuthorizationStatus,
    IdeaStage,
    IdeaStatus,
    Language,
    NamePublication,
    OfferStatus,
    Orientation,
    Sex,
    Usage,
)

TAG = "Particuliers"
S = serializers
OWN, MANAGE = "particulier:own", "particulier:manage"
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")


def _fiche_fields() -> dict:
    return {
        "full_name": S.CharField(help_text="Nom, post-nom et prénom.", required=False),
        "sex": S.ChoiceField(choices=Sex.values, required=False),
        "age_range": S.ChoiceField(choices=AgeRange.values, required=False),
        "nationality": S.CharField(required=False),
        "residence": S.CharField(help_text="Pays, province ou ville de résidence.", required=False),
        "phone": S.CharField(help_text="Téléphone (avec indicatif).", required=False),
        "preferred_language": S.ChoiceField(choices=Language.values, required=False),
        "usages": S.ListField(child=S.ChoiceField(choices=Usage.values), required=False),
        "faith_community": S.CharField(required=False),
        "worship_place": S.CharField(required=False),
        "idea_sector_province": S.CharField(required=False),
        "idea_description": S.CharField(required=False),
        "idea_stage": S.CharField(required=False),
        "mentor_domains": S.CharField(required=False),
        "mentor_experience": S.CharField(required=False),
        "mentor_availability_languages": S.CharField(required=False),
        "mentor_company_link": S.CharField(required=False),
        "child_name": S.CharField(required=False),
        "child_age_school": S.CharField(required=False),
        "child_relationship": S.CharField(required=False),
        "name_publication": S.CharField(required=False),
        "newsletter": S.BooleanField(required=False),
    }


Fiche = doc_serializer(
    "ParticulierFiche",
    {
        "form_code": S.CharField(),
        "completed": S.BooleanField(),
        "reference": S.CharField(required=False),
        "email": S.CharField(),
        **_fiche_fields(),
        "terms_accepted_at": S.DateTimeField(required=False),
        "created_at": S.DateTimeField(required=False),
        "updated_at": S.DateTimeField(required=False),
    },
)
Dashboard = doc_serializer(
    "ParticulierDashboard",
    {
        "fiche": Fiche(),
        "usages": S.ListField(child=S.ChoiceField(choices=Usage.values)),
        "rubriques": S.ListField(child=S.CharField(), help_text="Rubriques affichees selon les usages choisis."),
        "rules": S.ListField(child=S.CharField()),
        "cash_flow_interest": S.BooleanField(),
        "counts": S.DictField(child=S.IntegerField()),
    },
)
Donation = doc_serializer(
    "ParticulierDonation",
    {
        "id": S.UUIDField(),
        "reference": S.CharField(),
        "amount": S.CharField(),
        "currency": S.CharField(),
        "nature": S.CharField(),
        "allocation": S.CharField(),
        "admissibility": S.CharField(allow_null=True),
        "public_listing": S.BooleanField(),
        "attestation_id": S.UUIDField(allow_null=True),
        "created_at": S.DateTimeField(),
    },
)
Person = doc_serializer("ParticulierPerson", {"id": S.UUIDField(), "full_name": S.CharField(), "email": S.CharField()})
Idea = doc_serializer(
    "ParticulierIdea",
    {
        "id": S.UUIDField(),
        "sector_province": S.CharField(),
        "description": S.CharField(),
        "stage": S.ChoiceField(choices=IdeaStage.values),
        "document_id": S.UUIDField(allow_null=True),
        "status": S.ChoiceField(choices=IdeaStatus.values),
        "orientation": S.ChoiceField(choices=Orientation.values, allow_null=True),
        "orientation_note": S.CharField(),
        "oriented_at": S.DateTimeField(allow_null=True),
        "created_at": S.DateTimeField(),
        "author": Person(required=False),
    },
)
Offer = doc_serializer(
    "ParticulierMentorOffer",
    {
        "id": S.UUIDField(),
        "domains": S.CharField(),
        "experience": S.CharField(),
        "availability_languages": S.CharField(),
        "company_link": S.CharField(),
        "confidentiality_signed_at": S.DateTimeField(),
        "status": S.ChoiceField(choices=OfferStatus.values),
        "created_at": S.DateTimeField(),
        "updated_at": S.DateTimeField(),
        "mentor": Person(required=False),
    },
)
OfferOrNull = doc_serializer("ParticulierMentorOfferState", {"offer": Offer(allow_null=True)})
Authorization = doc_serializer(
    "ParticulierParentalAuthorization",
    {
        "id": S.UUIDField(),
        "child_name": S.CharField(),
        "child_age_school": S.CharField(),
        "child_relationship": S.CharField(),
        "signed_at": S.DateTimeField(),
        "document_id": S.UUIDField(allow_null=True),
        "status": S.ChoiceField(choices=AuthorizationStatus.values),
        "decision_note": S.CharField(),
        "decided_at": S.DateTimeField(allow_null=True),
        "created_at": S.DateTimeField(),
        "parent": Person(required=False),
    },
)
Interest = doc_serializer("ParticulierCashFlowInterest", {"interested": S.BooleanField()})
AdminProfile = doc_serializer(
    "ParticulierAdminProfile",
    {
        "id": S.UUIDField(),
        "reference": S.CharField(),
        "full_name": S.CharField(),
        "email": S.CharField(),
        "residence": S.CharField(),
        "usages": S.ListField(child=S.ChoiceField(choices=Usage.values)),
        "created_at": S.DateTimeField(),
    },
)
AdminSummary = doc_serializer(
    "ParticulierAdminSummary",
    {
        "profiles": S.IntegerField(),
        "ideas_pending": S.IntegerField(),
        "offers_pending": S.IntegerField(),
        "authorizations_pending": S.IntegerField(),
        "cash_flow_interests": S.IntegerField(),
        "profiles_list": AdminProfile(many=True),
    },
)


class ParticulierFicheInput(serializers.Serializer):
    full_name = serializers.CharField(min_length=2, max_length=200)
    sex = serializers.ChoiceField(choices=Sex.values)
    age_range = serializers.ChoiceField(choices=AgeRange.values, help_text="18 ans revolus.")
    nationality = serializers.CharField(max_length=120)
    residence = serializers.CharField(max_length=200)
    phone = serializers.RegexField(r"^\+?[0-9\s-]{8,20}$")
    preferred_language = serializers.ChoiceField(choices=Language.values)
    usages = serializers.ListField(child=serializers.ChoiceField(choices=Usage.values), min_length=1, max_length=5)
    faith_community = serializers.CharField(max_length=200, required=False, allow_blank=True)
    worship_place = serializers.CharField(max_length=200, required=False, allow_blank=True)
    idea_sector_province = serializers.CharField(max_length=200, required=False, allow_blank=True)
    idea_description = serializers.CharField(max_length=3000, required=False, allow_blank=True)
    idea_stage = serializers.ChoiceField(choices=["", *IdeaStage.values], required=False)
    mentor_domains = serializers.CharField(max_length=300, required=False, allow_blank=True)
    mentor_experience = serializers.CharField(max_length=300, required=False, allow_blank=True)
    mentor_availability_languages = serializers.CharField(max_length=300, required=False, allow_blank=True)
    mentor_company_link = serializers.CharField(max_length=300, required=False, allow_blank=True)
    child_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    child_age_school = serializers.CharField(max_length=200, required=False, allow_blank=True)
    child_relationship = serializers.CharField(max_length=120, required=False, allow_blank=True)
    accept_terms = serializers.BooleanField(help_text="Obligatoire et vrai : conditions d'utilisation et Politique de confidentialite.")
    name_publication = serializers.ChoiceField(choices=["", *NamePublication.values], required=False)
    newsletter = serializers.BooleanField(required=False)

    def validate_accept_terms(self, value):
        if value is not True:
            raise serializers.ValidationError("Acceptation requise.")
        return value


class ParticulierIdeaInput(serializers.Serializer):
    sector_province = serializers.CharField(max_length=200)
    description = serializers.CharField(min_length=10, max_length=5000)
    stage = serializers.ChoiceField(choices=IdeaStage.values)
    document_id = serializers.UUIDField(required=False, allow_null=True, help_text="Presentation de l'idee (1 a 2 pages), POST /documents.")


class ParticulierOfferInput(serializers.Serializer):
    domains = serializers.CharField(max_length=300)
    experience = serializers.CharField(max_length=300)
    availability_languages = serializers.CharField(max_length=300)
    company_link = serializers.CharField(max_length=300, required=False, allow_blank=True)
    confidentiality_engagement = serializers.BooleanField()
    no_fee_engagement = serializers.BooleanField()


class ParticulierAuthorizationInput(serializers.Serializer):
    child_name = serializers.CharField(max_length=200)
    child_age_school = serializers.CharField(max_length=200)
    child_relationship = serializers.CharField(max_length=120)
    authorize = serializers.BooleanField()
    document_id = serializers.UUIDField(required=False, allow_null=True, help_text="Autorisation parentale signee (scan), facultatif.")


class ParticulierOrientInput(serializers.Serializer):
    orientation = serializers.ChoiceField(choices=Orientation.values)
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class ParticulierOfferDecisionInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=[OfferStatus.ACCEPTED, OfferStatus.DECLINED])


class ParticulierAuthorizationDecisionInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=[AuthorizationStatus.VALIDATED, AuthorizationStatus.CORRECTION])
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class DashboardView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="particulierDashboard",
        summary="Tableau de bord Particuliers",
        description="`particulier:own`. Rubriques affichees selon les usages choisis dans la fiche FE-GCL-PARTICULIER-2026.",
        responses={200: envelope(Dashboard)},
    )
    def get(self, request):
        return Response({"data": services.dashboard(self.auth.user_id)})


class FicheView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="particulierFiche",
        summary="Ma fiche d'inscription",
        description="`particulier:own`.",
        responses={200: envelope(Fiche)},
    )
    def get(self, request):
        return Response({"data": services.my_fiche(self.auth.user_id)})

    @api_doc(
        tag=TAG,
        operation_id="particulierFicheSave",
        summary="Enregistrer ma fiche FE-GCL-PARTICULIER-2026",
        description=(
            "`particulier:own`. Rubriques 1, 2, 3 et 5 obligatoires, et seulement les parties de la rubrique 4 des usages coches "
            "(les donnees des autres usages ne sont pas conservees). Donnees de l'enfant chiffrees."
        ),
        request=ParticulierFicheInput,
        responses={200: envelope(Fiche)},
    )
    def put(self, request):
        data = validate(ParticulierFicheInput, request.data)
        return Response({"data": services.save_fiche(self.auth.user_id, data)})


class DonationsView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="particulierDonations",
        summary="Mes dons",
        description="`particulier:own`. Fiches Contributeur sante enregistrees avec le courriel du compte (aucun paiement en ligne).",
        responses={200: envelope(Donation, many=True)},
    )
    def get(self, request):
        return Response({"data": services.my_donations(self.auth.user_id)})


class IdeasView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="particulierIdeas",
        summary="Mon idée",
        description="`particulier:own`.",
        responses={200: envelope(Idea, many=True)},
    )
    def get(self, request):
        return Response({"data": services.my_ideas(self.auth.user_id)})

    @api_doc(
        tag=TAG,
        operation_id="particulierIdeaSubmit",
        summary="Présenter mon idée",
        description="`particulier:own`. L'Incubateur oriente l'idee vers le bon parcours (Parcours MPME, guichet sectoriel, Bootcamp).",
        request=ParticulierIdeaInput,
        responses={201: envelope(Idea)},
        errors_=(404,),
    )
    def post(self, request):
        data = validate(ParticulierIdeaInput, request.data)
        return Response({"data": services.submit_idea(self.auth.user_id, data)}, status=201)


class MentoringView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="particulierMentoring",
        summary="Mon mentorat",
        description="`particulier:own`.",
        responses={200: envelope(OfferOrNull)},
    )
    def get(self, request):
        return Response({"data": {"offer": services.my_offer(self.auth.user_id)}})

    @api_doc(
        tag=TAG,
        operation_id="particulierMentoringSave",
        summary="Proposer mes compétences",
        description="`particulier:own`. Engagement de confidentialite signe avant tout acces a un dossier ; aucune remuneration demandee.",
        request=ParticulierOfferInput,
        responses={200: envelope(OfferOrNull)},
    )
    def put(self, request):
        data = validate(ParticulierOfferInput, request.data)
        return Response({"data": {"offer": services.save_offer(self.auth.user_id, data)}})


class ChildView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="particulierChild",
        summary="Mon enfant (Guichet Adolescent)",
        description="`particulier:own`. Autorisations de participation transmises ; l'enfant n'a pas de compte.",
        responses={200: envelope(Authorization, many=True)},
    )
    def get(self, request):
        return Response({"data": services.my_authorizations(self.auth.user_id)})

    @api_doc(
        tag=TAG,
        operation_id="particulierChildAuthorize",
        summary="Autoriser la participation de mon enfant",
        description="`particulier:own`. Autorisation ecrite (signature en ligne horodatee, scan facultatif). Donnees de l'enfant chiffrees.",
        request=ParticulierAuthorizationInput,
        responses={201: envelope(Authorization)},
        errors_=(404,),
    )
    def post(self, request):
        data = validate(ParticulierAuthorizationInput, request.data)
        return Response({"data": services.submit_authorization(self.auth.user_id, data)}, status=201)


class CashFlowInterestView(ApiView):
    required_permission = OWN

    @api_doc(
        tag=TAG,
        operation_id="particulierCashFlowInterest",
        summary="Cash-Flow Direct : « Être informé »",
        description="`particulier:own`. Enregistre seulement l'interet de l'utilisateur : aucune offre de placement.",
        request=None,
        responses={200: envelope(Interest)},
    )
    def post(self, request):
        return Response({"data": services.register_interest(self.auth.user_id)})


# --- Administration (Incubateur) ---------------------------------------------------------------------------------


class AdminSummaryView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG,
        operation_id="adminParticuliersSummary",
        summary="Particuliers : synthèse",
        description="`particulier:manage`.",
        responses={200: envelope(AdminSummary)},
    )
    def get(self, request):
        return Response({"data": {**services.admin_summary(), "profiles_list": services.admin_profiles()}})


class AdminIdeasView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG,
        operation_id="adminParticuliersIdeas",
        summary="Idées de projet à orienter",
        description="`particulier:manage`.",
        parameters=[OpenApiParameter("status", str, enum=IdeaStatus.values)],
        responses={200: envelope(Idea, many=True, name="ParticulierAdminIdeaListResponse")},
    )
    def get(self, request):
        return Response({"data": services.admin_ideas(request.query_params.get("status"))})


class AdminOrientView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG, operation_id="adminParticuliersOrient", summary="Orienter une idée", description="`particulier:manage`.",
        parameters=[ID], request=ParticulierOrientInput, responses={200: envelope(Idea)}, errors_=(404,),
    )  # fmt: skip
    def post(self, request, id):
        data = validate(ParticulierOrientInput, request.data)
        return Response({"data": services.orient_idea(self.auth.user_id, id, data)})


class AdminOffersView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG, operation_id="adminParticuliersMentors", summary="Propositions de mentorat", description="`particulier:manage`.",
        responses={200: envelope(Offer, many=True)},
    )  # fmt: skip
    def get(self, request):
        return Response({"data": services.admin_offers()})


class AdminOfferDecisionView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG, operation_id="adminParticuliersMentorDecide", summary="Retenir une proposition de mentorat",
        description="`particulier:manage`.", parameters=[ID], request=ParticulierOfferDecisionInput,
        responses={200: envelope(Offer)}, errors_=(404,),
    )  # fmt: skip
    def post(self, request, id):
        data = validate(ParticulierOfferDecisionInput, request.data)
        return Response({"data": services.decide_offer(self.auth.user_id, id, data["status"])})


class AdminAuthorizationsView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG, operation_id="adminParticuliersAuthorizations", summary="Autorisations parentales (Guichet Adolescent)",
        description="`particulier:manage`.",
        responses={200: envelope(Authorization, many=True, name="ParticulierAdminAuthorizationListResponse")},
    )  # fmt: skip
    def get(self, request):
        return Response({"data": services.admin_authorizations()})


class AdminAuthorizationDecisionView(ApiView):
    required_permission = MANAGE

    @api_doc(
        tag=TAG, operation_id="adminParticuliersAuthorizationDecide", summary="Valider une autorisation parentale",
        description="`particulier:manage`.", parameters=[ID], request=ParticulierAuthorizationDecisionInput,
        responses={200: envelope(Authorization)}, errors_=(404,),
    )  # fmt: skip
    def post(self, request, id):
        data = validate(ParticulierAuthorizationDecisionInput, request.data)
        return Response({"data": services.decide_authorization(self.auth.user_id, id, data)})
