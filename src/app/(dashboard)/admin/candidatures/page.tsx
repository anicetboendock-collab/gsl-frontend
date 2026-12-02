"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { APPLICATION_STATUS_LABELS } from "@/lib/status-labels";

interface Application {
  id: string;
  guichetId: string;
  status: string;
  score: number | null;
  submittedAt: string | null;
  guichet: { id: string; name: string; code: string };
  user: { id: string; fullName: string; email: string };
  problem: { id: string; title: string; company: { name: string } } | null;
}

export default function AdminCandidaturesPage() {
  const { data: applications, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "candidatures", "review"],
    queryFn: async () => {
      const res = await apiClient.get<Application[]>("/candidatures?scope=review");
      return res.data ?? [];
    },
  });

  const sorted = [...(applications ?? [])].sort((a, b) => {
    const dateA = a.submittedAt ? new Date(a.submittedAt).getTime() : 0;
    const dateB = b.submittedAt ? new Date(b.submittedAt).getTime() : 0;
    return dateB - dateA;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Candidatures à réviser</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          File de modération des candidatures soumises aux guichets sectoriels.
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : isError ? (
        <div role="alert" className="space-y-3 rounded-xl border border-danger/40 bg-surface p-5 text-sm">
          <p className="font-medium text-foreground">Impossible de charger la liste.</p>
          <Button variant="outline" onClick={() => void refetch()}>
            Réessayer
          </Button>
        </div>
      ) : sorted.length === 0 ? (
        <EmptyState
          title="Aucune candidature à réviser"
          description="Toutes les candidatures soumises ont été traitées."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto max-sm:px-4">
            <table className="w-full min-w-[900px] text-left text-sm table-stack">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Guichet</th>
                  <th className="px-5 py-3 font-medium">Candidat</th>
                  <th className="px-5 py-3 font-medium">Problématique</th>
                  <th className="px-5 py-3 font-medium">Soumise le</th>
                  <th className="px-5 py-3 font-medium">Score</th>
                  <th className="px-5 py-3 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sorted.map((application) => {
                  const status = APPLICATION_STATUS_LABELS[application.status] ?? {
                    label: application.status,
                    tone: "default" as const,
                  };
                  return (
                    <tr key={application.id} className="transition-colors hover:bg-surface-muted/60">
                      <td data-label="Guichet" className="px-5 py-4">
                        <Link href={`/admin/candidatures/${application.id}`} className="focus-ring block rounded">
                          <span className="font-mono text-xs font-semibold text-kicker">
                            {application.guichet.code}
                          </span>
                          <p className="mt-0.5 text-sm text-foreground">{application.guichet.name}</p>
                        </Link>
                      </td>
                      <td data-primary className="px-5 py-4">
                        <Link href={`/admin/candidatures/${application.id}`} className="focus-ring block rounded">
                          <p className="font-medium text-foreground">{application.user.fullName}</p>
                          <p className="text-xs text-muted-foreground">{application.user.email}</p>
                        </Link>
                      </td>
                      <td data-label="Problématique" className="px-5 py-4">
                        {application.problem ? (
                          <Link
                            href={`/admin/problematiques/${application.problem.id}`}
                            className="focus-ring block min-w-0 rounded hover:underline"
                          >
                            <p className="text-sm text-foreground">{application.problem.title}</p>
                            <p className="text-xs text-muted-foreground">{application.problem.company.name}</p>
                          </Link>
                        ) : (
                          <span className="text-xs text-muted-foreground">Candidature libre</span>
                        )}
                      </td>
                      <td data-label="Soumise le" className="px-5 py-4 text-muted-foreground">
                        {application.submittedAt
                          ? new Date(application.submittedAt).toLocaleDateString("fr-FR")
                          : "-"}
                      </td>
                      <td data-label="Score" className="px-5 py-4 text-muted-foreground">{application.score ?? "-"}</td>
                      <td data-label="Statut" className="px-5 py-4">
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
