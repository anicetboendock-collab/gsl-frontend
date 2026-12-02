"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { AdminHeading, formatDateTime } from "@/components/public-forms/admin-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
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

export default function AdminRoutagePage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<RoutingRow | null>(null);
  const [value, setValue] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "routage"],
    queryFn: async () => (await apiClient.get<RoutingRow[]>("/admin/routage")).data ?? [],
  });

  function openEditor(row: RoutingRow) {
    setEditing(row);
    setValue(row.email);
    setTouched(false);
  }

  const emailMsg = touched && !EMAIL.test(value.trim()) ? "Saisissez une adresse e-mail valide." : undefined;

  async function save() {
    if (!editing) return;
    setTouched(true);
    const email = value.trim();
    if (!EMAIL.test(email)) return;
    if (email.toLowerCase() === editing.email) {
      setEditing(null);
      return;
    }
    setBusy(true);
    try {
      await apiClient.put("/admin/routage", { rules: [{ scope: editing.scope, code: editing.code, email }] });
      push({ title: "Table de routage enregistrée", variant: "success" });
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ["admin", "routage"] });
    } catch (error) {
      push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  const section = (scope: RoutingRow["scope"], title: string) => {
    const rows = (data ?? []).filter((row) => row.scope === scope);
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{title}</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border p-0">
          {rows.length === 0 && <p className="px-6 py-4 text-sm text-muted-foreground">Aucune règle de routage.</p>}
          {rows.map((row) => (
            <div key={`${row.scope}:${row.code}`} className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-6 py-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{row.label}</p>
                <p className="break-all text-sm text-foreground" data-testid={`route-${row.scope}-${row.code}`}>
                  {row.email}
                </p>
                <p className="text-xs text-muted-foreground">
                  Par défaut : {row.defaultEmail}
                  {row.updatedAt ? ` · modifié le ${formatDateTime(row.updatedAt)}` : ""}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => openEditor(row)} aria-label={`Modifier l'adresse : ${row.label}`}>
                Modifier
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="min-w-0 space-y-6">
      <AdminHeading title="Routage des messages">
        Chaque objet du formulaire de contact et chaque formulaire public est transmis à une adresse interne. En attendant la liste
        communiquée par la direction, tout est routé vers contact@generationcontenulocal.cd, sauf « Question technique » (support@) et les
        données personnelles (protection.donnees@).
      </AdminHeading>
      {isLoading ? (
        <Skeleton className="h-64" />
      ) : isError ? (
        <div role="alert" className="space-y-2 rounded-xl border border-danger/40 bg-surface p-4 text-sm">
          <p className="font-medium text-foreground">Impossible de charger la table de routage.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Réessayer
          </Button>
        </div>
      ) : (
        <>
          {section("SUBJECT", "Objets du formulaire de contact")}
          {section("FORM", "Formulaires publics")}
        </>
      )}
      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        locked={busy}
        size="sm"
        title="Modifier l'adresse de routage"
        description={editing ? editing.label : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={busy} className="text-muted-foreground">
              Annuler
            </Button>
            <Button onClick={() => void save()} loading={busy}>
              Enregistrer
            </Button>
          </>
        }
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Label htmlFor="route-email">Adresse interne</Label>
          <Input
            id="route-email"
            type="email"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-invalid={emailMsg ? true : undefined}
            aria-describedby={emailMsg ? "route-email-error" : undefined}
          />
          <FieldError id="route-email-error" message={emailMsg} />
        </form>
      </Modal>
    </div>
  );
}
