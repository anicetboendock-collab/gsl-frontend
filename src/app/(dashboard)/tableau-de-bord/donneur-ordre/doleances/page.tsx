"use client";

import { PageHeader } from "@/components/arbitrage/badges";
import { GrievancesPanel } from "@/components/arbitrage/grievances";

export default function DonneurOrdreDoleancesPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Baromètre citoyen : signalements"
        description="Signalements déposés sur vos concessions. Accusez réception rapidement et motivez chaque clôture : vos réponses comptent dans les indicateurs du Baromètre et le critère IAC AC5.1."
      />
      <GrievancesPanel />
    </div>
  );
}
