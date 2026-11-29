"use client";

import { PageHeader } from "@/components/arbitrage/badges";
import { GrievancesPanel } from "@/components/arbitrage/grievances";

/**
 * Note GCL-SITE-2026-11-BAR : le Programme examine chaque signalement, le transmet à l'entreprise et suit le dossier.
 * Il traite lui-même les signalements « Autre entreprise ou site » et il est seul à consulter les photos jointes.
 */
export default function AdminBarometrePage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Baromètre citoyen : signalements"
        description="Tous les signalements du Baromètre citoyen (concessions enregistrées et autres entreprises ou sites), leur suivi et les photos jointes."
      />
      <GrievancesPanel showEntity />
    </div>
  );
}
