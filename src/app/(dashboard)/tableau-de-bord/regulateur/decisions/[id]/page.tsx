"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { DecisionView } from "@/components/arbitrage/decision-view";
import { errorMessage, useDecision } from "@/components/arbitrage/queries";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

export default function RegulateurDecisionPage() {
  const { id } = useParams<{ id: string }>();
  const { data: decision, isLoading, error, refetch } = useDecision(id);
  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!decision && error && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!decision) return <EmptyState title="Décision introuvable" description={error ? errorMessage(error) : undefined} />;
  return (
    <div className="space-y-4">
      <Link href={`/tableau-de-bord/regulateur/entites/${decision.entityId}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> {decision.entityName}
      </Link>
      <h1 className="font-display text-2xl font-bold text-foreground">
        Décision LSO {decision.period} · {decision.entityName}
      </h1>
      <DecisionView decision={decision} />
    </div>
  );
}
