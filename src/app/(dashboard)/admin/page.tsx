"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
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
  Inbox,
  CheckCircle2,
  Send,
  BadgeCheck,
  Building2,
  Briefcase,
  Wallet,
  Rocket,
  ArrowRight,
  FileText,
  Lightbulb,
  GraduationCap,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { RevealGroup, RevealItem } from "@/components/motion/reveal";
import type { FollowUpKpis } from "@/lib/followup";

interface KpiResponse {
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

function formatNumber(value: number) {
  return value.toLocaleString("fr-FR");
}

function formatCurrency(value: number) {
  return `${value.toLocaleString("fr-FR")} USD`;
}

export default function AdminDashboardPage() {
  const { data: kpi, isLoading } = useQuery({
    queryKey: ["admin", "kpi"],
    queryFn: async () => {
      const res = await apiClient.get<KpiResponse>("/reporting/kpi");
      return res.data ?? null;
    },
  });

  const { data: candidaturesEnAttente, isLoading: loadingCandidatures } = useQuery({
    queryKey: ["admin", "candidatures", "review", "count"],
    queryFn: async () => {
      const res = await apiClient.get<{ id: string }[]>("/candidatures?scope=review");
      return res.data?.length ?? 0;
    },
  });

  const { data: problematiquesEnAttente, isLoading: loadingProblematiques } = useQuery({
    queryKey: ["admin", "problematiques", "review", "count"],
    queryFn: async () => {
      const res = await apiClient.get<{ id: string }[]>("/problematiques?scope=review");
      return res.data?.length ?? 0;
    },
  });

  // Suivi des boursiers : livrables a evaluer, tranches a verser, retards.
  const { data: suivi, isLoading: loadingSuivi } = useQuery({
    queryKey: ["admin", "suivis", "kpis"],
    queryFn: async () => (await apiClient.get<FollowUpKpis>("/admin/suivis/indicateurs")).data ?? null,
  });

  const byGuichet = [...(kpi?.byGuichet ?? [])].sort((a, b) => b.projectsCount - a.projectsCount);
  const chartData = byGuichet.map((row) => ({
    name: row.guichet.code,
    fullName: row.guichet.name,
    projets: row.projectsCount,
  }));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Tableau de bord</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Vue d&apos;ensemble du programme Génération Contenu Local.
        </p>
      </div>

      <RevealGroup className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <RevealItem>
          <StatCard
            icon={Inbox}
            label="Candidatures reçues"
            value={isLoading ? undefined : kpi?.pipeline.applicationsReceived}
          />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={CheckCircle2}
            label="Candidatures validées"
            value={isLoading ? undefined : kpi?.pipeline.applicationsValidated}
          />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={Send}
            label="Projets soumis"
            value={isLoading ? undefined : kpi?.pipeline.projectsSubmitted}
          />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={BadgeCheck}
            label="Projets validés"
            value={isLoading ? undefined : kpi?.pipeline.projectsValidated}
          />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={Building2}
            label="MPME créées"
            value={isLoading ? undefined : kpi?.entrepreneurship.smesCreated}
          />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={Briefcase}
            label="Emplois créés"
            value={isLoading ? undefined : kpi?.entrepreneurship.jobsCreated}
          />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={Wallet}
            label="Financement approuvé"
            value={isLoading ? undefined : kpi?.finance.fundingApproved}
            format={formatCurrency}
          />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={Rocket}
            label="Projets financés"
            value={isLoading ? undefined : kpi?.impact.projectsFunded}
          />
        </RevealItem>
      </RevealGroup>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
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
                              {formatNumber(row.projets)} projet(s)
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

        <div className="space-y-5">
          <Link href="/admin/suivi" data-testid="admin-home-suivi">
            <Card className="transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-success/10 text-success">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-2xl font-bold text-foreground">{loadingSuivi ? "…" : formatNumber(suivi?.running ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">Boursier(s) en cours : suivi des livrables</p>
                  {suivi && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {suivi.deliverablesToReview} à évaluer · {suivi.tranchesToPay} tranche(s) à verser
                      {suivi.lateDeliverables > 0 && <span className="text-danger"> · {suivi.lateDeliverables} en retard</span>}
                    </p>
                  )}
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
              </CardContent>
            </Card>
          </Link>

          <Link href="/admin/candidatures">
            <Card className="transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-2xl font-bold text-foreground">
                    {loadingCandidatures ? "…" : formatNumber(candidaturesEnAttente ?? 0)}
                  </p>
                  <p className="text-xs text-muted-foreground">Candidature(s) à réviser</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
              </CardContent>
            </Card>
          </Link>

          <Link href="/admin/problematiques">
            <Card className="transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-100 text-accent-foreground">
                  <Lightbulb className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-2xl font-bold text-foreground">
                    {loadingProblematiques ? "…" : formatNumber(problematiquesEnAttente ?? 0)}
                  </p>
                  <p className="text-xs text-muted-foreground">Problématique(s) à réviser</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
              </CardContent>
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  format = formatNumber,
}: {
  icon: typeof Inbox;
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
