"""Routes /api/v1/tableau-de-bord/* : messages de bienvenue et espace « Mes documents » de chaque tableau de bord."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.audit import write_audit_log
from core.errors import ForbiddenError, NotFoundError
from core.openapi import api_doc, envelope
from core.storage import retrieve_decrypted_document
from core.validators import validate
from core.views import ApiView
from dashboards import documents, institution, tools, welcome
from dashboards import schemas as s
from dashboards.models import PieceStatus
from dashboards.spaces import SPACES, assert_space
from documents.programme_api import _file

# Plafond des routes /tableau-de-bord/<space>/ : les roles d'un espace ; `assert_space` verifie ensuite que `space` est
# bien celui de l'appelant (403 sinon).
_SPACE_ROLES = tuple(sorted({f"role:{role}" for space in SPACES.values() for role in space.roles}))
# Travaux des etudiants suivis : espaces de profil « encadreur » ou « laboratoire » seulement.
_SUPERVISION_ROLES = tuple(
    sorted({f"role:{role}" for space in SPACES.values() if space.profile in ("encadreur", "laboratoire") for role in space.roles})
)
SPACE = OpenApiParameter("space", str, OpenApiParameter.PATH, enum=s.SPACE_VALUES, description="Espace du tableau de bord.")


class PieceDepositInput(serializers.Serializer):
    document_id = serializers.UUIDField(help_text="Fichier televerse par POST /documents.")


class PieceDecisionInput(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["VALIDATE", "REQUEST_CORRECTION"])
    reason = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")


class WelcomeView(ApiView):
    required_permission = _SPACE_ROLES

    @api_doc(
        tag=s.TAG,
        operation_id="dashboardWelcome",
        summary="Message de bienvenue d'un tableau de bord",
        description=(
            "Message de premiere connexion (texte du dossier des contenus, accolades remplies) et message court des connexions "
            "suivantes (etape actuelle, action attendue et lien), calcule a partir de l'etat reel de l'utilisateur. `firstLogin` est "
            "vrai tant que le message n'a pas ete affiche (POST .../accueil/vu). 403 si l'espace n'est pas celui de l'appelant."
        ),
        parameters=[SPACE],
        responses={200: envelope(s.Welcome)},
        errors_=(403, 404),
    )
    def get(self, request, space):
        return Response({"data": welcome.welcome(self.auth, assert_space(self.auth, space))})


class WelcomeSeenView(ApiView):
    required_permission = _SPACE_ROLES

    @api_doc(
        tag=s.TAG,
        operation_id="dashboardWelcomeSeen",
        summary="Marquer le message de bienvenue comme affiche",
        description="Idempotent : le message de premiere connexion ne sera plus affiche d'office dans cet espace.",
        parameters=[SPACE],
        request=None,
        responses={200: envelope(s.Welcome)},
        errors_=(403, 404),
    )
    def post(self, request, space):
        target = assert_space(self.auth, space)
        welcome.mark_seen(self.auth, target)
        return Response({"data": welcome.welcome(self.auth, target)})


class MyDocumentsView(ApiView):
    required_permission = _SPACE_ROLES

    @api_doc(
        tag=s.TAG,
        operation_id="dashboardDocuments",
        summary="Espace « Mes documents »",
        description=(
            "Trois rubriques : « A consulter » (bibliotheque du Programme, documents publics, outils integres, modeles Word ; "
            "« A paraitre » tant qu'un fichier manque, « Sur demande » pour les documents remis par l'Incubateur), « A deposer » "
            "(pieces du profil et leur statut) et « Mes documents officiels ». Encadreur et centre de recherche : travaux deposes "
            "par les etudiants suivis. MPME et donneurs d'ordre : encadre « A quoi sert ce document ? » et message permanent."
        ),
        parameters=[SPACE],
        responses={200: envelope(s.MyDocuments)},
        errors_=(403, 404),
    )
    def get(self, request, space):
        return Response({"data": documents.my_documents(self.auth, assert_space(self.auth, space))})


class YourToolsView(ApiView):
    required_permission = _SPACE_ROLES

    @api_doc(
        tag=s.TAG,
        operation_id="dashboardTools",
        summary="Rubrique « Vos outils »",
        description=(
            "Dossier v7.5 : message d'accueil de la rubrique, glossaire des sigles et une carte par outil du profil, avec ses sept "
            "rubriques (sigle et signification, a quoi ca sert, ce que ca mesure, qui renseigne et qui verifie, qui voit quoi, "
            "quand, pourquoi c'est utile). Lien direct et fichiers de reference quand l'outil existe sur la plateforme "
            "(`integrated`), statut personnel quand il existe, badge « Nouveau » pendant 30 jours apres une modification. "
            "403 si l'espace n'est pas celui de l'appelant."
        ),
        parameters=[SPACE],
        responses={200: envelope(s.YourTools)},
        errors_=(403, 404),
    )
    def get(self, request, space):
        return Response({"data": tools.your_tools(self.auth, assert_space(self.auth, space))})


class PieceDepositView(ApiView):
    required_permission = _SPACE_ROLES

    @api_doc(
        tag=s.TAG,
        operation_id="dashboardPieceDeposit",
        summary="Deposer une piece",
        description=(
            "Rattache un fichier televerse (POST /documents) a une piece attendue. Formats : PDF pour les pieces administratives, PDF "
            "ou Word pour les travaux ; taille maximale propre a la piece. Statut « en verification » jusqu'a l'examen. 409 si la piece "
            "est deja fournie ailleurs ou si l'accord de confidentialite doit d'abord etre depose."
        ),
        parameters=[SPACE, OpenApiParameter("code", str, OpenApiParameter.PATH, description="Code de la piece.")],
        request=PieceDepositInput,
        responses={201: envelope(s.MyDocuments)},
        errors_=(403, 404, 409),
    )
    def post(self, request, space, code):
        target = assert_space(self.auth, space)
        data = validate(PieceDepositInput, request.data)
        documents.deposit(self.auth, target, code, data["document_id"])
        return Response({"data": documents.my_documents(self.auth, target)}, status=201)


class StudentWorkFileView(ApiView):
    required_permission = _SUPERVISION_ROLES  # etudiants suivis seulement : documents.student_work

    @api_doc(
        tag=s.TAG,
        operation_id="dashboardStudentWorkFile",
        summary="Telecharger un travail d'un etudiant suivi",
        description="Encadreur (accord accepte) ou membre du centre d'accueil : plan de recherche, rapports, memoire, livrable.",
        parameters=[SPACE, OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Depot.")],
        responses={(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier.")},
        errors_=(403, 404, 409),
    )
    def get(self, request, space, id):
        target = assert_space(self.auth, space)
        if target.profile not in ("encadreur", "laboratoire"):
            raise NotFoundError("Document introuvable.")
        submission = documents.student_work(self.auth, target, id)
        data = retrieve_decrypted_document(submission.document.storage_key)
        write_audit_log(
            user_id=self.auth.user_id, action="piece.read_by_supervision", resource_type="PieceSubmission", resource_id=submission.id
        )
        return _file(data, submission.document.mime_type, submission.document.original_name)


class AdminPieceListView(ApiView):
    required_permission = "document:review-pieces"

    @api_doc(
        tag=s.TAG,
        operation_id="adminPiecesList",
        summary="File des pieces deposees",
        description="`document:review-pieces`. Filtre `status` (IN_REVIEW par defaut : a examiner, les plus anciennes d'abord) et `search`.",
        parameters=[
            OpenApiParameter("status", str, enum=["IN_REVIEW", "VALIDATED", "CORRECTION"], description="Statut."),
            OpenApiParameter("search", str, description="Nom ou e-mail du deposant."),
        ],
        responses={200: envelope(s.Submission, many=True)},
    )
    def get(self, request):
        status = request.query_params.get("status") or PieceStatus.IN_REVIEW
        rows = documents.review_queue(status if status != "ALL" else None, request.query_params.get("search"))[:300]
        return Response({"data": [documents.submission_json(r) for r in rows]})


class AdminPieceDecisionView(ApiView):
    required_permission = "document:review-pieces"

    @api_doc(
        tag=s.TAG,
        operation_id="adminPieceDecision",
        summary="Valider une piece ou demander sa correction",
        description="`document:review-pieces`. REQUEST_CORRECTION exige un motif (5 caracteres au moins) ; le deposant est prevenu.",
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Depot.")],
        request=PieceDecisionInput,
        responses={200: envelope(s.Submission)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(PieceDecisionInput, request.data)
        submission = documents.review(self.auth, id, data["decision"], data["reason"])
        return Response({"data": documents.submission_json(submission)})


class InstitutionIndicatorsView(ApiView):
    required_permission = ("institution:read-aggregates", "reporting:read-all")

    @api_doc(
        tag=s.TAG,
        operation_id="institutionDashboard",
        summary="Tableau de bord Institutions : suivi des verrous et indicateurs nationaux",
        description=(
            "`institution:read-aggregates` (INSTITUTION) ou `reporting:read-all`. Suivi des verrous de l'appelant en nombres "
            "(propositions recues, projets de recherche en cours, solutions validees) et indicateurs nationaux du Programme "
            "par guichet, province et universite : uniquement des donnees agregees (aucun nom, identifiant ni score "
            "individuel), guichet sensible exclu, cases de moins de 3 elements masquees."
        ),
        responses={200: envelope(s.InstitutionDashboard)},
        errors_=(403,),
    )
    def get(self, request):
        if not self.auth.has("institution:read-aggregates") and not self.auth.has("reporting:read-all"):
            raise ForbiddenError()
        return Response({"data": institution.institution_dashboard(self.auth)})
