"""
Routes /api/v1 de « Signaler une sollicitation suspecte » (note GCL-SITE-2026-11-TRA) :

- public : POST /formulaires/sollicitation-suspecte (multipart, piece jointe facultative `file`) ;
- administration (`contact:manage`, Coordination Generale) : liste, mise a jour du statut et des notes, piece jointe.
"""

from django.conf import settings
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from contact import schemas as s
from contact import services
from contact import sollicitations as sol
from contact.api import ID_PARAM, LIST_LIMIT, PROTECTION, STATUS_PARAM, AdminView, PublicSubmitView, _file_response
from contact.inputs import SolicitationReportInput, SolicitationUpdateInput
from core.errors import PayloadTooLargeError
from core.openapi import api_doc, doc_serializer, envelope
from core.validators import validate


class SolicitationReportForm(serializers.Serializer):
    """Documentation du multipart (memes regles que `SolicitationReportInput`)."""

    fullName = serializers.CharField(required=False, help_text="Facultatif (signalement anonyme possible).")
    contact = serializers.CharField(required=False, help_text="Telephone ou adresse electronique pour etre recontacte, facultatif.")
    place = serializers.CharField(help_text="Lieu de la sollicitation.")
    incidentDate = serializers.DateField(help_text="Date de la sollicitation (AAAA-MM-JJ), jamais dans le futur.")
    description = serializers.CharField(help_text="Description de la sollicitation (10 a 5 000 caracteres).")
    impersonator = serializers.CharField(help_text="Nom ou numero utilise par la personne.")
    consent = serializers.BooleanField(required=False, help_text="Exige si un nom ou des coordonnees sont laisses.")
    altcha = serializers.CharField(help_text="Solution ALTCHA (GET /anti-robot/defi).")
    website = serializers.CharField(required=False, help_text="Champ piege : doit rester vide.")
    file = serializers.FileField(required=False, help_text="Capture d'ecran ou photo (JPEG, PNG) ou PDF, 10 Mo au plus.")


SolicitationSchema = doc_serializer(
    "SolicitationReport",
    {
        "id": serializers.UUIDField(),
        "reference": serializers.CharField(),
        "fullName": serializers.CharField(allow_blank=True),
        "contact": serializers.CharField(allow_blank=True),
        "anonymous": serializers.BooleanField(),
        "place": serializers.CharField(),
        "incidentDate": serializers.DateField(),
        "description": serializers.CharField(),
        "impersonator": serializers.CharField(),
        "hasAttachment": serializers.BooleanField(),
        "attachmentName": serializers.CharField(allow_null=True),
        "status": serializers.CharField(),
        "routedTo": serializers.CharField(),
        "adminNotes": serializers.CharField(allow_blank=True),
        "closedAt": serializers.DateTimeField(allow_null=True),
        "anonymizedAt": serializers.DateTimeField(allow_null=True),
        "createdAt": serializers.DateTimeField(),
    },
    "Signalement d'une sollicitation suspecte (administration).",
)


class SolicitationSubmitView(PublicSubmitView):
    @api_doc(
        tag=s.TAG_PUBLIC,
        operation_id="formulairesSollicitationSuspecteCreate",
        summary="Signaler une sollicitation suspecte",
        description=(
            "Note GCL-SITE-2026-11-TRA. Multipart. Nom et coordonnees facultatifs (signalement anonyme possible). Piece "
            "jointe facultative `file` : JPEG, PNG ou PDF, 10 Mo au plus, verifiee, neutralisee, chiffree et analysee par "
            "l'antivirus. Transmis a la Coordination Generale (notification des comptes ADMIN, courriel de la table de "
            "routage FORM/SOLLICITATION). Aucun accuse de reception par courriel. " + PROTECTION.replace("`consent` doit valoir `true`. ", "")
        ),
        request={"multipart/form-data": SolicitationReportForm},
        responses={201: OpenApiResponse(envelope(s.Receipt), description="Signalement enregistre.")},
        errors_=(409, 413),
    )
    def post(self, request):
        try:
            content_length = int(request.META.get("CONTENT_LENGTH") or 0)
        except ValueError:
            content_length = 0
        if content_length > sol.max_attachment_bytes() + 64 * 1024:
            raise PayloadTooLargeError("Pièce jointe trop volumineuse (10 Mo au plus).")
        upload = request.FILES.get("file")
        body = {key: request.data.get(key) for key in request.data if key != "file"}
        data = validate(SolicitationReportInput, body)
        if not services.guard_public_submission(data):
            return Response({"data": {"reference": sol.fake_reference()}}, status=201)
        if upload is not None and upload.size > min(sol.ATTACHMENT_MAX_BYTES, settings.MAX_UPLOAD_SIZE_BYTES):
            raise PayloadTooLargeError("Pièce jointe trop volumineuse (10 Mo au plus).")
        report = sol.submit(data, upload.read() if upload is not None else None, upload.name if upload is not None else "")
        return Response({"data": {"reference": report.reference}}, status=201)


class AdminSolicitationListView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSolicitationReportsList",
        summary="Lister les signalements de sollicitations suspectes",
        description=f"Permission `contact:manage` (Coordination Generale). {LIST_LIMIT} signalements au plus, les plus recents d'abord.",
        parameters=[STATUS_PARAM],
        responses={200: envelope(SolicitationSchema, many=True)},
    )
    def get(self, request):
        qs = sol.list_reports(request.query_params.get("status"))
        return Response({"data": [sol.report_json(r) for r in qs[:LIST_LIMIT]]})


class AdminSolicitationDetailView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSolicitationReportUpdate",
        summary="Changer le statut ou les notes d'un signalement",
        description="Permission `contact:manage`. 409 si le signalement a ete anonymise.",
        parameters=[ID_PARAM],
        request=SolicitationUpdateInput,
        responses={200: envelope(SolicitationSchema)},
        errors_=(404, 409),
    )
    def patch(self, request, id):
        data = validate(SolicitationUpdateInput, request.data)
        return Response({"data": sol.report_json(sol.update(id, data, self.auth.user_id))})


class AdminSolicitationAttachmentView(AdminView):
    @api_doc(
        tag=s.TAG_ADMIN,
        operation_id="adminSolicitationReportAttachment",
        summary="Telecharger la piece jointe d'un signalement",
        description="Permission `contact:manage`. Fichier dechiffre ; 409 tant que l'analyse antivirale n'est pas terminee. Journalise.",
        parameters=[ID_PARAM],
        responses={(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Piece jointe.")},
        errors_=(404, 409),
    )
    def get(self, request, id):
        data, document = sol.attachment(id, self.auth.user_id)
        return _file_response(data, document.mime_type, document.original_name)
