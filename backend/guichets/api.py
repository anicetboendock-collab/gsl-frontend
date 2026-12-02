"""
Routes /api/v1/guichets, /universites, /hubs, /stats/home — meme contrat que
l'ancienne API Node (reponses, codes, limites de debit, validations Zod).
"""

from urllib.parse import quote

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from core.openapi import api_doc, envelope
from core.permissions import AllowAny, IsAuthenticated
from core.validators import validate
from core.views import ApiView
from guichets import schemas as s
from guichets import services

PUBLIC_READ_LIMIT = (120, 60)
GUICHET_CODE_RE = r"^GCL-[A-Z]{2,10}$"
SLUG_RE = r"^[a-z0-9]+(?:-[a-z0-9]+)*$"


# --- Champs stricts (z.number / z.boolean n'acceptent aucune coercition) ----------


class StrictIntegerField(serializers.IntegerField):
    def to_internal_value(self, data):
        if isinstance(data, bool) or not isinstance(data, int | float) or (isinstance(data, float) and not data.is_integer()):
            self.fail("invalid")
        return super().to_internal_value(int(data))


class StrictFloatField(serializers.FloatField):
    def to_internal_value(self, data):
        if isinstance(data, bool) or not isinstance(data, int | float):
            self.fail("invalid")
        return super().to_internal_value(data)


class StrictBooleanField(serializers.BooleanField):
    def to_internal_value(self, data):
        if not isinstance(data, bool):
            self.fail("invalid", input=data)
        return data


class StrictCharField(serializers.CharField):
    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail("invalid")
        return super().to_internal_value(data)


class StrictRegexField(serializers.RegexField):
    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail("invalid")
        return super().to_internal_value(data)


def _optional_text(**kwargs):
    return StrictCharField(required=False, allow_blank=True, **kwargs)


# --- Schemas (ex-`src/modules/guichets/schemas.ts`, universities, hubs) ---------


class CreateGuichetInput(serializers.Serializer):
    code = StrictRegexField(GUICHET_CODE_RE)
    name = StrictCharField(min_length=3, max_length=200)
    slug = StrictRegexField(SLUG_RE, max_length=220)
    description = StrictCharField(min_length=10, max_length=5000)
    objectives = _optional_text(max_length=3000)
    sector = StrictCharField(min_length=2, max_length=200)
    order = StrictIntegerField(min_value=0, max_value=999, default=0)
    is_sensitive = StrictBooleanField(default=False)
    english_name = _optional_text(max_length=200)
    imports_text = _optional_text(max_length=3000)
    subjects_text = _optional_text(max_length=3000)
    disciplines_text = _optional_text(max_length=3000)
    special_provisions = _optional_text(max_length=3000)
    call_status = serializers.ChoiceField(choices=["OPEN", "CLOSED"], required=False)
    call_period = _optional_text(max_length=200)


class UpdateGuichetInput(serializers.Serializer):
    """`createGuichetSchema.partial()` : aucun defaut applique, seuls les champs fournis sont modifies."""

    code = StrictRegexField(GUICHET_CODE_RE, required=False)
    name = StrictCharField(min_length=3, max_length=200, required=False)
    slug = StrictRegexField(SLUG_RE, max_length=220, required=False)
    description = StrictCharField(min_length=10, max_length=5000, required=False)
    objectives = _optional_text(max_length=3000)
    sector = StrictCharField(min_length=2, max_length=200, required=False)
    order = StrictIntegerField(min_value=0, max_value=999, required=False)
    is_sensitive = StrictBooleanField(required=False)
    status = serializers.ChoiceField(choices=["DRAFT", "ACTIVE", "INACTIVE", "ARCHIVED"], required=False)
    english_name = _optional_text(max_length=200)
    imports_text = _optional_text(max_length=3000)
    subjects_text = _optional_text(max_length=3000)
    disciplines_text = _optional_text(max_length=3000)
    special_provisions = _optional_text(max_length=3000)
    call_status = serializers.ChoiceField(choices=["OPEN", "CLOSED"], required=False)
    call_period = _optional_text(max_length=200)


class CreateSubGuichetInput(serializers.Serializer):
    name = StrictCharField(min_length=3, max_length=200)
    description = _optional_text(max_length=3000)


RESOURCE_KIND_HELP = "`TDR` : termes de reference officiels du guichet (bouton « Telecharger le TDR » du site) ; `OTHER` par defaut."


class CreateGuichetResourceInput(serializers.Serializer):
    title = StrictCharField(min_length=3, max_length=200)
    document_id = serializers.UUIDField(format="hex_verbose")
    kind = serializers.ChoiceField(choices=["TDR", "OTHER"], default="OTHER", help_text=RESOURCE_KIND_HELP)


class UpdateGuichetResourceInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=["TDR", "OTHER"], help_text=RESOURCE_KIND_HELP)


class CreateUniversityInput(serializers.Serializer):
    name = StrictCharField(min_length=3, max_length=200)
    city = StrictCharField(min_length=2, max_length=120)
    province = StrictCharField(min_length=2, max_length=120)
    responsable = _optional_text(max_length=200)
    contact_email = serializers.EmailField(required=False, trim_whitespace=False)
    faculties = serializers.ListField(child=_optional_text(max_length=150), max_length=50, required=False)


class RegistrarContactInput(serializers.Serializer):
    name = StrictCharField(min_length=2, max_length=120)
    role = _optional_text(max_length=120)
    email = serializers.EmailField(required=False)
    phone = StrictRegexField(r"^\+?[0-9\s-]{8,20}$", required=False)


class UpdateUniversityInput(serializers.Serializer):
    """KYU-UNI-05 : champs modifiables par l'administrateur ; seuls les champs fournis changent."""

    name = StrictCharField(min_length=3, max_length=200, required=False)
    acronym = _optional_text(max_length=40)
    city = StrictCharField(min_length=2, max_length=120, required=False)
    province = StrictCharField(min_length=2, max_length=120, required=False)
    commune = _optional_text(max_length=120)
    address = _optional_text(max_length=255)
    official_code = _optional_text(max_length=80)
    founded_year = StrictIntegerField(min_value=1800, max_value=2100, required=False)
    official_email = serializers.EmailField(required=False)
    website = serializers.URLField(required=False, max_length=255)
    phone = StrictRegexField(r"^\+?[0-9\s-]{8,20}$", required=False)
    responsable = _optional_text(max_length=200)
    contact_email = serializers.EmailField(required=False)
    faculties = serializers.ListField(child=_optional_text(max_length=150), max_length=50, required=False)
    registrar_contacts = RegistrarContactInput(many=True, required=False)


class CreateHubInput(serializers.Serializer):
    university_id = serializers.UUIDField(format="hex_verbose")
    name = StrictCharField(min_length=3, max_length=200)
    city = StrictCharField(min_length=2, max_length=120)
    province = StrictCharField(min_length=2, max_length=120)
    latitude = StrictFloatField(min_value=-90, max_value=90, required=False)
    longitude = StrictFloatField(min_value=-180, max_value=180, required=False)
    responsable = _optional_text(max_length=200)


# --- Vues -----------------------------------------------------------------------


class PublicReadView(ApiView):
    """GET public (`requireAuth: false`, 120 req/60 s par IP) ; les ecritures restent authentifiees."""

    anonymous_rate_limit = PUBLIC_READ_LIMIT

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

    def can_manage_guichets(self) -> bool:
        return bool(self.auth and self.auth.has("guichet:manage"))


class GuichetListView(PublicReadView):
    required_permission = {"POST": "guichet:manage"}

    @api_doc(
        tag=s.TAG_GUICHETS,
        operation_id="guichetsList",
        summary="Lister les guichets sectoriels",
        description=(
            "Public : guichets ACTIVE uniquement (les 12 guichets du dossier des contenus, DSEC compris, dont les "
            "compteurs publics restent a zero). Avec la permission `guichet:manage` (session facultative), retourne "
            "aussi les guichets DRAFT/INACTIVE/ARCHIVED. `tdrDownloadUrl` : lien du TDR officiel s'il est televerse. "
            "120 requetes/min/IP."
        ),
        responses={200: envelope(s.GuichetListItem, many=True)},
    )
    def get(self, request):
        return Response({"data": services.list_guichets(self.can_manage_guichets())})

    @api_doc(
        tag=s.TAG_GUICHETS,
        operation_id="guichetsCreate",
        summary="Creer un guichet",
        description="Permission `guichet:manage`. Le guichet est cree au statut DRAFT.",
        request=CreateGuichetInput,
        responses={201: OpenApiResponse(envelope(s.GuichetSchema), description="Guichet cree.")},
        errors_=(409,),
    )
    def post(self, request):
        data = validate(CreateGuichetInput, request.data)
        return Response({"data": services.create_guichet(dict(data), self.auth.user_id)}, status=201)


