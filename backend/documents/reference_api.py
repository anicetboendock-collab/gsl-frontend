"""
Routes /api/v1 de l'integration du 6 novembre 2026 cote documents :

- verification publique d'un document de reference par son numero (GCL-NT-2026-01, GCL-MAN-2026-01) ;
- registre des documents de reference pour l'administration ;
- rubrique « Documents du Programme » des partenaires et investisseurs (bailleurs) ;
- rubrique de l'Economiste en chef du projet (modele economique interne ; double authentification obligatoire).

Les fichiers des rubriques sont servis par la bibliotheque protegee (GET /bibliotheque/code/<code>/fichier) :
fichier chiffre, acces limite aux roles de `documents.library_files.RESTRICTED_CODES`.
"""

from drf_spectacular.utils import OpenApiParameter
from rest_framework import serializers
from rest_framework.response import Response

from core.errors import ForbiddenError
from core.internal_access import InternalApiView
from core.openapi import api_doc, doc_serializer, envelope
from core.views import ApiView
from documents import library_files, partner_access, programme_budget, reference_documents
from documents.models import LibraryDocument, ReferenceDocument, ReferenceDocumentStatus

TAG = "Mes documents"
PUBLIC_LIMIT = (30, 60)
LIBRARY_CODE_DOWNLOAD = "/api/v1/bibliotheque/code/{code}/fichier"

ReferenceReplacement = doc_serializer(
    "ReferenceDocumentReplacement",
    {"ref": serializers.CharField(), "title": serializers.CharField(), "version": serializers.CharField()},
)
ReferenceVerification = doc_serializer(
    "ReferenceDocumentVerification",
    {
        "ref": serializers.CharField(help_text="Numero du document (GCL-NT-2026-01...)."),
        "title": serializers.CharField(),
        "version": serializers.CharField(),
        "date": serializers.CharField(help_text="Date du document (« novembre 2026 »)."),
        "status": serializers.ChoiceField(choices=ReferenceDocumentStatus.values),
        "statusLabel": serializers.CharField(help_text="« En vigueur » ou « Remplacé »."),
        "downloadUrl": serializers.CharField(help_text="Adresse du fichier authentique."),
        "restricted": serializers.BooleanField(
            help_text="Vrai : fichier reserve aux partenaires valides (telechargement apres connexion, espace partenaire)."
        ),
        "fileName": serializers.CharField(),
        "sizeBytes": serializers.IntegerField(),
        "sha256": serializers.CharField(help_text="Empreinte SHA-256 du fichier authentique, calculee a l'enregistrement."),
        "registeredAt": serializers.DateTimeField(),
        "supersededBy": ReferenceReplacement(allow_null=True),
    },
    "Document de reference verifiable par son numero (QR code et code-barres du document).",
)
RubriqueItem = doc_serializer(
    "ProgrammeRubriqueDocument",
    {
        "code": serializers.CharField(),
        "title": serializers.CharField(),
        "description": serializers.CharField(allow_null=True),
        "version": serializers.CharField(allow_null=True),
        "available": serializers.BooleanField(help_text="Faux : fichier pas encore charge (« Bientot disponible »)."),
        "href": serializers.CharField(allow_null=True, help_text="Telechargement protege (session requise)."),
        "fileName": serializers.CharField(allow_null=True),
        "sizeBytes": serializers.IntegerField(allow_null=True),
        "updatedAt": serializers.DateTimeField(allow_null=True),
    },
    "Document d'une rubrique reservee d'un tableau de bord.",
)


def rubrique_items(rubrique: str, auth=None) -> list[dict]:
    items = []
    validated = auth is not None and partner_access.is_validated_partner(auth)
    for code in library_files.rubrique_codes(rubrique):
        if code in library_files.VALIDATED_CODES and not validated:
            continue  # budget du Programme : comptes valides par la Coordination Generale seulement
        spec = library_files.BY_CODE[code]
        entry = (
            LibraryDocument.objects.select_related("document")
            .filter(code=code, is_published=True, document__isnull=False)
            .order_by("-updated_at")
            .first()
        )
        available = bool(entry and entry.document.is_usable)
        items.append(
            {
                "code": code,
                "title": entry.title if entry else spec.title,
                "description": (entry.description if entry else spec.description) or None,
                "version": (entry.version if entry else spec.version) or None,
                "available": available,
                "href": LIBRARY_CODE_DOWNLOAD.format(code=code) if available else None,
                "file_name": entry.document.original_name if available else None,
                "size_bytes": entry.document.size_bytes if available else None,
                "updated_at": entry.updated_at.isoformat() if available else None,
            }
        )
    return items


class ReferenceVerificationView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_LIMIT

    @api_doc(
        tag=TAG,
        operation_id="referenceDocumentVerify",
        summary="Verifier un document de reference par son numero",
        description=(
            "Public, sans connexion (page /verification?ref=...) ; 30 requetes/min/IP. Numero insensible a la casse et aux "
            "espaces. Titre, version, date, statut (IN_FORCE « En vigueur », SUPERSEDED « Remplacé »), lien du fichier "
            "authentique et son empreinte SHA-256. 404 « Document inconnu » pour tout numero non enregistre."
        ),
        parameters=[OpenApiParameter("ref", str, OpenApiParameter.PATH, description="Numero du document (GCL-NT-2026-01).")],
        responses={200: envelope(ReferenceVerification)},
        errors_=(404,),
    )
    def get(self, request, ref):
        return Response({"data": reference_documents.public_view(reference_documents.find(ref))})


