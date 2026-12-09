"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, CheckCircle2, Clock3, PlusCircle } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { PROBLEM_STATUS_LABELS } from "@/lib/status-labels";
import { RevealGroup, RevealItem } from "@/components/motion/reveal";
import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import { ToolsPanel } from "@/components/dashboard/tools-panel";

interface Problem {
  id: string;
  title: string;
  description: string;
  challenge: string;
  status: string;
  confidentiality: string;
  budgetIndicative: number | null;
  deadline: string | null;
  createdAt: string;
  guichet: { id: string; name: string; code: string };
}

export default function EntrepriseOverviewPage() {
  const { user } = useSession();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["problematiques", "own"],
    queryFn: async () => {
      const res = await apiClient.get<Problem[]>("/problematiques?scope=own");
      return res.data ?? [];
    },
  });

  const problems = data ?? [];
  const total = problems.length;
  const published = problems.filter((p) => p.status === "PUBLISHED").length;
  const pending = problems.filter((p) => p.status === "SUBMITTED" || p.status === "UNDER_REVIEW").length;

  const companyName =
    (user?.companyProfile?.name as string | undefined) ?? user?.fullName ?? "votre entreprise";

  const recent = [...problems]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5);

  return (
    <div className="space-y-8">
      <WelcomePanel space="entreprise" />
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Bienvenue, {companyName}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Suivez vos problématiques soumises au programme Génération Contenu Local.
          </p>
        </div>
        <Link href="/entreprise/problematiques/nouvelle">
          <Button size="lg">
            <PlusCircle className="h-4 w-4" />
            Publier une nouvelle problématique
          </Button>
        </Link>
      </div>

      <RevealGroup className="grid auto-rows-fr gap-5 sm:grid-cols-3">
        <RevealItem>
          <StatCard icon={ClipboardList} label="Problématiques" value={isLoading || isError ? undefined : total} />
        </RevealItem>
        <RevealItem>
          <StatCard icon={CheckCircle2} label="Publiées" value={isLoading || isError ? undefined : published} />
        </RevealItem>
        <RevealItem>
          <StatCard icon={Clock3} label="En attente / en revue" value={isLoading || isError ? undefined : pending} />
        </RevealItem>
      </RevealGroup>

      <ToolsPanel space="entreprise" />

      <Card>
        <CardHeader>
          <CardTitle>Problématiques récentes</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : isError ? (
            <EmptyState
              title="Impossible de charger vos problématiques"
              description="La liste n'a pas pu être récupérée. Vérifiez votre connexion puis réessayez."
              action={
                <Button variant="outline" onClick={() => refetch()}>
                  Réessayer
                </Button>
              }
            />
          ) : recent.length === 0 ? (
            <EmptyState
              title="Aucune problématique pour le moment"
              description="Publiez votre première problématique pour la soumettre aux étudiants et chercheurs du programme."
              action={
                <Link href="/entreprise/problematiques/nouvelle">
                  <Button>
                    <PlusCircle className="h-4 w-4" />
                    Publier une problématique
                  </Button>
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {recent.map((problem) => {
                const status = PROBLEM_STATUS_LABELS[problem.status] ?? { label: problem.status, tone: "default" as const };
                return (
                  <li key={problem.id}>
                    <Link
                      href={`/entreprise/problematiques/${problem.id}`}
                      className="focus-ring flex items-center justify-between gap-4 py-4 transition-colors hover:bg-surface-muted/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{problem.title}</p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {problem.guichet.name}
                        </p>
                      </div>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof ClipboardList;
  label: string;
  value?: number;
}) {
  return (
    <Card className="dash-card-accent h-full">
      <CardContent className="flex h-full items-center gap-4 p-5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] text-[var(--dash-soft-fg)]">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="font-display text-2xl font-bold tabular-nums text-foreground">{value ?? "–"}</p>
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}
