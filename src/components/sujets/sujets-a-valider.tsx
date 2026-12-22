"use client";

import Link from "next/link";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FileQuestion, Layers, Lightbulb, ListChecks, Search } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  ACCUEIL_DONNEUR_ORDRE,
  PROBLEM_PATHS,
  sujetQuery,
  type EspaceList,
  type EspaceSujets,
} from "@/lib/sujets";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { SujetCard, VerificationBadge } from "@/components/sujets/display";
import { SujetsGate } from "@/components/sujets/common";
import { useSujetsReferentiels } from "@/components/sujets/use-sujets";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Rubrique « Sujets à valider » (GCL-SPEC-VAL-2026-01 §4.1) et, pour les institutions, « Validations
 * institutionnelles » (GCL-SPEC-DASH-2026-01 §4.6). Liste proposée selon le profil déclaré ; « Élargir à tout le
 * catalogue » ; filtres guichet, filière, province, niveau, nature, statut, mot-clé.
 */
export function SujetsAValider({ base, mode = "donneur-ordre" }: { base: EspaceSujets; mode?: "donneur-ordre" | "institution" }) {
  const refs = useSujetsReferentiels();
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [elargir, setElargir] = useState(false);
  const [page, setPage] = useState(1);
  const endpoint = mode === "institution" ? "/sujets/espace/institution" : "/sujets/espace/a-valider";
  const list = useQuery({
    queryKey: ["sujets", endpoint, filters, elargir, page],
    queryFn: async () => (await apiClient.get<EspaceList>(`${endpoint}${sujetQuery({ ...filters, elargir: elargir || undefined, page, pageSize: 20 })}`)).data!,
    placeholderData: keepPreviousData,
    enabled: Boolean(refs.data),
  });
  const formBase = mode === "institution" ? `${base}` : base;
  const typeParam = mode === "institution" ? "?type=INSTITUTIONNELLE" : "";
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;
  const set = (k: string, v: string) => setDraft((d) => ({ ...d, [k]: v }));

  return (
    <SujetsGate>
      <div className="space-y-6">
        <header className="space-y-3">
          <h1 className="font-display text-2xl font-bold">{mode === "institution" ? "Validations institutionnelles" : "Sujets à valider"}</h1>
          <div className="dash-filter-pill inline-flex max-w-full flex-wrap items-center gap-2 rounded-lg px-3.5 py-2 text-xs">
            <span className="font-semibold uppercase tracking-wide opacity-80">Filtré automatiquement par :</span>
            <span className="font-semibold">
              {mode === "institution" ? "validation institutionnelle requise" : "secteur + niveau d'investissement"}
            </span>
          </div>
          {mode === "institution" ? (
            <p className="max-w-3xl text-sm text-muted-foreground">
              Sujets qui ne peuvent être ouverts sans l&apos;aval d&apos;une institution (motif réglementaire, sanitaire, de sécurité ou
              d&apos;éthique), dans votre domaine de compétence. Vous accordez ou refusez la validation institutionnelle, avec un motif ;
              elle s&apos;ajoute à la validation d&apos;une entreprise.
            </p>
          ) : (
            <div className="dash-card-accent rounded-lg border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] p-4 sm:p-5">
              <h2 className="font-display text-lg font-semibold text-[var(--dash-soft-fg)]">{ACCUEIL_DONNEUR_ORDRE.titre}</h2>
              <p className="mt-2 max-w-3xl text-sm text-foreground/90">{ACCUEIL_DONNEUR_ORDRE.texte}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href={`${base}/proposer`} className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-[var(--dash-primary-hover)]">
                  <Lightbulb aria-hidden className="h-4 w-4" />
                  Proposer mon propre sujet
                </Link>
                <Link href={PROBLEM_PATHS[base]} className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-semibold hover:bg-surface-muted">
                  <FileQuestion aria-hidden className="h-4 w-4" />
                  Décrire un problème
                </Link>
                <Link href={`${base}/groupee`} className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-semibold hover:bg-surface-muted">
                  <Layers aria-hidden className="h-4 w-4" />
                  Validation groupée
                </Link>
              </div>
            </div>
          )}
        </header>

        <form
          className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4"
          aria-label="Filtrer les sujets"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setFilters(Object.fromEntries(Object.entries(draft).filter(([, v]) => v)));
          }}
        >
          <div className="sm:col-span-2">
            <Label htmlFor="sv-q">Mot-clé</Label>
            <Input id="sv-q" type="search" value={draft.q ?? ""} onChange={(e) => set("q", e.target.value)} placeholder="Code ou titre" />
          </div>
          {(
            [
              ["guichet", "Guichet", refs.data?.guichets.map((g) => ({ value: g.value, label: `${g.value} · ${g.label}` }))],
              ["filiere", "Filière", refs.data?.filieres],
              ["province", "Province", refs.data?.provinces.map((p) => ({ value: p, label: p }))],
              ["niveau", "Niveau", refs.data?.niveaux],
              ["nature", "Nature", refs.data?.natures],
              ["statut", "Statut", refs.data?.statuts.filter((s) => ["A_VALIDER", "VALIDATION_RECUE", "A_MODIFIER", "VALIDE"].includes(s.value))],
            ] as const
          ).map(([key, label, options]) => (
            <div key={key}>
              <Label htmlFor={`sv-${key}`}>{label}</Label>
              <Select id={`sv-${key}`} value={draft[key] ?? ""} onChange={(e) => set(key, e.target.value)}>
                <option value="">Tous</option>
                {(options ?? []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
          ))}
          <div className="flex items-end">
            <Button type="submit" className="w-full">
              <Search aria-hidden className="h-4 w-4" />
              Filtrer
            </Button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p aria-live="polite" className="text-muted-foreground">
            {list.data ? `${list.data.total} sujet${list.data.total > 1 ? "s" : ""}` : ""}
            {list.data && list.data.routage !== "catalogue" && " proposés selon votre profil"}
          </p>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[hsl(var(--primary))]"
              checked={elargir}
              onChange={(e) => {
                setElargir(e.target.checked);
                setPage(1);
              }}
            />
            Élargir à tout le catalogue
          </label>
        </div>

        {list.isError && !list.data ? (
          <LoadError error={list.error} onRetry={() => void list.refetch()} />
        ) : !list.data ? (
          <Skeleton className="h-64 w-full" />
        ) : list.data.items.length === 0 ? (
          <EmptyState title="Aucun sujet" description="Aucun sujet ne correspond à ces critères. Essayez d'élargir à tout le catalogue." />
        ) : (
          <ul className="grid auto-rows-fr gap-4 lg:grid-cols-2">
            {list.data.items.map((s) => (
              <SujetCard key={s.code} sujet={s} href={`${formBase}/${encodeURIComponent(s.code)}${typeParam}`}>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                  {s.maValidation ? (
                    <span className="flex flex-wrap items-center gap-2 text-xs">
                      Ma validation n° {s.maValidation.numero}
                      <VerificationBadge statut={s.maValidation.statutVerification} />
                    </span>
                  ) : (
                    <span />
                  )}
                  {s.validable && (
                    <Link
                      href={`${formBase}/${encodeURIComponent(s.code)}${typeParam}`}
                      className="focus-ring inline-flex items-center gap-1.5 rounded text-sm font-semibold text-primary hover:underline"
                    >
                      <ListChecks aria-hidden className="h-4 w-4" />
                      {mode === "institution" ? "Examiner et décider" : "Examiner et valider"}
                    </Link>
                  )}
                </div>
              </SujetCard>
            ))}
          </ul>
        )}
        {pages > 1 && (
          <nav aria-label="Pagination" className="flex items-center justify-center gap-3 text-sm">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Précédente
            </Button>
            <span>
              Page {page} sur {pages}
            </span>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              Suivante
            </Button>
          </nav>
        )}
      </div>
    </SujetsGate>
  );
}
