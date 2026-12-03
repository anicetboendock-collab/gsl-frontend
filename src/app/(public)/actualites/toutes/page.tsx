import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { serverApi, type ArticleSummary } from "@/lib/server-api";
import { ACTUALITES_LISTE_PATH, articleCategories, categorieHref, formatArticleDate, listArticles } from "@/lib/actualites";
import { FORMS } from "@/lib/public-links";
import { CtaLink, CtaRow, PageHero, Section } from "@/components/public/ui";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";
import { cn } from "@/lib/cn";
import { CourrielNote } from "@/components/public/service-notices";

/**
 * Liste de toutes les actualités publiées, filtrable par catégorie (cahier des charges §4.1). Adresse distincte de
 * /actualites, qui reste redirigée vers /appels-d-offres. Mêmes données que la section « Actualités » de l'accueil
 * (GET /actualites), le filtre porte sur la liste reçue.
 */
export const metadata: Metadata = pageMetadata({
  title: "Toutes les actualités",
  description: "Les actualités publiées par le Programme Génération Contenu Local, classées par catégorie.",
  path: ACTUALITES_LISTE_PATH,
});

const CHIP = "focus-ring inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium";

export default async function ActualitesPage({ searchParams }: { searchParams: Promise<{ categorie?: string | string[] }> }) {
  const { categorie: raw } = await searchParams;
  const categorie = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  // `null` : l'API n'a pas répondu (à ne pas confondre avec « aucune actualité publiée »).
  const articles = await serverApi<ArticleSummary[]>("/actualites").catch(() => null);
  const categories = articleCategories(articles ?? []);
  const shown = listArticles(articles ?? [], categorie);
  const filters = [{ slug: "", name: "Toutes", href: ACTUALITES_LISTE_PATH }, ...categories.map((c) => ({ ...c, href: categorieHref(c.slug) }))];

  return (
    <>
      <PageHero title="Toutes les actualités" lead="Les publications du Programme Génération Contenu Local." />

      <Section layout="stack">
        {categories.length > 0 && (
          <nav aria-label="Catégories d'actualités" className="mb-8">
            <ul className="flex flex-wrap gap-2">
              {filters.map((filter) => {
                const active = filter.slug === categorie;
                return (
                  <li key={filter.slug || "toutes"}>
                    <Link
                      href={filter.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(CHIP, active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface hover:border-primary")}
                    >
                      {filter.name}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}

        {!articles ? (
          <ServiceUnavailable>Les actualités sont momentanément indisponibles.</ServiceUnavailable>
        ) : shown.length === 0 ? (
          <p className="max-w-3xl text-base text-foreground/90">
            {categorie ? "Aucune actualité publiée dans cette catégorie." : "Les premières actualités du Programme seront publiées ici."}
          </p>
        ) : (
          <ul className="grid gap-5 md:grid-cols-3">
            {shown.map((article) => {
              const date = formatArticleDate(article.publishedAt);
              return (
                <li key={article.id} className="min-w-0" data-article={article.slug}>
                  <Link
                    href={`/actualites/${article.slug}`}
                    className="focus-ring group flex h-full flex-col rounded-lg border border-border bg-surface p-6 transition-colors hover:border-foreground/25"
                  >
                    {article.category && (
                      <span className="text-xs font-semibold uppercase tracking-[0.12em] text-kicker">{article.category.name}</span>
                    )}
                    <h2 className="mt-3 font-display text-xl font-bold leading-snug text-foreground group-hover:underline">
                      {article.title}
                    </h2>
                    {article.excerpt && <p className="mt-2 line-clamp-3 text-[0.9375rem] text-muted-foreground">{article.excerpt}</p>}
                    {date && <p className="mt-auto pt-5 text-sm text-muted-foreground">Publié le {date}</p>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        <CtaRow className="mt-10">
          <CtaLink href={FORMS.newsletterActualites} variant="outline">
            Recevoir les actualités par courriel
          </CtaLink>
          <CtaLink href="/agenda" variant="outline">
            Agenda des événements
          </CtaLink>
        </CtaRow>
        <CourrielNote objet="lettre" className="mt-4" />
      </Section>
    </>
  );
}
