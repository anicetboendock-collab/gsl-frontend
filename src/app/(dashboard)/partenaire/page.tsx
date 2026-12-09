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
import { apiClient } from "@/lib/api-client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Reveal, RevealGroup, RevealItem } from "@/components/motion/reveal";
import Link from "next/link";
import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import { LoadError } from "@/components/admin-programme/kit";
import { BreakdownChart, IndicatorCard, ReportState } from "@/components/reporting";
import { formatUsd } from "@/lib/reporting";
import { projectsByGuichet, type GuichetProjects } from "@/lib/institution-reporting";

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
  byGuichet: GuichetProjects[];
}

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

  const byGuichet = projectsByGuichet(kpis?.byGuichet);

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

      {!failed && (
        <RevealGroup className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <RevealItem>
            <IndicatorCard
              icon={Inbox}
              label="Candidatures reçues"
              value={isLoading ? undefined : (kpis?.pipeline?.applicationsReceived ?? null)}
            />
          </RevealItem>
          <RevealItem>
            <IndicatorCard
              icon={CheckCircle2}
              label="Candidatures validées"
              value={isLoading ? undefined : (kpis?.pipeline?.applicationsValidated ?? null)}
              tone="success"
            />
          </RevealItem>
          <RevealItem>
            <IndicatorCard
              icon={FolderKanban}
              label="Projets soumis"
              value={isLoading ? undefined : (kpis?.pipeline?.projectsSubmitted ?? null)}
            />
          </RevealItem>
          <RevealItem>
            <IndicatorCard
              icon={BadgeCheck}
              label="Projets validés"
              value={isLoading ? undefined : (kpis?.pipeline?.projectsValidated ?? null)}
              tone="success"
            />
          </RevealItem>
          <RevealItem>
            <IndicatorCard
              icon={Building2}
              label="MPME créées"
              value={isLoading ? undefined : (kpis?.entrepreneurship?.smesCreated ?? null)}
              tone="accent"
            />
          </RevealItem>
          <RevealItem>
            <IndicatorCard
              icon={Users}
              label="Emplois créés"
              value={isLoading ? undefined : (kpis?.entrepreneurship?.jobsCreated ?? null)}
              tone="accent"
            />
          </RevealItem>
          <RevealItem>
            <IndicatorCard
              icon={Wallet}
              label="Financement approuvé"
              value={isLoading ? undefined : (kpis?.finance?.fundingApproved ?? null)}
              format={formatUsd}
              tone="success"
            />
          </RevealItem>
        </RevealGroup>
      )}

      {!failed && (
        <Reveal delay={0.1}>
          <Card>
            <CardHeader>
              <CardTitle>Projets par guichet</CardTitle>
              <CardDescription>Nombre de projets enregistrés dans chacun des guichets sectoriels.</CardDescription>
            </CardHeader>
            <CardContent>
              <ReportState
                isLoading={isLoading}
                isEmpty={byGuichet.length === 0}
                emptyTitle="Pas encore de données"
                emptyDescription="Les projets par guichet apparaîtront ici dès qu'ils seront enregistrés."
              >
                <BreakdownChart title="Projets par guichet" unit="projet(s)" items={byGuichet} testId="partner-projects-by-guichet" />
              </ReportState>
            </CardContent>
          </Card>
        </Reveal>
      )}
    </div>
  );
}
