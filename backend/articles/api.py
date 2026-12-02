"""
Routes /api/v1/actualites — meme contrat que l'ancienne API Node
(reponses, codes, limites de debit, validations Zod de `modules/articles/schemas.ts`).
"""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse
from rest_framework import serializers
from rest_framework.response import Response

from articles import schemas as s
from articles import services
from core.openapi import api_doc, envelope
from core.validators import validate
from core.views import ApiView
from problems.api import PUBLIC_READ_LIMIT, PublicGetView, StrictCharField, StrictUUIDField


class CreateArticleInput(serializers.Serializer):
    title = StrictCharField(min_length=5, max_length=220)
    excerpt = StrictCharField(max_length=400, required=False, allow_blank=True)
    content = StrictCharField(min_length=20, max_length=50000)
    category_id = StrictUUIDField(required=False)
    tags = serializers.ListField(child=StrictCharField(max_length=50, allow_blank=True), max_length=15, required=False)
    cover_image_document_id = StrictUUIDField(required=False)


class ArticleStatusInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=["PUBLISHED", "ARCHIVED", "MODERATION"])


class ArticleListView(PublicGetView):
    required_permission = {"POST": "article:create"}

    @api_doc(
        tag=s.TAG_ARTICLES,
        operation_id="actualitesList",
        summary="Lister les actualites",
        description=(
            "Par defaut : articles PUBLISHED, filtrables par `category` (slug). Avec `admin=true` et la permission "
            "`article:moderate` (session facultative), tous les articles quel que soit leur statut. 120 requetes/min/IP."
        ),
        parameters=[
            OpenApiParameter("category", str, description="Slug de categorie."),
            OpenApiParameter("admin", str, enum=["true", "false"], description="`true` : vue de moderation."),
        ],
        responses={200: envelope(s.ArticleWithRelations, many=True)},
    )
    def get(self, request):
        admin = request.query_params.get("admin") == "true"
        if admin and self.auth and self.auth.has("article:moderate"):
            return Response({"data": services.list_all_articles_for_admin()})
        category = request.query_params.get("category") or None
        return Response({"data": services.list_published_articles(category)})

    @api_doc(
        tag=s.TAG_ARTICLES,
        operation_id="actualitesCreate",
        summary="Creer un article",
        description="Permission `article:create`. L'article est cree au statut DRAFT ; son slug est derive du titre.",
        request=CreateArticleInput,
        responses={201: OpenApiResponse(envelope(s.ArticleSchema), description="Article cree (statut DRAFT).")},
        errors_=(404,),
    )
    def post(self, request):
        data = validate(CreateArticleInput, request.data)
        return Response({"data": services.create_article(self.auth.user_id, data)}, status=201)


class ArticleDetailView(ApiView):
    """Le segment s'appelle `id` mais porte le slug public de l'article (contrainte de nommage Next.js conservee)."""

    public = True
    anonymous_rate_limit = PUBLIC_READ_LIMIT

    @api_doc(
        tag=s.TAG_ARTICLES,
        operation_id="actualitesRetrieve",
        summary="Detail d'un article publie (par slug)",
        description=(
            "Le segment `{id}` recoit le **slug** public de l'article (nommage herite). Article PUBLISHED uniquement. "
            "Public ; 120 requetes/min/IP."
        ),
        parameters=[OpenApiParameter("id", str, OpenApiParameter.PATH, description="Slug public de l'article.")],
        responses={200: envelope(s.ArticleWithRelations)},
        errors_=(404,),
    )
    def get(self, request, id):
        return Response({"data": services.get_published_article_by_slug(id)})


class ArticleStatusView(ApiView):
    required_permission = "article:moderate"

    @api_doc(
        tag=s.TAG_ARTICLES,
        operation_id="actualitesSetStatus",
        summary="Changer le statut d'un article (moderation)",
        description="Permission `article:moderate`.",
        parameters=[OpenApiParameter("id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="UUID de l'article.")],
        request=ArticleStatusInput,
        responses={200: envelope(s.ArticleSchema)},
        errors_=(404, 409),
    )
    def post(self, request, id):
        status = validate(ArticleStatusInput, request.data)["status"]
        return Response({"data": services.set_article_status(id, status, self.auth.user_id)})
