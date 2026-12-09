"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, ClipboardCheck, GraduationCap, Wallet, type LucideIcon } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import {
  STEP_TONE,
  TRANCHE_STATUS,
  type EligibleApplication,
  type OfficerIndicators,
  type OfficerItem,
} from "@/lib/followup";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { EMPTY_OFFICER_FILTER, activeOfficerFilters, officerQuery } from "@/lib/suivi-memoire-logic";
import { LoadError, AnnexError } from "@/components/admin-programme/kit";

export function useOfficerIndicators(params = "") {
  return useQuery({
    queryKey: ["suivi-memoire", "indicateurs", params],
    queryFn: async () => (await apiClient.get<OfficerIndicators>(`/suivi-memoire/indicateurs${params ? `?${params}` : ""}`)).data!,
    retry: false,
  });
}

export function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  tone = "primary",
}: {
  icon: LucideIcon;
  label: string;
  value: string | number | undefined;
  hint?: string;
  tone?: "primary" | "danger" | "accent" | "warning" | "success";
}) {
  const toneCls = {
    primary: "border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] text-[var(--dash-soft-fg)]",
    danger: "border border-danger/25 bg-danger/10 text-danger",
    accent: "border border-accent-200 bg-accent-100 text-accent-foreground",
    warning: "border border-warning/25 bg-warning/10 text-warning",
    success: "border border-success/25 bg-success/10 text-success",
  }[tone];
  return (
    <Card className="dash-card-accent h-full">
      <CardContent className="flex h-full items-center gap-4 p-5">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${toneCls}`}>
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0">
          <p className="font-display text-2xl font-bold tabular-nums text-foreground">
            {value === undefined ? "–" : typeof value === "number" ? value.toLocaleString("fr-FR") : value}
          </p>
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

const EMPTY = EMPTY_OFFICER_FILTER;

/** Vue d'ensemble : alertes, filtres (guichet, universite, entreprise, laboratoire, promotion, etape) et liste des projets. */
export function OfficerOverview() {
  const [filter, setFilter] = useState(EMPTY);
  const indicators = useOfficerIndicators();
  const facets = indicators.data?.facets;
  const query = officerQuery(filter);
  const list = useQuery({
    queryKey: ["suivi-memoire", "projets", query],
    queryFn: async () => (await apiClient.get<OfficerItem[]>(`/suivi-memoire/projets${query ? `?${query}` : ""}`)).data ?? [],
    retry: false,
  });
  const candidatures = useQuery({
    queryKey: ["suivi-memoire", "candidatures"],
    queryFn: async () => (await apiClient.get<EligibleApplication[]>("/suivi-memoire/candidatures")).data ?? [],
    retry: false,
  });
  const k = indicators.data;
  const select = (name: keyof typeof EMPTY, label: string, options: { value: string; label: string }[] | undefined) => (
    <div className="min-w-0">
      <Label htmlFor={`filter-${name}`}>{label}</Label>
      <Select id={`filter-${name}`} value={filter[name] as string} onChange={(e) => setFilter({ ...filter, [name]: e.target.value })}>
        <option value="">Tous</option>
        {(options ?? []).map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  );

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Suivi du Mémoire-projet d&apos;entreprise</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Chaque projet de recherche, de la candidature à l&apos;issue finale : retards par rapport au calendrier de la convention,
          tranches de bourse à valider sur livrables et relations avec les professeurs, les entreprises et les laboratoires.
        </p>
      </div>

      {indicators.isError && !indicators.data && <LoadError error={indicators.error} onRetry={() => void indicators.refetch()} />}

      {k && !k.financeAvailable && (
        <p role="alert" className="rounded-xl bg-warning/10 px-4 py-3 text-sm text-foreground">
          Le circuit de la dépense n&apos;est pas encore disponible : les tranches ne peuvent pas être validées pour le moment.
        </p>
      )}

      <div className="grid auto-rows-fr gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile icon={GraduationCap} label="Projets suivis" value={k?.projectsTotal} hint={k ? `${k.runningProjects} en cours` : undefined} />
        <StatTile
          icon={AlertTriangle}
          label="Projets en retard"
          value={k?.lateProjects}
          hint={k ? `${Math.round(k.lateRate * 100)} % des projets en cours` : undefined}
          tone="danger"
        />
        <StatTile icon={ClipboardCheck} label="Tranches à valider" value={k?.tranchesToValidate} tone="warning" />
        <StatTile icon={Wallet} label="Tranches en paiement" value={k?.tranchesInPayment} tone="accent" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Projets par étape</CardTitle>
          <CardDescription>Dernier jalon franchi par chaque projet.</CardDescription>
        </CardHeader>
        <CardContent>
          {indicators.isError ? (
            <p className="text-sm text-muted-foreground">Répartition indisponible.</p>
          ) : k ? (
            <ul className="flex flex-wrap gap-2">
              {k.byStep.map((s) => (
                <li key={s.step}>
                  <button
                    type="button"
                    onClick={() => setFilter({ ...filter, etape: filter.etape === s.step ? "" : s.step })}
                    aria-pressed={filter.etape === s.step}
                    className="focus-ring inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-sm hover:bg-muted"
                  >
                    {s.label} <Badge tone={STEP_TONE[s.step]}>{s.count}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Skeleton className="h-10 w-full" />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Projets</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {select("guichet", "Guichet", facets?.guichets)}
            {select("universite", "Université", facets?.universites)}
            {select("entreprise", "Entreprise", facets?.entreprises)}
            {select("laboratoire", "Laboratoire", facets?.laboratoires)}
            {select("promotion", "Promotion", facets?.promotions)}
            {select("etape", "Étape", facets?.etapes)}
            <div className="min-w-0 sm:col-span-2">
              <Label htmlFor="filter-search">Recherche</Label>
              <Input
                id="filter-search"
                placeholder="Étudiant ou titre du projet"
                value={filter.search}
                onChange={(e) => setFilter({ ...filter, search: e.target.value })}
              />
            </div>
          </div>
          <AnnexError query={indicators} message="Les listes des filtres n'ont pas pu être chargées." />
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4" checked={filter.late} onChange={(e) => setFilter({ ...filter, late: e.target.checked })} />
              En retard
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={filter.toValidate}
                onChange={(e) => setFilter({ ...filter, toValidate: e.target.checked })}
              />
              Tranche à valider
            </label>
          </div>

          {activeOfficerFilters(filter) > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setFilter(EMPTY)}>
              Effacer les filtres
            </Button>
          )}

          {list.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : list.isError ? (
            <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
              La liste des projets n&apos;a pas pu être chargée.
              <Button type="button" variant="ghost" size="sm" className="ml-2" onClick={() => void list.refetch()}>
                Réessayer
              </Button>
            </p>
          ) : !list.data || list.data.length === 0 ? (
            <EmptyState title="Aucun projet" description="Aucun projet ne correspond à ces filtres." />
          ) : (
            <div className="overflow-x-auto">
              <p className="sr-only" aria-live="polite">
                {list.data.length} projet(s) affiché(s)
              </p>
              <table className="table-stack w-full min-w-[760px] text-left text-sm" data-testid="officer-projects">
                <caption className="sr-only">Projets suivis</caption>
                <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 pr-3">Projet</th>
                    <th scope="col" className="py-2 pr-3">Étape</th>
                    <th scope="col" className="py-2 pr-3">Tranches</th>
                    <th scope="col" className="py-2 pr-3">Prochaine échéance</th>
                    <th scope="col" className="py-2"><span className="sr-only">Ouvrir</span></th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.map((p) => (
                    <tr key={p.id} className="border-b border-border align-top">
                      <td data-primary className="py-3 pr-3">
                        <p className="font-medium text-foreground [overflow-wrap:anywhere]">{p.projectTitle}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.scholar.fullName} · {p.guichet.code}
                          {p.university ? ` · ${p.university.name}` : ""}
                          {p.promotion ? ` · promotion ${p.promotion}` : ""}
                        </p>
                      </td>
                      <td data-label="Étape" className="py-3 pr-3">
                        <Badge tone={STEP_TONE[p.step]}>{p.outcome ? p.outcome.label : p.stepLabel}</Badge>
                        {p.lateCount > 0 && (
                          <Badge tone="danger" className="ml-1">
                            {p.lateCount} en retard
                          </Badge>
                        )}
                      </td>
                      <td data-label="Tranches" className="py-3 pr-3">
                        <span className="inline-flex flex-wrap justify-end gap-1 sm:justify-start">
                          {p.tranches.map((t, index) => (
                            <Badge key={t.deliverableId} tone={TRANCHE_STATUS[t.status].tone} title={t.title}>
                              {index + 1}. {TRANCHE_STATUS[t.status].label}
                            </Badge>
                          ))}
                        </span>
                        {p.toValidateCount > 0 && <p className="mt-1 text-xs font-medium text-warning">{p.toValidateCount} à valider</p>}
                      </td>
                      <td data-label="Prochaine échéance" className="py-3 pr-3">
                        {p.nextDeliverable ? `${formatDate(p.nextDeliverable.dueDate)} · ${p.nextDeliverable.title}` : "-"}
                      </td>
                      <td className="py-3 text-right">
                        <Link
                          href={`/suivi-memoire/projets/${p.id}`}
                          className="focus-ring inline-flex items-center gap-1 whitespace-nowrap text-sm font-medium text-primary-700 hover:underline"
                        >
                          Ouvrir <ArrowRight className="h-4 w-4" aria-hidden />
                          <span className="sr-only">le projet {p.projectTitle}</span>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Candidatures retenues en attente de dossier</CardTitle>
          <CardDescription>Étape « candidature » : mise en relation et ouverture du dossier par le Programme.</CardDescription>
        </CardHeader>
        <CardContent>
          {candidatures.isLoading ? (
            <Skeleton className="h-12 w-full" />
          ) : candidatures.isError ? (
            <AnnexError query={candidatures} message="La liste des candidatures n'a pas pu être chargée." />
          ) : candidatures.data && candidatures.data.length > 0 ? (
            <ul className="divide-y divide-border">
              {candidatures.data.map((a) => (
                <li key={a.id} className="flex flex-col gap-1 py-2 text-sm sm:flex-row sm:justify-between">
                  <span className="min-w-0 font-medium text-foreground [overflow-wrap:anywhere]">{a.scholar.fullName}</span>
                  <span className="text-muted-foreground [overflow-wrap:anywhere]">
                    {a.guichet.code}
                    {a.problem ? ` · ${a.problem.title}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Aucune candidature en attente.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
