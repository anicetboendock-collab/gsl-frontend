"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Search } from "lucide-react";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { FieldError, Input, Label } from "@/components/ui/form-fields";
import { GRIEVANCE_CATEGORY_LABELS, formatDate, type GrievanceTracking } from "@/lib/arbitrage";

type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

/** Statut public du dossier (note GCL-SITE-2026-11-BAR, section 4). */
const PUBLIC_STATUS: Record<string, { label: string; tone: Tone }> = {
  RECEIVED: { label: "Réception", tone: "warning" },
  ACKNOWLEDGED: { label: "Transmission", tone: "primary" },
  IN_PROGRESS: { label: "Transmission", tone: "primary" },
  RESOLVED: { label: "Clôture", tone: "success" },
  REJECTED: { label: "Clôture", tone: "muted" },
};

/** Les quatre étapes de la section 4 : réception, transmission, réponse de l'entreprise, clôture. */
function steps(r: GrievanceTracking) {
  const transmitted = r.status !== "RECEIVED";
  return [
    { label: "Réception", done: true, date: r.createdAt },
    { label: "Transmission", done: transmitted, date: transmitted ? r.acknowledgedAt : null },
    { label: "Réponse de l'entreprise", done: Boolean(r.response), date: null },
    { label: "Clôture", done: Boolean(r.closedAt), date: r.closedAt },
  ];
}

export function GrievanceTracker({ initialCode }: { initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const [result, setResult] = useState<GrievanceTracking | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // Sans code dans l'adresse, la saisie s'ouvre d'emblée en modale ; on peut la rouvrir pour un autre code.
  const [open, setOpen] = useState(!initialCode);

  async function lookup(value: string) {
    const trimmed = value.trim().toUpperCase();
    if (!trimmed) {
      setError("Saisissez votre code de suivi.");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const res = await apiClient.get<GrievanceTracking>(`/doleances/suivi/${encodeURIComponent(trimmed)}`);
      setResult(res.data ?? null);
      setOpen(false);
    } catch (err) {
      setResult(null);
      setError(err instanceof ApiClientError && err.status === 404 ? "Aucun dossier ne correspond à ce code." : "Recherche impossible, réessayez.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (initialCode) void lookup(initialCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const st = result ? PUBLIC_STATUS[result.status] : undefined;

  return (
    <div className="space-y-6">
      <Button type="button" onClick={() => setOpen(true)} data-testid="suivi-open">
        <Search className="h-4 w-4" /> {result ? "Suivre un autre dossier" : "Saisir mon code de suivi"}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        locked={busy}
        size="sm"
        title="Suivre mon dossier"
        description="Saisissez le code de suivi reçu lors du dépôt."
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy} className="text-muted-foreground">
              Annuler
            </Button>
            <Button type="submit" form="suivi-form" loading={busy}>
              <Search className="h-4 w-4" /> Rechercher
            </Button>
          </>
        }
      >
        <form
          id="suivi-form"
          onSubmit={(e) => {
            e.preventDefault();
            void lookup(code);
          }}
        >
          <Label htmlFor="tracking">Code de suivi</Label>
          <Input id="tracking" className="font-mono uppercase" value={code} onChange={(e) => setCode(e.target.value)} />
          <FieldError message={error} />
        </form>
      </Modal>
      {!open && <FieldError message={error} />}
      {result && (
        <Card>
          <CardContent className="space-y-4 p-6 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <code className="font-mono text-lg font-bold text-primary">{result.trackingCode}</code>
              {st && <Badge tone={st.tone}>{st.label}</Badge>}
            </div>
            <ol className="grid gap-3 sm:grid-cols-4" aria-label="Étapes du dossier" data-testid="suivi-etapes">
              {steps(result).map((step) => (
                <li
                  key={step.label}
                  data-done={step.done || undefined}
                  className="flex items-start gap-2 rounded-xl border border-border p-3 data-[done]:border-primary/40 data-[done]:bg-primary/[0.04]"
                >
                  {step.done ? (
                    <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  ) : (
                    <Circle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                  <span>
                    <span className="block font-medium text-foreground">{step.label}</span>
                    <span className="sr-only">{step.done ? " : étape franchie" : " : à venir"}</span>
                    {step.date && <span className="block text-xs text-muted-foreground">{formatDate(step.date, true)}</span>}
                  </span>
                </li>
              ))}
            </ol>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Entreprise ou site concerné</dt>
                <dd className="text-foreground">{result.entityName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Catégorie</dt>
                <dd className="text-foreground">{GRIEVANCE_CATEGORY_LABELS[result.category] ?? result.category}</dd>
              </div>
            </dl>
            {result.response && (
              <div className="rounded-xl border border-border bg-surface-muted/50 p-4">
                <p className="text-xs text-muted-foreground">Réponse de l&apos;entreprise</p>
                <p className="mt-1 whitespace-pre-line text-foreground">{result.response}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
