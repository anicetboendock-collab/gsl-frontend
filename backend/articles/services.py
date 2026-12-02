"""
Actualites/articles editoriaux : creation (article:create), moderation
(article:moderate), consultation publique (article:read-published).

Portage fidele de l'ancien `src/modules/articles/service.ts`.
"""
import re
import unicodedata
import uuid

from django.db import transaction
from django.utils import timezone

from articles.models import Article, ArticleCategory
from core.audit import write_audit_log
from core.enums import ArticleStatus
from core.errors import ConflictError, NotFoundError
from core.serialization import model_dict

NOT_FOUND_MESSAGE = "Article introuvable."
PUBLIC_LIST_LIMIT = 50


def slugify(value: str) -> str:
    """Port de `src/lib/slugify.ts` : NFD, suppression des diacritiques, minuscules, separateurs en tirets."""
    decomposed = unicodedata.normalize("NFD", value)
    without_marks = re.sub(r"[̀-ͯ]", "", decomposed)
    dashed = re.sub(r"[^a-z0-9]+", "-", without_marks.lower())
    return re.sub(r"(^-|-$)", "", dashed)


def _serialize(article: Article) -> dict:
    data = model_dict(article)
    data["category"] = model_dict(article.category) if article.category_id else None
    data["author"] = {"full_name": article.author.full_name}
    return data


def _with_relations(qs):
    return qs.select_related("category", "author")


def create_article(author_id: str, data: dict) -> dict:
    category_id = data.get("category_id")
    if category_id and not ArticleCategory.objects.filter(id=category_id).exists():
        # L'ancienne API echouait ici en 500 (cle etrangere) ; on renvoie un 404 explicite.
        raise NotFoundError("Categorie introuvable.")

    base_slug = slugify(data["title"])
    slug = base_slug
    suffix = 1
    while Article.objects.filter(slug=slug).exists():
        suffix += 1
        slug = f"{base_slug}-{suffix}"

    with transaction.atomic():
        article = Article.objects.create(
            title=data["title"],
            slug=slug,
            excerpt=data.get("excerpt"),
            content=data["content"],
            category_id=category_id,
            tags=data.get("tags"),
            cover_image_document_id=data.get("cover_image_document_id"),
            author_id=author_id,
            status=ArticleStatus.DRAFT,
        )
        write_audit_log(user_id=author_id, action="article.create", resource_type="Article", resource_id=article.id)
    return model_dict(article)


def set_article_status(article_id: str, status: str, actor_id: str) -> dict:
    try:
        aid = uuid.UUID(str(article_id))
    except ValueError:
        aid = None
    article = Article.objects.filter(id=aid).first() if aid else None
    if not article:
        raise NotFoundError(NOT_FOUND_MESSAGE)
    if status == ArticleStatus.PUBLISHED and article.status == ArticleStatus.PUBLISHED:
        raise ConflictError("Article deja publie.")

    before_status = article.status
    with transaction.atomic():
        article.status = status
        if status == ArticleStatus.PUBLISHED:
            article.published_at = timezone.now()
        article.save(update_fields=["status", "published_at", "updated_at"])
        write_audit_log(
            user_id=actor_id,
            action="article.status_change",
            resource_type="Article",
            resource_id=article.id,
            before={"status": before_status},
            after={"status": status},
        )
    return model_dict(article)


def list_published_articles(category_slug: str | None = None) -> list[dict]:
    qs = Article.objects.filter(status=ArticleStatus.PUBLISHED)
    if category_slug:
        qs = qs.filter(category__slug=category_slug)
    qs = _with_relations(qs).order_by("-published_at")[:PUBLIC_LIST_LIMIT]
    return [_serialize(a) for a in qs]


def get_published_article_by_slug(slug: str) -> dict:
    article = _with_relations(Article.objects.filter(slug=slug, status=ArticleStatus.PUBLISHED)).first()
    if not article:
        raise NotFoundError(NOT_FOUND_MESSAGE)
    return _serialize(article)


def list_all_articles_for_admin() -> list[dict]:
    return [_serialize(a) for a in _with_relations(Article.objects.all()).order_by("-created_at")]