class GuichetDetailView(PublicReadView):
    required_permission = {"PATCH": "guichet:manage"}

    @api_doc(
        tag=s.TAG_GUICHETS,
        operation_id="guichetsRetrieve",
        summary="Detail d'un guichet (par id ou slug)",
        description=(
            "Public pour un guichet ACTIVE (y compris DSEC, presente avec ses dispositions particulieres) ; tout "
            "statut avec la permission `guichet:manage` (session facultative). 120 requetes/min/IP."
        ),
        parameters=[OpenApiParameter("id", str, OpenApiParameter.PATH, description="UUID ou slug du guichet.")],
        responses={200: envelope(s.GuichetDetail)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.get_guichet_by_id_or_slug(id, self.can_manage_guichets())})

    @api_doc(
        tag=s.TAG_GUICHETS,
        operation_id="guichetsUpdate",
        summary="Mettre a jour un guichet",
        description="Permission `guichet:manage`. Seuls les champs fournis sont modifies.",
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du guichet.")],
        request=UpdateGuichetInput,
        responses={200: envelope(s.GuichetSchema)},
        errors_=(404,),
    )
    def patch(self, request, id):
        data = validate(UpdateGuichetInput, request.data)
        return Response({"data": services.update_guichet(id, dict(data), self.auth.user_id)})


class SubGuichetView(ApiView):
    required_permission = "guichet:manage"

    @api_doc(
        tag=s.TAG_GUICHETS,
        operation_id="guichetsAddSubGuichet",
        summary="Ajouter un sous-guichet",
        description="Permission `guichet:manage`.",
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du guichet parent.")],
        request=CreateSubGuichetInput,
        responses={201: OpenApiResponse(envelope(s.SubGuichetSchema), description="Sous-guichet cree.")},
        errors_=(404,),
    )
    def post(self, request, id):
        data = validate(CreateSubGuichetInput, request.data)
        sub = services.add_sub_guichet(id, data["name"], data.get("description"), self.auth.user_id)
        return Response({"data": sub}, status=201)


