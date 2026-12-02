import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Calendar, LogIn } from "lucide-react";
import { serverApi, type GuichetPublishedProblem, type GuichetSummary } from "@/lib/server-api";
import { pageMetadata } from "@/lib/seo";
import { CtaRow, PageHero, Section } from "@/components/public/ui";
import { DeposerVerrouLink } from "@/components/public/deposer-verrou-link";
import { signalerHref } from "@/lib/fiches";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

/**
 * Catalogue public de tous les verrous publies (« Explorer tous les verrous », fiche B14 ;
 * « Consulter les besoins des industriels », fiche B3), filtrable par guichet. Les verrous
 * anonymes sont affiches tels que l'API les renvoie (nom d'entreprise masque par l'API).
 */
export const metadata: Metadata = pageMetadata({
  title: "Les verrous publiés",
  description:
    "Les besoins réels des entreprises publiés sur la plateforme : produits, services ou problèmes techniques qu'elles veulent résoudre localement, classés par guichet sectoriel.",
  path: "/verrous",
});

function excerpt(text: string, max = 240): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max).trimEnd()}…` : clean;
}

interface Props {
  searchParams: Promise<{ guichet?: string }>;
}

export default async function VerrousPage({ searchParams }: Props) {
  const { guichet: guichetSlug } = await searchParams;
  // `null` : l'API n'a pas répondu (à ne pas confondre avec « aucun verrou publié »).
  const guichets = await serverApi<GuichetSummary[]>("/guichets").catch(() => null);
  const selected = guichets?.find((g) => g.slug === guichetSlug);
  const problems = guichets
    ? await serverApi<GuichetPublishedProblem[]>(
        selected ? `/problematiques?scope=public&guichetId=${selected.id}` : "/problematiques?scope=public",
      ).catch(() => null)
    : null;

  return (
    <>
      <PageHero
        title="Les verrous publiés"
        intro={
          <p>
            Un verrou est un besoin réel d&apos;entreprise : un produit ou un service qu&apos;elle importe aujourd&apos;hui et
            achèterait localement. Les verrous publiés sont consultables sur la plateforme.
          </p>
        }
      />

      <Section>
        {guichets && (
          <form method="get" action="/verrous" className="mb-8 flex max-w-4xl flex-wrap items-end gap-4" aria-label="Filtrer les verrous">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:max-w-md">
              <label htmlFor="filtre-guichet" className="text-sm font-medium">
                Guichet
              </label>
              <select
                id="filtre-guichet"
                name="guichet"
                defaultValue={selected?.slug ?? ""}
                className="focus-ring h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-sm"
              >
                <option value="">Tous les guichets</option>
                {guichets.map((g) => (
                  <option key={g.id} value={g.slug}>
                    {g.code} · {g.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="focus-ring h-11 rounded-lg border border-border bg-surface px-5 text-sm font-semibold hover:bg-surface-muted"
            >
              Filtrer
            </button>
          </form>
        )}

        {!problems ? (
          <ServiceUnavailable>Les verrous publiés sont momentanément indisponibles.</ServiceUnavailable>
        ) : problems.length === 0 ? (
          <p className="max-w-3xl text-base text-foreground/90">Aucun verrou publié pour le moment.</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {problems.map((problem) => (
              <li key={problem.id} className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-6">
                {problem.guichet && (
                  <Link
                    href={`/guichets/${problem.guichet.slug}`}
                    className="focus-ring self-start rounded font-mono text-xs font-semibold text-kicker hover:underline"
                  >
                    {problem.guichet.code} · {problem.guichet.name}
                  </Link>
                )}
                <h2 className="font-display text-lg font-semibold leading-snug text-foreground">{problem.title}</h2>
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
                    className="focus-ring inline-flex items-center gap-1.5 rounded text-sm font-medium text-primary hover:underline"
                  >
                    <LogIn aria-hidden className="h-4 w-4" />
                    Se connecter pour proposer son mémoire
                  </Link>
                  <Link
                    href={signalerHref("/verrous", { problemId: problem.id })}
                    className="focus-ring ml-4 inline-flex items-center rounded text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    Signaler une erreur
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
        <CtaRow className="mt-10">
          <DeposerVerrouLink />
        </CtaRow>
      </Section>
    </>
  );
}
