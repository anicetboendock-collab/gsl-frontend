import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { pageMetadata } from "@/lib/seo";
import { serverApi, ServerApiNotFound, type ArticleSummary } from "@/lib/server-api";
import { CtaLink, CtaRow, PageHero, Prose, Section } from "@/components/public/ui";

/**
 * Lecture d'un article d'actualité publié (demande du 19 novembre 2026 : « publier une première actualité le jour de
 * l'ouverture »). Les cartes de la section « Actualités » de la page d'accueil mènent ici ; seule la liste /actualites
 * reste redirigée vers /appels-d-offres (next.config.ts, note GCL-SITE-2026-11-AO). Seuls les articles au statut
 * « Publié » sont servis par l'API (/api/v1/actualites/<slug>) ; brouillon, modération ou archive : 404. Les articles
 * sont rédigés et publiés depuis Administration > Actualités.
 */
type Params = Promise<{ slug: string }>;

async function loadArticle(slug: string): Promise<ArticleSummary | null> {
  try {
    return await serverApi<ArticleSummary>(`/actualites/${encodeURIComponent(slug)}`);
  } catch (error) {
    if (error instanceof ServerApiNotFound) return null;
    throw error;
  }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const article = await loadArticle(slug);
  if (!article) return { title: "Article introuvable", robots: { index: false } };
  return pageMetadata({
    title: article.title,
    description: article.excerpt || `Actualités du Programme Génération Contenu Local : ${article.title}.`,
    path: `/actualites/${article.slug}`,
  });
}

export default async function ArticlePage({ params }: { params: Params }) {
  const { slug } = await params;
  const article = await loadArticle(slug);
  if (!article) notFound();

  const paragraphs = article.content.split(/\n{2,}/).filter((p) => p.trim().length > 0);
  const publishedDate = article.publishedAt
    ? new Date(article.publishedAt).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Africa/Kinshasa",
      })
    : null;

  return (
    <article data-testid="article-actualite">
      <PageHero
        eyebrow={article.category?.name ?? "Actualités"}
        title={article.title}
        lead={article.excerpt || undefined}
      >
        {publishedDate && (
          <p className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <CalendarDays aria-hidden className="h-4 w-4" /> Publié le {publishedDate}
          </p>
        )}
      </PageHero>

      <Section layout="stack">
        <Prose>
          {paragraphs.length > 0 ? (
            paragraphs.map((paragraph, i) => (
              <p key={i} className="whitespace-pre-line">
                {paragraph}
              </p>
            ))
          ) : (
            <p className="whitespace-pre-line">{article.content}</p>
          )}
        </Prose>
        <CtaRow className="mt-10">
          <CtaLink href="/" variant="outline">
            Retour à l&apos;accueil
          </CtaLink>
        </CtaRow>
      </Section>
    </article>
  );
}
