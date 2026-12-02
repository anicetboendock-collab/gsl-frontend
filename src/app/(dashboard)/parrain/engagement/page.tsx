"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { useParrainDashboard } from "@/components/parrains/use-parrain";
import { EngagementForm } from "@/components/parrains/engagement-form";
import { QueryState } from "@/components/parrains/query-state";
import { Card, CardContent } from "@/components/ui/card";

interface Engagement {
  fronts: string[];
  reports: { id: string; front: string; period: string; actions: string; createdAt: string }[];
}

/** Votre engagement : vos fronts, vos actions, votre contribution au rapport annuel. */
export default function ParrainEngagementPage() {
  const dash = useParrainDashboard();
  const query = useQuery({ queryKey: ["parrain-engagement"], queryFn: async () => (await apiClient.get<Engagement>("/parrain/engagement")).data });
  if (!query.data) return <QueryState query={query} />;
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Mon engagement</h1>
      <p className="text-sm">Mes fronts d&apos;engagement : {query.data.fronts.join(", ") || "-"}</p>
      {!dash.data?.readOnly && <EngagementForm fronts={query.data.fronts} />}
      {query.data.reports.length === 0 && <p className="text-sm text-muted-foreground">Aucun compte rendu enregistré.</p>}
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
