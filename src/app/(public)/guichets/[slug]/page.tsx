import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft, Building2, Calendar, Download, FileText, LogIn } from "lucide-react";
import { serverApi, ServerApiNotFound, type GuichetDetail } from "@/lib/server-api";
import { fileTypeLabel, formatFileSize } from "@/lib/file-format";
import { pageMetadata } from "@/lib/seo";
import { contactHref } from "@/lib/public-links";
import { Callout, CtaRow, Section } from "@/components/public/ui";
import { ECOUTE_PAGE_PATH } from "@/lib/ecoute";
import { PatternStrip } from "@/components/public/illustrations";
import { HeroVisual } from "@/components/public/hero-visual";
import { DeposerVerrouLink } from "@/components/public/deposer-verrou-link";
import { GuichetDocuments, GuichetFacts, guichetAnchor } from "@/components/guichets/guichet-presentation";
// Analyse du 9 novembre 2026 : chaine besoin-capacite du guichet et signalement d'une fiche.
import { GuichetChaineSections } from "@/components/fiches/guichet-chaine";
import { signalerHref, type GuichetChaine } from "@/lib/fiches";
import { GuichetApercu } from "@/components/guichets/guichet-apercu";
import { isSensitiveGuichet, publicResources } from "@/lib/guichets-public";

/**
 * Fiche d'un guichet sectoriel, coherente avec la fiche B14 : presentation, tableau des trois
 * documents et leurs boutons, puis la liste des verrous publies (appel a problematiques).
 */

// Anciens sigles de la plateforme (Partie A, section 4) ; la redirection 301 est aussi declaree
// dans next.config.ts, celle-ci couvre un acces direct au rendu de la page.
const OLD_SLUGS: Record<string, string> = {
  "gcl-acba": "gcl-ceida",
  "gcl-ssgh": "gcl-sece",
  "gcl-msps": "gcl-smap",
  "gcl-trevt": "gcl-hgtt",
  "gcl-ihge": "gcl-gic",
  "gcl-wash": "gcl-hcrc",
};

// Guichet « Santé numérique, santé mentale et résilience communautaire » : lien vers la cellule d'écoute.
const HCRC_CODE = "GCL-HCRC";

