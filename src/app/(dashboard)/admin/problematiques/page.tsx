"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { ProblemStatusBadge } from "@/components/problems/confidentiality";

interface Problem {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  guichet: { id: string; name: string; code: string };
  company: { name: string };
}

export default function AdminProblematiquesPage() {
  const { data: problems, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "problematiques", "review"],
    queryFn: async () => {
      const res = await apiClient.get<Problem[]>("/problematiques?scope=review");
      return res.data ?? [];
    },
  });

  const sorted = [...(problems ?? [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Problématiques à réviser</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          File de modération des problématiques soumises par les entreprises.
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
          title="Aucune problématique à réviser"
          description="Toutes les problématiques soumises ont été traitées."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto max-sm:px-4">
            <table className="w-full min-w-[760px] text-left text-sm table-stack">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Guichet</th>
                  <th className="px-5 py-3 font-medium">Entreprise</th>
                  <th className="px-5 py-3 font-medium">Titre</th>
                  <th className="px-5 py-3 font-medium">Soumise le</th>
                  <th className="px-5 py-3 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sorted.map((problem) => {
                  return (
                    <tr key={problem.id} className="transition-colors hover:bg-surface-muted/60">
                      <td data-label="Guichet" className="px-5 py-4">
                        <Link href={`/admin/problematiques/${problem.id}`} className="focus-ring block rounded">
                          <span className="font-mono text-xs font-semibold text-kicker">
                            {problem.guichet.code}
                          </span>
                          <p className="mt-0.5 text-sm text-foreground">{problem.guichet.name}</p>
                        </Link>
                      </td>
                      <td data-label="Entreprise" className="px-5 py-4">
                        <Link href={`/admin/problematiques/${problem.id}`} className="focus-ring block rounded">
                          {problem.company?.name ?? "-"}
                        </Link>
                      </td>
                      <td data-primary className="px-5 py-4">
                        <Link href={`/admin/problematiques/${problem.id}`} className="focus-ring block rounded">
                          <span className="font-medium text-foreground">{problem.title}</span>
                        </Link>
                      </td>
                      <td data-label="Soumise le" className="px-5 py-4 text-muted-foreground">
                        {new Date(problem.createdAt).toLocaleDateString("fr-FR")}
                      </td>
                      <td data-label="Statut" className="px-5 py-4">
                        <ProblemStatusBadge status={problem.status} />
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
