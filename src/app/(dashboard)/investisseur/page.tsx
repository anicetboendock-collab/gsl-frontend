"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Lightbulb } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Reveal, RevealGroup, RevealItem } from "@/components/motion/reveal";
import { LoadError } from "@/components/admin-programme/kit";
import { FundingNotice } from "@/components/investisseur/interest";

interface Problem {
  id: string;
  title: string;
  description: string;
  status: string;
  budgetIndicative: number | null;
  deadline: string | null;
  createdAt: string;
  guichet: { id: string; name: string; code: string; slug: string };
  company: { name: string };
}

function usePublishedProblems() {
  return useQuery({
    queryKey: ["problematiques", "public"],
    queryFn: async () => {
      const res = await apiClient.get<Problem[]>("/problematiques?scope=public");
      return res.data ?? [];
    },
  });
}

export default function InvestisseurOverviewPage() {
  const { user } = useSession();
  const { data: problems, isLoading, isError, error, refetch } = usePublishedProblems();

  const investorProfile = user?.investorProfile as { name?: string } | null;
  const displayName = investorProfile?.name || user?.fullName?.split(" ")[0] || "";

  const recent = [...(problems ?? [])]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 4);

  return (
    <div className="space-y-8">
      <Reveal>
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">
            Bienvenue{displayName ? `, ${displayName}` : ""}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Suivez les problématiques publiées par les entreprises du programme et repérez les futures
            opportunités d&apos;investissement.
          </p>
        </div>
      </Reveal>

      <Reveal delay={0.05}>
        <FundingNotice />
      </Reveal>

      <Reveal delay={0.1}>
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-foreground">Problématiques récentes</h2>
          <Link
            href="/investisseur/opportunites"
            className="focus-ring flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            Voir tout <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </Reveal>

      {isError && !problems ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : recent.length === 0 ? (
        <EmptyState
          title="Aucune problématique publiée pour l'instant"
          description="Revenez bientôt : les entreprises publient régulièrement de nouvelles problématiques."
        />
      ) : (
        <RevealGroup className="grid auto-rows-fr gap-4 sm:grid-cols-2">
          {recent.map((problem) => (
            <RevealItem key={problem.id}>
              <Link href={`/investisseur/opportunites/${problem.id}`} className="block h-full">
                <Card className="h-full transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-lg hover:shadow-primary/5">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                      <Badge tone="accent">
                        <Lightbulb className="h-3 w-3" />
                        {problem.guichet.name}
                      </Badge>
                    </div>
                    <CardTitle className="mt-2 line-clamp-2">{problem.title}</CardTitle>
                    <CardDescription>{problem.company.name}</CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            </RevealItem>
          ))}
        </RevealGroup>
      )}
    </div>
  );
}
