"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { ECOUTE_CHANNEL_LABELS, ECOUTE_SPACE_LABELS, ECOUTE_STATUS_LABELS, ECOUTE_THEME_LABELS } from "@/lib/ecoute";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/misc";
import { LoadError } from "@/components/admin-programme/kit";

interface Count {
  value: string;
  count: number | null;
}
interface Stats {
  maskedBelow: number | null;
  total: number | null;
  byStatus: Count[];
  bySpace: Count[];
  byTheme: Count[];
  byChannel: Count[];
  byMonth: { month: string; count: number | null }[];
  medianTakeInChargeHours: number | null;
  takenInChargeWithin24h: number | null;
  workshopsHeld: number;
  workshopAttendances: number | null;
}

const show = (value: number | null, masked: number | null) => (value === null ? (masked ? `< ${masked}` : "-") : String(value));

/** Statistiques anonymes de l'écoute : seules données partageables avec le coordonnateur (cases < 5 masquées pour lui). */
export function EcouteStatistics() {
  const query = useQuery({ queryKey: ["ecoute-stats"], queryFn: async () => (await apiClient.get<Stats>("/ecoute/statistiques")).data });
  if (query.isError && !query.data) return <LoadError error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return <Spinner />;
  const s = query.data;
  const block = (title: string, rows: Count[], labels: Record<string, string>) => (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-1 text-sm">
          {rows.map((r) => (
            <li key={r.value} className="flex justify-between gap-4">
              <span>{labels[r.value] ?? r.value}</span>
              <span className="font-semibold">{show(r.count, s.maskedBelow)}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold">Statistiques anonymes du dispositif d&apos;écoute</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Aucune donnée nominative.{s.maskedBelow ? ` Toute case de moins de ${s.maskedBelow} demandes est masquée.` : ""}
        </p>
      </header>
      <div className="grid gap-4 sm:grid-cols-4">
        {[
          ["Demandes", show(s.total, s.maskedBelow)],
          ["Délai médian de prise en charge", s.medianTakeInChargeHours === null ? "-" : `${s.medianTakeInChargeHours} h`],
          ["Prises en charge sous 24 h", show(s.takenInChargeWithin24h, s.maskedBelow)],
          ["Ateliers tenus · présences", `${s.workshopsHeld} · ${show(s.workshopAttendances, s.maskedBelow)}`],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardContent className="pt-6">
              <p className="text-xs uppercase text-muted-foreground">{label}</p>
              <p className="mt-1 font-display text-2xl font-bold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {block("Par statut", s.byStatus, ECOUTE_STATUS_LABELS)}
        {block("Par tableau de bord d'origine", s.bySpace, ECOUTE_SPACE_LABELS)}
        {block("Thèmes principaux", s.byTheme, ECOUTE_THEME_LABELS)}
        {block("Rappel ou message", s.byChannel, ECOUTE_CHANNEL_LABELS)}
      </div>
    </div>
  );
}
