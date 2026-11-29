"use client";

import { ExpensesPage } from "@/components/finance/dashboards";

export default function FinancesExpensesPage() {
  return <ExpensesPage basePath="/finances/depenses" allowCommit title="Dépenses" description="Engagement, pièces, validation et paiement ; séparation des tâches imposée par le système."  />;
}
