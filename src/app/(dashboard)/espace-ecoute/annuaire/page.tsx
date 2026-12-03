"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { ECOUTE_RESOURCE_KIND_LABELS } from "@/lib/ecoute";
import { PROVINCES } from "@/lib/public-forms";
import type { OrientationResource } from "@/components/ecoute/team-types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

const EMPTY = { province: "Kinshasa", city: "", name: "", kind: "HEALTH", phone: "", email: "", address: "" };

/** Annuaire des structures de santé, services d'urgences et services sociaux par province ; traçabilité des orientations. */
export default function EcouteDirectoryPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [province, setProvince] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [addOpen, setAddOpen] = useState(false);
  const query = useQuery({
    queryKey: ["ecoute-directory", province],
    queryFn: async () => (await apiClient.get<OrientationResource[]>(`/ecoute/equipe/annuaire${province ? `?province=${encodeURIComponent(province)}` : ""}`)).data ?? [],
  });
  const save = useMutation({
    mutationFn: (body: Record<string, unknown> & { id?: string }) =>
      body.id ? apiClient.patch(`/ecoute/equipe/annuaire/${body.id}`, { active: body.active }) : apiClient.post("/ecoute/equipe/annuaire", body),
    onSuccess: () => {
      setForm(EMPTY);
      setAddOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["ecoute-directory"] });
    },
    onError: (error) => push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" }),
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-2xl font-bold">Orientation : annuaire par province</h1>
        <Button type="button" onClick={() => setAddOpen(true)}>
          Ajouter une structure
        </Button>
      </div>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Ajouter une structure"
        size="lg"
        locked={save.isPending}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)} disabled={save.isPending}>
              Annuler
            </Button>
            <Button type="submit" form="ecoute-directory-form" loading={save.isPending}>
              Ajouter
            </Button>
          </>
        }
      >
        <form
          id="ecoute-directory-form"
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(form);
          }}
        >
          <div>
            <Label htmlFor="dir-province">Province</Label>
            <Select id="dir-province" value={form.province} onChange={(e) => setForm({ ...form, province: e.target.value })}>
              {PROVINCES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="dir-kind">Type</Label>
            <Select id="dir-kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              {Object.entries(ECOUTE_RESOURCE_KIND_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="dir-name">Nom</Label>
            <Input id="dir-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="dir-city">Ville</Label>
            <Input id="dir-city" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="dir-phone">Téléphone</Label>
            <Input id="dir-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="dir-address">Adresse</Label>
            <Input id="dir-address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
        </form>
      </Modal>
      <div className="max-w-xs">
        <Label htmlFor="dir-filter">Filtrer par province</Label>
        <Select id="dir-filter" value={province} onChange={(e) => setProvince(e.target.value)}>
          <option value="">Toutes</option>
          {PROVINCES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </Select>
      </div>
      {query.isError && !query.data ? (
        <LoadError error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <Spinner />
      ) : (
        <Card>
          <CardContent className="divide-y divide-border pt-2 text-sm">
            {query.data.map((x) => (
              <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-medium">
                    {x.name} <Badge tone="muted">{ECOUTE_RESOURCE_KIND_LABELS[x.kind]}</Badge> {!x.active && <Badge tone="warning">Inactive</Badge>}
                  </p>
                  <p className="text-muted-foreground">
                    {x.province}
                    {x.city ? `, ${x.city}` : ""} · {x.phone || "-"} · {x.referralsCount ?? 0} orientation(s)
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => save.mutate({ id: x.id, active: !x.active })}>
                  {x.active ? "Désactiver" : "Réactiver"}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
