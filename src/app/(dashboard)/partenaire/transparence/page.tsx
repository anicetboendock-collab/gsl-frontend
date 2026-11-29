"use client";

import { FinanceMfaGate } from "@/components/finance/common";
import { TransparencyDashboard } from "@/components/finance/transparency";

/** Espace partenaire « Reseau de transparence » (dossier v3.1, Partie E, E6) : double authentification obligatoire. */
export default function TransparencePage() {
  return (
    <FinanceMfaGate>
      <TransparencyDashboard />
    </FinanceMfaGate>
  );
}
