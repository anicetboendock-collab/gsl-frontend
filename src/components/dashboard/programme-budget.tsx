"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { LoadError } from "@/components/admin-programme/kit";

interface BudgetLine {
  label: string;
  amountUsd: number;
  share: string;
}

interface Budget {
  title: string;
  period: string;
  totalUsd: number;
  totalLabel: string;
  lines: BudgetLine[];
  beneficiariesShare: string;
  notes: string[];
}

const usd = (value: number) => `${new Intl.NumberFormat("fr-FR").format(value).replace(/\s/g, " ")} USD`;

/**
 * Budget prévisionnel du Programme dans l'espace partenaire (note GCL-SITE-2026-11-TRA : retiré du site public). Les
 * montants ne figurent jamais dans le code du site : ils sont lus par GET /documents-du-programme/budget, réservé aux
 * donateurs, partenaires et autorités validés par la Coordination Générale (403 sinon, message affiché).
 */
export function ProgrammeBudget() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["documents-du-programme", "budget"],
    queryFn: async () => (await apiClient.get<Budget>("/documents-du-programme/budget")).data ?? null,
    retry: false,
  });
  if (isLoading) return <Skeleton className="h-48 w-full" />;
  // Le refus (403) s'explique ci-dessous ; une panne se signale avec « Réessayer ».
  if (error && !data && !(error instanceof ApiClientError && error.status === 403)) {
    return <LoadError error={error} onRetry={() => void refetch()} />;
  }
  if (error || !data) {
    const message =
      error instanceof ApiClientError && error.status === 403
        ? error.message
        : "Le budget du Programme n'a pas pu être chargé. Réessayez dans quelques instants.";
    return (
      <Card>
        <CardContent className="p-5 text-sm text-muted-foreground" data-testid="budget-reserve">
          {message}
        </CardContent>
      </Card>
    );
  }
  const max = Math.max(...data.lines.map((line) => line.amountUsd));
  return (
    <Card data-testid="budget-programme">
      <CardContent className="space-y-5 p-5">
        <div>
          <h2 className="font-display text-lg font-bold text-foreground">{data.title}</h2>
          <p className="text-sm text-muted-foreground">
            {data.period} · total : {data.totalLabel}
          </p>
        </div>
        <ul className="space-y-3">
          {data.lines.map((line) => (
            <li key={line.label} className="grid gap-1 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] sm:items-center sm:gap-4">
              <span className="text-sm text-foreground">{line.label}</span>
              <span className="flex min-w-0 items-center gap-3">
                <span aria-hidden className="h-4 shrink-0 rounded-sm bg-primary" style={{ width: `${(line.amountUsd / max) * 60}%` }} />
                <span className="whitespace-nowrap text-sm tabular-nums text-foreground">
                  {usd(line.amountUsd)} · {line.share}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-sm font-semibold text-foreground">Total : {usd(data.totalUsd)}</p>
        <p className="rounded-md bg-primary/[0.06] px-4 py-3 text-sm text-foreground">{data.beneficiariesShare}</p>
        <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          {data.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
