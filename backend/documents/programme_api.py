"""
Routes /api/v1 de l'espace « Mes documents » cote documents : bibliotheque du Programme
(« A consulter »), modeles Word D1 et D2, documents officiels (telechargement, emission et
revocation par l'administration) et verification publique par code.
"""

import datetime
from urllib.parse import quote

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from accounts.models import User
from core.audit import write_audit_log
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.openapi import api_doc, envelope
from core.permissions import AUTHENTICATED, AuthContext
from core.storage import retrieve_decrypted_document
from core.validators import validate
from core.views import ApiView
from documents import official, official_pdf
from documents import programme_schemas as s
from documents.models import Document, LibraryDocument, OfficialDocument, OfficialDocumentKind
from documents.templates_builder import DOCX_MIME, TEMPLATES, template_path

ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant.")
PUBLIC_LIMIT = (30, 60)


def _file(content: bytes, content_type: str, filename: str) -> HttpResponse:
    response = HttpResponse(content, content_type=content_type)
    response["Content-Disposition"] = f"attachment; filename*=UTF-8''{quote(filename)}"
    response["Cache-Control"] = "no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


def _uuid_or_404(value, message: str):
    import uuid

    try:
        return uuid.UUID(str(value))
    except ValueError as exc:
        raise NotFoundError(message) from exc


# --- Bibliotheque (« A consulter ») ------------------------------------------------------------------------


def library_json(entry: LibraryDocument) -> dict:
    from dashboards.catalog import LIBRARY_CODES

    doc = entry.document
    return {
        "id": str(entry.id),
        "code": entry.code or None,
        "catalog_title": LIBRARY_CODES.get(entry.code) if entry.code else None,
        "title": entry.title,
        "description": entry.description or None,
        "audiences": entry.audiences,
        "version": entry.version or None,
        "is_published": entry.is_published,
        "document": None
        if doc is None
        else {"id": str(doc.id), "original_name": doc.original_name, "size_bytes": doc.size_bytes, "scan_status": doc.scan_status},
        "updated_at": entry.updated_at.isoformat(),
    }


class LibraryEntryInput(serializers.Serializer):
    code = serializers.CharField(max_length=60, required=False, allow_blank=True, default="")
    title = serializers.CharField(min_length=2, max_length=220)
    description = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")
    audiences = serializers.ListField(child=serializers.CharField(max_length=32), required=False, default=list)
    document_id = serializers.UUIDField(required=False, allow_null=True)
    version = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    is_published = serializers.BooleanField(required=False, default=False)


def _apply_library(auth: AuthContext, entry: LibraryDocument, data: dict) -> LibraryDocument:
    from dashboards.spaces import SPACES

    unknown = [a for a in data.get("audiences", []) if a not in SPACES]
    if unknown:
        raise ValidationError("Espace inconnu : " + ", ".join(unknown))
    if data.get("document_id"):
        document = Document.objects.filter(id=data["document_id"]).first()
        if document is None or (str(document.owner_id) != auth.user_id and not auth.is_admin()):
            raise ValidationError("Document introuvable : téléversez d'abord le fichier.")
        entry.document = document
    elif "document_id" in data and data["document_id"] is None:
        entry.document = None
    for field in ("code", "title", "description", "audiences", "version", "is_published"):
        if field in data:
            setattr(entry, field, data[field].strip() if isinstance(data[field], str) else data[field])
    if entry.is_published and entry.document_id is None:
        raise ValidationError("Joignez le fichier avant de publier le document.")
    entry.save()
    return entry


class AdminLibraryView(ApiView):
    required_permission = "document:library-manage"

    @api_doc(
        tag=s.TAG,
        operation_id="adminLibraryList",
        summary="Bibliotheque des documents du Programme",
        description=(
            "`document:library-manage`. Fiches de la rubrique « A consulter » et codes attendus par le catalogue des tableaux de bord "
            "(`expected`) : un code sans fiche publiee s'affiche « Bientot disponible »."
        ),
        responses={200: envelope(s.LibraryAdminList)},
    )
    def get(self, request):
        from dashboards.catalog import LIBRARY_CODES

        entries = list(LibraryDocument.objects.select_related("document").order_by("title"))
        published = {e.code for e in entries if e.is_published and e.document_id}
        return Response(
            {
                "data": {
                    "items": [library_json(e) for e in entries],
                    "expected": [
                        {"code": code, "title": title, "available": code in published} for code, title in sorted(LIBRARY_CODES.items())
                    ],
                }
            }
        )

    @api_doc(
        tag=s.TAG,
        operation_id="adminLibraryCreate",
        summary="Ajouter un document a la bibliotheque",
        description=(
            "`document:library-manage`. Le fichier est d'abord televerse par POST /documents (verification, chiffrement, antivirus). "
            "`code` relie la fiche a une ligne du catalogue ; sans code, la fiche est affichee aux espaces de `audiences` (tous si vide)."
        ),
        request=LibraryEntryInput,
        responses={201: envelope(s.LibraryEntry)},
    )
    def post(self, request):
        data = validate(LibraryEntryInput, request.data)
        entry = _apply_library(self.auth, LibraryDocument(created_by_id=self.auth.user_id), data)
        write_audit_log(
            user_id=self.auth.user_id,
            action="library.created",
            resource_type="LibraryDocument",
            resource_id=entry.id,
            after={"code": entry.code, "title": entry.title, "published": entry.is_published},
        )
        return Response({"data": library_json(entry)}, status=201)


