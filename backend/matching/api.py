"""
Routes /api/v1/matching/* : suggestions explicables (professeurs referents, problematiques, guichets ; etudiants et
problematiques pour un professeur). Le matching suggere ; il n'attribue rien.
"""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter
from rest_framework.response import Response

from core.openapi import api_doc, envelope
from core.permissions import AUTHENTICATED
from core.views import ApiView
from matching import schemas as s
from matching import services

ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant du candidat.")


class DomainListView(ApiView):
    required_permission = AUTHENTICATED  # referentiel partage, sans donnee personnelle

    @api_doc(
        tag=s.TAG,
        operation_id="matchingDomains",
        summary="Référentiel des domaines de compétence",
        description=(
            "Toute session. Liste unique partagée par les fiches d'enregistrement (étudiant, encadreur, laboratoire), les "
            "problématiques et les guichets : codes, libellés, domaines proches et guichets qui couvrent chaque domaine."
        ),
        responses={200: envelope(s.Domain, many=True)},
    )
    def get(self, request):
        return Response({"data": services.domains_catalogue()})


class CandidateRecommendationsView(ApiView):
    required_permission = "matching:candidate"

    @api_doc(
        tag=s.TAG,
        operation_id="matchingCandidate",
        summary="Suggestions pour l'étudiant ou le chercheur",
        description=(
            "`matching:candidate` (STUDENT, RESEARCHER). Professeurs référents, problématiques (« Recommandé pour vous ») "
            "et guichets classés sur 100, chacun avec ses raisons et leurs points : domaine, université, filière, niveau, "
            "disponibilité du professeur, professeur référent, guichet. Aucune affectation automatique."
        ),
        responses={200: envelope(s.CandidateRecommendations)},
    )
    def get(self, request):
        return Response({"data": services.candidate_recommendations(self.auth)})


class ProfessorSuggestionsView(ApiView):
    required_permission = "matching:professor"

    @api_doc(
        tag=s.TAG,
        operation_id="matchingProfessor",
        summary="Suggestions pour le professeur",
        description=(
            "`matching:professor` (PROFESSOR). Étudiants et chercheurs qui cherchent encore un encadreur et problématiques "
            "publiées, dans ses domaines, avec les raisons de chaque suggestion. Coordonnées des candidats jamais exposées."
        ),
        responses={200: envelope(s.ProfessorSuggestions)},
        errors_=(404,),
    )
    def get(self, request):
        return Response({"data": services.professor_suggestions(self.auth)})


class InterestView(ApiView):
    required_permission = "matching:professor"

    @api_doc(
        tag=s.TAG,
        operation_id="matchingInterest",
        summary="Signaler sa disponibilité à un candidat suggéré",
        description=(
            "`matching:professor`. Le candidat (qui doit figurer parmi les suggestions, 404 sinon) reçoit une notification "
            "et reste libre de choisir cet encadreur dans sa candidature. Une seule fois par candidat (409) ; 20 par jour."
        ),
        parameters=[ID],
        request=None,
        responses={201: envelope(s.Interest)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        return Response({"data": services.signal_interest(self.auth, id)}, status=201)
