"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { SessionItem } from "@/lib/juries";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { QueryState } from "@/components/admin-programme/kit";
import { SessionCalendar } from "@/components/juries/shared";

/** Sessions de jury auxquelles le membre est convoqué. */
export default function EspaceJuryPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["jurys", "sessions"],
    queryFn: async () => (await apiClient.get<SessionItem[]>("/jurys/sessions")).data ?? [],
  });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Mes sessions de jury</h1>
        <p className="text-sm text-muted-foreground">
          Accusez réception de vos convocations, signez l&apos;engagement de confidentialité et déclarez vos conflits d&apos;intérêts avant
          d&apos;accéder aux dossiers.
        </p>
      </div>
      <QueryState
        isLoading={isLoading}
        error={error}
        onRetry={() => void refetch()}
        isEmpty={(data ?? []).length === 0}
        emptyTitle="Aucune convocation"
        emptyDescription="Vous n'êtes convoqué(e) à aucune session de jury pour le moment."
      >
        <Card>
          <CardHeader>
            <CardTitle>Calendrier</CardTitle>
            <CardDescription>Ouvrez une session pour en voir les étapes.</CardDescription>
          </CardHeader>
          <CardContent>
            <SessionCalendar sessions={data ?? []} hrefBase="/espace-jury/sessions" />
          </CardContent>
        </Card>
      </QueryState>
    </div>
  );
}
