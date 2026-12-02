"use client";

import { useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import type { ResultsFramework } from "@/lib/juries";
import { Input, Label } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useSession } from "@/hooks/use-session";
import { CostPerResult, ReportsPanel, ResultsFrameworkTable } from "@/components/juries/me-panels";

/** Suivi-évaluation consolidé : cadre de résultats, coût par résultat, rapports d'activité. */
export default function SuiviEvaluationPage() {
  const id = useId();
  const queryClient = useQueryClient();
  const { roles } = useSession();
  const [period, setPeriod] = useState(String(new Date().getFullYear()));
  const key = ["suivi-jurys", "suivi-evaluation", period];
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<ResultsFramework>(`/suivi-jurys/suivi-evaluation?period=${period}`)).data!,
    enabled: /^\d{4}$/.test(period),
  });
  const canGenerate = roles.some((r) => r === "JURY_OFFICER" || r === "ADMIN");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight">Suivi-évaluation consolidé</h1>
          <p className="text-sm text-muted-foreground">Mémoire-projet, Parcours MPME et bootcamps : résultats, cibles et coût par résultat.</p>
        </div>
        <div className="w-32 shrink-0">
          <Label htmlFor={`${id}-period`}>Année des cibles</Label>
          <Input id={`${id}-period`} inputMode="numeric" maxLength={4} value={period} onChange={(e) => setPeriod(e.target.value.replace(/\D/g, ""))} />
        </div>
      </div>
      {isError && <EmptyState title="Chargement impossible" description={errorMessage(error)} action={<Button size="sm" variant="outline" onClick={() => void refetch()}>Réessayer</Button>} />}
      {isLoading || !data ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <>
          <ResultsFrameworkTable data={data} onChange={(d) => queryClient.setQueryData<ResultsFramework>(key, d)} />
          <CostPerResult data={data} />
          <ReportsPanel reports={data.reports} canGenerate={canGenerate} onGenerated={() => void queryClient.invalidateQueries({ queryKey: key })} />
        </>
      )}
    </div>
  );
}
