"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FilePlus2, Lightbulb } from "lucide-react";
import { useCandidateBase } from "@/components/candidate/candidate-space";
import { NewApplicationModal } from "@/components/candidate/new-application-modal";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Reveal, RevealGroup, RevealItem } from "@/components/motion/reveal";
import { APPLICATION_STATUS_LABELS } from "@/lib/status-labels";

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

/** Candidatures de l'utilisateur connecte (etudiant ou chercheur). */
export default function CandidateApplicationsPage() {
  return <CandidateApplications />;
}

/**
 * Liste des candidatures ; « Nouvelle candidature » s'ouvre en modale. Les anciens liens
 * `/candidatures/nouvelle[?problematique=...]` affichent cette liste avec la modale déjà ouverte
 * (`autoOpenNew`, `problemId`) ; `onNewClosed` ramène alors l'URL sur la liste.
 */
export function CandidateApplications({
  autoOpenNew = false,
  problemId = null,
  onNewClosed,
}: {
  autoOpenNew?: boolean;
  problemId?: string | null;
  onNewClosed?: () => void;
}) {
  const base = useCandidateBase();
  const [newOpen, setNewOpen] = useState(autoOpenNew);
  const [targetProblemId, setTargetProblemId] = useState<string | null>(problemId);
  function openNew() {
    setTargetProblemId(null);
    setNewOpen(true);
  }
  function closeNew() {
    setNewOpen(false);
    onNewClosed?.();
  }
  const { data: applications, isLoading, isError, refetch } = useQuery({
    queryKey: ["applications", "own"],
    queryFn: async () => {
      const res = await apiClient.get<Application[]>("/candidatures?scope=own");
      return res.data ?? [];
    },
  });

  const sorted = [...(applications ?? [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return (
    <div>
      <Reveal>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground">Mes candidatures</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Suivez l&apos;état de vos candidatures aux guichets sectoriels.
            </p>
          </div>
          <Button onClick={openNew} className="inline-flex items-center gap-2">
            <FilePlus2 className="h-4 w-4" />
            Nouvelle candidature
          </Button>
        </div>
      </Reveal>

      <div className="mt-8">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : isError ? (
          <EmptyState
            title="Impossible de charger vos candidatures"
            description="Vérifiez votre connexion puis réessayez."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Réessayer
              </Button>
            }
          />
        ) : sorted.length === 0 ? (
          <EmptyState
            title="Aucune candidature pour l'instant"
            description="Choisissez un guichet sectoriel et déposez votre première candidature."
            action={<Button onClick={openNew}>Nouvelle candidature</Button>}
          />
        ) : (
          <RevealGroup className="grid gap-4">
            {sorted.map((application) => {
              const statusMeta = APPLICATION_STATUS_LABELS[application.status] ?? {
                label: application.status,
                tone: "default" as const,
              };
              return (
                <RevealItem key={application.id}>
                  <Link href={`${base}/candidatures/${application.id}`}>
                    <Card className="focus-ring transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md">
                      <CardContent className="flex min-w-0 flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-semibold text-kicker">{application.guichet.code}</p>
                          <p className="mt-1 truncate font-display text-base font-semibold text-foreground">
                            {application.guichet.name}
                          </p>
                          {application.problem && (
                            <p className="mt-1 flex min-w-0 items-center gap-1.5 text-sm text-foreground">
                              <Lightbulb className="h-3.5 w-3.5 shrink-0 text-kicker" />
                              <span className="min-w-0 truncate">
                                {application.problem.title} · {application.problem.company.name}
                              </span>
                            </p>
                          )}
                          {application.status === "INCOMPLETE" && (
                            <p className="mt-1 text-xs font-medium text-warning" data-testid="incomplete-hint">
                              Le guichet demande des compléments : ouvrez la candidature pour lire son commentaire.
                            </p>
                          )}
                          {application.status === "DRAFT" && (
                            <p className="mt-1 text-xs text-muted-foreground">Brouillon enregistré : reprenez-le à tout moment.</p>
                          )}
                          <p className="mt-1 text-xs text-muted-foreground">
                            {application.submittedAt
                              ? `Soumise le ${new Date(application.submittedAt).toLocaleDateString("fr-FR")}`
                              : `Créée le ${new Date(application.createdAt).toLocaleDateString("fr-FR")}`}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          {application.score !== null && (
                            <span className="text-sm text-muted-foreground">Score : {application.score}/100</span>
                          )}
                          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </RevealItem>
              );
            })}
          </RevealGroup>
        )}
      </div>
      <NewApplicationModal open={newOpen} onClose={closeNew} problemId={targetProblemId} />
    </div>
  );
}
