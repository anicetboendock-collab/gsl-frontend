"use client";

import { PublishedProblemsPage } from "@/components/dashboard/published-problems";

export default function VerrousPage() {
  return (
    <PublishedProblemsPage
      base="/tableau-de-bord/pme"
      title="Verrous de votre secteur"
      description="Les produits et services que les entreprises veulent acheter localement. Repérez ceux que votre entreprise peut fournir."
    />
  );
}
