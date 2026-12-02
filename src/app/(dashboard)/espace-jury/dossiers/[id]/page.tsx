"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download } from "lucide-react";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { ACCESS_LABELS, downloadFile, type DossierAccess, type MemberDossier } from "@/lib/juries";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { ScoringForm } from "@/components/juries/member-panels";

const DETAIL_LABELS: Record<string, string> = {
  guichet: "Guichet",
  projectTitle: "Projet",
  technicalObjective: "Objectif technique",
  motivation: "Motivation",
};

/** Consultation d'un dossier (après les préalables) et grille d'évaluation en ligne. */
export default function EspaceJuryDossierPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const key = ["jurys", "dossier", params.id];
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<MemberDossier>(`/jurys/dossiers/${params.id}`)).data!,
    retry: false,
  });
  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (error || !data) {
    const code = error instanceof ApiClientError ? (error.code as DossierAccess) : undefined;
    return (
      <EmptyState
        title={code && ACCESS_LABELS[code] ? ACCESS_LABELS[code] : "Dossier introuvable"}
        description={error instanceof ApiClientError ? error.message : "Ce dossier n'est pas accessible."}
        action={
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!code && (
              <Button size="sm" variant="outline" onClick={() => void refetch()}>
                Réessayer
              </Button>
            )}
            <Link href="/espace-jury" className="text-sm font-medium text-primary-700 hover:underline">
              Retour à mes sessions
            </Link>
          </div>
        }
      />
    );
  }
  return (
    <div className="space-y-6">
      <Link href={`/espace-jury/sessions/${data.sessionId}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {data.sessionTitle}
      </Link>
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight [overflow-wrap:anywhere]">{data.title}</h1>
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{data.candidateName}</p>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Dossier</CardTitle>
            <CardDescription>Document confidentiel : consultation journalisée.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {data.summary && <p className="whitespace-pre-line [overflow-wrap:anywhere]">{data.summary}</p>}
            <dl className="space-y-2">
              {Object.entries(data.details)
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">{DETAIL_LABELS[k] ?? k}</dt>
                    <dd className="[overflow-wrap:anywhere]">{v}</dd>
                  </div>
                ))}
            </dl>
            {data.hasDocument && (
              <Button variant="outline" size="sm" onClick={() => void downloadFile(`/jurys/dossiers/${data.id}/fichier`, "dossier.pdf")}>
                <Download className="h-4 w-4" aria-hidden /> Télécharger la pièce
              </Button>
            )}
          </CardContent>
        </Card>
        <div className="min-w-0">
          <ScoringForm dossier={data} onScored={(d) => queryClient.setQueryData<MemberDossier>(key, d)} />
        </div>
      </div>
    </div>
  );
}
