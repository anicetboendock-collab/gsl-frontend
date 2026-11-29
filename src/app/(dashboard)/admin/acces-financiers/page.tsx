"use client";

import { FinanceMfaGate } from "@/components/finance/common";
import { AccessPage } from "@/components/finance/dashboards";

/** Administrateur technique : affectations par projet, fenetres d'audit, comptes partenaires (aucune saisie financiere). */
export default function AdminFinanceAccessPage() {
  return (
    <FinanceMfaGate>
      <AccessPage />
    </FinanceMfaGate>
  );
}
