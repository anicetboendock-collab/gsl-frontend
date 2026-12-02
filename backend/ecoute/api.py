"""
Routes /api/v1/ecoute/* : rubrique « Ecoute et soutien » (etudiants-chercheurs, encadreurs, laboratoires) et
tableau de bord interne de l'equipe d'ecoute (LISTENING_TEAM, double authentification obligatoire).

Aucune route n'est ouverte a l'administration : `ecoute:*` n'appartient pas au role ADMIN (403), et les
identifiants des demandes ne sont exposes qu'au demandeur et a l'equipe.
"""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework import serializers
from rest_framework.response import Response

from contact.catalog import PROVINCES
from core.internal_access import InternalApiView
from core.openapi import api_doc, envelope
from core.validators import validate
from ecoute import schemas as s
from ecoute import services
from ecoute.models import (
    CallbackOutcome,
    ContactChannel,
    NoteKind,
    PreferredTime,
    RequestPurpose,
    RequestStatus,
    ResourceKind,
    Theme,
    WorkshopKind,
    WorkshopStatus,
)

ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
REQUEST, TEAM, STATS = "ecoute:request", "ecoute:team", "ecoute:stats"


# --- Entrees ---------------------------------------------------------------------------------------------------


class EcouteRequestInput(serializers.Serializer):
    contact = serializers.CharField(min_length=3, max_length=200, help_text="Comment vous joindre (telephone, e-mail...).")
    preferred_time = serializers.ChoiceField(choices=PreferredTime.values, help_text="Moment prefere.")
    channel = serializers.ChoiceField(choices=ContactChannel.values, help_text="Rappel telephonique ou message.")
    message = serializers.CharField(max_length=2000, required=False, allow_blank=True, help_text="Quelques mots (facultatif).")
    purpose = serializers.ChoiceField(
        choices=RequestPurpose.values, required=False, help_text="Encadreur ou laboratoire : soutien pour soi ou conseil pour un etudiant."
    )


class EcouteUpdateInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=RequestStatus.values, required=False)
    assigned_to_id = serializers.UUIDField(required=False, allow_null=True)
    theme = serializers.ChoiceField(choices=["", *Theme.values], required=False)


class EcouteCallbackInput(serializers.Serializer):
    outcome = serializers.ChoiceField(choices=CallbackOutcome.values)
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class EcouteNoteInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=NoteKind.values)
    content = serializers.CharField(min_length=1, max_length=20000)


class EcouteReferralInput(serializers.Serializer):
    resource_id = serializers.UUIDField()
    note = serializers.CharField(max_length=3000, required=False, allow_blank=True)


class EcouteResourceInput(serializers.Serializer):
    province = serializers.ChoiceField(choices=PROVINCES)
    city = serializers.CharField(max_length=120, required=False, allow_blank=True)
    name = serializers.CharField(max_length=200)
    kind = serializers.ChoiceField(choices=ResourceKind.values)
    phone = serializers.CharField(max_length=60, required=False, allow_blank=True)
    email = serializers.CharField(max_length=255, required=False, allow_blank=True)
    address = serializers.CharField(max_length=255, required=False, allow_blank=True)
    notes = serializers.CharField(max_length=3000, required=False, allow_blank=True)
    active = serializers.BooleanField(required=False)


class EcouteResourcePatchInput(EcouteResourceInput):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.required = False


class EcouteWorkshopInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=WorkshopKind.values)
    title = serializers.CharField(max_length=200)
    description = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    starts_at = serializers.DateTimeField()
    duration_minutes = serializers.IntegerField(min_value=15, max_value=600, required=False)
    location = serializers.CharField(max_length=200)
    capacity = serializers.IntegerField(min_value=1, max_value=500, required=False)
    status = serializers.ChoiceField(choices=WorkshopStatus.values, required=False)


class EcouteWorkshopPatchInput(EcouteWorkshopInput):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.required = False


class EcouteAttendanceItem(serializers.Serializer):
    registration_id = serializers.UUIDField()
    attended = serializers.BooleanField()


class EcouteAttendanceInput(serializers.Serializer):
    items = EcouteAttendanceItem(many=True)


# --- Cote demandeur ---------------------------------------------------------------------------------------------


class MySpaceView(InternalApiView):
    required_permission = REQUEST

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteSpace",
        summary="Rubrique « Écoute et soutien »",
        description=(
            "`ecoute:request` (etudiant, chercheur, encadreur, laboratoire). Ligne d'ecoute permanente, adresse dediee, "
            "rappel en cas de danger, statut de ses propres demandes (jamais de contenu), ateliers et groupes de parole "
            "a venir avec son inscription, ressources telechargeables (« À paraître » tant que non recues)."
        ),
        responses={200: envelope(s.Space)},
    )
    def get(self, request):
        return Response({"data": services.my_space(self.auth)})


