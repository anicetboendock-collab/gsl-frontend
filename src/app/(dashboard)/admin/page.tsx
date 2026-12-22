"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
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
import { RevealGroup, RevealItem } from "@/components/motion/reveal";
import type { FollowUpKpis } from "@/lib/followup";
import { BreakdownChart, IndicatorCard, ReportState, StatusBar } from "@/components/reporting";
import { formatNumber, formatUsd } from "@/lib/reporting";
import { LoadError } from "@/components/admin-programme/kit";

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

export default function AdminDashboardPage() {
  const kpiQuery = useQuery({
    queryKey: ["admin", "kpi"],
    queryFn: async () => {
      const res = await apiClient.get<KpiResponse>("/reporting/kpi");
      return res.data ?? null;
    },
  });

  const candidaturesQuery = useQuery({
    queryKey: ["admin", "candidatures", "review", "count"],
    queryFn: async () => {
      const res = await apiClient.get<{ id: string }[]>("/candidatures?scope=review");
      return res.data?.length ?? 0;
    },
  });

  const problematiquesQuery = useQuery({
    queryKey: ["admin", "problematiques", "review", "count"],
    queryFn: async () => {
      const res = await apiClient.get<{ id: string }[]>("/problematiques?scope=review");
      return res.data?.length ?? 0;
    },
  });

  // Suivi des boursiers : livrables a evaluer, tranches a verser, retards.
  const suiviQuery = useQuery({
    queryKey: ["admin", "suivis", "kpis"],
    queryFn: async () => (await apiClient.get<FollowUpKpis>("/admin/suivis/indicateurs")).data ?? null,
  });

  const { data: kpi, isLoading, isError } = kpiQuery;
  const { data: candidaturesEnAttente, isLoading: loadingCandidatures } = candidaturesQuery;
  const { data: problematiquesEnAttente, isLoading: loadingProblematiques } = problematiquesQuery;
  const { data: suivi, isLoading: loadingSuivi } = suiviQuery;
  const failed = [kpiQuery, candidaturesQuery, problematiquesQuery, suiviQuery].filter((q) => q.isError && q.data === undefined);

  const breakdown = (kpi?.byGuichet ?? []).map((row) => ({
    key: row.guichet.id,
    label: `${row.guichet.code} · ${row.guichet.name}`,
    value: row.projectsCount,
  }));
  const pipeline = kpi?.pipeline;
  const pipelineStatus = pipeline
    ? [
        { key: "validated", label: "Candidatures validées", value: pipeline.applicationsValidated },
        {
          key: "pending",
          label: "Candidatures non validées",
          value: Math.max(0, pipeline.applicationsReceived - pipeline.applicationsValidated),
        },
      ]
    : [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Tableau de bord</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Vue d&apos;ensemble du programme Génération Contenu Local.
        </p>
      </div>

      {failed.length > 0 && <LoadError error={failed[0]!.error} onRetry={() => failed.forEach((q) => void q.refetch())} />}

      <RevealGroup className="grid auto-rows-fr gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <RevealItem>
          <IndicatorCard
            icon={Inbox}
            label="Candidatures reçues"
            value={isLoading ? undefined : kpi?.pipeline.applicationsReceived}
          />
        </RevealItem>
        <RevealItem>
          <IndicatorCard
            icon={CheckCircle2}
            label="Candidatures validées"
            value={isLoading ? undefined : kpi?.pipeline.applicationsValidated}
          />
        </RevealItem>
        <RevealItem>
          <IndicatorCard
            icon={Send}
            label="Projets soumis"
            value={isLoading ? undefined : kpi?.pipeline.projectsSubmitted}
          />
        </RevealItem>
        <RevealItem>
          <IndicatorCard
            icon={BadgeCheck}
            label="Projets validés"
            value={isLoading ? undefined : kpi?.pipeline.projectsValidated}
          />
        </RevealItem>
        <RevealItem>
          <IndicatorCard
            icon={Building2}
            label="MPME créées"
            value={isLoading ? undefined : kpi?.entrepreneurship.smesCreated}
          />
        </RevealItem>
        <RevealItem>
          <IndicatorCard
            icon={Briefcase}
            label="Emplois créés"
            value={isLoading ? undefined : kpi?.entrepreneurship.jobsCreated}
          />
        </RevealItem>
        <RevealItem>
          <IndicatorCard
            icon={Wallet}
            label="Financement approuvé"
            value={isLoading ? undefined : kpi?.finance.fundingApproved}
            format={formatUsd}
          />
        </RevealItem>
        <RevealItem>
          <IndicatorCard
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
            <ReportState
              isLoading={isLoading}
              isError={isError}
              isEmpty={breakdown.length === 0}
              emptyDescription="Aucun projet n'a encore été déposé."
            >
              <BreakdownChart title="Projets par guichet" unit="projet(s)" items={breakdown} testId="admin-by-guichet" />
            </ReportState>
          </CardContent>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Candidatures</CardTitle>
              <CardDescription>Validées parmi les candidatures reçues.</CardDescription>
            </CardHeader>
            <CardContent>
              <ReportState isLoading={isLoading} isError={isError} isEmpty={!pipeline || pipeline.applicationsReceived === 0} emptyTitle="Aucune candidature reçue">
                <StatusBar title="Candidatures" items={pipelineStatus} testId="admin-candidatures-status" />
              </ReportState>
            </CardContent>
          </Card>

          <Link href="/admin/suivi" data-testid="admin-home-suivi">
            <Card className="transition-all hover:-translate-y-0.5 hover:border-[var(--dash-soft-border)] hover:shadow-md">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-success/25 bg-success/10 text-success">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-2xl font-bold tabular-nums text-foreground">{loadingSuivi ? "…" : suivi ? formatNumber(suivi.running) : "–"}</p>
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
            <Card className="transition-all hover:-translate-y-0.5 hover:border-[var(--dash-soft-border)] hover:shadow-md">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] text-[var(--dash-soft-fg)]">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-2xl font-bold tabular-nums text-foreground">
                    {loadingCandidatures ? "…" : candidaturesEnAttente === undefined ? "–" : formatNumber(candidaturesEnAttente)}
                  </p>
                  <p className="text-xs text-muted-foreground">Candidature(s) à réviser</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
              </CardContent>
            </Card>
          </Link>

          <Link href="/admin/problematiques">
            <Card className="transition-all hover:-translate-y-0.5 hover:border-[var(--dash-soft-border)] hover:shadow-md">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent-200 bg-accent-100 text-accent-foreground">
                  <Lightbulb className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-2xl font-bold tabular-nums text-foreground">
                    {loadingProblematiques ? "…" : problematiquesEnAttente === undefined ? "–" : formatNumber(problematiquesEnAttente)}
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
