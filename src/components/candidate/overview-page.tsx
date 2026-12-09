"use client";

import { CandidateMatchingPanel } from "@/components/matching/matching-panels";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, FilePlus2, FileText, CheckCircle2, XCircle, Send } from "lucide-react";
import { useCandidateBase } from "@/components/candidate/candidate-space";
import { computeApplicationStats, mostRecent } from "@/components/candidate/candidate-stats";
import { apiClient } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton, Spinner } from "@/components/ui/misc";
import { Reveal, RevealGroup, RevealItem } from "@/components/motion/reveal";
import { APPLICATION_STATUS_LABELS } from "@/lib/status-labels";
import { PublishedProblemCard, usePublishedProblems } from "@/components/problems/problem-views";
import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import { EcouteHomeLink } from "@/components/ecoute/ecoute-home-link";
import { ToolsPanel } from "@/components/dashboard/tools-panel";
import { LoadError } from "@/components/admin-programme/kit";

interface Application {
  id: string;
  guichetId: string;
  motivation: string | null;
  formData: Record<string, unknown> | null;
  status: string;
  score: number | null;
  decisionComment: string | null;
  submittedAt: string | null;
  createdAt: string;
  guichet: { id: string; name: string; code: string; slug: string };
  problem: { id: string; title: string; company: { name: string } } | null;
}

function useOwnApplications() {
  return useQuery({
    queryKey: ["applications", "own"],
    queryFn: async () => {
      const res = await apiClient.get<Application[]>("/candidatures?scope=own");
      return res.data ?? [];
    },
  });
}

