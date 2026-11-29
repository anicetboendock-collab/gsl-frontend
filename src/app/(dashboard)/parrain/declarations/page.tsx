"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { useParrainDashboard } from "@/components/parrains/use-parrain";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface Declarations {
  dueOn: string;
  items: { id: string; year: number; interests: string; conflict: string; declaredAt: string }[];
}

/** Vos déclarations : déclaration d'intérêts (à l'entrée en fonction, puis chaque année) et signalement d'un conflit d'intérêts. */
export default function ParrainDeclarationsPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const dash = useParrainDashboard();
  const query = useQuery({ queryKey: ["parrain-declarations"], queryFn: async () => (await apiClient.get<Declarations>("/parrain/declarations")).data });
  const [form, setForm] = useState({ interests: "", conflict: "" });
  const declare = useMutation({
    mutationFn: () => apiClient.post("/parrain/declarations", form),
    onSuccess: () => {
      setForm({ interests: "", conflict: "" });
      push({ title: "Déclaration enregistrée", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["parrain-declarations"] });
      void queryClient.invalidateQueries({ queryKey: ["parrain-dashboard"] });
    },
    onError: (error) => push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" }),
  });
  if (!query.data) return <Spinner />;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Mes déclarations</h1>
      <p className="text-sm">Votre déclaration d&apos;intérêts annuelle est à renouveler avant le {formatDate(query.data.dueOn)}.</p>
      {!dash.data?.readOnly && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Déclarer mes intérêts</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                declare.mutate();
              }}
            >
              <div>
                <Label htmlFor="decl-interests">Fonctions, mandats, participations et liens d&apos;intérêts</Label>
                <Textarea id="decl-interests" required minLength={5} rows={4} value={form.interests} onChange={(e) => setForm({ ...form, interests: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="decl-conflict">Signalement d&apos;un conflit d&apos;intérêts (s&apos;il y a lieu)</Label>
                <Textarea id="decl-conflict" rows={2} value={form.conflict} onChange={(e) => setForm({ ...form, conflict: e.target.value })} />
              </div>
              <div>
                <Button type="submit" loading={declare.isPending}>
                  Signer ma déclaration
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
      {query.data.items.map((d) => (
        <Card key={d.id}>
          <CardContent className="pt-6 text-sm">
            <p className="font-medium">
              Déclaration {d.year} · {formatDate(d.declaredAt)}
            </p>
            <p className="whitespace-pre-line">{d.interests}</p>
            {d.conflict && <p className="mt-1 text-warning">Conflit signalé : {d.conflict}</p>}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
