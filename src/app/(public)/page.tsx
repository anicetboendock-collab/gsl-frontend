import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { serverApi, type ArticleSummary, type GuichetSummary } from "@/lib/server-api";
import { pageMetadata } from "@/lib/seo";
import { FORMS } from "@/lib/public-links";
import { CtaLink, CtaRow, FigureTable, Note, Prose, PullQuote, Section } from "@/components/public/ui";
import { LatticeCorner, PatternStrip } from "@/components/public/illustrations";
import { HeroVisual } from "@/components/public/hero-visual";
import { HomeAudienceCards } from "@/components/public/home-audience-cards";
import { ChainSteps } from "@/components/public/chain-steps";
import { GuichetsMarquee } from "@/components/public/guichets-marquee";
import { ElleFournitHomeBanner } from "@/components/elle-fournit/home-banner";
import { ReserveHomeBanner } from "@/components/guichet-brevets/reserve-home-banner";
import { Watermark } from "@/components/public/visuels";
import { HomeALaUne } from "@/components/public/home-a-la-une";

/** Fiche B1 « Accueil » du dossier développeur v7.5. */
export const metadata: Metadata = {
  ...pageMetadata({
    title: "Produire ici ce que nous achetons ailleurs",
    description:
      "Génération Contenu Local relie les besoins des grandes entreprises, la recherche des universités congolaises et l'énergie des jeunes entrepreneurs, pour que la RDC fabrique enfin ce qu'elle importe.",
    path: "/",
  }),
  title: { absolute: "Génération Contenu Local : Produire ici ce que nous achetons ailleurs" },
};

const STEPS = [
  {
    title: "Un besoin réel",
    text: "Une entreprise dépose un « verrou » : un produit ou un service qu'elle importe et achèterait localement.",
  },
  {
    title: "Une solution congolaise",
    text: "Un étudiant-chercheur, une MPME ou un partenaire technologique développe la solution, avec l'encadrement d'une université et de l'entreprise.",
  },
  {
    title: "Une validation",
    text: "Le Jury Spécial évalue la solution sous l'angle des affaires, puis elle est éprouvée en conditions réelles.",
  },
  {
    title: "Un marché",
    text: "La solution débouche sur un contrat de sous-traitance, une embauche ou une nouvelle entreprise industrielle.",
  },
];

async function loadArticles(): Promise<ArticleSummary[]> {
  try {
    return (await serverApi<ArticleSummary[]>("/actualites")).slice(0, 3);
  } catch {
    return [];
  }
}

