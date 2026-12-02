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
import { ndaTextSchema } from "@/lib/nda-forms";
import { QueryState } from "@/components/admin-programme/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";
import { PageHeading, TechnologyStatusBadge } from "@/components/technologies/shared";

/** File des fiches technologie soumises par les detenteurs (Guichet international). */
export function AdminTechnologyList() {
  const [status, setStatus] = useState("");
  const { data, isLoading, error, refetch } = useQuery({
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
      <QueryState
        isLoading={isLoading}
        error={data ? null : error}
        onRetry={() => void refetch()}
        isEmpty={!data?.length}
        emptyTitle="Aucune fiche"
        emptyDescription="Aucune fiche technologie ne correspond à ce filtre."
      >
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
      </QueryState>
    </div>
  );
}

/** Versions de l'accord de confidentialite : consultation et publication d'une nouvelle version. */
export function AdminNdaVersions() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "accords-confidentialite"],
    queryFn: async () => (await apiClient.get<(NdaVersion & { acceptancesCount: number })[]>("/admin/accords-confidentialite")).data ?? [],
  });
  const current = (data ?? []).find((v) => v.isCurrent);
  const [draft, setDraft] = useState<{ title: string; body: string; note: string } | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; body?: string; unchanged?: string }>({});

  const form = draft ?? { title: current?.title ?? "", body: current?.body ?? "", note: "" };

  function edit(patch: Partial<typeof form>) {
    setDraft({ ...form, ...patch });
    setErrors({});
  }

  function validateText(): boolean {
    const result = ndaTextSchema.safeParse(form);
    if (result.success) {
      setErrors({});
      return true;
    }
    const fields = result.error.flatten().fieldErrors;
    setErrors({ title: fields.title?.[0], body: fields.body?.[0] });
    return false;
  }

  function validateChanged(): boolean {
    if (draft !== null) return true;
    setErrors({ unchanged: "Aucune modification : changez le titre, le texte ou la note avant de publier." });
    return false;
  }

  async function publish() {
    setPublishing(true);
    try {
      await apiClient.post("/admin/accords-confidentialite", form);
      push({ title: "Nouvelle version publiée", variant: "success" });
      setDraft(null);
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["admin", "accords-confidentialite"] });
    } catch (e) {
      push({ title: "Publication impossible", description: errorMessage(e), variant: "error" });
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
      <QueryState isLoading={isLoading} error={data ? null : error} onRetry={() => void refetch()} isEmpty={false} emptyTitle="Aucune version">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Versions</CardTitle>
            </CardHeader>
            <CardContent>
              {(data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Aucune version publiée.</p>}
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
              <CardTitle className="text-base">Nouvelle version</CardTitle>
              <CardDescription>Le texte proposé reprend la version en vigueur ; modifiez-le puis publiez.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                type="button"
                onClick={() => {
                  setErrors({});
                  setOpen(true);
                }}
              >
                Rédiger une nouvelle version
              </Button>
            </CardContent>
          </Card>
        </div>
      </QueryState>

      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title="Publier une nouvelle version"
        description="Chaque détenteur devra signer la nouvelle version avant tout nouveau dépôt."
        submitLabel="Publier la nouvelle version"
        submitting={publishing}
        onSubmit={publish}
        steps={[
          {
            id: "texte",
            label: "Texte de l'accord",
            validate: validateText,
            content: (
              <div className="space-y-5">
                <div>
                  <Label htmlFor="nda-title">Titre</Label>
                  <Input id="nda-title" value={form.title} aria-invalid={errors.title ? true : undefined} onChange={(e) => edit({ title: e.target.value })} />
                  <FieldError message={errors.title} />
                </div>
                <div>
                  <Label htmlFor="nda-body">Texte de l&apos;accord</Label>
                  <Textarea id="nda-body" rows={14} value={form.body} aria-invalid={errors.body ? true : undefined} onChange={(e) => edit({ body: e.target.value })} />
                  <FieldError message={errors.body} />
                </div>
              </div>
            ),
          },
          {
            id: "publication",
            label: "Note et publication",
            validate: validateChanged,
            content: (
              <div className="space-y-5">
                <div>
                  <Label htmlFor="nda-note">Note interne (facultative)</Label>
                  <Input id="nda-note" value={form.note} onChange={(e) => edit({ note: e.target.value })} />
                  <HelpText>Par exemple : « Texte validé par la direction le … ».</HelpText>
                </div>
                <p className="rounded-lg bg-warning/10 p-3 text-sm text-foreground" role="note">
                  Publication définitive : « {form.title} » ne pourra plus être modifiée, et chaque détenteur devra la signer avant tout nouveau
                  dépôt.
                </p>
                <FieldError message={errors.unchanged} />
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
