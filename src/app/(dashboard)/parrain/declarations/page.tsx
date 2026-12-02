"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { useParrainDashboard } from "@/components/parrains/use-parrain";
import { DeclarationForm } from "@/components/parrains/declaration-form";
import { QueryState } from "@/components/parrains/query-state";
import { Card, CardContent } from "@/components/ui/card";

interface Declarations {
  dueOn: string;
  items: { id: string; year: number; interests: string; conflict: string; declaredAt: string }[];
}

/** Vos déclarations : déclaration d'intérêts (à l'entrée en fonction, puis chaque année) et signalement d'un conflit d'intérêts. */
export default function ParrainDeclarationsPage() {
  const dash = useParrainDashboard();
  const query = useQuery({ queryKey: ["parrain-declarations"], queryFn: async () => (await apiClient.get<Declarations>("/parrain/declarations")).data });
  if (!query.data) return <QueryState query={query} />;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Mes déclarations</h1>
      <p className="text-sm">Votre déclaration d&apos;intérêts annuelle est à renouveler avant le {formatDate(query.data.dueOn)}.</p>
      {!dash.data?.readOnly && <DeclarationForm />}
      {query.data.items.length === 0 && <p className="text-sm text-muted-foreground">Aucune déclaration enregistrée.</p>}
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
