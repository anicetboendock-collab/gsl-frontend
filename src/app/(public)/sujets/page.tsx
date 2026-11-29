import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Search } from "lucide-react";
import { ServerApiNotFound, serverApi } from "@/lib/server-api";
import { pageMetadata } from "@/lib/seo";
import { PageHero, Section } from "@/components/public/ui";
import { SujetCard } from "@/components/sujets/display";
import { RECUEIL_PDF, formatDate, sujetQuery, type Referentiels, type SujetList } from "@/lib/sujets";

/**
 * Catalogue public des sujets (GCL-SPEC-VAL-2026-01 §4.1 et scénario 1) : recherche, filtres par guichet, filière,
 * province, niveau, nature, statut et échéance (date limite des candidatures) ; cartes vers la fiche. Sans session, les sujets du guichet DSEC n'y figurent pas
 * (règle de l'API). Module fermé (SUJETS_ENABLED faux) : 404 propre (`not-found.tsx`).
 */
export const metadata: Metadata = pageMetadata({
  title: "Catalogue des sujets",
  description:
    "Les sujets de recherche appliquée du Programme : cahiers des charges financés et ouverts dès leur validation par une entreprise ou une institution.",
  path: "/sujets",
});

interface Props {
  searchParams: Promise<Record<string, string | undefined>>;
}

const FILTERS = ["q", "guichet", "filiere", "province", "niveau", "nature", "statut", "echeance"] as const;

async function load(params: Record<string, string | undefined>) {
  try {
    const [refs, list] = await Promise.all([
      serverApi<Referentiels>("/sujets/referentiels"),
      serverApi<SujetList>(`/sujets${sujetQuery({ ...Object.fromEntries(FILTERS.map((k) => [k, params[k]])), page: params.page, pageSize: 24 })}`),
    ]);
    return { refs, list };
  } catch (error) {
    if (error instanceof ServerApiNotFound) notFound();
    throw error;
  }
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

const SELECT = "focus-ring h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-sm";

export default async function SujetsCataloguePage({ searchParams }: Props) {
  const params = await searchParams;
  const { refs, list } = await load(params);
  const page = list.page;
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));
  const pageHref = (n: number) => `/sujets${sujetQuery({ ...Object.fromEntries(FILTERS.map((k) => [k, params[k]])), page: n })}`;

  return (
    <>
      <PageHero
        title="Catalogue des sujets"
        intro={
          <p>
            Chaque sujet est un cahier des charges de recherche appliquée, rédigé à partir des produits et services importés. Il est
            financé et ouvert dès qu&apos;une entreprise ou une institution confirme le besoin.
          </p>
        }
      >
        <div className="flex flex-wrap gap-3 text-sm">
          {Object.values(RECUEIL_PDF).map((pdf) => (
            <a key={pdf.href} href={pdf.href} className="focus-ring inline-flex items-center gap-1.5 rounded font-medium text-primary hover:underline">
              <Download aria-hidden className="h-4 w-4" />
              {pdf.label}
            </a>
          ))}
        </div>
      </PageHero>

      <Section layout="stack">
        <form method="get" action="/sujets" aria-label="Rechercher et filtrer les sujets" className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <Field id="f-q" label="Mot-clé">
              <input id="f-q" name="q" type="search" defaultValue={params.q ?? ""} placeholder="Code ou titre" className={SELECT} />
            </Field>
          </div>
          <Field id="f-guichet" label="Guichet">
            <select id="f-guichet" name="guichet" defaultValue={params.guichet ?? ""} className={SELECT}>
              <option value="">Tous les guichets</option>
              {refs.guichets
                .filter((g) => !g.isSensitive)
                .map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.value} · {g.label}
                  </option>
                ))}
            </select>
          </Field>
          <Field id="f-filiere" label="Filière">
            <select id="f-filiere" name="filiere" defaultValue={params.filiere ?? ""} className={SELECT}>
              <option value="">Toutes les filières</option>
              {refs.filieres.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id="f-province" label="Province">
            <select id="f-province" name="province" defaultValue={params.province ?? ""} className={SELECT}>
              <option value="">Toutes</option>
              {refs.provinces.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Field>
          <Field id="f-niveau" label="Niveau">
            <select id="f-niveau" name="niveau" defaultValue={params.niveau ?? ""} className={SELECT}>
              <option value="">Tous</option>
              {refs.niveaux.map((n) => (
                <option key={n.value} value={n.value}>
                  {n.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id="f-nature" label="Nature">
            <select id="f-nature" name="nature" defaultValue={params.nature ?? ""} className={SELECT}>
              <option value="">Toutes</option>
              {refs.natures.map((n) => (
                <option key={n.value} value={n.value}>
                  {n.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id="f-statut" label="Statut">
            <select id="f-statut" name="statut" defaultValue={params.statut ?? ""} className={SELECT}>
              <option value="">Tous les statuts</option>
              {refs.statuts.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id="f-echeance" label="Échéance des candidatures">
            <select id="f-echeance" name="echeance" defaultValue={params.echeance ?? ""} className={SELECT}>
              <option value="">Toutes</option>
              {(refs.echeances ?? []).map((e) => (
                <option key={e.value} value={e.value}>
                  {e.label}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end">
            <button type="submit" className="focus-ring inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-700">
              <Search aria-hidden className="h-4 w-4" />
              Rechercher
            </button>
          </div>
        </form>

        <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
          {list.total} sujet{list.total > 1 ? "s" : ""}
        </p>
        {list.items.length === 0 ? (
          <p className="max-w-3xl text-base text-foreground/90">Aucun sujet ne correspond à ces critères.</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.items.map((sujet) => (
              <SujetCard key={sujet.code} sujet={sujet} href={`/sujets/${encodeURIComponent(sujet.code)}`}>
                {sujet.dateLimiteCandidature && (
                  <p className="text-xs text-muted-foreground">Candidatures jusqu&apos;au {formatDate(sujet.dateLimiteCandidature)}</p>
                )}
              </SujetCard>
            ))}
          </ul>
        )}
        {pages > 1 && (
          <nav aria-label="Pagination" className="mt-8 flex flex-wrap items-center justify-center gap-3 text-sm">
            {page > 1 && (
              <Link href={pageHref(page - 1)} className="focus-ring rounded-lg border border-border px-4 py-2 hover:bg-surface-muted">
                Page précédente
              </Link>
            )}
            <span>
              Page {page} sur {pages}
            </span>
            {page < pages && (
              <Link href={pageHref(page + 1)} className="focus-ring rounded-lg border border-border px-4 py-2 hover:bg-surface-muted">
                Page suivante
              </Link>
            )}
          </nav>
        )}
      </Section>
    </>
  );
}
