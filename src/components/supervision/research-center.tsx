"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { RESEARCH_CENTER_STATUS_LABELS } from "@/lib/status-labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Textarea } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";

/** Centre de recherche tel que le voit l'un de ses membres (GET /centres-recherche/mes-centres). */
export interface ResearchCenter {
  id: string;
  name: string;
  acronym: string | null;
  city: string | null;
  province: string | null;
  contactEmail: string | null;
  description: string | null;
  status: "ACTIVE" | "PENDING";
  verifiedAt: string | null;
  createdAt: string;
  university: { id: string; name: string } | null;
  members: { id: string; userId: string; fullName: string; roleLabel: string; email?: string }[];
}

export function useMyCenters() {
  return useQuery({
    queryKey: ["centres-recherche", "mine"],
    queryFn: async () => (await apiClient.get<ResearchCenter[]>("/centres-recherche/mes-centres")).data ?? [],
  });
}

export function CenterStatusBadge({ status }: { status: string }) {
  const meta = RESEARCH_CENTER_STATUS_LABELS[status] ?? { label: status, tone: "default" as const };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function PendingVerificationNotice() {
  return (
    <p className="rounded-xl bg-warning/10 p-3 text-sm text-foreground" role="status">
      Votre centre attend la vérification de l&apos;administration : il n&apos;apparaît pas encore dans la recherche des
      candidats, mais vous pouvez déjà répondre aux demandes qui vous sont adressées.
    </p>
  );
}

export function CenterProfileEditor({ center }: { center: ResearchCenter }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const verified = center.status === "ACTIVE";
  const [form, setForm] = useState({ name: "", acronym: "", city: "", province: "", contactEmail: "", description: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      name: center.name,
      acronym: center.acronym ?? "",
      city: center.city ?? "",
      province: center.province ?? "",
      contactEmail: center.contactEmail ?? "",
      description: center.description ?? "",
    });
  }, [center]);

  async function save() {
    setSaving(true);
    try {
      await apiClient.patch(`/centres-recherche/${center.id}`, {
        ...(verified ? {} : { name: form.name.trim() }),
        acronym: form.acronym.trim() || null,
        city: form.city.trim() || null,
        province: form.province.trim() || null,
        contactEmail: form.contactEmail.trim() || null,
        description: form.description.trim() || null,
      });
      push({ title: "Profil du centre enregistré", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["centres-recherche", "mine"] });
    } catch (error) {
      push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-testid="center-profile">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="min-w-0 break-words">{center.name}</CardTitle>
          <CenterStatusBadge status={center.status} />
        </div>
        <CardDescription>
          {center.university ? `${center.university.name} · ` : ""}
          Ces informations sont présentées aux candidats qui recherchent un centre d&apos;accueil.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!verified && <PendingVerificationNotice />}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor="center-name">Nom du centre</Label>
            <Input
              id="center-name"
              value={form.name}
              disabled={verified}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
            {verified && <HelpText>Centre vérifié : seul l&apos;administrateur peut modifier son nom.</HelpText>}
          </div>
          <div className="min-w-0">
            <Label htmlFor="center-acronym">Sigle</Label>
            <Input id="center-acronym" value={form.acronym} onChange={(e) => setForm((f) => ({ ...f, acronym: e.target.value }))} />
          </div>
          <div className="min-w-0">
            <Label htmlFor="center-email">E-mail de contact</Label>
            <Input
              id="center-email"
              type="email"
              value={form.contactEmail}
              onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))}
            />
          </div>
          <div className="min-w-0">
            <Label htmlFor="center-city">Ville</Label>
            <Input id="center-city" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
          </div>
          <div className="min-w-0">
            <Label htmlFor="center-province">Province</Label>
            <Input id="center-province" value={form.province} onChange={(e) => setForm((f) => ({ ...f, province: e.target.value }))} />
          </div>
          <div className="min-w-0 sm:col-span-2">
            <Label htmlFor="center-description">Présentation et axes de recherche</Label>
            <Textarea
              id="center-description"
              rows={4}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
        </div>
        <Button onClick={save} loading={saving} disabled={!verified && form.name.trim().length < 2}>
          Enregistrer
        </Button>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Membres habilités à répondre</p>
          <ul className="mt-2 space-y-1 text-sm text-foreground">
            {center.members.map((m) => (
              <li key={m.id} className="break-words">
                {m.fullName} <span className="text-muted-foreground">· {m.roleLabel}</span>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