class RequestCreateView(InternalApiView):
    required_permission = REQUEST

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteRequestCreate",
        summary="Demander un soutien",
        description=(
            "`ecoute:request`. Formulaire tres court : comment vous joindre, moment prefere, rappel telephonique ou message, "
            "quelques mots facultatifs. La demande est transmise uniquement a l'equipe d'ecoute : contenu chiffre au repos, "
            "aucune trace dans le journal general, aucun lien avec l'evaluation, les livrables ou la bourse."
        ),
        request=EcouteRequestInput,
        responses={201: envelope(s.MyRequest)},
    )
    def post(self, request):
        data = validate(EcouteRequestInput, request.data)
        return Response({"data": services.create_request(self.auth, data)}, status=201)


class WorkshopRegisterView(InternalApiView):
    required_permission = REQUEST

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteWorkshopRegister",
        summary="S'inscrire à un atelier ou groupe de parole",
        description="`ecoute:request`. Inscription visible de la seule equipe d'ecoute. 409 si l'atelier est complet.",
        parameters=[ID],
        request=None,
        responses={200: envelope(s.Registered)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": services.register_workshop(self.auth, id)})

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteWorkshopUnregister",
        summary="Annuler son inscription",
        description="`ecoute:request`.",
        parameters=[ID],
        responses={200: envelope(s.Registered)},
        errors_=(404,),
    )
    def delete(self, request, id):
        return Response({"data": services.unregister_workshop(self.auth, id)})


# --- Tableau de bord interne de l'equipe d'ecoute ---------------------------------------------------------------


class TeamRequestListView(InternalApiView):
    required_permission = TEAM

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteTeamRequests",
        summary="Demandes de soutien (équipe d'écoute)",
        description=(
            "`ecoute:team` (LISTENING_TEAM, double authentification). Reception des demandes, filtrables par statut "
            "(`status`) et par attribution (`mine=1`). Acces journalise (qui, quand), sans contenu."
        ),
        parameters=[
            OpenApiParameter("status", str, enum=RequestStatus.values, description="Statut."),
            OpenApiParameter("mine", bool, description="Seulement les demandes qui me sont attribuees."),
        ],
        responses={200: envelope(s.RequestSummary, many=True)},
    )
    def get(self, request):
        params = request.query_params
        return Response({"data": services.team_list(self.auth, status=params.get("status"), mine=params.get("mine") in ("1", "true"))})


class TeamRequestDetailView(InternalApiView):
    required_permission = TEAM

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteTeamRequestRetrieve",
        summary="Dossier de suivi",
        description="`ecoute:team`. Identite, contact, message, rappels, notes d'entretien, plan d'accompagnement, orientations.",
        parameters=[ID],
        responses={200: envelope(s.RequestDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.team_detail(self.auth, id)})

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteTeamRequestUpdate",
        summary="Statut, attribution, thème",
        description="`ecoute:team`. Statut (nouvelle, en cours, orientee, close), membre attribue, theme (statistiques).",
        parameters=[ID],
        request=EcouteUpdateInput,
        responses={200: envelope(s.RequestDetail)},
        errors_=(404,),
    )
    def patch(self, request, id):
        data = validate(EcouteUpdateInput, request.data)
        return Response({"data": services.team_update(self.auth, id, data)})


class TeamCallbackView(InternalApiView):
    required_permission = TEAM

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteTeamCallback",
        summary="Enregistrer un rappel",
        description="`ecoute:team`. Tentative de rappel ; une nouvelle demande passe « en cours ».",
        parameters=[ID],
        request=EcouteCallbackInput,
        responses={201: envelope(s.RequestDetail)},
        errors_=(404,),
    )
    def post(self, request, id):
        data = validate(EcouteCallbackInput, request.data)
        return Response({"data": services.add_callback(self.auth, id, data)}, status=201)


class TeamNoteView(InternalApiView):
    required_permission = TEAM

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteTeamNote",
        summary="Note d'entretien ou plan d'accompagnement",
        description="`ecoute:team`. Contenu chiffre au repos (AES-256-GCM).",
        parameters=[ID],
        request=EcouteNoteInput,
        responses={201: envelope(s.RequestDetail)},
        errors_=(404,),
    )
    def post(self, request, id):
        data = validate(EcouteNoteInput, request.data)
        return Response({"data": services.add_note(self.auth, id, data)}, status=201)


class TeamReferralView(InternalApiView):
    required_permission = TEAM

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteTeamReferral",
        summary="Orienter vers une structure",
        description="`ecoute:team`. Tracabilite de l'orientation vers une structure de l'annuaire.",
        parameters=[ID],
        request=EcouteReferralInput,
        responses={201: envelope(s.RequestDetail)},
        errors_=(404,),
    )
    def post(self, request, id):
        data = validate(EcouteReferralInput, request.data)
        return Response({"data": services.add_referral(self.auth, id, data)}, status=201)


