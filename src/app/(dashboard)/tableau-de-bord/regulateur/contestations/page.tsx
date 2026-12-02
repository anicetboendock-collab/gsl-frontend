"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { EvaluationStatusBadge, PageHeader } from "@/components/arbitrage/badges";
import { errorMessage } from "@/components/arbitrage/queries";
import { ResolveContestation } from "@/components/arbitrage/evaluation-workspace";
import { formatDate, formatScore, type ContestationSummary, type EvaluationSummary } from "@/lib/arbitrage";

const BASE = "/tableau-de-bord/regulateur";

async function evaluations(status: string) {
  return (await apiClient.get<EvaluationSummary[]>(`/arbitrage/evaluations?status=${status}`)).data ?? [];
}

/** File de travail du regulateur : evaluations a valider et contestations ouvertes. */
export default function RegulateurFilePage() {
  const toValidate = useQuery({
    queryKey: ["arbitrage", "evaluations", "file"],
    queryFn: async () => {
      const [submitted, underAudit] = await Promise.all([evaluations("SUBMITTED"), evaluations("UNDER_AUDIT")]);
      return [...submitted, ...underAudit].sort(
        (a, b) => new Date(a.submittedAt ?? a.createdAt).getTime() - new Date(b.submittedAt ?? b.createdAt).getTime(),
      );
    },
  });
  const contestations = useQuery({
    queryKey: ["arbitrage", "contestations", "OPEN"],
    queryFn: async () => (await apiClient.get<ContestationSummary[]>("/arbitrage/contestations?status=OPEN")).data ?? [],
  });

  return (
    <div className="space-y-8">
      <PageHeader
        title="Validations et contestations"
        description="Évaluations soumises à valider et contestations à trancher. Une évaluation contestée ne peut pas être validée tant que la contestation est ouverte."
      />

      <Card>
        <CardHeader>
          <CardTitle>Contestations ouvertes</CardTitle>
          <CardDescription>Acceptée : l&apos;évaluation reste contestée jusqu&apos;à une révision motivée. Rejetée : retour au statut « soumise ».</CardDescription>
        </CardHeader>
        <CardContent>
          {contestations.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : contestations.isError ? (
            <EmptyState title="Contestations indisponibles" description={errorMessage(contestations.error)} />
          ) : (contestations.data ?? []).length === 0 ? (
            <EmptyState title="Aucune contestation ouverte" />
          ) : (
            <ul className="space-y-4">
              {contestations.data!.map((c) => (
                <li key={c.id} className="rounded-xl border border-border p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`${BASE}/evaluations/${c.evaluationId}`} className="font-medium text-primary hover:underline">
                      {c.entityName} · {c.gridCode} {c.period}
                    </Link>
                    <span className="text-xs text-muted-foreground">{formatDate(c.createdAt, true)}</span>
                  </div>
                  <p className="mt-2 text-foreground">{c.reason}</p>
                  <ResolveContestation contestationId={c.id} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Évaluations à valider</CardTitle>
          <CardDescription>Soumises par les entités, calculées depuis la collecte (IAC) ou ayant reçu l&apos;avis d&apos;un auditeur ; la plus ancienne en premier.</CardDescription>
        </CardHeader>
        <CardContent>
          {toValidate.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : toValidate.isError ? (
            <EmptyState title="File de validation indisponible" description={errorMessage(toValidate.error)} />
          ) : (toValidate.data ?? []).length === 0 ? (
            <EmptyState title="Aucune évaluation en attente" />
          ) : (
            <ul className="divide-y divide-border" data-testid="validation-queue">
              {toValidate.data!.map((ev) => (
                <li key={ev.id}>
                  <Link
                    href={`${BASE}/evaluations/${ev.id}`}
                    className="focus-ring flex items-center justify-between gap-4 py-4 transition-colors hover:bg-surface-muted/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {ev.entityName} · {ev.gridCode} {ev.period}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Score {formatScore(ev.totalScore)} · soumise le {formatDate(ev.submittedAt, true)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <EvaluationStatusBadge status={ev.status} />
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
