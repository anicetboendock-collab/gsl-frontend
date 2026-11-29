"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { useParrainDashboard } from "@/components/parrains/use-parrain";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface Engagement {
  fronts: string[];
  reports: { id: string; front: string; period: string; actions: string; createdAt: string }[];
}

/** Votre engagement : vos fronts, vos actions, votre contribution au rapport annuel. */
export default function ParrainEngagementPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const dash = useParrainDashboard();
  const query = useQuery({ queryKey: ["parrain-engagement"], queryFn: async () => (await apiClient.get<Engagement>("/parrain/engagement")).data });
  const [form, setForm] = useState({ front: "", period: "", actions: "" });
  const add = useMutation({
    mutationFn: () => apiClient.post("/parrain/engagement", form),
    onSuccess: () => {
      setForm({ front: "", period: "", actions: "" });
      void queryClient.invalidateQueries({ queryKey: ["parrain-engagement"] });
    },
    onError: (error) => push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" }),
  });
  if (!query.data) return <Spinner />;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Mon engagement</h1>
      <p className="text-sm">Mes fronts d&apos;engagement : {query.data.fronts.join(", ") || "-"}</p>
      {!dash.data?.readOnly && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rendre compte de mes actions</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                add.mutate();
              }}
            >
              <div>
                <Label htmlFor="eng-front">Front d&apos;engagement</Label>
                <Select id="eng-front" required value={form.front} onChange={(e) => setForm({ ...form, front: e.target.value })}>
                  <option value="">Choisir</option>
                  {query.data.fronts.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                  <option value="Autre">Autre</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="eng-period">Période</Label>
                <Input id="eng-period" required placeholder="T4 2026" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="eng-actions">Actions menées</Label>
                <Textarea id="eng-actions" required minLength={10} rows={4} value={form.actions} onChange={(e) => setForm({ ...form, actions: e.target.value })} />
              </div>
              <div>
                <Button type="submit" loading={add.isPending}>
                  Enregistrer le compte rendu
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
      {query.data.reports.map((r) => (
        <Card key={r.id}>
          <CardContent className="pt-6 text-sm">
            <p className="font-medium">
              {r.front} · {r.period} · {formatDate(r.createdAt)}
            </p>
            <p className="whitespace-pre-line">{r.actions}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
