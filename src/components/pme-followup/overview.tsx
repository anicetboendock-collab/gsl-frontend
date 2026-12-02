"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Award, BriefcaseBusiness, Building2, Handshake, TrendingUp, Users, Wallet } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import { formatAmount, type PmeAlertRow, type PmeIndicators } from "@/lib/pme-followup";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { StatTile } from "@/components/pme-followup/shared";

function Bars({ rows, total }: { rows: { key: string; label: string; count: number }[]; total: number }) {
  return (
    <ul className="space-y-2.5">
      {rows.map((row) => {
        const share = total ? Math.round((row.count / total) * 100) : 0;
        return (
          <li key={row.key} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-foreground">{row.label}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {row.count} <span className="sr-only">MPME</span>
              </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-surface-muted" aria-hidden>
              <div className="h-2 rounded-full bg-primary" style={{ width: `${share}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Vue d'ensemble : indicateurs du Parcours MPME et alertes. */
export function PmeOverview() {
  const indicators = useQuery({
    queryKey: ["suivi-pme", "indicateurs"],
    queryFn: async () => (await apiClient.get<PmeIndicators>("/suivi-pme/indicateurs")).data!,
  });
  const alerts = useQuery({
    queryKey: ["suivi-pme", "alertes"],
    queryFn: async () => (await apiClient.get<PmeAlertRow[]>("/suivi-pme/alertes")).data ?? [],
  });
  const k = indicators.data;
  const cost = k?.costPerPme;

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Suivi-évaluation du Parcours MPME</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Progression de chaque MPME accompagnée et résultats du Parcours : diagnostic, mise à niveau, Attestation GCL,
          référencement et contrats.
        </p>
      </div>

      {indicators.isError && (
        <p role="alert" className="rounded-xl bg-danger/10 p-4 text-sm text-danger">
          Les indicateurs n&apos;ont pas pu être chargés.
        </p>
      )}

      <section aria-labelledby="pme-kpis" className="space-y-3">
        <h2 id="pme-kpis" className="sr-only">
          Indicateurs clés
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {k ? (
            <>
              <StatTile icon={Building2} label="MPME suivies" value={k.pmeTotal} />
              <StatTile icon={Award} label="MPME attestées (attestation valide)" value={k.attested} tone="success" hint={`${k.attestationsIssued} attestation(s) délivrée(s)`} />
              <StatTile icon={Handshake} label="MPME référencées" value={k.referenced} tone="accent" />
              <StatTile icon={BriefcaseBusiness} label="Contrats de sous-traitance signés" value={k.contractsSigned} hint={k.contractAmounts.map((a) => formatAmount(a.total, a.currency)).join(" · ") || undefined} />
              <StatTile icon={Users} label="Emplois déclarés" value={k.jobsDeclared} />
              <StatTile
                icon={TrendingUp}
                label="Progression moyenne de classe"
                value={k.classProgressionSample ? `${k.averageClassProgression > 0 ? "+" : ""}${k.averageClassProgression.toLocaleString("fr-FR")}` : "-"}
                hint={k.classProgressionSample ? `sur ${k.classProgressionSample} MPME diagnostiquées au moins deux fois` : "Aucune MPME diagnostiquée deux fois"}
                tone="primary"
              />
              <Card className="sm:col-span-2">
                <CardContent className="flex items-start gap-4 p-5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warning/10 text-warning">
                    <Wallet className="h-5 w-5" aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">Coût moyen d&apos;accompagnement par MPME</p>
                    {cost?.available ? (
                      <ul className="mt-1 space-y-0.5 text-sm tabular-nums">
                        {(cost.amounts ?? []).map((a) => (
                          <li key={a.currency}>
                            <span className="font-semibold">{formatAmount(a.perPme, a.currency)}</span>{" "}
                            <span className="text-muted-foreground">({formatAmount(a.total, a.currency)} dépensés, {cost.accompanied} MPME)</span>
                          </li>
                        ))}
                        {!cost.amounts?.length && <li className="text-muted-foreground">Aucune dépense enregistrée.</li>}
                      </ul>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">{cost?.message ?? "Données financières non encore disponibles"}</p>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">Exécution financière du dispositif Parcours MPME (Partie E).</p>
                  </div>
                </CardContent>
              </Card>
            </>
          ) : (
            Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24" />)
          )}
        </div>
      </section>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-lg">MPME par étape atteinte</CardTitle>
            <CardDescription>Étape la plus avancée franchie par chaque MPME.</CardDescription>
          </CardHeader>
          <CardContent>
            {k ? <Bars rows={k.byStep.map((r) => ({ key: r.step, label: r.label, count: r.count }))} total={k.pmeTotal} /> : <Skeleton className="h-48" />}
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-lg">MPME par classe IVP-MPME</CardTitle>
            <CardDescription>Dernier diagnostic validé (A ≥ 85, B 60–84, C 35–59, D &lt; 35).</CardDescription>
          </CardHeader>
          <CardContent>
            {k ? (
              <Bars
                rows={[
                  ...k.byClass.map((r) => ({ key: r.class, label: `Classe ${r.class}`, count: r.count })),
                  { key: "none", label: "Sans diagnostic validé", count: k.notDiagnosed },
                ]}
                total={k.pmeTotal}
              />
            ) : (
              <Skeleton className="h-48" />
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="text-lg">Délais moyens par étape</CardTitle>
          <CardDescription>Jours écoulés depuis l&apos;étape franchie précédente.</CardDescription>
        </CardHeader>
        <CardContent>
          {k ? (
            <table className="table-stack w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-medium">Étape</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Délai moyen</th>
                  <th scope="col" className="py-2 text-right font-medium">MPME</th>
                </tr>
              </thead>
              <tbody>
                {k.averageDelays.map((row) => (
                  <tr key={row.step} className="border-b border-border last:border-0">
                    <td data-primary className="py-2 pr-3 font-medium text-foreground">{row.label}</td>
                    <td data-label="Délai moyen" className="py-2 pr-3 text-right tabular-nums">
                      {row.averageDays === null ? "-" : `${row.averageDays.toLocaleString("fr-FR")} j`}
                    </td>
                    <td data-label="MPME" className="py-2 text-right tabular-nums">{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Skeleton className="h-40" />
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="pme-alerts">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle id="pme-alerts" className="text-lg">
              Alertes
            </CardTitle>
            <CardDescription>
              {k?.alerts.map((a) => `${a.label} : ${a.count}`).join(" · ") ?? "Attestations à renouveler, MPME inactives, plans en retard."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {alerts.isLoading ? (
              <Skeleton className="h-24" />
            ) : alerts.isError ? (
              <p role="alert" className="rounded-xl bg-danger/10 p-4 text-sm text-danger">
                Les alertes n&apos;ont pas pu être chargées.
              </p>
            ) : alerts.data?.length ? (
              <ul className="divide-y divide-border" data-testid="pme-alert-list">
                {alerts.data.map((alert, index) => (
                  <li key={`${alert.journeyId}-${alert.kind}-${index}`} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{alert.label}</p>
                      <p className="text-sm text-muted-foreground">{alert.message}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                      {alert.dueDate && <span>{formatDate(alert.dueDate)}</span>}
                      <Link href={`/suivi-pme/pme/${alert.journeyId}`} className="focus-ring rounded font-medium text-primary-700 hover:underline">
                        Ouvrir la fiche<span className="sr-only"> de {alert.entityName}</span>
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Aucune alerte" description="Aucune attestation à renouveler, MPME inactive ni plan en retard." />
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
