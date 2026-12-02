"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, FileText, GraduationCap, Lightbulb } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import type { FollowUpKpis } from "@/lib/followup";
import {
  formatReportingNumber,
  ProjectsByGuichetChart,
  ReportingKpiGrid,
  type KpiResponse,
} from "@/components/reporting/reporting-blocks";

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

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Tableau de bord</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Vue d&apos;ensemble du programme Génération Contenu Local.
        </p>
      </div>

      <ReportingKpiGrid kpi={kpi} isLoading={isLoading} />

      <div className="grid gap-5 lg:grid-cols-3">
        <ProjectsByGuichetChart byGuichet={kpi?.byGuichet} isLoading={isLoading} className="lg:col-span-2" />

        <div className="space-y-5">
          <Link href="/admin/suivi" data-testid="admin-home-suivi">
            <Card className="transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-success/10 text-success">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-2xl font-bold text-foreground">
                    {loadingSuivi ? "…" : formatReportingNumber(suivi?.running ?? 0)}
                  </p>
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
                    {loadingCandidatures ? "…" : formatReportingNumber(candidaturesEnAttente ?? 0)}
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
                    {loadingProblematiques ? "…" : formatReportingNumber(problematiquesEnAttente ?? 0)}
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
