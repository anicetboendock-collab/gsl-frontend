"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  formatDate,
  formatDateTime,
  HOLDER_TYPE_LABELS,
  SECTOR_LABELS,
  TECHNOLOGY_STATUS_LABELS,
  type AdminTechnologyItem,
  type NdaVersion,
} from "@/lib/technologies";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { PageHeading, TechnologyStatusBadge } from "@/components/technologies/shared";

/** File des fiches technologie soumises par les detenteurs (Guichet international). */
export function AdminTechnologyList() {
  const [status, setStatus] = useState("");
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "technologies", status],
    queryFn: async () => (await apiClient.get<AdminTechnologyItem[]>(`/admin/technologies${status ? `?status=${status}` : ""}`)).data ?? [],
  });

  return (
    <div className="min-w-0 space-y-6">
      <PageHeading
        title="Technologies · Guichet international"
        description="Fiches « Détenteur de technologie » soumises : examen, rapprochement avec les verrous publiés, rapport d'appariement."
        aside={
          <div className="min-w-0 sm:w-60">
            <Label htmlFor="technology-status">Statut</Label>
            <Select id="technology-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Toutes (hors brouillons)</option>
              {Object.entries(TECHNOLOGY_STATUS_LABELS).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </Select>
          </div>
        }
      />
      {/* Guichet Co-Research & Tech Transfer : binomes constitues a partir des technologies appariees. */}
      <p className="text-sm">
        <Link href="/admin/technologies/binomes" className="focus-ring rounded font-medium text-primary hover:underline">
          Binômes Co-Research (détenteur + jeune chercheur congolais)
        </Link>
      </p>
      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : (data ?? []).length === 0 ? (
        <EmptyState title="Aucune fiche" description="Aucune fiche technologie ne correspond à ce filtre." />
      ) : (
        <Card>
          <div className="overflow-x-auto max-sm:px-4">
            <table className="table-stack w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Référence</th>
                  <th className="px-5 py-3 font-medium">Technologie</th>
                  <th className="px-5 py-3 font-medium">Détenteur</th>
                  <th className="px-5 py-3 font-medium">Soumise le</th>
                  <th className="px-5 py-3 font-medium">Verrous</th>
                  <th className="px-5 py-3 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(data ?? []).map((tech) => {
                  const href = `/admin/technologies/${tech.id}`;
                  return (
                    <tr key={tech.id} className="transition-colors hover:bg-surface-muted/60">
                      <td data-label="Référence" className="px-5 py-4 font-mono text-xs">
                        <Link href={href} className="focus-ring rounded">
                          {tech.reference ?? "-"}
                        </Link>
                      </td>
                      <td data-primary className="px-5 py-4">
                        <Link href={href} className="focus-ring block rounded">
                          <span className="font-medium text-foreground">{tech.title}</span>
                          <span className="block text-xs text-muted-foreground">{tech.sectors.map((s) => SECTOR_LABELS[s] ?? s).join(" · ")}</span>
                        </Link>
                      </td>
                      <td data-label="Détenteur" className="px-5 py-4">
                        <span className="text-foreground">{tech.holder.organization ?? tech.holder.fullName}</span>
                        <span className="block text-xs text-muted-foreground">
                          {[tech.holder.holderType ? HOLDER_TYPE_LABELS[tech.holder.holderType] : null, tech.holder.country].filter(Boolean).join(" · ")}
                        </span>
                      </td>
                      <td data-label="Soumise le" className="px-5 py-4 text-muted-foreground">
                        {formatDate(tech.submittedAt) ?? "-"}
                      </td>
                      <td data-label="Verrous" className="px-5 py-4">
                        {tech.matchesCount}
                        {tech.matchPublishedAt ? " (rapport publié)" : ""}
                      </td>
                      <td data-label="Statut" className="px-5 py-4">
                        <TechnologyStatusBadge status={tech.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

/** Versions de l'accord de confidentialite : consultation et publication d'une nouvelle version. */
export function AdminNdaVersions() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "accords-confidentialite"],
    queryFn: async () => (await apiClient.get<(NdaVersion & { acceptancesCount: number })[]>("/admin/accords-confidentialite")).data ?? [],
  });
  const current = (data ?? []).find((v) => v.isCurrent);
  const [draft, setDraft] = useState<{ title: string; body: string; note: string } | null>(null);
  const [publishing, setPublishing] = useState(false);

  const form = draft ?? { title: current?.title ?? "", body: current?.body ?? "", note: "" };

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    if (!window.confirm("Publier cette nouvelle version ? Chaque détenteur devra la signer avant tout nouveau dépôt.")) return;
    setPublishing(true);
    try {
      await apiClient.post("/admin/accords-confidentialite", form);
      push({ title: "Nouvelle version publiée", variant: "success" });
      setDraft(null);
      void queryClient.invalidateQueries({ queryKey: ["admin", "accords-confidentialite"] });
    } catch (error) {
      push({ title: "Publication impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="mx-auto min-w-0 max-w-4xl space-y-6">
      <PageHeading
        title="Accord de confidentialité"
        description="Signé par chaque détenteur de technologie avant tout échange détaillé. Une version publiée n'est jamais modifiée : changer le texte publie une nouvelle version."
      />
      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Versions</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-border">
                {(data ?? []).map((v) => (
                  <li key={v.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="break-words font-medium text-foreground">
                        Version {v.version} : {v.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Publiée le {formatDateTime(v.createdAt)} · {v.acceptancesCount} signature{v.acceptancesCount > 1 ? "s" : ""}
                        {v.note ? ` · ${v.note}` : ""}
                      </p>
                    </div>
                    {v.isCurrent && <Badge tone="success">En vigueur</Badge>}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Publier une nouvelle version</CardTitle>
              <CardDescription>Le texte ci-dessous reprend la version en vigueur ; modifiez-le puis publiez.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={publish} className="space-y-5" noValidate>
                <div>
                  <Label htmlFor="nda-title">Titre</Label>
                  <Input id="nda-title" value={form.title} onChange={(e) => setDraft({ ...form, title: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="nda-body">Texte de l&apos;accord</Label>
                  <Textarea id="nda-body" rows={18} value={form.body} onChange={(e) => setDraft({ ...form, body: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="nda-note">Note interne (facultative)</Label>
                  <Input id="nda-note" value={form.note} onChange={(e) => setDraft({ ...form, note: e.target.value })} />
                  <HelpText>Par exemple : « Texte validé par la direction le … ».</HelpText>
                </div>
                <Button type="submit" loading={publishing} disabled={draft === null || form.title.trim().length < 5 || form.body.trim().length < 50}>
                  Publier la nouvelle version
                </Button>
              </form>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
