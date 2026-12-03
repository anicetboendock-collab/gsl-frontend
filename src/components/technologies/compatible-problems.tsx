"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import type { CompatibleProblem } from "@/lib/technologies";
import { Skeleton, Spinner, EmptyState } from "@/components/ui/misc";
import { ProblemCatalog, ProblemDetailSections, ProblemHeader, type ProblemDetailData } from "@/components/problems/problem-views";
import { MatchCard } from "@/components/technologies/match-report";
import { HOLDER_BASE, PageHeading } from "@/components/technologies/shared";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

/**
 * « Verrous compatibles » : verrous rapproches de ses technologies par le Guichet (rapports publies),
 * puis l'ensemble des verrous publies, filtrables par guichet sectoriel. Une entreprise ayant demande
 * l'anonymat apparait comme « Entreprise confidentielle ».
 */
export function CompatibleProblemsPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["detenteur", "verrous-compatibles"],
    queryFn: async () => (await apiClient.get<CompatibleProblem[]>("/detenteur/verrous-compatibles")).data ?? [],
  });

  return (
    <div className="min-w-0 space-y-8">
      <PageHeading
        title="Verrous compatibles"
        description="Des produits que les entreprises congolaises importent aujourd'hui et qu'elles achèteraient localement."
      />

      <section className="space-y-4" aria-labelledby="matched-heading">
        <h2 id="matched-heading" className="font-display text-lg font-semibold text-foreground">
          Rapprochés de votre technologie
        </h2>
        {isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : isError && !data ? (
          <LoadError error={error} onRetry={() => void refetch()} />
        ) : (data ?? []).length === 0 ? (
          <EmptyState
            title="Aucun verrou rapproché pour le moment"
            description="Votre technologie est comparée aux verrous déposés par les entreprises congolaises : les rapprochements apparaîtront ici."
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {(data ?? []).map((match) => (
              <div key={match.id} className="min-w-0 space-y-1">
                <p className="text-xs text-muted-foreground">Technologie : {match.technology.title}</p>
                <MatchCard match={match} href={`${HOLDER_BASE}/verrous/${match.problem.id}`} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4" aria-labelledby="all-heading">
        <h2 id="all-heading" className="font-display text-lg font-semibold text-foreground">
          Tous les verrous publiés
        </h2>
        <Suspense>
          <ProblemCatalog
            detailHref={(problem) => `${HOLDER_BASE}/verrous/${problem.id}`}
            emptyDescription="Les entreprises publient régulièrement de nouveaux besoins : revenez bientôt."
          />
        </Suspense>
      </section>
    </div>
  );
}

/** Detail d'un verrou publie, vu par le detenteur (memes regles que le catalogue public). */
export function HolderProblemDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: problem, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["problematique", "public", id],
    queryFn: async () => (await apiClient.get<ProblemDetailData>(`/problematiques/${id}`)).data ?? null,
    enabled: !!id,
  });

  const back = (
    <Link href={`${HOLDER_BASE}/verrous`} className="focus-ring inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" />
      Retour aux verrous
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
          <EmptyState title="Verrou introuvable" description="Il n'existe pas ou n'est plus publié." />
        )}
      </div>
    );
  }
  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6">
      {back}
      <ProblemHeader problem={problem} />
      <ProblemDetailSections problem={problem} />
    </div>
  );
}
