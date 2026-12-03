"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Lock, Pencil, Save } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FieldError, HelpText, Input, Label, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { errorMessage, useGrid } from "@/components/arbitrage/queries";
import { formatDate, formatScore, toNumber, type Criterion, type GridCode } from "@/lib/arbitrage";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

type Editable = Pick<Criterion, "label" | "scale" | "maxPoints" | "proof" | "controlBody" | "isLock">;
const FIELDS: (keyof Editable)[] = ["label", "scale", "maxPoints", "proof", "controlBody", "isLock"];

export default function AdminGrillePage() {
  const { code } = useParams<{ code: string }>();
  const { data: grid, isLoading, error, refetch } = useGrid(code.toUpperCase() as GridCode);
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState<Record<string, Partial<Editable>>>({});
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const criteria = useMemo(() => grid?.pillars.flatMap((p) => p.criteria) ?? [], [grid]);
  const total = criteria.reduce((sum, c) => sum + (toNumber(edits[c.ref]?.maxPoints ?? c.maxPoints) ?? 0), 0);
  const maxTotal = toNumber(grid?.maxTotal) ?? 0;

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!grid && error && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!grid) return <EmptyState title="Grille introuvable" description={error ? errorMessage(error) : undefined} />;

  function closeEditor() {
    setEditing(false);
    setEdits({});
    setNote("");
    setFormError(undefined);
  }

  function set(ref: string, field: keyof Editable, value: string | boolean) {
    setEdits((prev) => ({ ...prev, [ref]: { ...prev[ref], [field]: value } }));
  }

  function changes() {
    const out: Record<string, Record<string, string | boolean | number>> = {};
    for (const c of criteria) {
      const e = edits[c.ref];
      if (!e) continue;
      for (const f of FIELDS) {
        const v = e[f];
        if (v === undefined) continue;
        const original = c[f];
        const differs = f === "maxPoints" ? toNumber(v as string) !== toNumber(original as string) : v !== original;
        if (differs) (out[c.ref] ??= {})[f] = f === "maxPoints" ? (toNumber(v as string) ?? 0) : v;
      }
    }
    return out;
  }

  async function publish() {
    const diff = changes();
    if (Object.keys(diff).length === 0) return setFormError("Aucune modification.");
    if (Math.abs(total - maxTotal) > 0.001) return setFormError(`Le total doit rester égal à ${formatScore(maxTotal)} (actuel : ${formatScore(total)}).`);
    if (note.trim().length < 10) return setFormError("Motivez la révision (10 caractères au moins).");
    setFormError(undefined);
    setBusy(true);
    try {
      await apiClient.post(`/arbitrage/grilles/${grid!.code}/versions`, { changes: diff, note: note.trim() });
      push({ title: "Nouvelle version publiée", description: "L'ancienne version est retirée mais conservée.", variant: "success" });
      setEdits({});
      setNote("");
      setEditing(false);
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "grilles"] });
    } catch (err) {
      push({ title: "Publication impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/arbitrage/grilles" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
          <ArrowLeft className="h-4 w-4" /> Grilles
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground">
              {grid.code} v{grid.version} · {grid.title}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Total {formatScore(grid.maxTotal)} points · publiée le {formatDate(grid.publishedAt)}
              {Object.keys(grid.pillarMinimums).length > 0 &&
                ` · minimums : ${Object.entries(grid.pillarMinimums).map(([k, v]) => `${k} ≥ ${v}`).join(", ")}`}
            </p>
          </div>
          {!editing && (
            <Button onClick={() => setEditing(true)} data-testid="grid-edit-open">
              <Pencil className="h-4 w-4" /> Préparer une nouvelle version
            </Button>
          )}
        </div>
      </div>

      <Modal
        open={editing}
        onClose={closeEditor}
        locked={busy}
        size="lg"
        title={`Nouvelle version de la grille ${grid.code}`}
        description="Modifiez les critères, gardez le même total, puis motivez la révision."
        footer={
          <>
            <Button variant="ghost" onClick={closeEditor} disabled={busy} className="text-muted-foreground">
              Annuler
            </Button>
            <Button onClick={publish} loading={busy}>
              <Save className="h-4 w-4" /> Publier la version {grid.version + 1}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <span>
              Total : <strong className={Math.abs(total - maxTotal) > 0.001 ? "text-danger" : "text-success"}>{formatScore(total)}</strong> /{" "}
              {formatScore(maxTotal)}
            </span>
            <span className="text-muted-foreground">{Object.keys(changes()).length} critère(s) modifié(s)</span>
          </div>
          {grid.pillars.map((p) => (
            <section key={p.id} aria-label={p.title}>
              <h3 className="mb-2 font-sans text-sm font-semibold text-foreground">
                {p.code} · {p.title}
              </h3>
              <div className="divide-y divide-border">
                {p.criteria.map((c) => {
                  const e = edits[c.ref] ?? {};
                  return (
                <div key={c.id} className="grid gap-3 py-4 first:pt-0 lg:grid-cols-6">
                      <div className="lg:col-span-4">
                        <Label htmlFor={`label-${c.ref}`}>
                          <span className="font-mono text-kicker">{c.ref}</span> : libellé
                        </Label>
                        <Input id={`label-${c.ref}`} value={e.label ?? c.label} onChange={(ev) => set(c.ref, "label", ev.target.value)} />
                      </div>
                      <div>
                        <Label htmlFor={`max-${c.ref}`}>Points max</Label>
                        <Input id={`max-${c.ref}`} type="number" min={0} step="0.5" value={e.maxPoints ?? c.maxPoints} onChange={(ev) => set(c.ref, "maxPoints", ev.target.value)} />
                      </div>
                      <label className="flex items-end gap-2 pb-2 text-sm">
                        <input type="checkbox" checked={e.isLock ?? c.isLock} onChange={(ev) => set(c.ref, "isLock", ev.target.checked)} />
                        Critère verrou
                      </label>
                      <div className="lg:col-span-3">
                        <Label htmlFor={`scale-${c.ref}`}>Barème</Label>
                        <Textarea id={`scale-${c.ref}`} className="min-h-[64px]" value={e.scale ?? c.scale} onChange={(ev) => set(c.ref, "scale", ev.target.value)} />
                      </div>
                      <div className="lg:col-span-2">
                        <Label htmlFor={`proof-${c.ref}`}>Preuve attendue</Label>
                        <Textarea id={`proof-${c.ref}`} className="min-h-[64px]" value={e.proof ?? c.proof} onChange={(ev) => set(c.ref, "proof", ev.target.value)} />
                      </div>
                      <div>
                        <Label htmlFor={`body-${c.ref}`}>Organe de contrôle</Label>
                        <Textarea id={`body-${c.ref}`} className="min-h-[64px]" value={e.controlBody ?? c.controlBody} onChange={(ev) => set(c.ref, "controlBody", ev.target.value)} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          <div>
            <Label htmlFor="grid-note">Note de version (obligatoire, 10 caractères minimum)</Label>
            <Textarea id="grid-note" className="min-h-[64px]" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
            <HelpText>Motif de la révision, tracé dans le journal d&apos;audit.</HelpText>
            <FieldError message={formError} />
          </div>
        </div>
      </Modal>

      {grid.pillars.map((p) => (
        <Card key={p.id}>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>
                {p.code} · {p.title}
              </CardTitle>
              <Badge tone="primary">{formatScore(p.maxPoints)} pts</Badge>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {p.criteria.map((c) => {
              return (
                <div key={c.id} className="grid gap-2 py-4 text-sm first:pt-0 lg:grid-cols-[1fr_120px]">
                  <div>
                    <p className="font-medium text-foreground">
                      <span className="font-mono text-xs text-kicker">{c.ref}</span> {c.label}{" "}
                      {c.isLock && (
                        <Badge tone="danger">
                          <Lock className="h-3 w-3" /> Verrou
                        </Badge>
                      )}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-muted-foreground">{c.scale}</p>
                    {c.proof && <p className="mt-1 text-xs text-muted-foreground">Preuve : {c.proof}</p>}
                    {c.controlBody && <p className="text-xs text-muted-foreground">Contrôle : {c.controlBody}</p>}
                  </div>
                  <p className="font-semibold text-foreground lg:text-right">{formatScore(c.maxPoints)} pts</p>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ))}

      {grid.history && grid.history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Historique des versions</CardTitle>
            <CardDescription>Les versions retirées restent référencées par les décisions qu&apos;elles ont produites.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border text-sm">
              {grid.history.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <strong>v{h.version}</strong> · {h.changeNote || "–"}
                  </span>
                  <span className="flex items-center gap-2">
                    <Badge tone={h.status === "PUBLISHED" ? "success" : "muted"}>{h.status === "PUBLISHED" ? "Publiée" : "Retirée"}</Badge>
                    <span className="text-xs text-muted-foreground">{formatDate(h.publishedAt)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
