"use client";

import { RecommendedProblems } from "@/components/matching/matching-panels";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Reveal } from "@/components/motion/reveal";
import { useCandidateBase } from "@/components/candidate/candidate-space";
import { ProblemCatalog } from "@/components/problems/problem-views";

function Catalog() {
  const base = useCandidateBase();
  const params = useSearchParams();
  return (
    <ProblemCatalog
      initialGuichetId={params.get("guichet") ?? ""}
      detailHref={(problem) => `${base}/problematiques/${problem.id}`}
      emptyDescription="Les entreprises du programme publient régulièrement de nouveaux besoins : revenez bientôt."
    />
  );
}

export default function CandidateProblemsPage() {
  const base = useCandidateBase();
  return (
    <div className="min-w-0 space-y-6">
      <Reveal>
        <h1 className="font-display text-2xl font-bold text-foreground">Problématiques</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Les besoins industriels publiés par les entreprises dans les guichets sectoriels. Choisissez celui auquel
          votre mémoire ou votre projet répond, puis proposez-le : l&apos;entreprise découvrira votre profil une fois
          votre candidature validée par le programme.
        </p>
      </Reveal>
      {/* Plan d'integration (6 novembre 2026) : « Recommandé pour vous » (matching explicable). */}
      <RecommendedProblems base={base} />
      <Suspense>
        <Catalog />
      </Suspense>
    </div>
  );
}
