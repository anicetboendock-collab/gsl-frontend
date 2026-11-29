"use client";

import { ExpensesPage } from "@/components/finance/dashboards";

export default function AuditExpensesPage() {
  return <ExpensesPage basePath="/audit-financier/depenses" title="Dépenses" description="Circuit complet, pièces et paiements, en lecture seule." />;
}
