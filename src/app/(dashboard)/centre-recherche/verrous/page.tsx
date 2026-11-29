"use client";

import { PublishedProblemsPage } from "@/components/dashboard/published-problems";

export default function VerrousPage() {
  return (
    <PublishedProblemsPage
      base="/centre-recherche"
      title="Verrous de vos domaines"
      description="Les besoins réels exprimés par les entreprises : repérez ceux qui correspondent à vos domaines, à vos équipements et aux analyses que vous pouvez réaliser."
    />
  );
}
