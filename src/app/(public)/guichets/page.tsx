import type { Metadata } from "next";
import Link from "next/link";
import { serverApi, type GuichetSummary } from "@/lib/server-api";
import { pageMetadata } from "@/lib/seo";
import { ECOUTE_PAGE_PATH } from "@/lib/ecoute";
import { inscriptionHref } from "@/lib/public-links";
import { BulletList, CtaLink, CtaRow, H2, PageHero, Prose, Section } from "@/components/public/ui";
import { DeposerVerrouLink } from "@/components/public/deposer-verrou-link";
import { GuichetDocuments, GuichetFacts, guichetAnchor } from "@/components/guichets/guichet-presentation";
// Analyse du 9 novembre 2026 (§9) : date de mise a jour et besoins de chaque guichet.
import { formatDateFr, type GuichetFicheSummary } from "@/lib/fiches";
import { SideIllustration } from "@/components/public/visuels";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

/** Fiche B14 « Les 12 guichets sectoriels » : une ancre par guichet (/guichets#mvcs…). */
export const metadata: Metadata = pageMetadata({
  title: "Les 12 guichets sectoriels",
  description:
    "Chaque importation est un sujet de recherche, chaque sujet une entreprise possible. Les 12 guichets sectoriels regroupent les besoins réels des entreprises : les « verrous ».",
  path: "/guichets",
});

