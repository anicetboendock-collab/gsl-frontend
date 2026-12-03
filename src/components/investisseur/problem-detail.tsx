"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { ProblemDetailSections, ProblemHeader, type ProblemDetailData } from "@/components/problems/problem-views";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";
import { InterestButton } from "@/components/investisseur/interest";

/** Détail d'une problématique publiée, vu par l'investisseur. */
export function InvestorProblemDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: problem, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["problematique", "public", id],
    queryFn: async () => (await apiClient.get<ProblemDetailData>(`/problematiques/${id}`)).data ?? null,
    enabled: !!id,
  });

  const back = (
    <Link
      href="/investisseur/opportunites"
      className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" />
      Retour aux problématiques
    </Link>
  );

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }
  if (!problem) {
    return (
      <div className="space-y-6">
        {back}
        {isError && !isRefusal(error) ? (
          <LoadError error={error} onRetry={() => void refetch()} />
        ) : (
          <EmptyState title="Problématique introuvable" description="Elle n'existe pas ou n'est plus publiée." />
        )}
      </div>
    );
  }
  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6">
      {back}
      <ProblemHeader problem={problem} aside={<InterestButton problem={problem} />} />
      <ProblemDetailSections problem={problem} />
    </div>
  );
}
