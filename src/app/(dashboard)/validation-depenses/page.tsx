"use client";

import { ExpensesPage } from "@/components/finance/dashboards";

export default function ValidationQueuePage() {
  return <ExpensesPage basePath="/validation-depenses/depenses" queue="validation" title="Dépenses à valider" description="Déclaration de conflit d'intérêts à chaque validation ; jamais une dépense que vous avez engagée." />;
}
