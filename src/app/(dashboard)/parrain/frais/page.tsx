"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { EXPENSE_STATUS_LABELS } from "@/lib/parrains";
import { useParrainDashboard } from "@/components/parrains/use-parrain";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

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
  const { push } = useToast();
  const queryClient = useQueryClient();
  const dash = useParrainDashboard();
  const query = useQuery({ queryKey: ["parrain-frais"], queryFn: async () => (await apiClient.get<Expense[]>("/parrain/frais")).data ?? [] });
  const [form, setForm] = useState({ spentOn: "", nature: "", amount: "", currency: "USD" });
  const [file, setFile] = useState<File | null>(null);
  const add = useMutation({
    mutationFn: async () => {
      let documentId: string | undefined;
      if (file) {
        const data = new FormData();
        data.append("file", file);
        documentId = (await apiClient.upload<{ id: string }>("/documents", data)).data?.id;
      }
      return apiClient.post("/parrain/frais", { ...form, documentId });
    },
    onSuccess: () => {
      setForm({ spentOn: "", nature: "", amount: "", currency: "USD" });
      setFile(null);
      void queryClient.invalidateQueries({ queryKey: ["parrain-frais"] });
    },
    onError: (error) => push({ title: "Dépôt impossible", description: errorMessage(error), variant: "error" }),
  });
  if (!query.data) return <Spinner />;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Mes frais</h1>
      {!dash.data?.readOnly && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Déposer une note de frais</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4 sm:grid-cols-4"
              onSubmit={(e) => {
                e.preventDefault();
                add.mutate();
              }}
            >
              <div>
                <Label htmlFor="exp-date">Date</Label>
                <Input id="exp-date" type="date" required value={form.spentOn} onChange={(e) => setForm({ ...form, spentOn: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="exp-nature">Nature</Label>
                <Input id="exp-nature" required value={form.nature} onChange={(e) => setForm({ ...form, nature: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="exp-amount">Montant</Label>
                <Input id="exp-amount" type="number" min={0} step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="exp-currency">Devise</Label>
                <Select id="exp-currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                  <option>USD</option>
                  <option>CDF</option>
                </Select>
              </div>
              <div className="sm:col-span-4">
                <Label htmlFor="exp-file">Justificatif (PDF ou image)</Label>
                <input id="exp-file" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </div>
              <div>
                <Button type="submit" loading={add.isPending}>
                  Déposer
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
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
