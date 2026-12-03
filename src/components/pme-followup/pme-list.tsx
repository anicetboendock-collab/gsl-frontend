"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import { ALERT_LABELS, CLASS_LABELS, STEP_LABELS, STEP_ORDER, type AlertKind, type PmeIndicators, type PmeItem } from "@/lib/pme-followup";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { AlertBadges, ClassBadge } from "@/components/pme-followup/shared";
import { AnnexError, LoadError } from "@/components/admin-programme/kit";

const EMPTY = { step: "", classification: "", sector: "", territory: "", alert: "", search: "" };

/** Liste des MPME suivies, filtrable par étape, classe, secteur, territoire et alerte. */
export function PmeList() {
  const id = useId();
  const [filter, setFilter] = useState(EMPTY);
  const facets = useQuery({
    queryKey: ["suivi-pme", "indicateurs"],
    queryFn: async () => (await apiClient.get<PmeIndicators>("/suivi-pme/indicateurs")).data!,
  });
  const list = useQuery({
    queryKey: ["suivi-pme", "pme", filter],
    queryFn: async () => {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(filter)) if (value.trim()) params.set(key, value.trim());
      return (await apiClient.get<PmeItem[]>(`/suivi-pme/pme?${params}`)).data ?? [];
    },
  });
  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setFilter((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">MPME suivies</h1>
        <p className="mt-1 text-sm text-muted-foreground">Une fiche par MPME inscrite au Parcours MPME, de l&apos;inscription aux contrats obtenus.</p>
      </div>

      <Card>
        <CardContent className="p-4">
          <form role="search" aria-label="Filtrer les MPME" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6" onSubmit={(e) => e.preventDefault()}>
            <div className="min-w-0">
              <Label htmlFor={`${id}-search`}>Entreprise</Label>
              <Input id={`${id}-search`} type="search" value={filter.search} onChange={set("search")} placeholder="Nom de la MPME" />
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-step`}>Étape atteinte</Label>
              <Select id={`${id}-step`} value={filter.step} onChange={set("step")}>
                <option value="">Toutes</option>
                {STEP_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {STEP_LABELS[s]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-class`}>Classe IVP-MPME</Label>
              <Select id={`${id}-class`} value={filter.classification} onChange={set("classification")}>
                <option value="">Toutes</option>
                {Object.entries(CLASS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-sector`}>Secteur</Label>
              <Select id={`${id}-sector`} value={filter.sector} onChange={set("sector")}>
                <option value="">Tous</option>
                {facets.data?.facets.sectors.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-territory`}>Territoire</Label>
              <Select id={`${id}-territory`} value={filter.territory} onChange={set("territory")}>
                <option value="">Tous</option>
                {facets.data?.facets.territories.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0">
              <Label htmlFor={`${id}-alert`}>Alerte</Label>
              <Select id={`${id}-alert`} value={filter.alert} onChange={set("alert")}>
                <option value="">Toutes</option>
                {(Object.keys(ALERT_LABELS) as AlertKind[]).map((k) => (
                  <option key={k} value={k}>
                    {ALERT_LABELS[k]}
                  </option>
                ))}
              </Select>
            </div>
          </form>
          <AnnexError query={facets} message="Les filtres « Secteur » et « Territoire » n'ont pas pu être chargés." />
          {Object.values(filter).some(Boolean) && (
            <Button variant="ghost" size="sm" className="mt-3" onClick={() => setFilter(EMPTY)}>
              Effacer les filtres
            </Button>
          )}
        </CardContent>
      </Card>

      {list.isLoading ? (
        <Skeleton className="h-64" />
      ) : list.isError ? (
        <LoadError error={list.error} onRetry={() => void list.refetch()} />
      ) : !list.data?.length ? (
        <EmptyState title="Aucune MPME" description="Aucune MPME ne correspond à ces filtres." />
      ) : (
        <Card className="min-w-0">
          <CardContent className="p-0 sm:p-2">
            <p className="sr-only" aria-live="polite">
              {list.data.length} MPME affichée(s)
            </p>
            <table className="table-stack w-full text-sm" data-testid="pme-table">
              <caption className="sr-only">MPME suivies</caption>
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-3 py-2 font-medium">Entreprise</th>
                  <th scope="col" className="px-3 py-2 font-medium">Étape atteinte</th>
                  <th scope="col" className="px-3 py-2 font-medium">Classe</th>
                  <th scope="col" className="px-3 py-2 font-medium">Mise à niveau</th>
                  <th scope="col" className="px-3 py-2 font-medium">Attestation</th>
                  <th scope="col" className="px-3 py-2 font-medium">Alertes</th>
                  <th scope="col" className="px-3 py-2">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((pme) => (
                  <tr key={pme.id} className="border-b border-border px-4 last:border-0 sm:px-0">
                    <td data-primary className="px-3 py-3">
                      <p className="font-medium text-foreground">{pme.entity.name}</p>
                      <p className="text-xs text-muted-foreground">{[pme.entity.sector, pme.entity.territory].filter(Boolean).join(" · ") || "-"}</p>
                    </td>
                    <td data-label="Étape" className="px-3 py-3">{pme.step.label}</td>
                    <td data-label="Classe" className="px-3 py-3">
                      <ClassBadge value={pme.classification} />
                      {pme.score && <span className="ml-1 text-xs tabular-nums text-muted-foreground">{pme.score}/100</span>}
                    </td>
                    <td data-label="Mise à niveau" className="px-3 py-3 tabular-nums">
                      {pme.upgrade.total ? `${pme.upgrade.done}/${pme.upgrade.total} réalisées` : "-"}
                    </td>
                    <td data-label="Attestation" className="px-3 py-3">
                      {pme.attestation ? `${pme.attestation.statusLabel} · ${formatDate(pme.attestation.validUntil)}` : "-"}
                    </td>
                    <td data-label="Alertes" className="px-3 py-3">
                      <AlertBadges alerts={pme.alerts} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Link
                        href={`/suivi-pme/pme/${pme.id}`}
                        className="focus-ring inline-flex items-center gap-1 whitespace-nowrap rounded font-medium text-primary-700 hover:underline"
                      >
                        Fiche<span className="sr-only"> de {pme.entity.name}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
