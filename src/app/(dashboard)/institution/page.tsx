"use client";

import Link from "next/link";
import { ArrowRight, PlusCircle } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import { InstitutionTypePanel } from "@/components/admin-v75/institution-type-panel";
import {
  InstitutionSkeleton,
  OwnProblemsFollowup,
  useInstitutionDashboard,
} from "@/components/dashboard/institution-indicators";
import { LoadError } from "@/components/admin-programme/kit";
import { IndicatorCard } from "@/components/reporting";

/** Vue d'ensemble de l'espace « Institutions » (dossier v3.1, Partie C). */
export default function InstitutionOverviewPage() {
  const { user } = useSession();
  const query = useInstitutionDashboard();
  const name = (user?.companyProfile?.name as string | undefined) ?? user?.fullName ?? "votre institution";
  const data = query.data;

  return (
    <div className="space-y-8">
      <WelcomePanel space="institution" />
      <InstitutionTypePanel />
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-foreground [overflow-wrap:anywhere]">{name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Vos verrous et les indicateurs nationaux du Programme, en données agrégées.
          </p>
        </div>
        <Link href="/institution/verrous/nouvelle" className="w-full sm:w-auto">
          <Button size="lg" className="w-full sm:w-auto">
            <PlusCircle className="h-4 w-4" />
            Déposer un verrou
          </Button>
        </Link>
      </div>

      {query.isLoading ? (
        <InstitutionSkeleton />
      ) : !data ? (
        <LoadError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <section aria-labelledby="mes-verrous" className="space-y-4">
            <h2 id="mes-verrous" className="font-display text-lg font-semibold text-foreground">
              Le suivi de vos verrous
            </h2>
            <div className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <IndicatorCard label="Verrous déposés" value={data.own.total} />
              <IndicatorCard label="Propositions reçues" value={data.own.proposals} />
              <IndicatorCard label="Projets de recherche en cours" value={data.own.researchProjects} />
              <IndicatorCard label="Solutions validées" value={data.own.validatedSolutions} />
            </div>
            <Card>
              <CardContent className="p-5">
                <OwnProblemsFollowup data={data.own} />
              </CardContent>
            </Card>
          </section>

          <Card>
            <CardHeader>
              <CardTitle>Indicateurs nationaux du Programme</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <IndicatorCard label="Projets de recherche" value={data.national.researchProjects.total} />
                <IndicatorCard label="MPME accompagnées" value={data.national.smes.accompanied} />
                <IndicatorCard label="Emplois (entreprises créées)" value={data.national.enterprises.jobs} />
                <IndicatorCard label="Verrous déposés" value={data.national.problems.total} />
              </div>
              <Link
                href="/institution/indicateurs"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--dash-soft-fg)] hover:underline"
              >
                Voir le détail par guichet, province et université
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
