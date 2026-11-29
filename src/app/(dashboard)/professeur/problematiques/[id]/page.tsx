"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { ProblemDetailSections, ProblemHeader, type ProblemDetailData } from "@/components/problems/problem-views";

export default function ProfesseurProblematiqueDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: problem, isLoading, isError } = useQuery({
    queryKey: ["problematique", id],
    queryFn: async () => (await apiClient.get<ProblemDetailData>(`/problematiques/${id}`)).data ?? null,
    enabled: !!id,
  });

  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6">
      <Link
        href="/professeur/problematiques"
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
        <EmptyState title="Problématique introuvable" description="Elle n'est pas (ou plus) publiée." />
      ) : (
        <>
          <ProblemHeader problem={problem} />
          <Card className="bg-primary-50/40">
            <CardContent className="p-5 text-sm text-foreground">
              Un de vos étudiants peut proposer son mémoire sur cette problématique depuis son espace (rubrique
              « Problématiques »). L&apos;entreprise découvre les candidats une fois leur candidature validée par le
              programme.
            </CardContent>
          </Card>
          <ProblemDetailSections problem={problem} />
        </>
      )}
    </div>
  );
}
