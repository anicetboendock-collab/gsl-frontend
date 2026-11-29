"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDateTime } from "@/lib/ecoute";
import { RUP_CATEGORY_LABELS, RUP_MODE_LABELS, RUP_ORIGIN_LABELS, RUP_STATUS_LABELS, type RupDetail, type RupRow } from "@/lib/signalements";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

/**
 * Registre de l'organe compétent (RUP) : chaque organe ne voit que ses signalements ; consultation journalisée
 * (qui, quand), sans contenu. Accusé de réception attendu sous 48 heures.
 */
export function RupRegister({ title, intro }: { title: string; intro: string }) {
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["rup-register", status],
    queryFn: async () => (await apiClient.get<RupRow[]>(`/signalements/registre${status ? `?status=${status}` : ""}`)).data ?? [],
  });
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{intro}</p>
      </header>
      <div className="max-w-xs">
        <Label htmlFor="rup-filter">Statut</Label>
        <Select id="rup-filter" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tous</option>
          {Object.entries(RUP_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      {!query.data ? (
        <Spinner />
      ) : query.data.length === 0 ? (
        <EmptyState title="Aucun signalement" />
      ) : (
        <Card>
          <CardContent className="divide-y divide-border pt-2 text-sm">
            {query.data.map((r) => (
              <button key={r.id} className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left" onClick={() => setSelected(r.id)}>
                <span>
                  <span className="font-medium text-primary">{r.trackingCode}</span> · {RUP_CATEGORY_LABELS[r.category]} · {RUP_MODE_LABELS[r.identityMode]} ·{" "}
                  {RUP_ORIGIN_LABELS[r.origin] ?? r.origin}
                  <span className="block text-xs text-muted-foreground">Reçu le {formatDateTime(r.createdAt)}</span>
                </span>
                <span className="flex gap-2">
                  {r.concernsMinor && <Badge tone="danger">Mineur concerné</Badge>}
                  {r.acknowledgementOverdue && <Badge tone="danger">Accusé de réception en retard (48 h)</Badge>}
                  <Badge tone={r.status === "CLOSED" ? "muted" : "primary"}>{RUP_STATUS_LABELS[r.status]}</Badge>
                </span>
              </button>
            ))}
          </CardContent>
        </Card>
      )}
      {selected && <RupDetailCard id={selected} />}
    </div>
  );
}

function RupDetailCard({ id }: { id: string }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const key = ["rup-detail", id];
  const query = useQuery({ queryKey: key, queryFn: async () => (await apiClient.get<RupDetail>(`/signalements/registre/${id}`)).data });
  const [form, setForm] = useState({ status: "", response: "", note: "" });
  const save = useMutation({
    mutationFn: async () =>
      (await apiClient.post<RupDetail>(`/signalements/registre/${id}/traiter`, { ...form, status: form.status || undefined })).data,
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      setForm({ status: "", response: "", note: "" });
      void queryClient.invalidateQueries({ queryKey: ["rup-register"] });
    },
    onError: (error) => push({ title: "Traitement impossible", description: errorMessage(error), variant: "error" }),
  });
  if (!query.data) return <Spinner />;
  const r = query.data;
  const who = r.reporter.fullName ? `${r.reporter.fullName} (${r.reporter.email})` : r.reporter.pseudonym ? `Pseudonyme : ${r.reporter.pseudonym}` : "Anonyme";
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {r.trackingCode} · {RUP_CATEGORY_LABELS[r.category]}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>
          <strong>Auteur :</strong> {who}
          {r.contact ? ` · contact : ${r.contact}` : ""}
        </p>
        <p className="whitespace-pre-line rounded-lg bg-surface-muted p-3">{r.description}</p>
        <p className="text-muted-foreground">
          Accusé de réception attendu avant le {formatDateTime(r.acknowledgeDueAt)}
          {r.acknowledgedAt ? ` · envoyé le ${formatDateTime(r.acknowledgedAt)}` : ""}
        </p>
        {r.response && <p>Réponse à l&apos;auteur : {r.response}</p>}
        {r.notes.map((n) => (
          <p key={n.id} className="text-muted-foreground">
            {formatDateTime(n.createdAt)} · {n.author} : {n.content}
          </p>
        ))}
        {r.status !== "CLOSED" && (
          <div className="grid gap-3">
            <Select aria-label="Nouveau statut" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="">Statut inchangé</option>
              <option value="ACKNOWLEDGED">Accusé de réception envoyé</option>
              <option value="IN_PROGRESS">En traitement</option>
              <option value="CLOSED">Clos (réponse motivée)</option>
            </Select>
            <Textarea aria-label="Réponse à l'auteur" placeholder="Réponse à l'auteur (visible avec son code de suivi)" rows={2} value={form.response} onChange={(e) => setForm({ ...form, response: e.target.value })} />
            <Textarea aria-label="Note interne" placeholder="Note interne (chiffrée)" rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            <div>
              <Button loading={save.isPending} onClick={() => save.mutate()}>
                Enregistrer
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
