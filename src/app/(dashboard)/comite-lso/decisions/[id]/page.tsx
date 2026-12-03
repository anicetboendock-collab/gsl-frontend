"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { DecisionView } from "@/components/arbitrage/decision-view";
import { errorMessage, useDecision } from "@/components/arbitrage/queries";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

export default function ComiteLsoDecisionPage() {
  const { id } = useParams<{ id: string }>();
  const { data: decision, isLoading, error, refetch } = useDecision(id);
  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!decision && error && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!decision) return <EmptyState title="Dossier introuvable" description={error ? errorMessage(error) : undefined} />;
  return (
    <div className="space-y-4">
      <Link href="/comite-lso" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> Dossiers LSO
      </Link>
      <h1 className="font-display text-2xl font-bold text-foreground">
        {decision.entityName} · {decision.site || `période ${decision.period}`}
      </h1>
      <DecisionView decision={decision} mode="committee" />
    </div>
  );
}
