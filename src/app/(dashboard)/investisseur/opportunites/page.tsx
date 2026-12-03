"use client";

import { ProblemCatalog } from "@/components/problems/problem-views";
import { FundingNotice } from "@/components/investisseur/interest";

export default function InvestisseurOpportunitesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Problématiques publiées</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Intelligence de marché : recherchez parmi les besoins exprimés par les entreprises du programme, filtrez par guichet,
          puis ouvrez une problématique pour manifester votre intérêt.
        </p>
      </div>

      <ProblemCatalog
        detailHref={(problem) => `/investisseur/opportunites/${problem.id}`}
        emptyDescription="Revenez bientôt : les entreprises publient régulièrement de nouvelles problématiques."
      />

      <FundingNotice />
    </div>
  );
}
