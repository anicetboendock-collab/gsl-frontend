"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { ECOUTE_WORKSHOP_KIND_LABELS, formatDateTime, type EcouteWorkshop } from "@/lib/ecoute";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

const STATUS_LABELS: Record<string, string> = { PLANNED: "Programmé", CANCELLED: "Annulé", DONE: "Tenu" };
const EMPTY = { kind: "WORKSHOP", title: "", description: "", startsAt: "", durationMinutes: 90, location: "", capacity: 15 };

/** Programmation des ateliers et groupes de parole, inscriptions et présences. */
export default function EcouteWorkshopsPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const query = useQuery({ queryKey: ["ecoute-workshops"], queryFn: async () => (await apiClient.get<EcouteWorkshop[]>("/ecoute/equipe/ateliers")).data ?? [] });
  const create = useMutation({
    mutationFn: () => apiClient.post("/ecoute/equipe/ateliers", { ...form, startsAt: new Date(form.startsAt).toISOString() }),
    onSuccess: () => {
      setForm(EMPTY);
      void queryClient.invalidateQueries({ queryKey: ["ecoute-workshops"] });
    },
    onError: (error) => push({ title: "Programmation impossible", description: errorMessage(error), variant: "error" }),
  });
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Ateliers et groupes de parole</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Programmer</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 sm:grid-cols-3"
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
            <div className="sm:col-span-2">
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
            <div className="sm:col-span-3">
              <Label htmlFor="ws-description">Description</Label>
              <Textarea id="ws-description" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" loading={create.isPending}>
                Programmer
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      {!query.data ? (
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