function excerpt(text: string, max = 240): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max).trimEnd()}…` : clean;
}

interface Props {
  params: Promise<{ slug: string }>;
}

async function loadGuichet(slug: string) {
  try {
    return await serverApi<GuichetDetail>(`/guichets/${encodeURIComponent(slug)}`);
  } catch (error) {
    if (error instanceof ServerApiNotFound) return null;
    throw error;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const guichet = OLD_SLUGS[slug] ? null : await loadGuichet(slug);
  if (!guichet) return { title: "Guichet introuvable", robots: { index: false } };
  return pageMetadata({
    title: `${guichet.code} · ${guichet.name}`,
    description: guichet.description.slice(0, 300),
    path: `/guichets/${guichet.slug}`,
  });
}

export default async function GuichetDetailPage({ params }: Props) {
  const { slug } = await params;
  if (OLD_SLUGS[slug]) permanentRedirect(`/guichets/${OLD_SLUGS[slug]}`);
  const guichet = await loadGuichet(slug);
  if (!guichet) notFound();

  const sensitive = isSensitiveGuichet(guichet);
  const downloadable = publicResources(guichet);
  // Chaine du besoin a la capacite (GET /fiches/guichets/<slug>) ; indisponible : la fiche B14 reste affichee seule.
  const chaine = await serverApi<GuichetChaine>(`/fiches/guichets/${encodeURIComponent(guichet.slug)}`).catch(() => null);

  return (
    <>
      <section className="relative overflow-hidden bg-background">
        <div className="container grid gap-10 pb-14 pt-10 sm:pb-20 sm:pt-14 lg:grid-cols-12 lg:gap-14">
          <div className="min-w-0 lg:col-span-8 xl:col-span-7">
            <Link
              href={`/guichets#${guichetAnchor(guichet.code)}`}
              className="focus-ring group inline-flex min-h-11 items-center gap-1.5 rounded text-sm font-semibold text-muted-foreground hover:text-heading"
            >
              <ArrowLeft aria-hidden className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-1" /> Les 12
              guichets sectoriels
            </Link>
            <h1 className="mt-6 font-display text-display-lg font-bold text-heading">
              {guichet.code} · {guichet.name}
            </h1>
            {guichet.englishName && (
              <p lang="en" className="mt-4 text-xl italic text-muted-foreground">
                {guichet.englishName}
              </p>
            )}
          </div>
          <div aria-hidden className="relative hidden min-h-[16rem] lg:col-span-4 lg:block xl:col-span-5">
            <HeroVisual scene="industrie" />
          </div>
        </div>
        <PatternStrip className="text-mark" />
      </section>

      <Section>
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-6">
            <GuichetFacts guichet={guichet} />
          </div>
          <div className="min-w-0 lg:col-span-6">
            <GuichetDocuments guichet={guichet} verrousHref="#verrous" />
          </div>
        </div>
        {/* Demande du 19 novembre 2026 : axe « Santé numérique et santé mentale » du guichet, lien vers la cellule d'écoute. */}
        {guichet.code === HCRC_CODE && (
          <div className="mt-12" data-testid="guichet-lien-ecoute">
            <Callout title="Santé mentale : la cellule d'écoute du Programme">
              <p>
                Ce guichet porte l&apos;axe « Santé numérique et santé mentale ». Pour les bénéficiaires du
                Programme, une cellule d&apos;écoute gratuite et confidentielle est déjà ouverte.
              </p>
              <p>
                <Link href={ECOUTE_PAGE_PATH} className="font-semibold text-primary underline underline-offset-4">
                  Santé mentale et bien-être : la cellule d&apos;écoute
                </Link>
              </p>
            </Callout>
          </div>
        )}
      </Section>

      {!sensitive && (
        <GuichetApercu
          guichet={guichet}
          resourceCount={downloadable.length}
          // Les axes du TDR sont déjà présentés par la fiche : ne pas les répéter.
          showSubGuichets={!chaine?.tdr?.sousGuichets.length}
        />
      )}

      {chaine && <GuichetChaineSections chaine={chaine} />}

      {downloadable.length === 0 ? (
        // Le bouton du TDR, plus haut, suffit quand il est la seule ressource publiée.
        !guichet.tdrDownloadUrl && (
        <Section title="Documents" muted>
          <p className="max-w-3xl text-base text-foreground/90">
            Aucune ressource n&apos;est disponible au téléchargement pour ce guichet pour le moment.
          </p>
        </Section>
        )
      ) : (
        <Section title="Documents" muted>
          <ul className="max-w-4xl divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {downloadable.map((resource) => {
              const details = resource.document
                ? [fileTypeLabel(resource.document.mimeType), formatFileSize(resource.document.sizeBytes)]
                    .filter(Boolean)
                    .join(" · ")
                : "";
              return (
                <li key={resource.id}>
                  <a
                    href={resource.downloadUrl!}
                    download
                    className="focus-ring group flex min-w-0 items-center gap-3 px-5 py-4 transition-colors hover:bg-surface-muted/60"
                  >
                    <FileText aria-hidden className="h-5 w-5 shrink-0 text-kicker" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-medium text-foreground group-hover:underline">
                        {resource.title}
                      </span>
                      {details && <span className="block text-xs text-muted-foreground">{details}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-heading">
                      <Download aria-hidden className="h-4 w-4" />
                      <span className="max-sm:sr-only">Télécharger</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      <Section id="verrous" title="Appel à problématiques (verrous)" layout="stack">
        {sensitive ? (
          <CtaRow>
            <Link
              href={contactHref("donneur-ordre")}
              className="focus-ring inline-flex min-h-11 items-center rounded-md bg-cta px-5 text-[0.9375rem] font-semibold text-cta-foreground transition-colors duration-200 hover:bg-cta-hover"
            >
              Appel à problématiques
            </Link>
          </CtaRow>
        ) : (
          <>
            {guichet.problems.length > 0 && (
              <ul className="grid gap-5 md:grid-cols-2">
                {guichet.problems.map((problem) => (
                  <li
                    key={problem.id}
                    className="relative flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-6 transition-[border-color,box-shadow] duration-200 hover:border-foreground/25 hover:shadow-[0_18px_40px_-22px_rgba(28,28,28,0.35)]"
                  >
                    <h3 className="font-display text-xl font-bold leading-snug text-foreground">{problem.title}</h3>
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Building2 aria-hidden className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 truncate">{problem.company.name}</span>
                    </p>
                    <p className="text-sm text-muted-foreground">{excerpt(problem.description)}</p>
                    {problem.deadline && (
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Calendar aria-hidden className="h-3.5 w-3.5" />
                        Échéance : {new Date(problem.deadline).toLocaleDateString("fr-FR")}
                      </p>
                    )}
                    <div className="mt-auto pt-2">
                      <Link
                        href={`/connexion?next=${encodeURIComponent(`/etudiant/problematiques/${problem.id}`)}`}
                        className="focus-ring inline-flex min-h-11 items-center gap-1.5 rounded text-sm font-semibold text-heading underline-offset-4 hover:underline"
                      >
                        <LogIn aria-hidden className="h-4 w-4" />
                        Se connecter pour proposer son mémoire
                      </Link>
                      <Link
                        href={signalerHref(`/guichets/${guichet.slug}`, { problemId: problem.id })}
                        className="focus-ring ml-4 inline-flex min-h-11 items-center rounded text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                      >
                        Signaler une erreur
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <CtaRow className="mt-8">
              <DeposerVerrouLink />
            </CtaRow>
          </>
        )}
      </Section>
    </>
  );
}
