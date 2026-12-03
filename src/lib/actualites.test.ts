import { describe, expect, it } from "vitest";
import type { ArticleSummary } from "@/lib/server-api";
import { articleCategories, categorieHref, formatArticleDate, listArticles, relatedArticles } from "./actualites";

const article = (slug: string, publishedAt: string | null, category: string | null): ArticleSummary => ({
  id: slug,
  slug,
  title: slug,
  excerpt: null,
  content: "",
  publishedAt,
  author: null,
  category: category ? { name: category } : null,
});

const articles = [
  article("ancien", "2026-01-01T00:00:00Z", "Événements"),
  article("recent", "2026-11-01T00:00:00Z", "Événements"),
  article("sans-date", null, "Programme"),
  article("sans-categorie", "2026-06-01T00:00:00Z", null),
];

describe("actualités", () => {
  it("recense les catégories présentes, sans en inventer", () => {
    expect(articleCategories(articles)).toEqual([
      { slug: "evenements", name: "Événements", count: 2 },
      { slug: "programme", name: "Programme", count: 1 },
    ]);
    expect(articleCategories([])).toEqual([]);
  });

  it("filtre et trie du plus récent au plus ancien", () => {
    expect(listArticles(articles).map((a) => a.slug)).toEqual(["recent", "sans-categorie", "ancien", "sans-date"]);
    expect(listArticles(articles, "evenements").map((a) => a.slug)).toEqual(["recent", "ancien"]);
    expect(listArticles(articles, "inconnue")).toEqual([]);
  });

  it("propose les autres articles de la même catégorie", () => {
    expect(relatedArticles(articles, articles[1]!).map((a) => a.slug)).toEqual(["ancien"]);
    expect(relatedArticles(articles, articles[3]!)).toEqual([]);
  });

  it("formate l'adresse et la date", () => {
    expect(categorieHref("evenements")).toBe("/actualites/toutes?categorie=evenements");
    expect(formatArticleDate("2026-11-01T10:00:00Z")).toBe("1 novembre 2026");
    expect(formatArticleDate(null)).toBeNull();
    expect(formatArticleDate("x")).toBeNull();
  });
});
