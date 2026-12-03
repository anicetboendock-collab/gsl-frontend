"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { ProblemCatalog, ProblemDetailSections, ProblemHeader, type ProblemDetailData } from "@/components/problems/problem-views";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

/** Verrous publies (problematiques des entreprises), consultes depuis un tableau de bord (MPME, laboratoire). */
export function PublishedProblemsPage({ base, title, description }: { base: string; title: string; description: string }) {
  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>
      </div>
      <ProblemCatalog
        detailHref={(problem) => `${base}/verrous/${problem.id}`}
        emptyDescription="Les entreprises du programme publient régulièrement de nouveaux besoins : revenez bientôt."
      />
    </div>
  );
}

export function PublishedProblemDetailPage({ base }: { base: string }) {
  const { id } = useParams<{ id: string }>();
  const { data: problem, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["problematique", id],
    queryFn: async () => (await apiClient.get<ProblemDetailData>(`/problematiques/${id}`)).data ?? null,
    enabled: !!id,
  });
  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6">
      <Link href={`${base}/verrous`} className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Retour aux verrous
      </Link>
      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : isError && !problem && !isRefusal(error) ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : !problem ? (
        <EmptyState title="Verrou introuvable" description="Il n'est pas (ou plus) publié." />
      ) : (
        <>
          <ProblemHeader problem={problem} />
          <ProblemDetailSections problem={problem} />
        </>
      )}
    </div>
  );
}
