"""Routes /api/v1/documents/* — meme contrat que l'ancienne API, plus `scanStatus` (MoU tableau 15)."""
from urllib.parse import quote

from django.conf import settings
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework.response import Response

from core.errors import PayloadTooLargeError, UnauthorizedError, ValidationError
from core.openapi import api_doc, envelope
from core.permissions import AUTHENTICATED
from core.serialization import to_json_value
from core.views import ApiView
from documents import schemas as s
from documents import services
from documents.services import ALLOWED_CONFIDENTIALITY


def _encode_uri_component(value: str) -> str:
    """Equivalent de `encodeURIComponent`."""
    return quote(value, safe="-_.!~*'()")


class DocumentUploadView(ApiView):
    """Upload multipart (champ `file`). Verification, neutralisation et chiffrement par core.storage."""

    required_permission = "document:upload-own"

    @api_doc(
        tag=s.TAG_DOCUMENTS,
        operation_id="documentsUpload",
        summary="Televerser un document",
        description=(
            "GEN-04 / API-08 / API-09 : multipart, champ `file`. Taille (50 Mo) et type MIME reel verifies sur le "
            "contenu, fichier neutralise puis chiffre au repos ; analyse antivirale asynchrone (`scanStatus` = PENDING "
            "tant qu'elle n'est pas terminee). Permission `document:upload-own`. `confidentiality` : INTERNAL (defaut) ou "
            "CONFIDENTIAL ; PUBLIC uniquement avec `guichet:manage` (ressource telechargeable d'un guichet), sinon "
            "ramene a INTERNAL."
        ),
        request={"multipart/form-data": s.DocumentUploadForm},
        responses={201: OpenApiResponse(envelope(s.DocumentUploadResult), description="Document televerse.")},
        errors_=(400, 413),
    )
    def post(self, request):
        try:
            content_length = int(request.META.get("CONTENT_LENGTH") or 0)
        except ValueError:
            content_length = 0
        if content_length > settings.MAX_UPLOAD_SIZE_BYTES:
            raise PayloadTooLargeError()

        upload = request.FILES.get("file")
        if upload is None:
            raise ValidationError("Aucun fichier fourni.")
        confidentiality_raw = str(request.data.get("confidentiality") or "INTERNAL")
        allowed = ALLOWED_CONFIDENTIALITY
        if self.auth.has("guichet:manage"):
            # Seul un gestionnaire de guichets publie un document PUBLIC (ressource telechargeable d'un guichet).
            allowed = (*ALLOWED_CONFIDENTIALITY, "PUBLIC")
        confidentiality = confidentiality_raw if confidentiality_raw in allowed else "INTERNAL"

        document = services.upload_document(upload.read(), upload.name, self.auth.user_id, confidentiality)
        return Response(
            {
                "data": {
                    "id": str(document.id),
                    "original_name": document.original_name,
                    "mime_type": document.mime_type,
                    "size_bytes": document.size_bytes,
                    "scan_status": document.scan_status,
                }
            },
            status=201,
        )


class DocumentDetailView(ApiView):
    """Metadonnees (jamais le contenu) ; acces : proprietaire, document public ou ADMIN."""

    # Tout compte peut posseder un document ou lire un document public : controle objet par _assert_document_access.
    required_permission = AUTHENTICATED

    @api_doc(
        tag=s.TAG_DOCUMENTS,
        operation_id="documentsRetrieve",
        summary="Metadonnees d'un document",
        description=(
            "API-07 (anti-BOLA) : proprietaire, ADMIN, document PUBLIC, ou lecteur habilite d'une piece du moteur "
            "d'arbitrage. Ne renvoie jamais le contenu."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du document.")],
        responses={200: envelope(s.DocumentMetadata)},
        errors_=(403, 404),
    )
    def get(self, request, id):
        document = services.get_document_metadata(id, self.auth)
        created_at = to_json_value(document.created_at)
        return Response(
            {
                "data": {
                    "id": str(document.id),
                    "original_name": document.original_name,
                    "mime_type": document.mime_type,
                    "size_bytes": document.size_bytes,
                    "confidentiality": document.confidentiality,
                    "created_at": created_at,
                    "scan_status": document.scan_status,
                }
            }
        )


class DocumentDownloadLinkView(ApiView):
    """Jeton de telechargement signe (15 min, API-08)."""

    required_permission = AUTHENTICATED  # controle objet : services._assert_document_access

    @api_doc(
        tag=s.TAG_DOCUMENTS,
        operation_id="documentsDownloadLink",
        summary="Generer un lien de telechargement signe",
        description=(
            "API-08 : jeton signe valable 15 minutes, emis apres controle d'acces (meme regle que GET /documents/{id}). "
            "409 si le document n'est pas telechargeable (analyse antivirale en cours, fichier infecte ou analyse en "
            "echec). Aucun corps."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du document.")],
        request=None,
        responses={200: envelope(s.DownloadLink)},
        errors_=(403, 404, 409),
    )
    def post(self, request, id):
        token = services.generate_download_link(id, self.auth)
        return Response({"data": {"url": f"/api/v1/documents/download?token={token}", "expires_in_seconds": 900}})


class DocumentDownloadView(ApiView):
    """
    Le jeton signe (`?token=`) porte l'autorisation : pas de cookie de session
    exige (lien ouvert dans un nouvel onglet). L'acces est re-verifie en base.
    """

    public = True
    anonymous_rate_limit = (30, 60)

    @api_doc(
        tag=s.TAG_DOCUMENTS,
        operation_id="documentsDownload",
        summary="Telecharger un document via jeton signe",
        description=(
            "Le jeton (`token`, emis par POST /documents/{id}/download-link) porte l'autorisation : aucune session "
            "n'est exigee (lien ouvrable dans un nouvel onglet), mais l'acces est re-verifie en base. Reponse binaire "
            "dont le `Content-Type` est le type MIME reel du document, avec `Content-Disposition: attachment` et "
            "`Cache-Control: no-store`. Public ; 30 requetes/min/IP."
        ),
        parameters=[OpenApiParameter("token", str, required=True, description="Jeton de telechargement signe (15 min).")],
        responses={
            (200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Contenu dechiffre du document."),
        },
        errors_=(401, 403, 404, 409),
    )
    def get(self, request):
        token = request.query_params.get("token")
        if not token:
            raise UnauthorizedError("Jeton de telechargement manquant.")
        data, document = services.resolve_download(token)
        response = HttpResponse(data, status=200, content_type=document.mime_type)
        response["Content-Disposition"] = f'attachment; filename="{_encode_uri_component(document.original_name)}"'
        response["Cache-Control"] = "no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response
