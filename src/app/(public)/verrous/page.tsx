import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Calendar, LogIn } from "lucide-react";
import { serverApi, type GuichetPublishedProblem, type GuichetSummary } from "@/lib/server-api";
import { pageMetadata } from "@/lib/seo";
import { CtaRow, PageHero, Section } from "@/components/public/ui";
import { DeposerVerrouLink } from "@/components/public/deposer-verrou-link";
import { signalerHref } from "@/lib/fiches";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";
import { contactHref } from "@/lib/public-links";
import {
  filterVerrous,
  isDeadlinePassed,
  isSensitiveGuichet,
  publicVerrous,
  readVerrouFilters,
  verrouSkills,
} from "@/lib/guichets-public";

/**
 * Catalogue public de tous les verrous publies (« Explorer tous les verrous », fiche B14 ;
 * « Consulter les besoins des industriels », fiche B3), filtrable par guichet, par mot-cle et par
 * echeance (ces deux derniers filtres portent sur la liste recue). Les verrous anonymes sont affiches
 * tels que l'API les renvoie (nom d'entreprise masque par l'API). Aucun verrou d'un guichet sensible.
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
  searchParams: Promise<{ guichet?: string; q?: string | string[]; echeance?: string | string[] }>;
}

export default async function VerrousPage({ searchParams }: Props) {
  const params = await searchParams;
  const guichetSlug = params.guichet;
  const filters = readVerrouFilters(params);
  // `null` : l'API n'a pas répondu (à ne pas confondre avec « aucun verrou publié »).
  const guichets = await serverApi<GuichetSummary[]>("/guichets").catch(() => null);
  const requested = guichets?.find((g) => g.slug === guichetSlug);
  // Guichet sensible demandé dans l'adresse : aucune lecture de ses verrous, la procédure est expliquée.
  const restricted = requested && isSensitiveGuichet(requested) ? requested : undefined;
  const selected = restricted ? undefined : requested;
  const received =
    guichets && !restricted
      ? await serverApi<GuichetPublishedProblem[]>(
          selected ? `/problematiques?scope=public&guichetId=${selected.id}` : "/problematiques?scope=public",
        ).catch(() => null)
      : null;
  const published = guichets && received ? publicVerrous(received, guichets) : null;
  const problems = published ? filterVerrous(published, filters) : null;
  const filtered = Boolean(selected || filters.q || filters.echeance);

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
            <div className="flex w-full min-w-0 flex-col gap-1.5 sm:w-auto sm:max-w-md sm:flex-1">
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
                {guichets.filter((g) => !isSensitiveGuichet(g)).map((g) => (
                  <option key={g.id} value={g.slug}>
                    {g.code} · {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex w-full min-w-0 flex-col gap-1.5 sm:w-auto sm:min-w-[14rem] sm:flex-1">
              <label htmlFor="filtre-recherche" className="text-sm font-medium">
                Mot-clé
              </label>
              <input
                id="filtre-recherche"
                name="q"
                type="search"
                maxLength={100}
                defaultValue={filters.q}
                placeholder="Produit, compétence, entreprise"
                className="focus-ring h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-sm"
              />
            </div>
            <div className="flex w-full min-w-0 flex-col gap-1.5 sm:w-auto">
              <label htmlFor="filtre-echeance" className="text-sm font-medium">
                Échéance
              </label>
              <select
                id="filtre-echeance"
                name="echeance"
                defaultValue={filters.echeance}
                className="focus-ring h-11 rounded-lg border border-border bg-surface px-3 text-sm"
              >
                <option value="">Toutes</option>
                <option value="ouvertes">Non dépassée</option>
                <option value="depassees">Dépassée</option>
              </select>
            </div>
            <button
              type="submit"
              className="focus-ring h-11 w-full rounded-lg border border-border bg-surface px-5 text-sm font-semibold hover:bg-surface-muted sm:w-auto"
            >
              Filtrer
            </button>
          </form>
        )}

        {problems && filtered && (
          <p role="status" className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span>
              {problems.length} verrou{problems.length > 1 ? "x" : ""} correspondant{problems.length > 1 ? "s" : ""} aux filtres
            </span>
            <Link href="/verrous" className="focus-ring rounded font-semibold text-primary underline underline-offset-4">
              Effacer les filtres
            </Link>
          </p>
        )}

        {restricted ? (
          <div className="max-w-3xl space-y-3 text-base text-foreground/90" data-testid="verrous-guichet-restreint">
            <p>Aucun verrou du guichet {restricted.code} n&apos;est publié sur le site : il suit des dispositions particulières.</p>
            <p>
              <Link href={contactHref("donneur-ordre")} className="focus-ring rounded font-semibold text-primary underline underline-offset-4">
                Contacter l&apos;Incubateur
              </Link>
            </p>
          </div>
        ) : !problems ? (
          <ServiceUnavailable>Les verrous publiés sont momentanément indisponibles.</ServiceUnavailable>
        ) : problems.length === 0 ? (
          <p className="max-w-3xl text-base text-foreground/90">
            {filtered ? "Aucun verrou publié ne correspond à ces filtres." : "Aucun verrou publié pour le moment."}
          </p>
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
                    {isDeadlinePassed(problem.deadline) && " (dépassée)"}
                  </p>
                )}
                {verrouSkills(problem).length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">Compétences :</span> {verrouSkills(problem).join(", ")}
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
