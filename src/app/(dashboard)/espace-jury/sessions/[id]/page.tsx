"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { formatDateTime, sessionPlace, type MemberSession } from "@/lib/juries";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { StatusBadge } from "@/components/juries/shared";
import { MemberDossiers, MemberMinutes, MemberSteps } from "@/components/juries/member-panels";

export default function EspaceJurySessionPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const key = ["jurys", "session", params.id];
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<MemberSession>(`/jurys/sessions/${params.id}`)).data!,
  });
  const onChange = (s: MemberSession) => queryClient.setQueryData(key, s);
  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError || !data) return <EmptyState title="Session introuvable" description={isError ? errorMessage(error) : "Vous n'êtes pas membre de cette session."} action={<Button size="sm" variant="outline" onClick={() => void refetch()}>Réessayer</Button>} />;

  return (
    <div className="space-y-6">
      <Link href="/espace-jury" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Mes sessions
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
          {data.videoLink && (
            <a href={data.videoLink} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm text-primary-700 hover:underline">
              Rejoindre la visioconférence <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          )}
          <p className="mt-1 text-sm">
            Vous siégez au titre du collège <strong>{data.me.collegeLabel}</strong> ({data.me.hasVote ? "voix délibérative" : "voix consultative"})
            {data.me.isPresident && ", en qualité de président"}.
          </p>
        </div>
        <StatusBadge status={data.status} />
      </div>
      {data.status === "ANNULEE" && <p className="text-sm text-danger">Session annulée : {data.cancelledReason}</p>}
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="min-w-0 space-y-6">
          <MemberSteps session={data} onChange={onChange} />
        </div>
        <div className="min-w-0 space-y-6">
          <MemberDossiers session={data} />
          <Card>
            <CardHeader>
              <CardTitle>Composition du jury</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm">
                {data.composition.map((m, i) => (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="[overflow-wrap:anywhere]">
                      {m.fullName} {m.isPresident && <Badge tone="primary">Président</Badge>}
                    </span>
                    <span className="text-xs text-muted-foreground">{m.collegeLabel}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
      <MemberMinutes session={data} onChange={onChange} />
    </div>
  );
}