export default async function GuichetsPage() {
  // API injoignable : les textes de la fiche restent affichés, la liste est annoncée indisponible.
  const guichets = await serverApi<GuichetSummary[]>("/guichets").catch(() => null);
  const fiches = await serverApi<GuichetFicheSummary[]>("/fiches/guichets").catch(() => [] as GuichetFicheSummary[]);
  const ficheOf = (code: string) => fiches.find((f) => f.code === code);

  return (
    <>
      <PageHero
        title="Les 12 guichets sectoriels"
        lead="Chaque importation est un sujet de recherche, chaque sujet une entreprise possible."
      />

      <Section title="Guide de lecture" illustration={<SideIllustration name="carte-rdc" />}>
        <Prose>
          <p>
            <strong>Qu&apos;est-ce qu&apos;un guichet ?</strong> Un guichet regroupe, pour un grand secteur d&apos;activité, les
            besoins réels des entreprises (les « verrous ») : ce qu&apos;elles importent aujourd&apos;hui et achèteraient
            localement. Chaque verrou peut devenir un sujet de mémoire-projet d&apos;entreprise pour un étudiant-chercheur,
            ou une opportunité de marché pour une MPME.
          </p>
          <p>
            <strong>Ce que vous trouvez dans chaque guichet</strong> : une présentation du secteur (produits et services
            importés, exemples de sujets, filières concernées) et trois documents :
          </p>
        </Prose>
        <BulletList
          className="mt-4"
          items={[
            "Les termes de référence (TDR) du guichet, en PDF téléchargeable : contexte, objectifs, axes de recherche, profils recherchés, déroulement et règles du guichet ;",
            "L'appel à candidatures, destiné aux étudiants et chercheurs : conditions, pièces à fournir et lien vers le formulaire ;",
            "L'appel à problématiques, destiné aux entreprises : il les invite à déposer leurs verrous, c'est-à-dire les produits, services ou problèmes techniques qu'elles veulent résoudre localement. Les verrous publiés sont consultables sur la plateforme.",
          ]}
        />
        <Prose className="mt-4">
          <p>
            Toutes les filières sont concernées. Un même verrou mobilise souvent plusieurs disciplines : un ingénieur, un
            chimiste, un gestionnaire et un juriste peuvent travailler sur le même besoin.
          </p>
        </Prose>
      </Section>

      {!guichets && (
        <Section muted>
          <ServiceUnavailable>La liste des guichets est momentanément indisponible.</ServiceUnavailable>
        </Section>
      )}

      {guichets && (
      <Section muted>
        <nav
          aria-label="Les 12 guichets sectoriels"
          className="max-w-5xl overflow-hidden rounded-lg border border-border bg-surface shadow-[0_1px_0_hsl(var(--border))]"
        >
          <table className="w-full border-collapse text-left text-[0.9375rem]">
            <caption className="sr-only">Les 12 guichets sectoriels</caption>
            <thead className="bg-ink text-ink-foreground">
              <tr>
                <th scope="col" className="px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.08em]">
                  Guichet
                </th>
                <th scope="col" className="px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.08em]">
                  Secteur
                </th>
                <th scope="col" className="px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.08em] max-md:hidden">
                  Besoins confirmés
                </th>
                <th scope="col" className="px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.08em] max-sm:hidden">
                  Mis à jour le
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {guichets.map((guichet) => (
                <tr key={guichet.id} className="group align-top transition-colors hover:bg-surface-muted/60">
                  <td className="whitespace-nowrap px-5 py-3.5 font-sans text-sm font-bold tracking-wide text-kicker">
                    <Link href={`#${guichetAnchor(guichet.code)}`} className="focus-ring inline-flex min-h-6 items-center gap-2 rounded hover:underline">
                      <span aria-hidden className="h-1.5 w-1.5 rotate-45 bg-dot" />
                      {guichet.code}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5">
                    <Link
                      href={`#${guichetAnchor(guichet.code)}`}
                      className="focus-ring rounded underline-offset-4 group-hover:text-heading hover:underline"
                    >
                      {guichet.sector || guichet.name}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-sm text-muted-foreground max-md:hidden">
                    {guichet.isSensitive ? "Non publiés" : (ficheOf(guichet.code)?.besoinsConfirmes ?? "")}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-sm text-muted-foreground max-sm:hidden">
                    {formatDateFr(ficheOf(guichet.code)?.misAJourLe)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </nav>
      </Section>
      )}

      {guichets?.map((guichet, index) => (
        <Section key={guichet.id} id={guichetAnchor(guichet.code)} tone={index % 2 === 1 ? "sand" : "paper"}>
          <article
            aria-labelledby={`titre-${guichetAnchor(guichet.code)}`}
            className="grid gap-8 lg:grid-cols-12 lg:gap-12"
          >
            <header className="lg:col-span-4">
              <div className="lg:sticky lg:top-28">
                <span aria-hidden className="motif-lattice mb-5 block h-10 w-[7.5rem] text-primary-500/40" />
                <H2 className="text-display-sm">
                  <Link
                    id={`titre-${guichetAnchor(guichet.code)}`}
                    href={`/guichets/${guichet.slug}`}
                    className="focus-ring rounded decoration-line decoration-2 underline-offset-[6px] transition-colors hover:text-heading hover:underline"
                  >
                    {guichet.code} · {guichet.name}
                  </Link>
                </H2>
                {guichet.englishName && (
                  <p lang="en" className="mt-3 text-base italic text-muted-foreground">
                    {guichet.englishName}
                  </p>
                )}
                {ficheOf(guichet.code)?.misAJourLe && (
                  <p className="mt-3 text-sm text-muted-foreground">Mis à jour le {formatDateFr(ficheOf(guichet.code)?.misAJourLe)}</p>
                )}
                <Link
                  href={`/guichets/${guichet.slug}`}
                  className="focus-ring mt-5 inline-flex min-h-11 items-center rounded-md bg-cta px-4 text-sm font-semibold text-cta-foreground hover:bg-cta-hover"
                >
                  Besoins, exigences et opportunités du guichet
                </Link>
              </div>
            </header>
            <div className="min-w-0 space-y-8 lg:col-span-8">
              <GuichetFacts guichet={guichet} />
              <GuichetDocuments guichet={guichet} verrousHref={`/guichets/${guichet.slug}#verrous`} />
              {/* Demande du 19 novembre 2026 : axe « Santé numérique et santé mentale », lien vers la cellule d'écoute. */}
              {guichet.code === "GCL-HCRC" && (
                <p className="text-[0.9375rem]" data-testid="guichets-lien-ecoute">
                  <Link href={ECOUTE_PAGE_PATH} className="font-semibold text-primary underline underline-offset-4">
                    Santé mentale et bien-être : la cellule d&apos;écoute du Programme
                  </Link>
                </p>
              )}
            </div>
          </article>
        </Section>
      ))}

      <Section title="Vous ne trouvez pas votre secteur ?">
        <Prose>
          <p>
            Les guichets évoluent avec les besoins des entreprises. Une entreprise peut déposer un verrou dans le guichet
            le plus proche de son activité ; un étudiant peut proposer un sujet en lien avec un verrou existant, avec
            l&apos;accord de son directeur de mémoire.
          </p>
        </Prose>
        <CtaRow className="mt-8">
          <CtaLink href="/verrous" variant="outline">
            Explorer tous les verrous
          </CtaLink>
          <DeposerVerrouLink />
          <CtaLink href={inscriptionHref("etudiant")}>Candidater</CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
