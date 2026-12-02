"""
Routes /api/v1 du Manifeste des Transformateurs et Pionniers Industriels du Congo (GCL-MAN-2026-01).

Public : POST /manifeste/signatures (formulaire), POST /manifeste/signatures/confirmer (lien du courriel),
GET /manifeste/signataires (liste publique). Administration (`manifeste:manage`) : GET /admin/manifeste/signatures,
POST /admin/manifeste/signatures/<id>/valider et /rejeter.
"""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from contact import services as contact_services
from core.openapi import Message, api_doc, doc_serializer, envelope
from core.validators import validate
from core.views import ApiView
from manifeste import services
from manifeste.inputs import ManifestoRejectInput, ManifestoSignatureInput, ManifestoTokenInput, ManifestoValidateInput
from manifeste.models import SignatureCategory, SignatureStatus

TAG_PUBLIC = "Manifeste (public)"
TAG_ADMIN = "Manifeste (administration)"
SUBMIT_LIMIT = (5, 600)
TOKEN_LIMIT = (20, 600)
READ_LIMIT = (60, 60)

PublicSignatory = doc_serializer(
    "ManifestoSignatory",
    {
        "fullName": serializers.CharField(),
        "quality": serializers.CharField(),
        "organisation": serializers.CharField(allow_null=True),
        "category": serializers.ChoiceField(choices=SignatureCategory.values),
        "categoryLabel": serializers.CharField(),
        "province": serializers.CharField(),
        "validatedAt": serializers.DateField(allow_null=True),
    },
    "Signataire publie : jamais de courriel ni de telephone.",
)
Founder = doc_serializer(
    "ManifestoFounder",
    {
        "fullName": serializers.CharField(),
        "quality": serializers.CharField(),
        "organisation": serializers.CharField(),
        "group": serializers.CharField(),
    },
)
SignatoryGroup = doc_serializer(
    "ManifestoSignatoryGroup",
    {
        "category": serializers.ChoiceField(choices=SignatureCategory.values),
        "title": serializers.CharField(),
        "signatories": PublicSignatory(many=True),
    },
)
PublicList = doc_serializer(
    "ManifestoSignatories",
    {
        "manifesteRef": serializers.CharField(),
        "count": serializers.IntegerField(help_text="Signatures validees, premiere signature permanente comprise."),
        "founder": Founder(),
        "groups": SignatoryGroup(many=True),
    },
)
Confirmation = doc_serializer(
    "ManifestoConfirmation", {"status": serializers.ChoiceField(choices=SignatureStatus.values), "fullName": serializers.CharField()}
)
AttestationCheck = doc_serializer(
    "ManifestoAttestationCheck",
    {
        "found": serializers.BooleanField(),
        "matchedOn": serializers.CharField(required=False, help_text="email ou organisation."),
        "number": serializers.CharField(required=False),
        "holderName": serializers.CharField(required=False),
        "issuedAt": serializers.DateField(required=False),
        "validUntil": serializers.DateField(required=False, allow_null=True),
        "status": serializers.CharField(required=False, help_text="VALID, EXPIRED ou REVOKED."),
        "statusLabel": serializers.CharField(required=False),
        "message": serializers.CharField(allow_null=True),
    },
    "Attestation GCL rapprochee automatiquement (categorie MPME titulaire de l'Attestation GCL).",
)
AdminSignature = doc_serializer(
    "ManifestoSignatureAdmin",
    {
        "id": serializers.UUIDField(),
        "fullName": serializers.CharField(),
        "quality": serializers.CharField(),
        "organisation": serializers.CharField(allow_null=True),
        "category": serializers.ChoiceField(choices=SignatureCategory.values),
        "categoryLabel": serializers.CharField(),
        "province": serializers.CharField(),
        "validatedAt": serializers.DateField(allow_null=True),
        "email": serializers.CharField(),
        "phone": serializers.CharField(),
        "status": serializers.ChoiceField(choices=SignatureStatus.values),
        "statusLabel": serializers.CharField(),
        "isOrganisation": serializers.BooleanField(),
        "identityVerified": serializers.BooleanField(),
        "verificationNote": serializers.CharField(allow_null=True),
        "rejectionReason": serializers.CharField(allow_null=True),
        "attestation": AttestationCheck(allow_null=True),
        "isDemo": serializers.BooleanField(),
        "createdAt": serializers.DateTimeField(),
        "confirmedAt": serializers.DateTimeField(allow_null=True),
        "decidedAt": serializers.DateTimeField(allow_null=True),
        "decidedByName": serializers.CharField(allow_null=True),
    },
)
StatusCounts = doc_serializer("ManifestoStatusCounts", {status: serializers.IntegerField() for status in SignatureStatus.values})
AdminList = doc_serializer("ManifestoSignatureAdminList", {"counts": StatusCounts(), "items": AdminSignature(many=True)})
ID = OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Identifiant de la signature.")


