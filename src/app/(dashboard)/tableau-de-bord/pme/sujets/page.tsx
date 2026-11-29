"use client";

import { Suspense } from "react";
import { PageHeader } from "@/components/arbitrage/badges";
import { Skeleton } from "@/components/ui/misc";
import { SujetsMpmeList } from "@/components/sujets-mpme/sujets-list";

/** « Sujets pour votre entreprise » (GCL-SPEC-VAL-2026-01 §5.1). */
export default function SujetsMpmePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Sujets pour votre entreprise"
        description="Les sujets dont le secteur, la province et les compétences requises correspondent à vos services. Statut affiché : à valider, ou financé et ouvert."
      />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <SujetsMpmeList />
      </Suspense>
    </div>
  );
}
