"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { ECOUTE_WORKSHOP_KIND_LABELS, formatDateTime, type EcouteWorkshop } from "@/lib/ecoute";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

const STATUS_LABELS: Record<string, string> = { PLANNED: "Programmé", CANCELLED: "Annulé", DONE: "Tenu" };
const EMPTY = { kind: "WORKSHOP", title: "", description: "", startsAt: "", durationMinutes: 90, location: "", capacity: 15 };

/** Programmation des ateliers et groupes de parole, inscriptions et présences. */
export default function EcouteWorkshopsPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [createOpen, setCreateOpen] = useState(false);
  const query = useQuery({ queryKey: ["ecoute-workshops"], queryFn: async () => (await apiClient.get<EcouteWorkshop[]>("/ecoute/equipe/ateliers")).data ?? [] });
  const create = useMutation({
    mutationFn: () => apiClient.post("/ecoute/equipe/ateliers", { ...form, startsAt: new Date(form.startsAt).toISOString() }),
    onSuccess: () => {
      setForm(EMPTY);
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["ecoute-workshops"] });
    },
    onError: (error) => push({ title: "Programmation impossible", description: errorMessage(error), variant: "error" }),
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-2xl font-bold">Ateliers et groupes de parole</h1>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          Programmer un atelier
        </Button>
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Programmer un atelier ou groupe de parole"
        size="lg"
        locked={create.isPending}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={create.isPending}>
              Annuler
            </Button>
            <Button type="submit" form="ecoute-workshop-form" loading={create.isPending}>
              Programmer
            </Button>
          </>
        }
      >
        <form
          id="ecoute-workshop-form"
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <div>
            <Label htmlFor="ws-kind">Type</Label>
            <Select id="ws-kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              {Object.entries(ECOUTE_WORKSHOP_KIND_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="ws-title">Titre</Label>
            <Input id="ws-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="ws-start">Date et heure</Label>
            <Input id="ws-start" type="datetime-local" required value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="ws-location">Lieu ou visioconférence</Label>
            <Input id="ws-location" required value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="ws-capacity">Places</Label>
            <Input id="ws-capacity" type="number" min={1} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="ws-description">Description</Label>
            <Textarea id="ws-description" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </form>
      </Modal>
      {query.isError && !query.data ? (
        <LoadError error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <Spinner />
      ) : (
        <Card>
          <CardContent className="divide-y divide-border pt-2 text-sm">
            {query.data.map((w) => (
              <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <Link href={`/espace-ecoute/ateliers/${w.id}`} className="font-medium text-primary hover:underline">
                    {w.title}
                  </Link>{" "}
                  <Badge tone="muted">{ECOUTE_WORKSHOP_KIND_LABELS[w.kind]}</Badge> <Badge>{STATUS_LABELS[w.status]}</Badge>
                  <p className="text-muted-foreground">
                    {formatDateTime(w.startsAt)} · {w.location}
                  </p>
                </div>
                <p>
                  {w.registeredCount ?? 0}/{w.capacity} inscrits · {w.attendedCount ?? 0} présents
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
