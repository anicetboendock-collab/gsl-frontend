"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Inbox,
  CheckCircle2,
  FolderKanban,
  BadgeCheck,
  Building2,
  Users,
  Wallet,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Reveal, RevealGroup, RevealItem } from "@/components/motion/reveal";
import Link from "next/link";
import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import { LoadError } from "@/components/admin-programme/kit";

interface GlobalKpis {
  pipeline: {
    applicationsReceived: number;
    applicationsValidated: number;
    projectsSubmitted: number;
    projectsValidated: number;
  };
  entrepreneurship: { smesCreated: number; jobsCreated: number };
  finance: { fundingApproved: number };
  impact: { projectsFunded: number };
  byGuichet: { guichet?: { id: string; name: string; code: string }; projectsCount: number }[];
}

const BAR_COLOR = "#0050b8"; // primary-600 : hue unique, seule mesure encodee par la longueur de la barre

function useKpis() {
  return useQuery({
    queryKey: ["reporting", "kpi"],
    queryFn: async () => {
      const res = await apiClient.get<GlobalKpis>("/reporting/kpi");
      return res.data ?? null;
    },
  });
}

export default function PartenaireDashboardPage() {
  const { data: kpis, isLoading, isError, error, refetch } = useKpis();
  const failed = isError && !kpis;

  const chartData = (kpis?.byGuichet ?? [])
    .filter((row) => row.guichet)
    .map((row) => ({ name: row.guichet!.name, code: row.guichet!.code, projectsCount: row.projectsCount }))
    .sort((a, b) => b.projectsCount - a.projectsCount);

  return (
    <div className="space-y-8">
      <WelcomePanel space="partenaire" />
      <Card>
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-lg font-semibold text-foreground">Réseau de transparence</p>
            <p className="text-sm text-muted-foreground">
              Suivez la réception, l&apos;affectation et l&apos;utilisation des fonds que vous avez confiés à l&apos;Incubateur.
            </p>
          </div>
          <Link
            href="/partenaire/transparence"
            className="focus-ring inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-700"
          >
            Suivre mes fonds
          </Link>
        </CardContent>
      </Card>
      <Reveal>
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Tableau de bord</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Indicateurs agrégés du programme Génération Contenu Local, tous guichets confondus.
          </p>
        </div>
      </Reveal>

      {failed && <LoadError error={error} onRetry={() => void refetch()} />}

      <RevealGroup className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <RevealItem>
          <StatTile
            icon={Inbox}
            label="Candidatures reçues"
            value={kpis?.pipeline.applicationsReceived}
            loading={isLoading}
          />
        </RevealItem>
        <RevealItem>
          <StatTile
            icon={CheckCircle2}
            label="Candidatures validées"
            value={kpis?.pipeline.applicationsValidated}
            loading={isLoading}
            tone="success"
          />
        </RevealItem>
        <RevealItem>
          <StatTile
            icon={FolderKanban}
            label="Projets soumis"
            value={kpis?.pipeline.projectsSubmitted}
            loading={isLoading}
          />
        </RevealItem>
        <RevealItem>
          <StatTile
            icon={BadgeCheck}
            label="Projets validés"
            value={kpis?.pipeline.projectsValidated}
            loading={isLoading}
            tone="success"
          />
        </RevealItem>
        <RevealItem>
          <StatTile
            icon={Building2}
            label="MPME créées"
            value={kpis?.entrepreneurship.smesCreated}
            loading={isLoading}
            tone="accent"
          />
        </RevealItem>
        <RevealItem>
          <StatTile
            icon={Users}
            label="Emplois créés"
            value={kpis?.entrepreneurship.jobsCreated}
            loading={isLoading}
            tone="accent"
          />
        </RevealItem>
        <RevealItem>
          <StatTile
            icon={Wallet}
            label="Financement approuvé"
            value={kpis?.finance.fundingApproved}
            loading={isLoading}
            suffix=" USD"
            tone="success"
          />
        </RevealItem>
      </RevealGroup>

      {!failed && (
        <Reveal delay={0.1}>
          <Card>
            <CardHeader>
              <CardTitle>Projets par guichet</CardTitle>
              <CardDescription>Nombre de projets enregistrés dans chacun des guichets sectoriels.</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-80 w-full" />
              ) : chartData.length === 0 ? (
                <EmptyState
                  title="Pas encore de données"
                  description="Les projets par guichet apparaîtront ici dès qu'ils seront enregistrés."
                />
              ) : (
                <div style={{ height: Math.max(280, chartData.length * 42) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      layout="vertical"
                      margin={{ top: 4, right: 32, bottom: 4, left: 4 }}
                      barCategoryGap={10}
                    >
                      <CartesianGrid horizontal={false} stroke="hsl(var(--border))" strokeDasharray="0" />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }}
                        axisLine={{ stroke: "hsl(var(--border))" }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={170}
                        tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }}
                        axisLine={{ stroke: "hsl(var(--border))" }}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: "hsl(var(--surface-muted))" }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const first = payload[0];
                          if (!first) return null;
                          const row = first.payload as { name: string; code: string; projectsCount: number };
                          return (
                            <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
                              <p className="font-medium text-foreground">{row.name}</p>
                              <p className="mt-0.5 text-muted-foreground">
                                {row.projectsCount} projet{row.projectsCount > 1 ? "s" : ""}
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="projectsCount" fill={BAR_COLOR} radius={[0, 4, 4, 0]} maxBarSize={22}>
                        <LabelList
                          dataKey="projectsCount"
                          position="right"
                          style={{ fill: "hsl(var(--foreground))", fontSize: 12 }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </Reveal>
      )}
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  loading,
  suffix,
  tone = "primary",
}: {
  icon: typeof Inbox;
  label: string;
  value?: number;
  loading: boolean;
  suffix?: string;
  tone?: "primary" | "success" | "accent";
}) {
  const toneClasses =
    tone === "success"
      ? "bg-success/10 text-success"
      : tone === "accent"
        ? "bg-accent-100 text-accent-foreground"
        : "bg-primary-50 text-primary-700";

  return (
    <Card>
      <CardContent className="flex items-start gap-4 p-5">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${toneClasses}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          {loading ? (
            <div className="mt-1.5">
              <Skeleton className="h-6 w-16" />
            </div>
          ) : (
            <p className="mt-0.5 truncate font-display text-2xl font-bold text-foreground">
              {value == null ? "–" : `${value.toLocaleString("fr-FR")}${suffix ?? ""}`}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
