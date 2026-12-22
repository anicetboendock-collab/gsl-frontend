"use client";

import { ProfessorMatchingPanel } from "@/components/matching/matching-panels";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ClipboardCheck, Inbox, Lightbulb } from "lucide-react";
import { mostRecent, pluralize } from "@/components/candidate/candidate-stats";
import { useEndorsementRequests } from "@/components/supervision/endorsement-requests";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Reveal, RevealGroup, RevealItem } from "@/components/motion/reveal";
import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import { EcouteHomeLink } from "@/components/ecoute/ecoute-home-link";
import { ToolsPanel } from "@/components/dashboard/tools-panel";
import { LoadError } from "@/components/admin-programme/kit";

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
      const res = await apiClient.get<Problem[]>(
        "/problematiques?scope=public",
      );
      return res.data ?? [];
    },
  });
}

export default function ProfesseurOverviewPage() {
  const { user } = useSession();
  const { data: problems, isLoading, isError, refetch } = usePublishedProblems();
  const pendingQuery = useEndorsementRequests("PENDING");
  const { data: pendingRequests } = pendingQuery;

  const displayName = user?.fullName?.split(" ")[0] || "";

  const recent = mostRecent(problems, 4);

  return (
    <div className="space-y-8">
      <WelcomePanel space="professeur" />
      <EcouteHomeLink href="/professeur/ecoute" />
      <Reveal>
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">
            Bienvenue{displayName ? `, ${displayName}` : ""}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Repérez les problématiques industrielles à confier à vos étudiants
            et suivez l&apos;actualité du programme.
          </p>
        </div>
      </Reveal>

      {pendingQuery.isError && !pendingRequests && <LoadError error={pendingQuery.error} onRetry={() => void pendingQuery.refetch()} />}

      <Reveal delay={0.03}>
        <Card data-testid="pending-supervision">
          <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-100 text-accent-foreground">
                <Inbox className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-base font-semibold text-foreground">
                  {pendingRequests === undefined
                    ? "Demandes d'encadrement"
                    : pendingRequests.length === 0
                      ? "Aucune demande d'encadrement en attente"
                      : `${pluralize(pendingRequests.length, "demande")} d'encadrement en attente`}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Les candidats qui vous désignent comme encadreur attendent votre accord pour soumettre leur mémoire.
                </p>
              </div>
            </div>
            <Link href="/professeur/encadrements" className="shrink-0">
              <Button variant="outline" className="w-full sm:w-auto">
                Voir les demandes
              </Button>
            </Link>
          </CardContent>
        </Card>
      </Reveal>

      <ToolsPanel space="professeur" />
      {/* Plan d'integration (6 novembre 2026) : etudiants et chercheurs suggeres dans les domaines du professeur. */}
      <div className="mt-8">
        <ProfessorMatchingPanel />
      </div>

      <Reveal delay={0.05}>
        <Card>
          <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] text-[var(--dash-soft-fg)]">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-base font-semibold text-foreground">Suivi des boursiers que vous encadrez</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Consultez le projet, les livrables et les tranches des étudiants et chercheurs dont vous avez accepté
                  l&apos;encadrement.
                </p>
              </div>
            </div>
            <Link href="/professeur/suivi" className="shrink-0">
              <Button variant="outline" className="w-full sm:w-auto">
                Ouvrir le suivi
              </Button>
            </Link>
          </CardContent>
        </Card>
      </Reveal>

      <Reveal delay={0.1}>
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-foreground">
            Problématiques récentes
          </h2>
          <Link
            href="/professeur/problematiques"
            className="focus-ring flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            Voir tout <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </Reveal>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-foreground">
          <p>Impossible de charger les problématiques publiées.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
            Réessayer
          </Button>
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
              <Link href={`/professeur/problematiques/${problem.id}`} className="focus-ring block h-full rounded-xl">
                <Card className="h-full transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-lg hover:shadow-primary/5">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                      <Badge tone="accent">
                        <Lightbulb className="h-3 w-3" />
                        {problem.guichet.name}
                      </Badge>
                    </div>
                    <CardTitle className="mt-2 line-clamp-2">
                      {problem.title}
                    </CardTitle>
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
