"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, FileSignature, Gavel } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import type { Overview } from "@/lib/juries";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Kpi, SessionCalendar } from "@/components/juries/shared";

/** Vue d'ensemble : calendrier des sessions, indicateurs d'avancement et alertes. */
export default function SuiviJurysOverviewPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["suivi-jurys", "apercu"],
    queryFn: async () => (await apiClient.get<Overview>("/suivi-jurys/apercu")).data!,
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight">Organisation des jurys</h1>
          <p className="text-sm text-muted-foreground">
            Jury Spécial, sélection des candidatures et Bootcamp industriel NMVF : calendrier, composition, préalables et décisions.
          </p>
        </div>
        <Link
          href="/suivi-jurys/sessions#nouvelle"
          className="focus-ring inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-700"
        >
          Planifier une session
        </Link>
      </div>
      {isError && <EmptyState title="Chargement impossible" description="Réessayez dans quelques instants." />}
      {isLoading || !data ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi icon={CalendarClock} label="Sessions à venir" value={data.upcoming.length} />
            <Kpi icon={Gavel} label="En évaluation" value={data.counts.EN_EVALUATION} tone="accent" />
            <Kpi icon={FileSignature} label="PV en signature" value={data.counts.PV_EN_SIGNATURE} tone="warning" />
            <Kpi icon={AlertTriangle} label="Alertes" value={data.alerts.length} tone={data.alerts.length ? "danger" : "success"} />
          </div>
          {data.alerts.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Alertes</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm" data-testid="alerts">
                  {data.alerts.map((a, i) => (
                    <li key={i} className="flex gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <Link href={`/suivi-jurys/sessions/${a.sessionId}`} className="font-medium hover:underline">
                          {a.reference}
                        </Link>
                        {" : "}
                        {a.message}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>Calendrier des sessions</CardTitle>
              <CardDescription>Lieux ou visioconférences, état de la composition et avancement.</CardDescription>
            </CardHeader>
            <CardContent>
              <SessionCalendar sessions={data.sessions} hrefBase="/suivi-jurys/sessions" />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