// Codes et intitules des guichets pour le bandeau defilant (absent si l'API ne repond pas).
async function loadGuichets(): Promise<GuichetSummary[]> {
  try {
    return await serverApi<GuichetSummary[]>("/guichets");
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const [articles, guichets] = await Promise.all([loadArticles(), loadGuichets()]);

  return (
    <>
      {/* Note GCL-SITE-2026-11-EF : bandeau pendant la période de candidature Elle Fournit (date contrôlée par le serveur). */}
      <ElleFournitHomeBanner />
      {/* Note GCL-SITE-2026-11-RIT : lancement de la Réserve des ingénieurs, du 30 novembre 2026 au 31 janvier 2027 inclus. */}
      <ReserveHomeBanner />
      <section className="tone-ink relative overflow-hidden">
        <LatticeCorner corner="top-left" className="h-[28rem] w-[28rem] text-ink-foreground/[0.05]" />
        <div className="container relative grid gap-12 pb-16 pt-14 sm:pb-20 sm:pt-20 lg:grid-cols-12 lg:items-center lg:gap-10 lg:pb-28 lg:pt-24">
          <div className="min-w-0 lg:col-span-7">
            <h1 className="font-display text-display-xl font-bold text-heading">
              Produire <span className="hl-underline text-sun">ici</span> ce que nous achetons ailleurs.
            </h1>
            <p className="mt-8 max-w-xl text-lg leading-relaxed text-muted-foreground sm:text-xl">
              Génération Contenu Local relie les besoins des grandes entreprises, la recherche des universités
              congolaises et l&apos;énergie des jeunes entrepreneurs, pour que la RDC fabrique enfin ce qu&apos;elle
              importe.
            </p>
            <CtaRow className="mt-10">
              <CtaLink href="/inscription" arrow>
                Rejoindre le Programme
              </CtaLink>
              <CtaLink href="/a-propos" variant="outline">
                Découvrir le Programme
              </CtaLink>
            </CtaRow>
          </div>
          <div aria-hidden className="relative lg:col-span-5">
            <div className="relative mx-auto aspect-[16/10] w-full rounded-lg ring-1 ring-ink-foreground/15 lg:aspect-[4/5] lg:max-w-md">
              <HeroVisual scene="territoire" />
            </div>
          </div>
        </div>
        <PatternStrip className="text-sun/90" />
      </section>

      <HomeALaUne />

      <Section title="Une loi, une opportunité">
        <Prose>
          <p>
            La Loi n° 26/017 relative à la sous-traitance et la Loi n° 26/018 relative au contenu local, toutes deux du
            30 juin 2026, imposent aux grandes entreprises de confier une part croissante de leurs commandes à des
            entreprises et à des compétences congolaises. La Loi n° 26/031 du 6 août 2026 donne un nouveau cadre à la
            recherche scientifique, technologique et à l&apos;innovation.
          </p>
        </Prose>
        <PullQuote className="mt-10">
          Génération Contenu Local met en œuvre ces lois sur le terrain : chaque besoin d&apos;importation devient un sujet
          de recherche, une MPME, un emploi.
        </PullQuote>
      </Section>

      <Section title="Vous êtes…" muted layout="stack">
        <HomeAudienceCards />
      </Section>

      <Section title="Comment ça marche" layout="stack">
        <ChainSteps steps={STEPS} />
      </Section>

      <Section title="12 guichets sectoriels" tone="white" bleed={<GuichetsMarquee guichets={guichets} />}>
        <Prose>
          <p>
            Mines, énergie, agro-industrie, santé, BTP, numérique, défense… Les sujets de recherche et les
            opportunités pour les MPME sont organisés autour de 12 guichets sectoriels.
          </p>
        </Prose>
        <CtaRow className="mt-8">
          <CtaLink href="/guichets" arrow>
            Voir les guichets
          </CtaLink>
        </CtaRow>
      </Section>

      <Section
        title="Nos ambitions à cinq ans"
        tone="ink"
        layout="stack"
        watermark={<Watermark name="carte-rdc" opacity={0.055} className="-right-16 top-1/2 w-[32rem] -translate-y-1/2" />}
      >
        <FigureTable
          caption="Nos ambitions à cinq ans (projections)"
          rows={[
            { figure: "520 à 1 610", label: "MPME créées ou renforcées" },
            { figure: "8 320 à 25 760", label: "emplois" },
            { figure: "100", label: "technologies étrangères transférées" },
          ]}
        />
        <Note className="mt-6">Projections du Programme selon trois scénarios, et non résultats acquis.</Note>
      </Section>

      <Section title="Gratuit pour les étudiants, les chercheurs et les MPME" tone="malachite">
        <LatticeCorner corner="bottom-right" className="h-80 w-80 text-malachite/15" />
        <p className="relative max-w-[42ch] font-display text-xl font-semibold leading-snug text-foreground sm:text-2xl">
          L&apos;inscription, le Parcours MPME, le Campus Tour et les bootcamps sont gratuits. Personne n&apos;est autorisé
          à vous demander de l&apos;argent au nom du Programme.
        </p>
      </Section>

      <Section title="Actualités" layout="stack">
        {articles.length === 0 ? (
          <Prose>
            <p>Les premières actualités du Programme seront publiées ici.</p>
          </Prose>
        ) : (
          <ul className="grid gap-5 md:grid-cols-3">
            {articles.map((article) => (
              <li key={article.id} className="min-w-0">
                <Link
                  href={`/actualites/${article.slug}`}
                  className="focus-ring group relative flex h-full flex-col rounded-lg border border-border bg-surface p-6 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-foreground/25 hover:shadow-[0_18px_40px_-22px_rgba(28,28,28,0.35)]"
                >
                  {article.category && (
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-kicker">{article.category.name}</span>
                  )}
                  <h3 className="mt-3 font-display text-xl font-bold leading-snug text-foreground">{article.title}</h3>
                  {article.excerpt && <p className="mt-2 line-clamp-3 text-[0.9375rem] text-muted-foreground">{article.excerpt}</p>}
                  <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-semibold text-heading">
                    Lire{" "}
                    <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <CtaRow className="mt-10">
          <CtaLink href={FORMS.newsletterActualites} variant="outline">
            Recevoir les actualités par courriel
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