class AdminReferenceListView(ApiView):
    required_permission = "official-document:issue"

    @api_doc(
        tag=TAG,
        operation_id="adminReferenceDocumentsList",
        summary="Registre des documents de reference",
        description="`official-document:issue`. Documents de reference enregistres (numero, version, statut, empreinte).",
        responses={200: envelope(ReferenceVerification, many=True)},
    )
    def get(self, request):
        rows = ReferenceDocument.objects.select_related("superseded_by").order_by("ref")
        return Response({"data": [reference_documents.public_view(d) for d in rows]})


# Bailleurs : partenaires financiers (PARTNER) et investisseurs (INVESTOR, « Investisseur / Bailleur » a l'inscription,
# types DONOR, FUND, BANK) ; l'administration voit la rubrique. Meme liste que l'acces au fichier.
PROGRAMME_ROLES = library_files.BY_CODE["modele-economique-bailleurs"].roles


class ProgrammeDocumentsView(ApiView):
    required_permission = tuple(f"role:{role}" for role in PROGRAMME_ROLES)

    @api_doc(
        tag=TAG,
        operation_id="programmeDocumentsList",
        summary="Rubrique « Documents du Programme » (partenaires et investisseurs)",
        description=(
            "Partenaires (PARTNER), investisseurs (INVESTOR) et administration ; 403 pour tout autre role. Le fichier se "
            "telecharge par la bibliotheque protegee (`href`)."
        ),
        responses={200: envelope(RubriqueItem, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        if not any(role in PROGRAMME_ROLES for role in self.auth.roles):
            raise ForbiddenError("Cette rubrique est réservée aux partenaires et investisseurs du Programme.")
        return Response({"data": rubrique_items(library_files.RUBRIQUE_PROGRAMME, self.auth)})


ProgrammeBudgetLine = doc_serializer(
    "ProgrammeBudgetLine",
    {
        "label": serializers.CharField(),
        "amountUsd": serializers.IntegerField(help_text="Montant previsionnel en dollars americains."),
        "share": serializers.CharField(help_text="Part du total (« 36,3 % »)."),
    },
    "Poste du budget previsionnel du Programme.",
)
ProgrammeBudget = doc_serializer(
    "ProgrammeBudget",
    {
        "title": serializers.CharField(),
        "period": serializers.CharField(),
        "totalUsd": serializers.IntegerField(),
        "totalLabel": serializers.CharField(),
        "lines": ProgrammeBudgetLine(many=True),
        "beneficiariesShare": serializers.CharField(help_text="Engagement chiffre (plus de 70 % aux beneficiaires)."),
        "notes": serializers.ListField(child=serializers.CharField()),
    },
    "Budget previsionnel du Programme (espace partenaire).",
)


class ProgrammeBudgetView(ApiView):
    required_permission = tuple(f"role:{role}" for role in library_files.BUDGET_ROLES)

    @api_doc(
        tag=TAG,
        operation_id="programmeBudget",
        summary="Budget previsionnel du Programme (espace partenaire)",
        description=(
            "Note GCL-SITE-2026-11-TRA : budget previsionnel 2027-2028, repartition par poste et part destinee aux "
            "beneficiaires, retires du site public. Comptes valides par la Coordination Generale seulement : "
            "administration, autorites (INSTITUTION, comptes ouverts sur invitation) et donateurs ou partenaires "
            "rattaches a un partenaire financier (adhesion active). 403 pour tout autre compte, y compris un compte "
            "PARTNER ou INVESTOR cree par inscription libre."
        ),
        responses={200: envelope(ProgrammeBudget)},
        errors_=(403,),
    )
    def get(self, request):
        if not partner_access.is_validated_partner(self.auth):
            raise ForbiddenError(partner_access.NOT_VALIDATED_MESSAGE)
        return Response({"data": programme_budget.budget()})


class EconomistDocumentsView(InternalApiView):
    required_permission = "economist:read"

    @api_doc(
        tag=TAG,
        operation_id="economistDocumentsList",
        summary="Rubrique de l'Economiste en chef du projet",
        description=(
            "`economist:read` (ADMIN, CHIEF_ECONOMIST) ; double authentification obligatoire pour l'Economiste en chef "
            "(403 MFA_REQUIRED). Modele economique interne : jamais liste ailleurs."
        ),
        responses={200: envelope(RubriqueItem, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        return Response({"data": rubrique_items(library_files.RUBRIQUE_ECONOMISTE)})


class GuichetBrevetsLettersView(ApiView):
    required_permission = "guichet-brevets:letters"

    @api_doc(
        tag=TAG,
        operation_id="guichetBrevetsLetters",
        summary="Lettres d'accompagnement du Pack Bienvenue (Guichet Brevets)",
        description=(
            "`guichet-brevets:letters` (PRINCIPAL, INSTITUTION, PUBLIC_BUYER, ADMIN). Modèles GCL-GBC-2026-03, servis "
            "chiffrés par la bibliothèque protégée (GET /bibliotheque/code/<code>/fichier), jamais sous /public."
        ),
        responses={200: envelope(RubriqueItem, many=True)},
        errors_=(403,),
    )
    def get(self, request):
        return Response({"data": rubrique_items(library_files.RUBRIQUE_GUICHET_BREVETS)})
