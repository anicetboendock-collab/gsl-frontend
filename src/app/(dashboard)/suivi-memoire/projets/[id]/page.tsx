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
import { DecisionForm, EventHistory, PaymentRequestStatus, SupervisionStatus } from "@/components/followup/admin-panels";
import { ProjectJourney } from "@/components/followup/project-journey";
import { OutcomeBanner, ProjectThread } from "@/components/followup/project-thread";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

/**
 * Fiche d'un projet pour le responsable du suivi : acteurs, calendrier, livrables et validations de la
 * supervision, controle de conformite des tranches (demande de paiement automatique), fil d'echanges et
 * historique complet. Ni le montant ni le paiement ne se modifient ici (separation des taches).
 */
export default function SuiviMemoireProjectPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useFollowUp(params.id);
  const onChange = (detail: FollowUpDetail) => {
    queryClient.setQueryData(["suivis", params.id], detail);
    void queryClient.invalidateQueries({ queryKey: ["suivi-memoire"] });
  };
  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (isError || !data) {
    return <EmptyState title="Projet introuvable" description="Ce projet n'existe pas, ou il n'a pas pu être chargé. Retournez à la liste des projets." />;
  }

  return (
    <div className="min-w-0 space-y-6">
      <Link href="/suivi-memoire" className="focus-ring inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Tous les projets
      </Link>
      <FollowUpHeaderCard followUp={data} level={1} />
      <OutcomeBanner followUp={data} />
      <ProjectJourney followUp={data} />
      <p className="text-sm text-muted-foreground">
        Étape : <span className="font-medium text-foreground">{data.stepLabel}</span>
        {data.promotion ? ` · promotion ${data.promotion}` : ""}
        {data.officer ? ` · responsable attitré : ${data.officer.fullName}` : ""}
        {" · "}
        {data.tutorValidationRequired
          ? "la convention exige la validation du tuteur industriel"
          : "validation du directeur de mémoire seule (convention)"}
      </p>

      <section aria-labelledby="tranches-title" className="space-y-3">
        <h2 id="tranches-title" className="font-display text-lg font-semibold text-foreground">
          Livrables et tranches de bourse
        </h2>
        <p className="text-sm text-muted-foreground">
          Valider la conformité d&apos;une tranche crée une demande de paiement dans le module financier. Aucun paiement réel n&apos;est
          effectué depuis cette page.
        </p>
        <DeliverableTimeline
          followUp={data}
          renderActions={(d) => (
            <div className="space-y-3">
              {d.canDecide ? (
                <DecisionForm followUp={data} deliverable={d} onChange={onChange} endpoint="officer" />
              ) : (
                d.versions.length > 0 &&
                ["DEPOSE", "EN_EVALUATION"].includes(d.status) && (
                  <div className="rounded-xl border border-border p-3">
                    <SupervisionStatus deliverable={d} />
                    {d.decisionBlockedReason && <p className="mt-1 text-xs text-danger">{d.decisionBlockedReason}</p>}
                  </div>
                )
              )}
              <PaymentRequestStatus followUp={data} deliverable={d} />
            </div>
          )}
        />
      </section>

      <ProjectThread followUp={data} allowAttachments />
      <EventHistory followUp={data} />
    </div>
  );
}
