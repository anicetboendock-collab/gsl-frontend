"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Paperclip } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { MESSAGE_STATUS_LABELS } from "@/lib/public-forms";
import { AdminHeading, formatDateTime, query, StatusBadge } from "@/components/public-forms/admin-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { FormModal, MotifModal } from "@/components/admin/motif-modal";
import { appendMotifToNotes } from "@/lib/admin-motif";

interface SolicitationReport {
  id: string;
  reference: string;
  fullName: string;
  contact: string;
  anonymous: boolean;
  place: string;
  incidentDate: string;
  description: string;
  impersonator: string;
  hasAttachment: boolean;
  attachmentName: string | null;
  status: string;
  routedTo: string;
  adminNotes: string;
  closedAt: string | null;
  anonymizedAt: string | null;
  createdAt: string;
}

/**
 * Note GCL-SITE-2026-11-TRA : signalements du formulaire public « Signaler une sollicitation suspecte », transmis à la
 * Coordination Générale (permission `contact:manage`). Nom et coordonnées du déclarant : facultatifs, chiffrés en base.
 */
export default function AdminSollicitationsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <ReportsView />
    </Suspense>
  );
}

function ReportsView() {
  const params = useSearchParams();
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "sollicitations", status],
    queryFn: async () => (await apiClient.get<SolicitationReport[]>(`/admin/sollicitations${query({ status })}`)).data ?? [],
  });

  return (
    <div className="min-w-0 space-y-6">
      <AdminHeading title="Sollicitations suspectes">
        Signalements reçus par le formulaire public « Signaler une sollicitation suspecte » (page Transparence et équité) : une
        personne promet une aide du Programme contre de l&apos;argent, ou se présente comme son représentant pour en demander. Les
        données sont anonymisées 2 ans après le dernier échange.
      </AdminHeading>
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
          <div className="min-w-0">
            <Label htmlFor="sig-status">Statut</Label>
            <Select id="sig-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous les statuts</option>
              {Object.entries(MESSAGE_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>
      <div className="space-y-3">
        {isLoading && <Skeleton className="h-24" />}
        {isError && (
          <EmptyState
            title="Chargement impossible"
            description="Les signalements n'ont pas pu être récupérés."
            action={
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Réessayer
              </Button>
            }
          />
        )}
        {!isLoading && !isError && (data ?? []).length === 0 && <EmptyState title="Aucun signalement" description="Aucun signalement ne correspond aux filtres." />}
        {(data ?? []).map((report) => (
          <ReportCard
            key={report.id}
            report={report}
            open={openId === report.id}
            onToggle={() => setOpenId((id) => (id === report.id ? null : report.id))}
          />
        ))}
      </div>
    </div>
  );
}

function ReportCard({ report, open, onToggle }: { report: SolicitationReport; open: boolean; onToggle: () => void }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState(report.adminNotes);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<"notes" | "clore" | null>(null);

  /** Envoie une ou plusieurs modifications dans l'ordre (chacune au format habituel de la route). */
  async function update(bodies: Record<string, unknown> | Record<string, unknown>[], title: string): Promise<boolean> {
    setBusy(true);
    try {
      for (const body of Array.isArray(bodies) ? bodies : [bodies]) {
        await apiClient.patch(`/admin/sollicitations/${report.id}`, body);
      }
      push({ title, variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["admin", "sollicitations"] });
      return true;
    } catch (error) {
      push({ title: "Modification impossible", description: errorMessage(error), variant: "error" });
      return false;
    } finally {
      setBusy(false);
    }
  }
  const locked = Boolean(report.anonymizedAt);

  async function download() {
    try {
      const { blob } = await apiClient.getBlob(`/admin/sollicitations/${report.id}/piece-jointe`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = report.attachmentName ?? "piece-jointe";
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      push({ title: "Téléchargement impossible", description: errorMessage(error), variant: "error" });
    }
  }

  const rows: [string, string][] = [
    ["Déclarant", locked ? "Anonymisé" : report.anonymous ? "Signalement anonyme" : report.fullName || "-"],
    ["Pour le recontacter", locked || report.anonymous ? "-" : report.contact || "-"],
    ["Lieu", report.place || "-"],
    ["Date", report.incidentDate ? new Date(report.incidentDate).toLocaleDateString("fr-FR") : "-"],
    ["Nom ou numéro utilisé", report.impersonator || "-"],
    ["Description", report.description || "-"],
    ["Transmis à", report.routedTo],
  ];

  return (
    <Card data-testid="sollicitation-card">
      <button type="button" onClick={onToggle} aria-expanded={open} className="focus-ring block w-full min-w-0 p-4 text-left">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={report.status} labels={MESSAGE_STATUS_LABELS} />
          <span className="font-mono text-xs text-muted-foreground">{report.reference}</span>
          <span className="text-xs text-muted-foreground">{formatDateTime(report.createdAt)}</span>
          {report.hasAttachment && <Paperclip className="h-4 w-4 text-muted-foreground" aria-label="Pièce jointe" />}
        </div>
        <p className="mt-1 truncate text-sm text-muted-foreground">
          {locked ? "Signalement anonymisé" : `${report.place} · ${report.impersonator}`}
        </p>
      </button>
      {open && (
        <CardContent className="space-y-4 border-t border-border p-4">
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[14rem_minmax(0,1fr)]">
            {rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="min-w-0 whitespace-pre-line break-words text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
          {report.hasAttachment && !locked && (
            <Button variant="outline" size="sm" onClick={download}>
              <Paperclip className="h-4 w-4" aria-hidden /> Pièce jointe : {report.attachmentName}
            </Button>
          )}
          <div>
            <p className="text-sm font-medium text-foreground">Notes internes</p>
            <p className="mt-1 whitespace-pre-line break-words rounded-xl bg-surface-muted/60 p-3 text-sm text-foreground">
              {report.adminNotes || "Aucune note."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={locked || busy} onClick={() => setDialog("notes")}>
              Modifier les notes
            </Button>
            {report.status !== "IN_PROGRESS" && (
              <Button variant="outline" size="sm" disabled={locked || busy} onClick={() => update({ status: "IN_PROGRESS" }, "Signalement en cours")}>
                Marquer en cours
              </Button>
            )}
            {report.status !== "CLOSED" && (
              <Button variant="outline" size="sm" disabled={locked || busy} onClick={() => setDialog("clore")}>
                Clore
              </Button>
            )}
          </div>
        </CardContent>
      )}
      <FormModal
        open={dialog === "notes"}
        onClose={() => setDialog(null)}
        title="Notes internes"
        description={`Signalement ${report.reference}`}
        submitLabel="Enregistrer les notes"
        canSubmit={notes !== report.adminNotes}
        onSubmit={async () => {
          if (await update({ adminNotes: notes }, "Notes enregistrées")) setDialog(null);
        }}
      >
        <Label htmlFor={`notes-${report.id}`}>Notes internes</Label>
        <Textarea id={`notes-${report.id}`} maxLength={5000} rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </FormModal>
      <MotifModal
        open={dialog === "clore"}
        onClose={() => setDialog(null)}
        title="Clore le signalement"
        description={`Signalement ${report.reference}. Indiquez la suite donnée (vérification faite, transmis, sans suite…).`}
        confirmLabel="Clore le signalement"
        onConfirm={async (motif) => {
          const ok = await update(
            [{ adminNotes: appendMotifToNotes(report.adminNotes, "Clôture", motif) }, { status: "CLOSED" }],
            "Signalement clos",
          );
          if (ok) setDialog(null);
        }}
      />
    </Card>
  );
}
