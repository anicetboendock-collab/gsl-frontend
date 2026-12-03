"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { ECOUTE_CHANNEL_LABELS, ECOUTE_SPACE_LABELS, ECOUTE_STATUS_LABELS, ECOUTE_TIME_LABELS, formatDateTime } from "@/lib/ecoute";
import type { TeamRequest } from "@/components/ecoute/team-types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { LoadError } from "@/components/admin-programme/kit";

export default function EcouteRequestsPage() {
  const [status, setStatus] = useState("");
  const [mine, setMine] = useState(false);
  const query = useQuery({
    queryKey: ["ecoute-team-requests", status, mine],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (mine) params.set("mine", "1");
      return (await apiClient.get<TeamRequest[]>(`/ecoute/equipe/demandes?${params}`)).data ?? [];
    },
  });
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold">Demandes de soutien</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Réception, attribution et rappel des demandes. Chaque consultation est enregistrée au journal d&apos;audit (qui, quand), sans
          son contenu.
        </p>
      </header>
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <Label htmlFor="ecoute-filter-status">Statut</Label>
          <Select id="ecoute-filter-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tous</option>
            {Object.entries(ECOUTE_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="accent-primary" />
          Mes demandes attribuées
        </label>
      </div>
      {query.isLoading ? (
        <Spinner />
      ) : query.isError && !query.data ? (
        <LoadError error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data?.length ? (
        <EmptyState title="Aucune demande" />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto pt-4">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3">Demande</th>
                  <th className="py-2 pr-3">Personne</th>
                  <th className="py-2 pr-3">Joindre</th>
                  <th className="py-2 pr-3">Statut</th>
                  <th className="py-2 pr-3">Attribuée à</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {query.data.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3">
                      <Link href={`/espace-ecoute/demandes/${r.id}`} className="font-medium text-primary hover:underline">
                        {r.reference}
                      </Link>
                      <p className="text-xs text-muted-foreground">{formatDateTime(r.createdAt)}</p>
                    </td>
                    <td className="py-2 pr-3">
                      {r.requesterName}
                      <p className="text-xs text-muted-foreground">
                        {ECOUTE_SPACE_LABELS[r.space]}
                        {r.purpose === "ADVICE" ? " · conseil pour un étudiant" : ""}
                      </p>
                    </td>
                    <td className="py-2 pr-3">
                      {r.contact}
                      <p className="text-xs text-muted-foreground">
                        {ECOUTE_CHANNEL_LABELS[r.channel]} · {ECOUTE_TIME_LABELS[r.preferredTime]}
                      </p>
                    </td>
                    <td className="py-2 pr-3">
                      <Badge tone={r.overdue ? "danger" : r.status === "CLOSED" ? "muted" : "primary"}>{ECOUTE_STATUS_LABELS[r.status]}</Badge>
                      {r.overdue && <p className="mt-1 text-xs text-danger">Non prise en charge depuis plus de 24 h</p>}
                    </td>
                    <td className="py-2 pr-3">{r.assignedTo?.fullName ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
