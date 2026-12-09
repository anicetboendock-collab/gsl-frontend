"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Building2, MapPin, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { MPME_SUJETS_BASE, formatUsd, useReferentiels, useSujetsMpme, type SujetMpme } from "./api";
import { EncartMpme, NiveauBadge, StatutBadge } from "./shared";
import { AnnexError, LoadError } from "@/components/admin-programme/kit";

/** « Sujets pour votre entreprise » (doc 2 §5.1) : sujets routés, filtres, « Élargir à tout le catalogue ». */
export function SujetsMpmeList() {
  const search = useSearchParams();
  const [filters, setFilters] = useState({
    q: "",
    niveau: "",
    statut: search.get("statut") ?? "",
    province: "",
    guichet: "",
    elargir: "",
    page: "1",
  });
  const { data, isLoading, error, refetch } = useSujetsMpme(filters);
  const referentiels = useReferentiels();
  const ref = referentiels.data;
  const set = (key: keyof typeof filters, value: string) => setFilters((f) => ({ ...f, [key]: value, page: key === "page" ? value : "1" }));
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-6">
      <EncartMpme />
      {data && data.routage.source === "AUCUNE" && !data.elargi && (
        <div className="rounded-2xl bg-warning/10 p-4 text-sm text-foreground">
          Déclarez vos services et compétences pour recevoir les sujets qui vous correspondent.{" "}
          <Link href={`${MPME_SUJETS_BASE}/profil`} className="font-medium text-primary-700 underline underline-offset-2">
            Déclarer mes services et compétences
          </Link>
        </div>
      )}
      <section id="liste" className="scroll-mt-4 space-y-4">
        <form
          className="grid gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5"
          onSubmit={(e) => e.preventDefault()}
          aria-label="Filtres"
        >
          <div className="sm:col-span-2 lg:col-span-1">
            <Label htmlFor="f-q">Mot-clé</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input id="f-q" className="pl-9" placeholder="Code ou titre" value={filters.q} onChange={(e) => set("q", e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="f-statut">Statut</Label>
            <Select id="f-statut" value={filters.statut} onChange={(e) => set("statut", e.target.value)}>
              <option value="">Tous</option>
              <option value="A_VALIDER">À valider</option>
              <option value="OUVERT">Financé et ouvert</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="f-niveau">Niveau d&apos;investissement</Label>
            <Select id="f-niveau" value={filters.niveau} onChange={(e) => set("niveau", e.target.value)}>
              <option value="">Tous</option>
              <option value="LOURD">Lourd</option>
              <option value="MOYEN">Moyen</option>
              <option value="LEGER">Léger (entreprise d&apos;accueil)</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="f-guichet">Guichet</Label>
            <Select id="f-guichet" value={filters.guichet} onChange={(e) => set("guichet", e.target.value)}>
              <option value="">Tous</option>
              {ref?.guichets.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="f-province">Province</Label>
            <Select id="f-province" value={filters.province} onChange={(e) => set("province", e.target.value)}>
              <option value="">Toutes</option>
              {ref?.provinces.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </div>
        </form>
        <AnnexError query={referentiels} message="Les listes des filtres (guichets, provinces) n'ont pas pu être chargées." />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="dash-filter-pill inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium" aria-live="polite">
            <span className="uppercase tracking-wide opacity-80">Filtré automatiquement par :</span>
            <span className="font-semibold">
              {data ? `${data.total} sujet${data.total > 1 ? "s" : ""} ${data.elargi ? "dans tout le catalogue" : "services et compétences"}` : "services et compétences"}
            </span>
          </p>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-border"
              checked={filters.elargir === "true"}
              onChange={(e) => set("elargir", e.target.checked ? "true" : "")}
              data-testid="elargir"
            />
            Élargir à tout le catalogue
          </label>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-44 w-full" />
            ))}
          </div>
        ) : error ? (
          <LoadError error={error} onRetry={() => void refetch()} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title="Aucun sujet pour ces critères"
            description="Modifiez les filtres, complétez vos services et compétences, ou élargissez à tout le catalogue."
          />
        ) : (
          <ul className="grid auto-rows-fr gap-4 md:grid-cols-2" data-testid="sujets-mpme-liste">
            {data.items.map((s) => (
              <li key={s.id}>
                <SujetCard sujet={s} />
              </li>
            ))}
          </ul>
        )}

        {data && pages > 1 && (
          <div className="flex items-center justify-center gap-2">
            <Button variant="outline" size="sm" disabled={data.page <= 1} onClick={() => set("page", String(data.page - 1))}>
              Précédent
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {data.page} sur {pages}
            </span>
            <Button variant="outline" size="sm" disabled={data.page >= pages} onClick={() => set("page", String(data.page + 1))}>
              Suivant
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}

function SujetCard({ sujet }: { sujet: SujetMpme }) {
  const a = sujet.actionsMpme;
  const href = `${MPME_SUJETS_BASE}/${encodeURIComponent(sujet.code)}`;
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md" data-testid={`sujet-${sujet.code}`}>
      <div className="dash-table-head flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
        <span className="font-mono font-bold tracking-wide">{sujet.code}</span>
        <span className="font-medium text-white/90">{sujet.guichet?.code ?? sujet.guichetCode}</span>
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatutBadge statut={sujet.statutMpme} label={sujet.statutMpmeLabel} />
          <NiveauBadge niveau={sujet.niveau} accueil={sujet.entrepriseAccueil} />
        </div>
        <h3 className="mt-2.5 line-clamp-3 font-display text-base font-semibold leading-snug text-foreground">
          <Link href={href} className="focus-ring rounded hover:text-[var(--dash-soft-fg)]">
            {sujet.titre}
          </Link>
        </h3>
        <dl className="mt-3 grid gap-1 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 shrink-0" aria-hidden />
            <dt className="sr-only">Guichet</dt>
            <dd className="truncate">{sujet.guichet?.name ?? sujet.guichetCode}</dd>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden />
            <dt className="sr-only">Province</dt>
            <dd>{sujet.province ?? "Toutes provinces"}</dd>
          </div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0" aria-hidden />
            <dt className="sr-only">Entreprises capables</dt>
            <dd>
              {sujet.entreprisesCapables} entreprise{sujet.entreprisesCapables > 1 ? "s" : ""} capable{sujet.entreprisesCapables > 1 ? "s" : ""} déclarée
              {sujet.entreprisesCapables > 1 ? "s" : ""} ; apport {formatUsd(sujet.apportUsd)}
            </dd>
          </div>
        </dl>
        <div className="mt-auto flex flex-wrap gap-2 pt-4">
          {sujet.horsLigne ? (
            <p className="text-xs text-muted-foreground">Guichet DSEC : procédure hors ligne, aucune action en ligne.</p>
          ) : (
            <>
              {a.realiser && (
                <Link href={`${href}#capacite`} className="focus-ring inline-flex h-9 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-[var(--dash-primary-hover)]">
                  Nous pouvons réaliser ce sujet
                </Link>
              )}
              {a.accueillir && (
                <Link href={`${href}#capacite`} className="focus-ring inline-flex h-9 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-[var(--dash-primary-hover)]">
                  Proposer d&apos;accueillir le projet
                </Link>
              )}
              {a.candidater && (
                <Link href={`${href}/candidater`} className="focus-ring inline-flex h-9 items-center rounded-lg bg-accent px-3 text-sm font-medium text-accent-foreground hover:bg-accent-300">
                  Candidater
                </Link>
              )}
              {sujet.maCapacite?.statut === "ACTIVE" && <span className="inline-flex h-9 items-center text-sm font-medium text-success">Capacité déclarée</span>}
              {sujet.maCandidature && <span className="inline-flex h-9 items-center text-sm font-medium text-success">Candidature déposée</span>}
            </>
          )}
          <Link href={href} className="focus-ring ml-auto inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm font-medium text-[var(--dash-soft-fg)] hover:bg-[var(--dash-soft)]">
            Voir la fiche <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </article>
  );
}
