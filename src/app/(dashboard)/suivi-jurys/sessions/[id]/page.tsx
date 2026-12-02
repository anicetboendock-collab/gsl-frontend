"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { formatDateTime, sessionPlace, type SessionDetail } from "@/lib/juries";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { StatusBadge } from "@/components/juries/shared";
import {
  CertificationPanel,
  CompositionPanel,
  DossiersPanel,
  EvaluationPanel,
  MinutesPanel,
  PlanningPanel,
  WorkflowPanel,
} from "@/components/juries/officer-panels";

/** Dossier complet d'une session : composition, dossiers, préalables, notes, délibération, PV, publication, certification. */
export default function SuiviJurysSessionPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const key = ["suivi-jurys", "session", params.id];
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<SessionDetail>(`/suivi-jurys/sessions/${params.id}`)).data!,
  });
  const onChange = (detail: SessionDetail) => {
    queryClient.setQueryData(key, detail);
    void queryClient.invalidateQueries({ queryKey: ["suivi-jurys", "apercu"] });
  };

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError || !data) return <EmptyState title="Session introuvable" description={isError ? errorMessage(error) : "Elle n'existe pas ou a été supprimée."} action={<Button size="sm" variant="outline" onClick={() => void refetch()}>Réessayer</Button>} />;
  const started = !["PLANIFIEE", "CONVOQUEE", "ANNULEE"].includes(data.status);

  return (
    <div className="space-y-6">
      <Link href="/suivi-jurys/sessions" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Sessions de jury
      </Link>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-kicker">
            {data.reference} · {data.kindLabel}
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight [overflow-wrap:anywhere]">{data.title}</h1>
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
            {formatDateTime(data.scheduledAt)} · {sessionPlace(data)}
          </p>
          {data.cancelledReason && <p className="text-sm text-danger">Annulée : {data.cancelledReason}</p>}
        </div>
        <StatusBadge status={data.status} />
      </div>
      {data.alerts.length > 0 && (
        <ul className="space-y-1 rounded-xl bg-warning/10 p-4 text-sm" aria-label="Alertes de la session">
          {data.alerts.map((a) => (
            <li key={a} className="flex gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{a}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="min-w-0 space-y-6">
          <CompositionPanel session={data} onChange={onChange} />
          <WorkflowPanel session={data} onChange={onChange} />
        </div>
        <div className="min-w-0 space-y-6">
          <DossiersPanel session={data} onChange={onChange} />
          <PlanningPanel session={data} onChange={onChange} />
        </div>
      </div>
      {started && <EvaluationPanel session={data} onChange={onChange} />}
      {started && <MinutesPanel session={data} onChange={onChange} />}
      <CertificationPanel session={data} onChange={onChange} />
    </div>
  );
}
