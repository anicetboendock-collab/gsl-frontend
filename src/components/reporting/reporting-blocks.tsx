"use client";

import type { ComponentType } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BadgeCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  Inbox,
  Rocket,
  Send,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { RevealGroup, RevealItem } from "@/components/motion/reveal";

export interface KpiResponse {
  pipeline: {
    applicationsReceived: number;
    applicationsValidated: number;
    projectsSubmitted: number;
    projectsValidated: number;
  };
  entrepreneurship: { smesCreated: number; jobsCreated: number };
  finance: { fundingApproved: number };
  impact: { projectsFunded: number };
  byGuichet: { guichet: { id: string; name: string; code: string }; projectsCount: number }[];
}

const BAR_COLOR = "#0050b8";

export function formatReportingNumber(value: number) {
  return value.toLocaleString("fr-FR");
}

export function formatReportingCurrency(value: number) {
  return `${value.toLocaleString("fr-FR")} USD`;
}

/** Carte KPI réutilisable pour les tableaux de bord de reporting (§4.8). */
export function ReportingStatCard({
  icon: Icon,
  label,
  value,
  format = formatReportingNumber,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value?: number;
  format?: (value: number) => string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-2xl font-bold text-foreground">
            {value === undefined ? "–" : format(value)}
          </p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

/** Grille des 8 indicateurs clés du Programme (consommée par /admin et par les espaces institution/partenaire A-10). */
export function ReportingKpiGrid({ kpi, isLoading }: { kpi?: KpiResponse | null; isLoading: boolean }) {
  return (
    <RevealGroup className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      <RevealItem>
        <ReportingStatCard
          icon={Inbox}
          label="Candidatures reçues"
          value={isLoading ? undefined : kpi?.pipeline.applicationsReceived}
        />
      </RevealItem>
      <RevealItem>
        <ReportingStatCard
          icon={CheckCircle2}
          label="Candidatures validées"
          value={isLoading ? undefined : kpi?.pipeline.applicationsValidated}
        />
      </RevealItem>
      <RevealItem>
        <ReportingStatCard
          icon={Send}
          label="Projets soumis"
          value={isLoading ? undefined : kpi?.pipeline.projectsSubmitted}
        />
      </RevealItem>
      <RevealItem>
        <ReportingStatCard
          icon={BadgeCheck}
          label="Projets validés"
          value={isLoading ? undefined : kpi?.pipeline.projectsValidated}
        />
      </RevealItem>
      <RevealItem>
        <ReportingStatCard
          icon={Building2}
          label="MPME créées"
          value={isLoading ? undefined : kpi?.entrepreneurship.smesCreated}
        />
      </RevealItem>
      <RevealItem>
        <ReportingStatCard
          icon={Briefcase}
          label="Emplois créés"
          value={isLoading ? undefined : kpi?.entrepreneurship.jobsCreated}
        />
      </RevealItem>
      <RevealItem>
        <ReportingStatCard
          icon={Wallet}
          label="Financement approuvé"
          value={isLoading ? undefined : kpi?.finance.fundingApproved}
          format={formatReportingCurrency}
        />
      </RevealItem>
      <RevealItem>
        <ReportingStatCard
          icon={Rocket}
          label="Projets financés"
          value={isLoading ? undefined : kpi?.impact.projectsFunded}
        />
      </RevealItem>
    </RevealGroup>
  );
}

/** Graphique réutilisable de répartition des projets par guichet sectoriel. */
export function ProjectsByGuichetChart({
  byGuichet,
  isLoading,
  className,
}: {
  byGuichet?: KpiResponse["byGuichet"];
  isLoading: boolean;
  className?: string;
}) {
  const sorted = [...(byGuichet ?? [])].sort((a, b) => b.projectsCount - a.projectsCount);
  const chartData = sorted.map((row) => ({
    name: row.guichet.code,
    fullName: row.guichet.name,
    projets: row.projectsCount,
  }));

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Projets par guichet</CardTitle>
        <CardDescription>Nombre de projets déposés dans chaque guichet sectoriel.</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : chartData.length === 0 ? (
          <EmptyState title="Aucune donnée disponible" description="Aucun projet n'a encore été déposé." />
        ) : (
          <div className="h-[26rem] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 24, bottom: 4, left: 4 }}
                barCategoryGap={10}
              >
                <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
                <XAxis
                  type="number"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "currentColor", fontSize: 12 }}
                  className="text-muted-foreground"
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  width={90}
                  tick={{ fill: "currentColor", fontSize: 12 }}
                  className="text-muted-foreground"
                />
                <Tooltip
                  cursor={{ fill: "hsl(var(--surface-muted))" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0]?.payload as (typeof chartData)[number] | undefined;
                    if (!row) return null;
                    return (
                      <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
                        <p className="font-medium text-foreground">{row.fullName}</p>
                        <p className="mt-0.5 text-muted-foreground">
                          {formatReportingNumber(row.projets)} projet(s)
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="projets" fill={BAR_COLOR} radius={[0, 4, 4, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
