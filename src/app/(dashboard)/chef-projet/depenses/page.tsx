"use client";

import { ExpensesPage } from "@/components/finance/dashboards";

export default function ChefProjetExpensesPage() {
  return <ExpensesPage basePath="/chef-projet/depenses" allowCommit title="Mes dépenses" description="Engagez les dépenses de votre projet ; la validation et le paiement sont faits par d'autres personnes." />;
}
