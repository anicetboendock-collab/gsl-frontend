/** Liste publique des actualités (cahier des charges §4.1 : liste et détail par catégorie). Fonctions pures. */
import type { ArticleSummary } from "@/lib/server-api";
import { slugify } from "@/lib/slugify";

/**
 * Adresse de la liste : /actualites reste redirigée vers /appels-d-offres (note GCL-SITE-2026-11-AO, next.config.ts).
 */
export const ACTUALITES_LISTE_PATH = "/actualites/toutes";

export const categorieHref = (slug: string) => `${ACTUALITES_LISTE_PATH}?categorie=${encodeURIComponent(slug)}`;

export interface ArticleCategory {
  slug: string;
  name: string;
  count: number;
}

const categorySlug = (article: ArticleSummary): string => (article.category?.name ? slugify(article.category.name) : "");

export function articleCategories(articles: ArticleSummary[]): ArticleCategory[] {
  const found = new Map<string, ArticleCategory>();
  for (const article of articles) {
    const slug = categorySlug(article);
    if (!slug) continue;
    const entry = found.get(slug);
    if (entry) entry.count += 1;
    else found.set(slug, { slug, name: article.category!.name, count: 1 });
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

const time = (article: ArticleSummary): number => {
  const value = article.publishedAt ? Date.parse(article.publishedAt) : Number.NaN;
  return Number.isNaN(value) ? 0 : value;
};

/** Articles d'une catégorie (toutes si `categorie` est vide), du plus récent au plus ancien. */
export function listArticles(articles: ArticleSummary[], categorie = ""): ArticleSummary[] {
  return articles.filter((a) => !categorie || categorySlug(a) === categorie).sort((a, b) => time(b) - time(a));
}

/** Autres articles de la même catégorie, les plus récents d'abord. */
export function relatedArticles(articles: ArticleSummary[], current: ArticleSummary, max = 3): ArticleSummary[] {
  const slug = categorySlug(current);
  if (!slug) return [];
  return listArticles(articles, slug)
    .filter((a) => a.slug !== current.slug)
    .slice(0, max);
}

export function formatArticleDate(value: string | null): string | null {
  if (!value || Number.isNaN(Date.parse(value))) return null;
  return new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Kinshasa" });
}
