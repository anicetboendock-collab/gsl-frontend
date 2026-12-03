"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Calendar, Wallet, ArrowRight } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { RevealGroup, RevealItem } from "@/components/motion/reveal";
import { LoadError } from "@/components/admin-programme/kit";

interface Problem {
  id: string;
  title: string;
  description: string;
  challenge: string;
  status: string;
  budgetIndicative: number | null;
  deadline: string | null;
  createdAt: string;
  guichet: { id: string; name: string; code: string; slug: string };
  company: { name: string };
}

export default function InvestisseurOpportunitesPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["problematiques", "public"],
    queryFn: async () => {
      const res = await apiClient.get<Problem[]>("/problematiques?scope=public");
      return res.data ?? [];
    },
  });

  const problems = [...(data ?? [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Problématiques publiées</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Intelligence de marché : parcourez les besoins exprimés par les entreprises du programme, secteur
          par secteur. Le catalogue des opportunités d&apos;investissement (MPME et projets) arrive dans une
          prochaine phase.
        </p>
      </div>

      {isError && !data ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : problems.length === 0 ? (
        <EmptyState
          title="Aucune problématique publiée pour le moment"
          description="Revenez bientôt : les entreprises publient régulièrement de nouvelles problématiques."
        />
      ) : (
        <RevealGroup className="grid gap-4">
          {problems.map((problem) => (
            <RevealItem key={problem.id}>
              <Card className="transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-lg hover:shadow-primary/5">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-semibold text-kicker">{problem.guichet.code}</span>
                      <h3 className="mt-1 font-display text-lg font-semibold text-foreground">{problem.title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {problem.guichet.name} · {problem.company.name}
                      </p>
                    </div>
                    <Badge tone="success">Publiée</Badge>
                  </div>

                  <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{problem.description}</p>

                  <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                    {problem.deadline && (
                      <span className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        Échéance : {new Date(problem.deadline).toLocaleDateString("fr-FR")}
                      </span>
                    )}
                    {problem.budgetIndicative != null && (
                      <span className="flex items-center gap-1.5">
                        <Wallet className="h-3.5 w-3.5" />
                        Budget indicatif : {problem.budgetIndicative.toLocaleString("fr-FR")} USD
                      </span>
                    )}
                    <Link
                      href={`/guichets/${problem.guichet.slug}`}
                      className="focus-ring ml-auto flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                      En savoir plus <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </RevealItem>
          ))}
        </RevealGroup>
      )}
    </div>
  );
}
