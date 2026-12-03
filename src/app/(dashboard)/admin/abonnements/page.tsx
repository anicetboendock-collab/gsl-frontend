"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { SUBSCRIPTION_STATUS_LABELS } from "@/lib/public-forms";
import { AdminHeading, CsvButton, formatDateTime, query, StatusBadge } from "@/components/public-forms/admin-kit";
import { Card, CardContent } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { LoadError } from "@/components/admin-programme/kit";

interface Subscription {
  id: string;
  list: string;
  email: string;
  status: string;
  consentAt: string;
  confirmedAt: string | null;
  unsubscribedAt: string | null;
  createdAt: string;
}

const LIST_LABELS: Record<string, string> = {
  ACTUALITES: "Actualités",
  AGENDA: "Agenda des événements",
  INDEX_LSO: "Ouverture de l'index public LSO",
};

export default function AdminAbonnementsPage() {
  const [list, setList] = useState("");
  const [status, setStatus] = useState("CONFIRMED");
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "abonnements", list, status],
    queryFn: async () => (await apiClient.get<Subscription[]>(`/admin/abonnements${query({ list, status })}`)).data ?? [],
  });

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <AdminHeading title="Abonnements par courriel">
          Inscriptions à double consentement : seules les adresses confirmées peuvent recevoir un envoi, et chaque envoi doit porter le lien
          de désinscription. Seuls l&apos;adresse et le consentement sont conservés.
        </AdminHeading>
        <CsvButton path={`/admin/abonnements/export${query({ list, status: status || "CONFIRMED" })}`} filename="abonnements.csv" />
      </div>
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
          <div className="min-w-0">
            <Label htmlFor="subs-list">Liste</Label>
            <Select id="subs-list" value={list} onChange={(e) => setList(e.target.value)}>
              <option value="">Toutes les listes</option>
              {Object.entries(LIST_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="subs-status">Statut</Label>
            <Select id="subs-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous les statuts</option>
              {Object.entries(SUBSCRIPTION_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>
      {isLoading && <Skeleton className="h-24" />}
      {isError && !data && <LoadError error={error} onRetry={() => void refetch()} />}
      {!isLoading && !(isError && !data) && (data ?? []).length === 0 && (
        <EmptyState title="Aucun abonnement" description="Aucun abonnement ne correspond aux filtres." />
      )}
      {(data ?? []).length > 0 && (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-border" data-testid="subscriptions-list">
            {(data ?? []).map((s) => (
              <li key={s.id} className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 p-4 text-sm">
                <span className="min-w-0 flex-1 break-all font-medium text-foreground">{s.email}</span>
                <span className="text-muted-foreground">{LIST_LABELS[s.list] ?? s.list}</span>
                <StatusBadge status={s.status} labels={SUBSCRIPTION_STATUS_LABELS} />
                <span className="text-xs text-muted-foreground">
                  Consentement : {formatDateTime(s.consentAt)}
                  {s.confirmedAt ? ` · confirmé : ${formatDateTime(s.confirmedAt)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
