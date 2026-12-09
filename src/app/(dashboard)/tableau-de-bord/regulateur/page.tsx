"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Building2, Clock3, Lock, MapPinned, Scale, ShieldAlert, Timer } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { RevealGroup, RevealItem } from "@/components/motion/reveal";
import { ClassBadge, OutcomeBadge, PageHeader, StatCard } from "@/components/arbitrage/badges";
import { ClassDistributionChart, IAC_COLOR, PCL_COLOR, ScoreGauge } from "@/components/arbitrage/charts-lazy";
import { OUTCOME_LABELS, formatScore, toNumber, type RegulatorDashboard } from "@/lib/arbitrage";
import { LoadError } from "@/components/admin-programme/kit";

export default function RegulateurDashboardPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["arbitrage", "tableau-de-bord"],
    queryFn: async () => (await apiClient.get<RegulatorDashboard>("/arbitrage/tableau-de-bord")).data ?? null,
  });

  const ind = data?.indicators;
  const totalDecisions = data ? Object.values(data.byClass).reduce((a, b) => a + b, 0) : 0;
  const median = toNumber(ind?.decisionDelayMedianDays ?? null);
  const receivable = toNumber(ind?.receivableRate ?? null);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Tableau de bord consolidé"
        description="Dernière décision LSO par entité, verrous et écarts entre engagements déclarés (PCL) et constat communautaire (IAC)."
      />

      {error && !data && <LoadError error={error} onRetry={() => void refetch()} />}

      <RevealGroup className="grid auto-rows-fr gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <RevealItem>
          <StatCard icon={Building2} label="Entités évaluées" value={isLoading ? undefined : data?.entities} />
        </RevealItem>
        <RevealItem>
          <StatCard icon={Lock} label="Comptes bloqués (IIAC < 35)" value={isLoading ? undefined : data?.blockedEntities} />
        </RevealItem>
        <RevealItem>
          <Link href="/tableau-de-bord/regulateur/contestations" className="block h-full">
            <StatCard icon={Clock3} label="Évaluations à valider" value={isLoading ? undefined : data?.pendingValidations} />
          </Link>
        </RevealItem>
        <RevealItem>
          <Link href="/tableau-de-bord/regulateur/contestations" className="block h-full">
            <StatCard icon={Scale} label="Contestations ouvertes" value={isLoading ? undefined : data?.openContestations} />
          </Link>
        </RevealItem>
      </RevealGroup>

      {ind && (
        <RevealGroup className="grid auto-rows-fr gap-5 sm:grid-cols-3">
          <RevealItem>
            <StatCard
              icon={Timer}
              label="Délai médian dossier complet → décision"
              value={median === null ? "–" : `${formatScore(median, 1)} j ouvrés`}
              hint={`Cible MoU : ${ind.decisionDelayTargetDays} jours ouvrables`}
            />
          </RevealItem>
          <RevealItem>
            <StatCard
              icon={Timer}
              label="Décisions rendues dans le délai"
              value={totalDecisions === 0 ? "–" : `${ind.decisionsWithinTarget} / ${totalDecisions}`}
              hint={totalDecisions === 0 ? undefined : `${formatScore((ind.decisionsWithinTarget / totalDecisions) * 100, 0)} %`}
            />
          </RevealItem>
          <RevealItem>
            <StatCard
              icon={MapPinned}
              label="Campagnes IAC recevables"
              value={receivable === null ? "–" : `${formatScore(receivable, 1)} %`}
              hint={`${ind.receivableCampaigns} / ${ind.closedCampaigns} campagne(s) close(s) · cible 100 %`}
            />
          </RevealItem>
        </RevealGroup>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Répartition par classe</CardTitle>
            <CardDescription>Dernière décision de chaque entité (A ≥ 85, B ≥ 60, C ≥ 35, D en deçà ou verrou).</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : totalDecisions === 0 ? (
              <EmptyState title="Aucune décision rendue" />
            ) : (
              <ClassDistributionChart byClass={data!.byClass} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Issues</CardTitle>
            <CardDescription>Nombre d&apos;entités par issue de décision.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3 text-sm" data-testid="outcome-counts">
              {Object.keys(OUTCOME_LABELS).map((o) => (
                <li key={o} className="flex items-center justify-between gap-3">
                  <OutcomeBadge outcome={o} />
                  <span className="font-semibold text-foreground">{data?.byOutcome[o] ?? 0}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Analyse des écarts PCL / IAC</CardTitle>
          <CardDescription>
            Un écart PCL − IAC ≥ 30 points déclenche la discordance (rapport, suspension des dérogations, audit contradictoire
            IGF). Repères des jauges : 35, 60 et 85.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (data?.gapAnalysis ?? []).length === 0 ? (
            <EmptyState title="Aucune donnée" />
          ) : (
            <table className="w-full min-w-[860px] text-left text-sm table-stack" data-testid="gap-analysis">
              <thead className="text-xs uppercase text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="py-2 pr-3">Entité</th>
                  <th className="py-2 pr-3">Période</th>
                  <th className="py-2 pr-3">PCL déclaré</th>
                  <th className="py-2 pr-3">IAC constaté</th>
                  <th className="py-2 pr-3">Écart</th>
                  <th className="py-2 pr-3">Classe</th>
                  <th className="py-2">Issue</th>
                </tr>
              </thead>
              <tbody>
                {data!.gapAnalysis.map((row) => {
                  const gap = toNumber(row.gap);
                  return (
                    <tr key={`${row.entityId}-${row.period}`} className="border-b border-border/60 align-middle">
                      <td data-primary className="py-3 pr-3">
                        <Link href={`/tableau-de-bord/regulateur/entites/${row.entityId}`} className="font-medium text-primary hover:underline">
                          {row.entityName}
                        </Link>
                        {row.forensicAuditRequired && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-warning">
                            <ShieldAlert className="h-3 w-3" /> Audit forensic requis
                          </p>
                        )}
                      </td>
                      <td data-label="Période" className="py-3 pr-3">{row.period}</td>
                      <td data-label="PCL déclaré" className="py-3 pr-3">
                        <ScoreGauge value={row.pcl} label="PCL" color={PCL_COLOR} />
                      </td>
                      <td data-label="IAC constaté" className="py-3 pr-3">
                        <ScoreGauge value={row.iac} label="IAC" color={IAC_COLOR} />
                      </td>
                      <td data-label="Écart" className="py-3 pr-3 font-semibold">
                        <span>
                          {gap === null ? "–" : formatScore(gap)}
                          {gap !== null && gap >= 30 && <AlertTriangle className="ml-1 inline h-4 w-4 text-warning" aria-label="Discordance" />}
                        </span>
                      </td>
                      <td data-label="Classe" className="py-3 pr-3">
                        <ClassBadge value={row.classification} />
                      </td>
                      <td data-label="Issue" className="py-3">
                        <OutcomeBadge outcome={row.outcome} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