class SignatureSubmitView(ApiView):
    public = True
    anonymous_rate_limit = SUBMIT_LIMIT

    @api_doc(
        tag=TAG_PUBLIC,
        operation_id="manifestoSign",
        summary="Signer le Manifeste",
        description=(
            "Public. Preuve de travail `altcha`, champ piege `website`, 5 envois / 10 min / IP sur la route et 20 envois / heure / IP "
            "tous formulaires publics confondus. Les trois cases doivent valoir `true`. Un lien de confirmation (72 heures, usage "
            "unique) est envoye a l'adresse donnee ; reponse identique que l'adresse ait deja signe ou non. Organisation "
            "facultative pour la categorie CITOYEN seulement. Courriel et telephone chiffres, jamais publies."
        ),
        request=ManifestoSignatureInput,
        responses={202: OpenApiResponse(envelope(Message), description="Courriel de confirmation envoye.")},
    )
    def post(self, request):
        data = validate(ManifestoSignatureInput, request.data)
        if contact_services.guard_public_submission(data):
            services.submit(data, ip_hash=contact_services.hash_ip(contact_services.client_ip()))
        return Response(
            {
                "data": {
                    "message": (
                        "Merci. Un courriel de confirmation vous a été envoyé : "
                        "ouvrez le lien qu'il contient pour confirmer votre signature."
                    )
                }
            },
            status=202,
        )


class SignatureConfirmView(ApiView):
    public = True
    anonymous_rate_limit = TOKEN_LIMIT

    @api_doc(
        tag=TAG_PUBLIC,
        operation_id="manifestoConfirm",
        summary="Confirmer une signature (lien du courriel)",
        description=(
            "Public, 20 requetes / 10 min / IP. Jeton a usage unique, valable 72 heures ; "
            "la signature attend ensuite la validation de l'Incubateur."
        ),
        request=ManifestoTokenInput,
        responses={200: envelope(Confirmation)},
        errors_=(404,),
    )
    def post(self, request):
        data = validate(ManifestoTokenInput, request.data)
        signature = services.confirm(data["token"])
        return Response({"data": {"status": signature.status, "full_name": signature.full_name}})


class SignatoriesView(ApiView):
    public = True
    anonymous_rate_limit = READ_LIMIT

    @api_doc(
        tag=TAG_PUBLIC,
        operation_id="manifestoSignatories",
        summary="Signataires du Manifeste",
        description=(
            "Public. Signatures validees par l'Incubateur, groupees par categorie, et premiere signature permanente (comptee dans "
            "`count`). Nom, qualite, organisation, categorie, province et date de validation seulement."
        ),
        responses={200: envelope(PublicList)},
    )
    def get(self, request):
        return Response({"data": services.public_list()})


class AdminSignatureListView(ApiView):
    required_permission = "manifeste:manage"

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="adminManifestoSignatures",
        summary="Signatures du Manifeste a examiner",
        description=(
            "`manifeste:manage`. 500 au plus, les plus recentes d'abord ; filtre `status`. "
            "Coordonnees dechiffrees pour la verification."
        ),
        parameters=[OpenApiParameter("status", str, enum=SignatureStatus.values, description="Statut.")],
        responses={200: envelope(AdminList)},
    )
    def get(self, request):
        status = request.query_params.get("status") or None
        if status and status not in SignatureStatus.values:
            status = None
        return Response({"data": services.admin_list(status)})


class AdminSignatureValidateView(ApiView):
    required_permission = "manifeste:manage"

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="adminManifestoValidate",
        summary="Valider et publier une signature",
        description=(
            "`manifeste:manage`. Signature au statut CONFIRMED seulement. Organisations : `identityVerified` vrai et `note` (3 "
            "caracteres au moins) obligatoires. MPME : l'Attestation GCL rapprochee est consignee. Decision journalisee."
        ),
        parameters=[ID],
        request=ManifestoValidateInput,
        responses={200: envelope(AdminSignature)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(ManifestoValidateInput, request.data)
        signature = services.validate_signature(self.auth, id, identity_verified=data["identity_verified"], note=data["note"])
        return Response({"data": services.admin_json(signature)})


class AdminSignatureRejectView(ApiView):
    required_permission = "manifeste:manage"

    @api_doc(
        tag=TAG_ADMIN,
        operation_id="adminManifestoReject",
        summary="Refuser une signature (motif obligatoire)",
        description="`manifeste:manage`. Retire aussi une signature deja publiee. Motif de 5 caracteres au moins ; decision journalisee.",
        parameters=[ID],
        request=ManifestoRejectInput,
        responses={200: envelope(AdminSignature)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        data = validate(ManifestoRejectInput, request.data)
        signature = services.reject_signature(self.auth, id, reason=data["reason"])
        return Response({"data": services.admin_json(signature)})
