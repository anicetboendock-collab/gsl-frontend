"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, FileText, GraduationCap } from "lucide-react";
import { useCandidateBase } from "@/components/candidate/candidate-space";
import { apiClient } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { APPLICATION_STATUS_LABELS } from "@/lib/status-labels";
import { ProblemDetailSections, ProblemHeader, type ProblemDetailData } from "@/components/problems/problem-views";

interface OwnApplication {
  id: string;
  status: string;
  problem: { id: string } | null;
}

export default function CandidateProblemDetailPage() {
  const base = useCandidateBase();
  const { id } = useParams<{ id: string }>();

  const { data: problem, isLoading, isError } = useQuery({
    queryKey: ["problematique", id],
    queryFn: async () => (await apiClient.get<ProblemDetailData>(`/problematiques/${id}`)).data ?? null,
    enabled: !!id,
  });
  const { data: applications } = useQuery({
    queryKey: ["applications", "own"],
    queryFn: async () => (await apiClient.get<OwnApplication[]>("/candidatures?scope=own")).data ?? [],
  });

  // Une seule candidature non rejetee par problematique : on renvoie vers celle qui existe deja.
  const existing = applications?.find((a) => a.problem?.id === id && a.status !== "REJECTED");
  const existingStatus = existing ? APPLICATION_STATUS_LABELS[existing.status] : undefined;

  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6">
      <Link
        href={`${base}/problematiques`}
        className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Retour aux problématiques
      </Link>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : isError || !problem ? (
        <EmptyState
          title="Problématique introuvable"
          description="Elle n'est pas (ou plus) publiée. Consultez la liste des problématiques ouvertes."
        />
      ) : (
        <>
          <ProblemHeader problem={problem} />

          <Card className="bg-primary-50/40">
            <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <GraduationCap className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <p className="text-sm text-foreground">
                  {existing
                    ? "Vous avez déjà une candidature pour cette problématique."
                    : "Votre mémoire ou votre projet répond à ce besoin ? Proposez-le : la candidature sera rattachée à cette problématique et à son guichet."}
                </p>
              </div>
              {existing ? (
                <Link href={`${base}/candidatures/${existing.id}`} className="shrink-0">
                  <Button variant="outline" className="inline-flex w-full items-center gap-2 sm:w-auto">
                    <FileText className="h-4 w-4" />
                    Voir ma candidature
                    {existingStatus && <Badge tone={existingStatus.tone}>{existingStatus.label}</Badge>}
                  </Button>
                </Link>
              ) : (
                <Link href={`${base}/candidatures/nouvelle?problematique=${problem.id}`} className="shrink-0">
                  <Button className="w-full sm:w-auto">Proposer mon mémoire sur cette problématique</Button>
                </Link>
              )}
            </CardContent>
          </Card>

          <ProblemDetailSections problem={problem} />
        </>
      )}
    </div>
  );
}
