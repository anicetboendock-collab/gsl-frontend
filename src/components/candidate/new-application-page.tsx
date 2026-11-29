"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Lightbulb, Lock } from "lucide-react";
import { useCandidateBase } from "@/components/candidate/candidate-space";
import {
  EncadrementSection,
  endorsementPayload,
  type CenterChoice,
  type SupervisorChoice,
} from "@/components/candidate/encadrement";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { EmptyState, Skeleton, Spinner } from "@/components/ui/misc";
import { Reveal, RevealGroup, RevealItem } from "@/components/motion/reveal";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProblemMeta, excerpt, type ProblemDetailData } from "@/components/problems/problem-views";

interface Guichet {
  id: string;
  code: string;
  name: string;
  slug: string;
  description: string | null;
  sector: string;
  status: string;
  isSensitive?: boolean;
}

interface Application {
  id: string;
}

export default function NouvelleCandidaturePage() {
  return (
    <Suspense>
      <NouvelleCandidature />
    </Suspense>
  );
}

function NouvelleCandidature() {
  const problemId = useSearchParams().get("problematique");
  return problemId ? <CandidatureSurProblematique problemId={problemId} /> : <CandidatureLibre />;
}

/** Candidature pre-remplie depuis une problematique : le guichet est celui de la problematique (verrouille). */
function CandidatureSurProblematique({ problemId }: { problemId: string }) {
  const base = useCandidateBase();
  const router = useRouter();
  const { push } = useToast();
  const [creating, setCreating] = useState(false);
  const [supervisorChoice, setSupervisorChoice] = useState<SupervisorChoice | undefined>(undefined);
  const [centerChoice, setCenterChoice] = useState<CenterChoice | undefined>(undefined);

  const { data: problem, isLoading, isError } = useQuery({
    queryKey: ["problematique", problemId],
    queryFn: async () => (await apiClient.get<ProblemDetailData>(`/problematiques/${problemId}`)).data ?? null,
  });

  async function handleCreate() {
    setCreating(true);
    try {
      const res = await apiClient.post<Application>("/candidatures", {
        problemId,
        formData: {},
        ...endorsementPayload(supervisorChoice ?? undefined, centerChoice ?? undefined),
      });
      if (res.data) {
        push({ title: "Brouillon créé", description: "Complétez votre candidature ci-dessous.", variant: "success" });
        router.push(`${base}/candidatures/${res.data.id}`);
      }
    } catch (error) {
      push({
        title: "Impossible de créer la candidature",
        description: error instanceof ApiClientError ? error.message : "Réessayez.",
        variant: "error",
      });
      setCreating(false);
    }
  }

  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6">
      <Link
        href={`${base}/problematiques/${problemId}`}
        className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Retour à la problématique
      </Link>
      <Reveal>
        <h1 className="font-display text-2xl font-bold text-foreground">Proposer mon mémoire</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Votre candidature sera rattachée à cette problématique et déposée dans son guichet.
        </p>
      </Reveal>

      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : isError || !problem ? (
        <EmptyState
          title="Problématique introuvable"
          description="Elle n'est pas (ou plus) publiée. Choisissez une autre problématique ou candidatez librement à un guichet."
          action={
            <Link href={`${base}/problematiques`}>
              <Button variant="outline">Voir les problématiques</Button>
            </Link>
          }
        />
      ) : (
        <Card data-testid="problem-summary">
          <CardHeader>
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Lightbulb className="h-4 w-4 text-kicker" />
              Problématique visée
            </div>
            <CardTitle className="mt-2 break-words">{problem.title}</CardTitle>
            <CardDescription>{problem.company.name}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{excerpt(problem.description, 320)}</p>
            <ProblemMeta problem={problem} />
            <div className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-surface-muted/50 px-4 py-3 text-sm">
              <Lock className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="text-muted-foreground">Guichet :</span>
              <span className="min-w-0 truncate font-medium text-foreground">
                {problem.guichet.code} · {problem.guichet.name}
              </span>
            </div>
            <div className="border-t border-border pt-4">
              <EncadrementSection
                endorsements={[]}
                requirements={{
                  supervisorRequired: base !== "/chercheur",
                  researchCenterRequired: true,
                  ready: false,
                  missing: [],
                }}
                editable
                supervisorChoice={supervisorChoice}
                centerChoice={centerChoice}
                onSupervisorChange={setSupervisorChoice}
                onCenterChange={setCenterChoice}
              />
              <p className="mt-3 text-xs text-muted-foreground">
                Vous pourrez aussi désigner l&apos;encadreur et le centre plus tard, depuis votre brouillon.
              </p>
            </div>
            <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:justify-end">
              <Button onClick={handleCreate} loading={creating} className="inline-flex items-center gap-2">
                Créer ma candidature
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function CandidatureLibre() {
  const base = useCandidateBase();
  const router = useRouter();
  const { push } = useToast();
  const [creatingId, setCreatingId] = useState<string | null>(null);

  const { data: guichets, isLoading } = useQuery({
    queryKey: ["guichets"],
    queryFn: async () => {
      const res = await apiClient.get<Guichet[]>("/guichets");
      return res.data ?? [];
    },
  });

  async function handlePick(guichetId: string) {
    setCreatingId(guichetId);
    try {
      const res = await apiClient.post<Application>("/candidatures", { guichetId, formData: {} });
      if (res.data) {
        push({ title: "Brouillon créé", description: "Complétez votre candidature ci-dessous.", variant: "success" });
        router.push(`${base}/candidatures/${res.data.id}`);
      }
    } catch (error) {
      push({
        title: "Impossible de créer la candidature",
        description: error instanceof ApiClientError ? error.message : "Réessayez.",
        variant: "error",
      });
      setCreatingId(null);
    }
  }

  return (
    <div>
      <Reveal>
        <h1 className="font-display text-2xl font-bold text-foreground">Nouvelle candidature</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Choisissez le guichet sectoriel auquel vous souhaitez candidater. Votre mémoire répond à un besoin précis
          d&apos;entreprise ?{" "}
          <Link href={`${base}/problematiques`} className="focus-ring rounded font-medium text-primary hover:underline">
            Partez d&apos;une problématique publiée
          </Link>
          .
        </p>
      </Reveal>

      <div className="mt-8">
        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : !guichets || guichets.length === 0 ? (
          <EmptyState title="Aucun guichet disponible" description="Revenez plus tard." />
        ) : (
          <RevealGroup className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {guichets.map((guichet) => {
              const isCreating = creatingId === guichet.id;
              if (guichet.isSensitive) {
                // Guichet sensible (DSEC) : pas de candidature en ligne, prise de contact avec l'Incubateur
                return (
                  <RevealItem key={guichet.id}>
                    <Link
                      href="/contact?objet=etudiant"
                      className="focus-ring flex h-full w-full flex-col justify-between rounded-2xl border border-dashed border-border bg-surface p-6 text-left"
                    >
                      <div>
                        <span className="font-mono text-xs font-semibold text-kicker">{guichet.code}</span>
                        <h3 className="mt-2 font-display text-lg font-semibold text-foreground">{guichet.name}</h3>
                        <p className="mt-2 text-sm text-muted-foreground">{guichet.sector}</p>
                      </div>
                      <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
                        <Lock className="h-4 w-4" aria-hidden="true" />
                        <span>Candidature sur contact avec l&apos;Incubateur</span>
                      </div>
                    </Link>
                  </RevealItem>
                );
              }
              return (
                <RevealItem key={guichet.id}>
                  <button
                    type="button"
                    disabled={creatingId !== null}
                    onClick={() => handlePick(guichet.id)}
                    className="focus-ring group flex h-full w-full flex-col justify-between rounded-2xl border border-border bg-surface p-6 text-left transition-all hover:-translate-y-1 hover:border-primary-300 hover:shadow-lg hover:shadow-primary/5 disabled:pointer-events-none disabled:opacity-60"
                  >
                    <div>
                      <span className="font-mono text-xs font-semibold text-kicker">{guichet.code}</span>
                      <h3 className="mt-2 font-display text-lg font-semibold text-foreground">{guichet.name}</h3>
                      <p className="mt-2 text-sm text-muted-foreground">{guichet.sector}</p>
                      {guichet.description && (
                        <p className="mt-4 line-clamp-2 text-sm text-muted-foreground">{guichet.description}</p>
                      )}
                    </div>
                    <div className="mt-6 flex items-center justify-between text-xs text-muted-foreground">
                      <span>{isCreating ? "Création en cours..." : "Candidater"}</span>
                      {isCreating ? (
                        <Spinner className="h-4 w-4" />
                      ) : (
                        <ArrowRight className="h-4 w-4 text-primary opacity-0 transition-opacity group-hover:opacity-100" />
                      )}
                    </div>
                  </button>
                </RevealItem>
              );
            })}
          </RevealGroup>
        )}
      </div>
    </div>
  );
}