class TeamMembersView(InternalApiView):
    required_permission = TEAM

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteTeamMembers",
        summary="Membres de l'équipe d'écoute",
        description="`ecoute:team`. Pour l'attribution des demandes.",
        responses={200: envelope(s.Ref, many=True, name="EcouteMemberListResponse")},
    )
    def get(self, request):
        return Response({"data": services.team_members()})


class DirectoryView(InternalApiView):
    required_permission = TEAM

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteDirectoryList",
        summary="Annuaire d'orientation",
        description="`ecoute:team`. Structures de sante, services d'urgences et services sociaux par province.",
        parameters=[OpenApiParameter("province", str, description="Province (valeur exacte).")],
        responses={200: envelope(s.OrientationResource, many=True)},
    )
    def get(self, request):
        return Response({"data": services.list_resources(request.query_params.get("province"))})

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteDirectoryCreate",
        summary="Ajouter une structure",
        description="`ecoute:team`.",
        request=EcouteResourceInput,
        responses={201: envelope(s.OrientationResource)},
    )
    def post(self, request):
        data = validate(EcouteResourceInput, request.data)
        return Response({"data": services.save_resource(self.auth, data)}, status=201)


class DirectoryDetailView(InternalApiView):
    required_permission = TEAM

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteDirectoryUpdate",
        summary="Modifier une structure",
        description="`ecoute:team`.",
        parameters=[ID],
        request=EcouteResourcePatchInput,
        responses={200: envelope(s.OrientationResource)},
        errors_=(404,),
    )
    def patch(self, request, id):
        data = validate(EcouteResourcePatchInput, request.data)
        return Response({"data": services.save_resource(self.auth, data, id)})


class TeamWorkshopListView(InternalApiView):
    required_permission = TEAM

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteTeamWorkshops",
        summary="Ateliers et groupes de parole (programmation)",
        description="`ecoute:team`. Nombre d'inscrits et de presents par atelier.",
        responses={200: envelope(s.WorkshopPublic, many=True, name="EcouteTeamWorkshopListResponse")},
    )
    def get(self, request):
        return Response({"data": services.list_workshops()})

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteTeamWorkshopCreate",
        summary="Programmer un atelier",
        description="`ecoute:team`.",
        request=EcouteWorkshopInput,
        responses={201: envelope(s.WorkshopDetail)},
    )
    def post(self, request):
        data = validate(EcouteWorkshopInput, request.data)
        return Response({"data": services.save_workshop(self.auth, data)}, status=201)


class TeamWorkshopDetailView(InternalApiView):
    required_permission = TEAM

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteTeamWorkshopRetrieve",
        summary="Inscrits d'un atelier",
        description="`ecoute:team`. Liste des inscrits et presences.",
        parameters=[ID],
        responses={200: envelope(s.WorkshopDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.workshop_detail(self.auth, id)})

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteTeamWorkshopUpdate",
        summary="Modifier un atelier",
        description="`ecoute:team`. Report, annulation, atelier tenu.",
        parameters=[ID],
        request=EcouteWorkshopPatchInput,
        responses={200: envelope(s.WorkshopDetail)},
        errors_=(404,),
    )
    def patch(self, request, id):
        data = validate(EcouteWorkshopPatchInput, request.data)
        return Response({"data": services.save_workshop(self.auth, data, id)})


class TeamAttendanceView(InternalApiView):
    required_permission = TEAM

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteTeamAttendance",
        summary="Présences",
        description="`ecoute:team`.",
        parameters=[ID],
        request=EcouteAttendanceInput,
        responses={200: envelope(s.WorkshopDetail)},
        errors_=(404,),
    )
    def post(self, request, id):
        data = validate(EcouteAttendanceInput, request.data)
        return Response({"data": services.record_attendance(self.auth, id, data["items"])})


class StatisticsView(InternalApiView):
    required_permission = STATS

    @api_doc(
        tag=s.TAG,
        operation_id="ecouteStatistics",
        summary="Statistiques anonymes",
        description=(
            "`ecoute:stats` (equipe d'ecoute, coordonnateur). Nombre de demandes, delais de prise en charge, themes "
            "principaux : aucune donnee nominative. Pour le coordonnateur, toute case de moins de 5 est masquee (null)."
        ),
        parameters=[OpenApiParameter("year", int, description="Annee (defaut : toutes).")],
        responses={200: envelope(s.Statistics)},
    )
    def get(self, request):
        year = request.query_params.get("year")
        return Response({"data": services.statistics(self.auth, int(year) if year and year.isdigit() else None)})
