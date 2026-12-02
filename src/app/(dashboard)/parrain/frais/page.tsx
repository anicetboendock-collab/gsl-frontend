"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { EXPENSE_STATUS_LABELS } from "@/lib/parrains";
import { useParrainDashboard } from "@/components/parrains/use-parrain";
import { ExpenseForm } from "@/components/parrains/expense-form";
import { QueryState } from "@/components/parrains/query-state";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Expense {
  id: string;
  spentOn: string;
  nature: string;
  amount: string;
  currency: string;
  documentId: string | null;
  status: string;
  adminNote: string;
}

/** Vos frais : justificatifs et relevés de remboursement. */
export default function ParrainFraisPage() {
  const dash = useParrainDashboard();
  const query = useQuery({ queryKey: ["parrain-frais"], queryFn: async () => (await apiClient.get<Expense[]>("/parrain/frais")).data ?? [] });
  if (!query.data) return <QueryState query={query} />;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Mes frais</h1>
      {!dash.data?.readOnly && <ExpenseForm />}
      <Card>
        <CardContent className="divide-y divide-border pt-2 text-sm">
          {query.data.length === 0 && <p className="py-4 text-muted-foreground">Aucune note de frais.</p>}
          {query.data.map((x) => (
            <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                {formatDate(x.spentOn)} · {x.nature} · {x.amount} {x.currency}
                {x.adminNote ? ` · ${x.adminNote}` : ""}
              </span>
              <Badge tone={x.status === "REIMBURSED" ? "success" : x.status === "REJECTED" ? "danger" : "muted"}>{EXPENSE_STATUS_LABELS[x.status]}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
