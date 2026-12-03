"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import type { FollowUpDetail } from "@/lib/followup";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { DeliverableTimeline } from "@/components/followup/deliverable-timeline";
import { FollowUpHeaderCard } from "@/components/followup/follow-up-header";
import { useFollowUp } from "@/components/followup/participant-pages";
import { DecisionForm, EventHistory, FicheForm, PaymentRequestStatus, PlanEditor, ReversalButton, StatusActions } from "@/components/followup/admin-panels";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

/** Dossier de suivi (Programme) : fiche, plan et tranches, statut, frise des livrables avec controle de conformite, demande de paiement et versements, historique. */
export default function AdminSuiviDetailPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useFollowUp(params.id);
  const onChange = (detail: FollowUpDetail) => {
    queryClient.setQueryData(["suivis", params.id], detail);
    void queryClient.invalidateQueries({ queryKey: ["admin", "suivis"] });
  };

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (isError || !data) return <EmptyState title="Dossier introuvable" description="Ce dossier de suivi n'existe pas." />;

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/admin/suivi" className="focus-ring inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Suivi des boursiers
        </Link>
        {data.applicationId && (
          <Link href={`/admin/candidatures/${data.applicationId}`} className="text-sm font-medium text-primary-700 hover:underline">
            Voir la candidature
          </Link>
        )}
      </div>
      <FollowUpHeaderCard followUp={data} level={1} />
      <StatusActions followUp={data} onChange={onChange} />

      <section aria-labelledby="timeline-title" className="space-y-3">
        <h2 id="timeline-title" className="font-display text-lg font-semibold text-foreground">
          Livrables, avis et versements
        </h2>
        <DeliverableTimeline
          followUp={data}
          renderActions={(d) => (
            <div className="space-y-3">
              {d.canDecide && <DecisionForm followUp={data} deliverable={d} onChange={onChange} />}
              <PaymentRequestStatus followUp={data} deliverable={d} />
              {(d.payments ?? [])
                .filter((p) => p.kind === "VERSEMENT" && !p.isReversed)
                .map((p) => (
                  <ReversalButton key={p.id} payment={p} onChange={onChange} />
                ))}
            </div>
          )}
        />
      </section>

      <PlanEditor followUp={data} onChange={onChange} />
      <FicheForm followUp={data} onChange={onChange} />
      <EventHistory followUp={data} />
    </div>
  );
}