/** Vue d'ensemble de l'espace candidat (etudiant ou chercheur). */
export default function CandidateOverviewPage() {
  const base = useCandidateBase();
  const { user } = useSession();
  const { data: applications, isLoading, isError, error, refetch } = useOwnApplications();

  const firstName = user?.fullName?.split(" ")[0] ?? "";

  const counts = computeApplicationStats(applications);
  const stats = { ...counts, submitted: counts.inReview };

  const publishedQuery = usePublishedProblems();
  const { data: published, isLoading: problemsLoading } = publishedQuery;
  // « Vos guichets » : ceux de vos candidatures ; sans candidature, les plus recentes de tous les guichets.
  const ownGuichets = new Set((applications ?? []).map((a) => a.guichetId));
  const scoped = (published ?? []).filter((p) => ownGuichets.size === 0 || ownGuichets.has(p.guichet.id));
  const recentProblems = mostRecent(scoped.length > 0 ? scoped : (published ?? []), 4);

  const recent = mostRecent(applications, 5);

  const space = base === "/chercheur" ? "chercheur" : "etudiant";

  return (
    <div>
      <div className="mb-6">
        <WelcomePanel space={space} />
        <EcouteHomeLink href={`${base}/ecoute`} />
      </div>
      <Reveal>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground">
              Bonjour{firstName ? `, ${firstName}` : ""}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Voici un aperçu de vos candidatures aux guichets sectoriels.
            </p>
          </div>
          <Link href={`${base}/candidatures/nouvelle`}>
            <Button className="inline-flex items-center gap-2">
              <FilePlus2 className="h-4 w-4" />
              Nouvelle candidature
            </Button>
          </Link>
        </div>
      </Reveal>

      {isError && (
        <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-foreground">
          <p>Impossible de charger vos candidatures. Les chiffres ci-dessous ne sont pas à jour.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
            Réessayer
          </Button>
        </div>
      )}

      <RevealGroup className="mt-8 grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <RevealItem>
          <StatCard icon={FileText} label="Total" value={stats.total} loading={isLoading} />
        </RevealItem>
        <RevealItem>
          <StatCard icon={Send} label="Soumises ou en revue" value={stats.submitted} loading={isLoading} />
        </RevealItem>
        <RevealItem>
          <StatCard icon={CheckCircle2} label="Validées" value={stats.validated} loading={isLoading} tone="success" />
        </RevealItem>
        <RevealItem>
          <StatCard icon={XCircle} label="Rejetées" value={stats.rejected} loading={isLoading} tone="danger" />
        </RevealItem>
      </RevealGroup>

      {stats.incomplete.length > 0 && (
        <div className="mt-6 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-foreground" role="alert" data-testid="incomplete-alert">
          <p className="font-medium">
            {stats.incomplete.length === 1
              ? "Une candidature est jugée incomplète par le guichet."
              : `${stats.incomplete.length} candidatures sont jugées incomplètes par le guichet.`}
          </p>
          <p className="mt-1 text-muted-foreground">Ouvrez-la pour lire le commentaire de décision.</p>
          <Link
            href={`${base}/candidatures/${stats.incomplete[0]!.id}`}
            className="focus-ring mt-2 inline-flex rounded font-medium text-primary hover:underline"
          >
            Voir la candidature
          </Link>
        </div>
      )}

      <div className="mt-8">
        <ToolsPanel space={space} />
      </div>

      {/* Plan d'integration (6 novembre 2026) : matching explicable (professeur referent, guichets). */}
      <div className="mt-8">
        <CandidateMatchingPanel base={base} />
      </div>

      <Reveal delay={0.1} className="mt-8">
        <Card>
          <CardHeader>
            <CardTitle>Candidatures récentes</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : isError ? (
              <LoadError error={error} onRetry={() => void refetch()} />
            ) : recent.length === 0 ? (
              <EmptyState
                title="Aucune candidature pour l'instant"
                description="Choisissez un guichet sectoriel et déposez votre première candidature."
                action={
                  <Link href={`${base}/candidatures/nouvelle`}>
                    <Button>Nouvelle candidature</Button>
                  </Link>
                }
              />
            ) : (
              <ul className="divide-y divide-border">
                {recent.map((application) => {
                  const statusMeta = APPLICATION_STATUS_LABELS[application.status] ?? {
                    label: application.status,
                    tone: "default" as const,
                  };
                  return (
                    <li key={application.id}>
                      <Link
                        href={`${base}/candidatures/${application.id}`}
                        className="focus-ring flex items-center justify-between gap-4 py-3 transition-colors hover:bg-surface-muted/50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">{application.guichet.name}</p>
                          {application.problem && (
                            <p className="truncate text-xs text-foreground">{application.problem.title}</p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {application.submittedAt
                              ? `Soumise le ${new Date(application.submittedAt).toLocaleDateString("fr-FR")}`
                              : `Créée le ${new Date(application.createdAt).toLocaleDateString("fr-FR")}`}
                          </p>
                        </div>
                        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </Reveal>

      <Reveal delay={0.15} className="mt-8">
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Problématiques récentes de vos guichets</CardTitle>
            <Link
              href={`${base}/problematiques`}
              className="focus-ring inline-flex items-center gap-1 rounded text-sm font-medium text-primary hover:underline"
            >
              Toutes les problématiques <ArrowRight className="h-4 w-4" />
            </Link>
          </CardHeader>
          <CardContent>
            {problemsLoading ? (
              <div className="grid gap-4 md:grid-cols-2">
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-48 w-full" />
              </div>
            ) : publishedQuery.isError && !published ? (
              <LoadError error={publishedQuery.error} onRetry={() => void publishedQuery.refetch()} />
            ) : recentProblems.length === 0 ? (
              <EmptyState
                title="Aucune problématique publiée pour le moment"
                description="Les besoins industriels des entreprises apparaîtront ici dès leur publication."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2" data-testid="recent-problems">
                {recentProblems.map((problem) => (
                  <div key={problem.id} className="min-w-0">
                    <PublishedProblemCard problem={problem} href={`${base}/problematiques/${problem.id}`} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </Reveal>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  loading,
  tone = "primary",
}: {
  icon: typeof FileText;
  label: string;
  value: number;
  loading: boolean;
  tone?: "primary" | "success" | "danger";
}) {
  const toneClasses =
    tone === "success"
      ? "border border-success/25 bg-success/10 text-success"
      : tone === "danger"
        ? "border border-danger/25 bg-danger/10 text-danger"
        : "border border-[var(--dash-soft-border)] bg-[var(--dash-soft)] text-[var(--dash-soft-fg)]";

  return (
    <Card className="dash-card-accent h-full">
      <CardContent className="flex h-full items-center gap-4 p-5">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${toneClasses}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          {loading ? (
            <div className="mt-1">
              <Spinner className="h-4 w-4" />
            </div>
          ) : (
            <p className="font-display text-2xl font-bold tabular-nums text-foreground">{value}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
