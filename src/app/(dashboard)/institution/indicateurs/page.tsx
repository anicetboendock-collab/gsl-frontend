"use client";

import { EmptyState } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api-client";
import { InstitutionSkeleton, NationalIndicators, useInstitutionDashboard } from "@/components/dashboard/institution-indicators";

/** Indicateurs nationaux du Programme, en donnees agregees (dossier v3.1, Partie C). */
export default function InstitutionIndicateursPage() {
  const query = useInstitutionDashboard();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Indicateurs nationaux du Programme</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Projets de recherche, MPME accompagnées, emplois, contrats de sous-traitance et verrous, par guichet, par province et par
          université.
        </p>
      </div>
      {query.isLoading ? (
        <InstitutionSkeleton />
      ) : query.data ? (
        <NationalIndicators data={query.data.national} />
      ) : (
        <EmptyState title="Indicateurs indisponibles" description={errorMessage(query.error)} />
      )}
    </div>
  );
}