class GuichetResourceView(ApiView):
    required_permission = "guichet:manage"

    @api_doc(
        tag=s.TAG_GUICHETS,
        operation_id="guichetsAddResource",
        summary="Ajouter une ressource documentaire a un guichet",
        description=(
            "Permission `guichet:manage`. `documentId` reference un document deja televerse via POST /documents. "
            "`kind=TDR` en fait les termes de reference officiels du guichet (bouton de telechargement du site public)."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du guichet.")],
        request=CreateGuichetResourceInput,
        responses={201: OpenApiResponse(envelope(s.GuichetResourceSchema), description="Ressource ajoutee.")},
        errors_=(404,),
    )
    def post(self, request, id):
        data = validate(CreateGuichetResourceInput, request.data)
        resource = services.add_guichet_resource(id, data["title"], data["document_id"], self.auth.user_id, data["kind"])
        return Response({"data": resource}, status=201)


class GuichetResourceItemView(ApiView):
    required_permission = "guichet:manage"

    @api_doc(
        tag=s.TAG_GUICHETS,
        operation_id="guichetsRemoveResource",
        summary="Retirer une ressource documentaire d'un guichet",
        description=(
            "Permission `guichet:manage`. Supprime le lien ressource-guichet (audit `guichet.resource_removed`) ; le "
            "document televerse reste conserve pour la tracabilite. Aucun corps de reponse."
        ),
        parameters=[
            OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du guichet."),
            OpenApiParameter("resource_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la ressource."),
        ],
        request=None,
        responses={204: OpenApiResponse(description="Ressource retiree.")},
        errors_=(404,),
    )
    def delete(self, request, id, resource_id):
        services.remove_guichet_resource(id, resource_id, self.auth.user_id)
        return Response(status=204)

    @api_doc(
        tag=s.TAG_GUICHETS,
        operation_id="guichetsUpdateResource",
        summary="Changer le type d'une ressource (TDR ou autre document)",
        description=(
            "Permission `guichet:manage`. `kind=TDR` marque la ressource comme termes de reference officiels du "
            "guichet : le site public affiche alors le bouton « Telecharger le TDR » (document PUBLIC et sain). "
            "Audit `guichet.resource_kind_changed`."
        ),
        parameters=[
            OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du guichet."),
            OpenApiParameter("resource_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la ressource."),
        ],
        request=UpdateGuichetResourceInput,
        responses={200: envelope(s.GuichetResourceSchema)},
        errors_=(404,),
    )
    def patch(self, request, id, resource_id):
        data = validate(UpdateGuichetResourceInput, request.data)
        return Response({"data": services.set_guichet_resource_kind(id, resource_id, data["kind"], self.auth.user_id)})


class GuichetResourceDownloadView(ApiView):
    """Ressource PUBLIC d'un guichet public : telechargeable sans session ni jeton."""

    public = True
    anonymous_rate_limit = (30, 60)

    @api_doc(
        tag=s.TAG_GUICHETS,
        operation_id="guichetsDownloadResource",
        summary="Telecharger une ressource publique d'un guichet",
        description=(
            "Public, 30 requetes/min/IP. Uniquement pour un guichet ACTIVE et un document de "
            "confidentialite PUBLIC ayant passe l'analyse antivirale ; 404 dans tous les autres cas. Reponse binaire "
            "(type MIME reel du document), `Content-Disposition: attachment` avec le nom d'origine, "
            "`X-Content-Type-Options: nosniff`. L'URL est fournie par `resources[].downloadUrl` du detail du guichet."
        ),
        parameters=[
            OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID du guichet."),
            OpenApiParameter("resource_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de la ressource."),
        ],
        responses={
            (200, "application/octet-stream"): OpenApiResponse(OpenApiTypes.BINARY, description="Contenu dechiffre du document."),
        },
        errors_=(404,),
    )
    def get(self, request, id, resource_id):
        data, document = services.get_public_resource_file(id, resource_id)
        response = HttpResponse(data, status=200, content_type=document.mime_type)
        response["Content-Disposition"] = (
            f"attachment; filename=\"{quote(document.original_name, safe='-_.!~*()')}\"; "
            f"filename*=UTF-8''{quote(document.original_name, safe='')}"
        )
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "public, max-age=300"
        return response


class UniversityListView(PublicReadView):
    required_permission = {"POST": "university:manage"}

    @api_doc(
        tag=s.TAG_UNIVERSITIES,
        operation_id="universitesList",
        summary="Lister les universites partenaires",
        description="Public ; 120 requetes/min/IP.",
        responses={200: envelope(s.UniversityListItem, many=True)},
    )
    def get(self, request):
        return Response({"data": services.list_universities()})

    @api_doc(
        tag=s.TAG_UNIVERSITIES,
        operation_id="universitesCreate",
        summary="Creer une universite partenaire",
        description="Permission `university:manage`.",
        request=CreateUniversityInput,
        responses={201: OpenApiResponse(envelope(s.UniversitySchema), description="Universite creee.")},
    )
    def post(self, request):
        data = validate(CreateUniversityInput, request.data)
        return Response({"data": services.create_university(dict(data), self.auth.user_id)}, status=201)


class UniversityDetailView(ApiView):
    required_permission = "university:manage"

    @api_doc(
        tag=s.TAG_UNIVERSITIES,
        operation_id="universitesUpdate",
        summary="Modifier une fiche université",
        description=(
            "KYU-UNI-05 : permission `university:manage` (administrateur). Seuls les champs fournis sont modifiés ; "
            "état avant/après inscrit au journal d'audit (`university.update`). Le statut de vérification "
            "(VERIFIED/PENDING/REJECTED) n'est pas modifiable ici : il relève du vérificateur KYU."
        ),
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'université.")],
        request=UpdateUniversityInput,
        responses={200: envelope(s.UniversitySchema)},
        errors_=(404,),
    )
    def patch(self, request, id):
        data = validate(UpdateUniversityInput, request.data)
        if "registrar_contacts" in data:
            data["registrar_contacts"] = [dict(c) for c in data["registrar_contacts"]]
        return Response({"data": services.update_university(id, dict(data), self.auth.user_id)})


class HubListView(PublicReadView):
    required_permission = {"POST": "hub:manage"}

    @api_doc(
        tag=s.TAG_UNIVERSITIES,
        operation_id="hubsList",
        summary="Lister les hubs actifs",
        description="Hubs au statut ACTIVE uniquement. Public ; 120 requetes/min/IP.",
        responses={200: envelope(s.HubListItem, many=True)},
    )
    def get(self, request):
        return Response({"data": services.list_hubs()})

    @api_doc(
        tag=s.TAG_UNIVERSITIES,
        operation_id="hubsCreate",
        summary="Creer un hub",
        description="Permission `hub:manage`. Le hub est cree au statut DRAFT.",
        request=CreateHubInput,
        responses={201: OpenApiResponse(envelope(s.HubSchema), description="Hub cree (statut DRAFT).")},
    )
    def post(self, request):
        data = validate(CreateHubInput, request.data)
        return Response({"data": services.create_hub(dict(data), self.auth.user_id)}, status=201)


class HomeStatsView(ApiView):
    public = True
    anonymous_rate_limit = PUBLIC_READ_LIMIT

    @api_doc(
        tag=s.TAG_REPORTING,
        operation_id="statsHome",
        summary="Statistiques publiques de la page d'accueil",
        description="Section 17.1 : indicateurs agreges publics. Public ; 120 requetes/min/IP.",
        responses={200: envelope(s.HomeStats)},
    )
    def get(self, request):
        return Response({"data": services.get_public_home_stats()})
