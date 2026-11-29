"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { AdminHeading, formatDateTime } from "@/components/public-forms/admin-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface RoutingRow {
  scope: "SUBJECT" | "FORM";
  code: string;
  label: string;
  email: string;
  defaultEmail: string;
  updatedAt: string | null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const key = (row: RoutingRow) => `${row.scope}:${row.code}`;

export default function AdminRoutagePage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "routage"],
    queryFn: async () => (await apiClient.get<RoutingRow[]>("/admin/routage")).data ?? [],
  });

  useEffect(() => {
    if (data) setDraft(Object.fromEntries(data.map((row) => [key(row), row.email])));
  }, [data]);

  const changed = (data ?? []).filter((row) => (draft[key(row)] ?? row.email).trim().toLowerCase() !== row.email);
  const invalid = changed.filter((row) => !EMAIL.test((draft[key(row)] ?? "").trim()));

  async function save() {
    setBusy(true);
    try {
      await apiClient.put("/admin/routage", {
        rules: changed.map((row) => ({ scope: row.scope, code: row.code, email: (draft[key(row)] ?? "").trim() })),
      });
      push({ title: "Table de routage enregistrée", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["admin", "routage"] });
    } catch (error) {
      push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  const section = (scope: RoutingRow["scope"], title: string) => (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="divide-y divide-border p-0">
        {(data ?? [])
          .filter((row) => row.scope === scope)
          .map((row) => {
            const id = `route-${row.scope}-${row.code}`;
            const value = draft[key(row)] ?? row.email;
            return (
              <div key={key(row)} className="grid min-w-0 gap-2 px-6 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:items-center">
                <div className="min-w-0">
                  <label htmlFor={id} className="text-sm font-medium text-foreground">
                    {row.label}
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Par défaut : {row.defaultEmail}
                    {row.updatedAt ? ` · modifié le ${formatDateTime(row.updatedAt)}` : ""}
                  </p>
                </div>
                <Input
                  id={id}
                  type="email"
                  value={value}
                  aria-invalid={!EMAIL.test(value.trim()) || undefined}
                  onChange={(e) => setDraft((d) => ({ ...d, [key(row)]: e.target.value }))}
                />
              </div>
            );
          })}
      </CardContent>
    </Card>
  );

  return (
    <div className="min-w-0 space-y-6">
      <AdminHeading title="Routage des messages">
        Chaque objet du formulaire de contact et chaque formulaire public est transmis à une adresse interne. En attendant la liste
        communiquée par la direction, tout est routé vers contact@generationcontenulocal.cd, sauf « Question technique » (support@) et les
        données personnelles (protection.donnees@).
      </AdminHeading>
      {isLoading ? (
        <Skeleton className="h-64" />
      ) : (
        <>
          {section("SUBJECT", "Objets du formulaire de contact")}
          {section("FORM", "Formulaires publics")}
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={save} loading={busy} disabled={changed.length === 0 || invalid.length > 0}>
              Enregistrer {changed.length > 0 ? `(${changed.length})` : ""}
            </Button>
            {invalid.length > 0 && <p className="text-sm text-danger">Adresse invalide : {invalid.map((r) => r.label).join(", ")}.</p>}
          </div>
        </>
      )}
    </div>
  );
}
