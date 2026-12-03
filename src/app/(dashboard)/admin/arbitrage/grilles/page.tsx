"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/arbitrage/badges";
import { useGrids } from "@/components/arbitrage/queries";
import { formatDate, formatScore } from "@/lib/arbitrage";
import { LoadError } from "@/components/admin-programme/kit";

export default function AdminGrillesPage() {
  const { data, isLoading, isError, error, refetch } = useGrids();
  return (
    <div className="space-y-8">
      <PageHeader
        title="Grilles d'évaluation"
        description="Les grilles sont des données versionnées (MoU §9) : une grille publiée n'est jamais modifiée, une révision publie une nouvelle version et les décisions passées gardent la leur."
      />
      <Card>
        <CardContent className="pt-5">
          {isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : isError && !data ? (
            <LoadError error={error} onRetry={() => void refetch()} />
          ) : (data ?? []).length === 0 ? (
            <EmptyState title="Aucune grille publiée" description="Chargez le référentiel : manage.py load_arbitrage_referentials." />
          ) : (
            <ul className="divide-y divide-border">
              {data!.map((g) => (
                <li key={g.id}>
                  <Link
                    href={`/admin/arbitrage/grilles/${g.code}`}
                    className="focus-ring flex items-center justify-between gap-4 py-4 transition-colors hover:bg-surface-muted/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        <span className="font-mono text-kicker">{g.code}</span> · {g.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {g.pillars.length} piliers · {g.pillars.reduce((n, p) => n + p.criteria.length, 0)} critères · total {formatScore(g.maxTotal)} ·
                        publiée le {formatDate(g.publishedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone="primary">v{g.version}</Badge>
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
