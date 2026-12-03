"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, RotateCcw } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatBytes, formatDate, PROFILE_LABELS, type PieceSubmission } from "@/lib/dashboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/tco/dialog";
import { LoadError } from "@/components/admin-programme/kit";

const FILTERS = [
  { value: "IN_REVIEW", label: "À examiner" },
  { value: "CORRECTION", label: "À corriger" },
  { value: "VALIDATED", label: "Validées" },
] as const;

const TONE = { IN_REVIEW: "primary", CORRECTION: "danger", VALIDATED: "success", REPLACED: "muted" } as const;

/** File d'examen des pieces deposees dans l'espace « Mes documents » des tableaux de bord. */
export default function AdminDocumentsDeposesPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<string>("IN_REVIEW");
  const [search, setSearch] = useState("");
  const [correcting, setCorrecting] = useState<PieceSubmission | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin", "pieces", status, search],
    queryFn: async () => {
      const params = new URLSearchParams({ status });
      if (search.trim()) params.set("search", search.trim());
      return (await apiClient.get<PieceSubmission[]>(`/admin/pieces?${params}`)).data ?? [];
    },
  });

  async function open(s: PieceSubmission) {
    try {
      const res = await apiClient.post<{ url: string }>(`/documents/${s.document.id}/download-link`);
      window.open(res.data!.url, "_blank", "noopener");
    } catch (error) {
      push({ variant: "error", title: "Téléchargement impossible", description: errorMessage(error) });
    }
  }

  async function decide(s: PieceSubmission, decision: "VALIDATE" | "REQUEST_CORRECTION", why = "") {
    setBusy(s.id);
    try {
      await apiClient.post(`/admin/pieces/${s.id}/decision`, { decision, reason: why });
      push({
        variant: "success",
        title: decision === "VALIDATE" ? "Pièce validée" : "Correction demandée",
        description: `${s.userName} est prévenu.`,
      });
      setCorrecting(null);
      setReason("");
      await queryClient.invalidateQueries({ queryKey: ["admin", "pieces"] });
    } catch (error) {
      push({ variant: "error", title: "Action impossible", description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  const rows = query.data ?? [];

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Pièces déposées</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pièces de la rubrique « À déposer » des tableaux de bord : validez-les ou demandez une correction motivée. Le déposant est prévenu.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div role="tablist" aria-label="Statut" className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={status === f.value}
              onClick={() => setStatus(f.value)}
              className={
                status === f.value
                  ? "focus-ring rounded-lg bg-primary-50 px-3 py-2 text-sm font-medium text-primary-700"
                  : "focus-ring rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-surface-muted"
              }
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="min-w-0 sm:ml-auto sm:w-72">
          <Label htmlFor="pieces-search">Déposant</Label>
          <Input id="pieces-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom ou e-mail" />
        </div>
      </div>

      {query.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : query.error ? (
        <LoadError error={query.error} onRetry={() => void query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title="Aucune pièce" description={status === "IN_REVIEW" ? "Aucune pièce n'attend d'examen." : "Aucune pièce dans cette catégorie."} />
      ) : (
        <Card>
          <CardContent className="p-0">
            <table className="table-stack w-full text-sm" data-testid="pieces-queue">
              <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Pièce</th>
                  <th className="px-4 py-3 font-medium">Déposant</th>
                  <th className="px-4 py-3 font-medium">Fichier</th>
                  <th className="px-4 py-3 font-medium">Statut</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} className="border-b border-border last:border-0 align-top">
                    <td data-primary className="px-4 py-3">
                      <p className="font-medium text-foreground [overflow-wrap:anywhere]">{s.pieceLabel}</p>
                      <p className="text-xs text-muted-foreground">
                        {PROFILE_LABELS[s.profile] ?? s.profile} · déposée le {formatDate(s.createdAt)}
                      </p>
                    </td>
                    <td data-label="Déposant" className="px-4 py-3">
                      <p className="text-foreground">{s.userName}</p>
                      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{s.userEmail}</p>
                    </td>
                    <td data-label="Fichier" className="px-4 py-3">
                      <button type="button" onClick={() => open(s)} className="focus-ring inline-flex items-center gap-1.5 rounded text-left text-primary-700 hover:underline">
                        <Download className="h-4 w-4 shrink-0" aria-hidden />
                        <span className="[overflow-wrap:anywhere]">{s.document.originalName}</span>
                      </button>
                      <p className="text-xs text-muted-foreground">{formatBytes(s.document.sizeBytes)}</p>
                    </td>
                    <td data-label="Statut" className="px-4 py-3">
                      <Badge tone={TONE[s.status]}>{s.statusLabel}</Badge>
                      {s.reason && <p className="mt-1 text-xs text-danger">{s.reason}</p>}
                      {s.reviewedByName && <p className="mt-1 text-xs text-muted-foreground">par {s.reviewedByName}</p>}
                    </td>
                    <td data-label="Actions" className="px-4 py-3">
                      {s.status === "IN_REVIEW" ? (
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" onClick={() => decide(s, "VALIDATE")} loading={busy === s.id}>
                            <CheckCircle2 className="h-4 w-4" aria-hidden /> Valider
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setCorrecting(s)}>
                            <RotateCcw className="h-4 w-4" aria-hidden /> Demander une correction
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Modal
        open={correcting !== null}
        onClose={() => setCorrecting(null)}
        title="Demander une correction"
        description={correcting ? `${correcting.pieceLabel} · ${correcting.userName}` : undefined}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (correcting) void decide(correcting, "REQUEST_CORRECTION", reason.trim());
          }}
        >
          <Label htmlFor="piece-reason">Motif (transmis au déposant)</Label>
          <Textarea id="piece-reason" value={reason} onChange={(e) => setReason(e.target.value)} minLength={5} maxLength={2000} required />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCorrecting(null)}>
              Annuler
            </Button>
            <Button type="submit" loading={busy === correcting?.id} disabled={reason.trim().length < 5}>
              Envoyer la demande
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