class AdminLibraryDetailView(ApiView):
    required_permission = "document:library-manage"

    @api_doc(
        tag=s.TAG,
        operation_id="adminLibraryUpdate",
        summary="Modifier ou publier un document de la bibliotheque",
        description="`document:library-manage`. Champs partiels ; publier exige un fichier joint.",
        parameters=[ID],
        request=LibraryEntryInput,
        responses={200: envelope(s.LibraryEntry)},
        errors_=(404,),
    )
    def patch(self, request, id):
        entry = LibraryDocument.objects.filter(id=_uuid_or_404(id, "Document introuvable.")).first()
        if entry is None:
            raise NotFoundError("Document introuvable.")
        serializer = LibraryEntryInput(data=request.data, partial=True)
        if not serializer.is_valid():
            raise ValidationError("Donnees invalides.", serializer.errors)
        entry = _apply_library(self.auth, entry, serializer.validated_data)
        write_audit_log(
            user_id=self.auth.user_id,
            action="library.updated",
            resource_type="LibraryDocument",
            resource_id=entry.id,
            after={"code": entry.code, "title": entry.title, "published": entry.is_published},
        )
        return Response({"data": library_json(entry)})


class LibraryFileView(ApiView):
    required_permission = AUTHENTICATED  # destinataires par espace : dashboards.documents.can_read_library

    @api_doc(
        tag=s.TAG,
        operation_id="libraryDownload",
        summary="Telecharger un document de la bibliotheque",
        description="Document publie et destine a l'un des espaces de l'appelant (ADMIN : tous). Reponse binaire.",
        parameters=[ID],
        responses={(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier.")},
        errors_=(403, 404, 409),
    )
    def get(self, request, id):
        entry = LibraryDocument.objects.select_related("document").filter(id=_uuid_or_404(id, "Document introuvable.")).first()
        if entry is None or entry.document is None:
            raise NotFoundError("Document introuvable.")
        return _serve_library(self.auth, entry)


def _serve_library(auth: AuthContext, entry: LibraryDocument) -> HttpResponse:
    from dashboards.documents import can_read_library

    if not can_read_library(auth, entry):
        raise ForbiddenError("Ce document n'est pas destiné à votre espace.")
    if not entry.document.is_usable:
        raise ConflictError("Ce document est en cours d'analyse antivirale.")
    data = retrieve_decrypted_document(entry.document.storage_key)
    write_audit_log(user_id=auth.user_id, action="library.download", resource_type="LibraryDocument", resource_id=entry.id)
    return _file(data, entry.document.mime_type, entry.document.original_name)


class LibraryCodeFileView(ApiView):
    required_permission = AUTHENTICATED  # destinataires par espace : dashboards.documents.can_read_library

    @api_doc(
        tag=s.TAG,
        operation_id="libraryDownloadByCode",
        summary="Telecharger un document de la bibliotheque par son code",
        description=(
            "Derniere fiche publiee portant ce code (ex. `classeur-ivp-pme`, `classeur-pcl`, `note-methodologique-tco`), "
            "memes regles d'acces que le telechargement par identifiant. Sert aux liens stables des outils integres."
        ),
        parameters=[OpenApiParameter("code", str, OpenApiParameter.PATH, description="Code de la fiche.")],
        responses={(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier.")},
        errors_=(403, 404, 409),
    )
    def get(self, request, code):
        entry = (
            LibraryDocument.objects.select_related("document")
            .filter(code=code, is_published=True, document__isnull=False)
            .order_by("-updated_at")
            .first()
        )
        if entry is None:
            raise NotFoundError("Document introuvable.")
        return _serve_library(self.auth, entry)


class TemplateFileView(ApiView):
    required_permission = AUTHENTICATED  # profils destinataires : dashboards.documents.can_read_template

    @api_doc(
        tag=s.TAG,
        operation_id="templateDownload",
        summary="Telecharger un modele Word (D1 ou D2)",
        description=(
            "Modeles de la Partie D du dossier des contenus, publies sans le bandeau interne. D1 (plan de recherche) : etudiants, "
            "chercheurs et encadreurs ; D2 (convention d'accueil laboratoire) : laboratoires et centres de recherche ; ADMIN : tous."
        ),
        parameters=[OpenApiParameter("code", str, OpenApiParameter.PATH, enum=list(TEMPLATES), description="Modele.")],
        responses={
            (200, DOCX_MIME): OpenApiResponse(OpenApiTypes.BINARY, description="Document Word (.docx)."),
        },
        errors_=(403, 404),
    )
    def get(self, request, code):
        from dashboards.documents import can_read_template

        path = template_path(code)
        if path is None:
            raise NotFoundError("Modèle introuvable.")
        if not can_read_template(self.auth, code):
            raise ForbiddenError("Ce modèle n'est pas destiné à votre espace.")
        return _file(path.read_bytes(), DOCX_MIME, TEMPLATES[code].filename)


# --- Documents officiels -------------------------------------------------------------------------------------


def _official_or_404(id) -> OfficialDocument:
    doc = (
        OfficialDocument.objects.select_related("revocation", "holder", "issued_by", "attachment")
        .filter(id=_uuid_or_404(id, "Document officiel introuvable."))
        .first()
    )
    if doc is None:
        raise NotFoundError("Document officiel introuvable.")
    return doc


def _assert_holder_or_admin(auth: AuthContext, doc: OfficialDocument) -> None:
    if str(doc.holder_id) != auth.user_id and not auth.has("official-document:issue"):
        # 404 plutot que 403 : on ne revele pas l'existence d'un document d'un tiers.
        raise NotFoundError("Document officiel introuvable.")


class OfficialPdfView(ApiView):
    required_permission = AUTHENTICATED  # titulaire ou administration : _assert_holder_or_admin

    @api_doc(
        tag=s.TAG,
        operation_id="officialDocumentPdf",
        summary="Telecharger un document officiel (PDF)",
        description=(
            "Titulaire ou administration (`official-document:issue`). PDF regenere a partir de l'enregistrement fige : numero, code et "
            "QR code de verification ; un rapport TCO est suivi du rapport complet de la version acceptee."
        ),
        parameters=[ID],
        responses={(200, "application/pdf"): OpenApiResponse(OpenApiTypes.BINARY, description="PDF.")},
        errors_=(404,),
    )
    def get(self, request, id):
        doc = _official_or_404(id)
        _assert_holder_or_admin(self.auth, doc)
        content = official_pdf.build_pdf(doc)
        write_audit_log(user_id=self.auth.user_id, action="official_document.download", resource_type="OfficialDocument", resource_id=doc.id)
        return _file(content, "application/pdf", official_pdf.filename(doc))


class OfficialAttachmentView(ApiView):
    required_permission = AUTHENTICATED  # titulaire ou administration : _assert_holder_or_admin

    @api_doc(
        tag=s.TAG,
        operation_id="officialDocumentAttachment",
        summary="Telecharger la piece signee d'un document officiel",
        description="Titulaire ou administration. Piece jointe par l'administration a l'emission (convention signee...).",
        parameters=[ID],
        responses={(200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Fichier.")},
        errors_=(404, 409),
    )
    def get(self, request, id):
        doc = _official_or_404(id)
        _assert_holder_or_admin(self.auth, doc)
        if doc.attachment is None:
            raise NotFoundError("Aucune pièce jointe.")
        if not doc.attachment.is_usable:
            raise ConflictError("Cette pièce est en cours d'analyse antivirale.")
        data = retrieve_decrypted_document(doc.attachment.storage_key)
        return _file(data, doc.attachment.mime_type, doc.attachment.original_name)


class VerificationView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=s.TAG,
        operation_id="officialDocumentVerify",
        summary="Verifier une attestation par son code",
        description=(
            "Public, sans connexion (page « Verifier une attestation ») ; 30 requetes/min/IP. N'affiche que le titulaire, l'objet, la "
            "date de delivrance, la validite et le statut (VALID, EXPIRED, REVOKED) ; un document revoque ou expire reste verifiable."
        ),
        parameters=[OpenApiParameter("code", str, OpenApiParameter.PATH, description="Code de verification (XXXX-XXXX-XXXX).")],
        responses={200: envelope(s.PublicVerification)},
        errors_=(404,),
    )
    def get(self, request, code):
        return Response({"data": official.public_view(official.find_by_code(code))})


class OfficialIssueInput(serializers.Serializer):
    holder_id = serializers.UUIDField()
    kind = serializers.ChoiceField(choices=OfficialDocumentKind.values)
    title = serializers.CharField(min_length=2, max_length=220, required=False, allow_blank=True, default="")
    object = serializers.CharField(min_length=5, max_length=4000)
    holder_name = serializers.CharField(max_length=220, required=False, allow_blank=True, default="")
    valid_until = serializers.DateField(required=False, allow_null=True)
    attachment_id = serializers.UUIDField(required=False, allow_null=True)


class OfficialRevokeInput(serializers.Serializer):
    reason = serializers.CharField(min_length=5, max_length=2000)


class AdminOfficialListView(ApiView):
    required_permission = "official-document:issue"

    @api_doc(
        tag=s.TAG,
        operation_id="adminOfficialDocumentsList",
        summary="Documents officiels delivres",
        description=(
            "`official-document:issue`. 300 au plus, les plus recents d'abord ; filtres `kind`, `status` et `search` "
            "(titulaire, numero)."
        ),
        parameters=[
            OpenApiParameter("kind", str, enum=OfficialDocumentKind.values, description="Type."),
            OpenApiParameter("status", str, enum=["VALID", "EXPIRED", "REVOKED"], description="Statut."),
            OpenApiParameter("search", str, description="Nom, e-mail du titulaire ou numero."),
        ],
        responses={200: envelope(s.OfficialDocumentAdmin, many=True)},
    )
    def get(self, request):
        from django.db.models import Q

        qs = OfficialDocument.objects.select_related("revocation", "holder", "issued_by").order_by("-issued_at")
        params = request.query_params
        if params.get("kind"):
            qs = qs.filter(kind=params["kind"])
        if params.get("search"):
            term = params["search"].strip()
            qs = qs.filter(
                Q(holder_name__icontains=term)
                | Q(holder__email__icontains=term)
                | Q(number__icontains=term)
                | Q(holder__full_name__icontains=term)
            )
        rows = [official.document_json(d, admin=True) for d in qs[:300]]
        if params.get("status"):
            rows = [r for r in rows if r["status"] == params["status"]]
        return Response({"data": rows})

    @api_doc(
        tag=s.TAG,
        operation_id="adminOfficialDocumentsIssue",
        summary="Delivrer un document officiel",
        description=(
            "`official-document:issue`. Numero (GCL-ATT-2026-000123...), code de verification et date attribues par la plateforme ; "
            "le document n'est plus modifiable. Attestation GCL : validite de 2 ans par defaut. Piece signee facultative "
            "(`attachmentId`, televersee par POST /documents). Le titulaire est prevenu."
        ),
        request=OfficialIssueInput,
        responses={201: envelope(s.OfficialDocumentAdmin)},
        errors_=(404,),
    )
    def post(self, request):
        data = validate(OfficialIssueInput, request.data)
        holder = User.objects.filter(id=data["holder_id"]).first()
        if holder is None:
            raise NotFoundError("Titulaire introuvable.")
        attachment = None
        if data.get("attachment_id"):
            attachment = Document.objects.filter(id=data["attachment_id"], owner_id=self.auth.user_id).first()
            if attachment is None:
                raise ValidationError("Pièce jointe introuvable : téléversez d'abord le fichier.")
        if data.get("valid_until") and data["valid_until"] < datetime.date.today():
            raise ValidationError("La date de fin de validité est déjà passée.")
        doc = official.issue(
            holder=holder,
            kind=data["kind"],
            title=data["title"] or OfficialDocumentKind(data["kind"]).label,
            object=data["object"],
            valid_until=data.get("valid_until"),
            holder_name=data["holder_name"] or None,
            attachment=attachment,
            issued_by_id=self.auth.user_id,
        )
        doc = _official_or_404(doc.id)
        return Response({"data": official.document_json(doc, admin=True)}, status=201)


class AdminOfficialRevokeView(ApiView):
    required_permission = "official-document:issue"

    @api_doc(
        tag=s.TAG,
        operation_id="adminOfficialDocumentRevoke",
        summary="Revoquer un document officiel",
        description=(
            "`official-document:issue`. Motif obligatoire ; la revocation est definitive et le document reste verifiable "
            "(statut revoque)."
        ),
        parameters=[ID],
        request=OfficialRevokeInput,
        responses={200: envelope(s.OfficialDocumentAdmin)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(OfficialRevokeInput, request.data)
        doc = _official_or_404(id)
        official.revoke(doc.id, data["reason"], self.auth.user_id)
        return Response({"data": official.document_json(_official_or_404(id), admin=True)})


class AdminOfficialKindsView(ApiView):
    required_permission = "official-document:issue"

    @api_doc(
        tag=s.TAG,
        operation_id="adminOfficialDocumentKinds",
        summary="Types de documents officiels",
        description="`official-document:issue`. Modeles d'emission : type, intitule, prefixe de numerotation et validite par defaut.",
        responses={200: envelope(s.OfficialKind, many=True)},
    )
    def get(self, request):
        return Response(
            {
                "data": [
                    {
                        "kind": kind,
                        "label": label,
                        "prefix": official.prefix_for(kind),
                        "default_validity_years": official.DEFAULT_VALIDITY_YEARS.get(kind),
                    }
                    for kind, label in OfficialDocumentKind.choices
                ]
            }
        )
