"use client";

import { ExpensesPage } from "@/components/finance/dashboards";

export default function CoordinationExpensesPage() {
  return <ExpensesPage basePath="/coordination/depenses" title="Toutes les dépenses" description="Vue consolidée du circuit de la dépense." />;
}
