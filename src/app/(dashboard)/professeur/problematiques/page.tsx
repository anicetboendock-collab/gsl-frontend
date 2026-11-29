"use client";

import { ProfessorRecommendedProblems } from "@/components/matching/matching-panels";
import { ProblemCatalog } from "@/components/problems/problem-views";

export default function ProfesseurProblematiquesPage() {
  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Problématiques publiées</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Les défis industriels publiés par les entreprises du programme : autant de sujets de mémoire, de recherche
          appliquée ou d&apos;encadrement à proposer à vos étudiants.
        </p>
      </div>
      {/* Plan d'integration (6 novembre 2026) : problematiques recommandees dans les domaines du professeur. */}
      <ProfessorRecommendedProblems />
      <ProblemCatalog
        detailHref={(problem) => `/professeur/problematiques/${problem.id}`}
        emptyDescription="Revenez bientôt : les entreprises publient régulièrement de nouvelles problématiques."
      />
    </div>
  );
}
