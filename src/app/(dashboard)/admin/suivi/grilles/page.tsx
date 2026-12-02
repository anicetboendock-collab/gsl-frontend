"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import type { Criterion, Grid } from "@/lib/followup";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

const slug = (label: string) =>
  label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "critere";

/** Grille d'evaluation des livrables : versions publiees (une seule active) et publication d'une nouvelle version. */
export default function AdminSuiviGridsPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const grids = useQuery({
    queryKey: ["admin", "suivis", "grilles"],
    queryFn: async () => (await apiClient.get<Grid[]>("/admin/suivis/grilles")).data ?? [],
  });
  const active = grids.data?.find((g) => g.isActive);
  const [draft, setDraft] = useState<Criterion[] | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    setDraft(null);
    setNote("");
  };
  const criteria = draft ?? active?.criteria ?? [];

  async function publish() {
    setBusy(true);
    try {
      await apiClient.post("/admin/suivis/grilles", {
        criteria: criteria.map((c) => ({ ...c, code: c.code || slug(c.label) })),
        note: note.trim(),
      });
      push({ variant: "success", title: "Nouvelle version publiée", description: "Elle s'applique aux dossiers ouverts à partir de maintenant." });
      close();
      await queryClient.invalidateQueries({ queryKey: ["admin", "suivis", "grilles"] });
    } catch (error) {
      push({ variant: "error", title: "Publication impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  const edit = (index: number, patch: Partial<Criterion>) => setDraft(criteria.map((c, i) => (i === index ? { ...c, ...patch } : c)));

  return (
    <div className="min-w-0 space-y-6">
      <Link href="/admin/suivi" className="focus-ring inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Suivi des boursiers
      </Link>
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Grille d&apos;évaluation des livrables</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          L&apos;encadreur, le tuteur industriel et le laboratoire notent chaque livrable avec cette grille. Chaque dossier garde la version en vigueur à son
          ouverture. Grille par défaut à valider par la direction du Programme.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Nouvelle version</CardTitle>
          <CardDescription>Partez de la version active, modifiez les critères (notés sur 5 ou sur 20), puis publiez.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {grids.isLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : grids.isError ? (
            <div role="alert" className="space-y-2 text-sm">
              <p className="font-medium text-foreground">Impossible de charger les grilles.</p>
              <Button variant="outline" size="sm" onClick={() => void grids.refetch()}>
                Réessayer
              </Button>
            </div>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {active ? `Version active : ${active.version}, ${active.criteria.length} critère(s).` : "Aucune version active pour l'instant."}
              </p>
              <Button type="button" onClick={() => setOpen(true)} data-testid="grid-open">
                <Pencil className="h-4 w-4" aria-hidden /> Créer une nouvelle version
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      <Modal
        open={open}
        onClose={close}
        locked={busy}
        size="lg"
        title="Nouvelle version de la grille"
        description="Chaque dossier garde la version en vigueur à son ouverture."
        footer={
          <>
            <Button type="button" variant="ghost" onClick={close} disabled={busy} className="text-muted-foreground">
              Annuler
            </Button>
            <Button onClick={() => void publish()} loading={busy} disabled={draft === null || criteria.some((c) => !c.label.trim())}>
              Publier la nouvelle version
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {grids.isLoading ? (
    <Skeleton className="h-32 w-full" />
  ) : (
    <ul className="space-y-2">
      {criteria.map((c, index) => (
        <li key={index} className="grid gap-2 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
          <div className="min-w-0">
            <Label htmlFor={`criterion-${index}`}>Critère {index + 1}</Label>
            <Input
              id={`criterion-${index}`}
              value={c.label}
              onChange={(e) => edit(index, { label: e.target.value, code: c.code && draft === null ? c.code : slug(e.target.value) })}
              maxLength={120}
            />
          </div>
          <div>
            <Label htmlFor={`criterion-max-${index}`}>Notation</Label>
            <Select id={`criterion-max-${index}`} value={c.max} onChange={(e) => edit(index, { max: Number(e.target.value) })}>
              <option value={5}>sur 5</option>
              <option value={20}>sur 20</option>
            </Select>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Retirer le critère ${index + 1}`}
            onClick={() => setDraft(criteria.filter((_, i) => i !== index))}
            disabled={criteria.length <= 1}
          >
            <Trash2 className="h-4 w-4" aria-hidden />
          </Button>
        </li>
      ))}
    </ul>
  )}
  <Button type="button" variant="outline" size="sm" onClick={() => setDraft([...criteria, { code: "", label: "", max: 5 }])} disabled={criteria.length >= 12}>
    <Plus className="h-4 w-4" aria-hidden /> Ajouter un critère
  </Button>
  <div>
    <Label htmlFor="grid-note">Note de version (facultatif)</Label>
    <Input id="grid-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
    <HelpText>Ex. « Grille validée par le comité de direction du 12 novembre ».</HelpText>
  </div>
        </div>
      </Modal>

      <Card>
        <CardHeader>
          <CardTitle>Versions publiées</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-border" data-testid="grid-versions">
            {(grids.data ?? []).map((g) => (
              <li key={g.id} className="py-3">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                  Version {g.version} {g.isActive && <Badge tone="success">Active</Badge>}
                  <span className="text-xs font-normal text-muted-foreground">
                    {formatDate(g.createdAt)}
                    {g.note ? ` · ${g.note}` : ""}
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{g.criteria.map((c) => `${c.label} (/${c.max})`).join(" · ")}</p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
