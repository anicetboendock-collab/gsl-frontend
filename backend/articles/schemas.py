"""Schemas de reponse OpenAPI des routes /actualites (documentation uniquement, jamais utilises pour rendre)."""
from rest_framework import serializers

from articles.models import Article, ArticleCategory
from core.openapi import doc_serializer, model_schema

TAG_ARTICLES = "Actualites"

HELP = {"tags": "Liste de mots-cles (chaines), ou null."}

ArticleSchema = model_schema(Article, "Article", help_texts=HELP, doc="Article (sans relations).")
ArticleCategorySchema = model_schema(ArticleCategory, "ArticleCategory", doc="Categorie d'article.")
ArticleAuthor = doc_serializer("ArticleAuthor", {"full_name": serializers.CharField()})
ArticleWithRelations = model_schema(
    Article,
    "ArticleWithRelations",
    help_texts=HELP,
    extra={"category": ArticleCategorySchema(allow_null=True), "author": ArticleAuthor()},
    doc="Article avec sa categorie et le nom de son auteur.",
)
