"use client";

import { ExpensesPage } from "@/components/finance/dashboards";

export default function CoordinationQueuePage() {
  return <ExpensesPage basePath="/coordination/depenses" queue="validation" title="Dépenses en attente de ma validation" description="Validation finale au-delà du seuil de double signature (signature de la direction)." />;
}
