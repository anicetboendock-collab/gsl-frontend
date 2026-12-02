"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { REPORT_STATUS_LABELS } from "@/lib/fiches";
import { FormModal } from "@/components/admin/motif-modal";
import { QueryState } from "@/components/admin-programme/kit";
import { AdminHeading, formatDateTime, query, StatusBadge } from "@/components/public-forms/admin-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

/**
 * Signalements de fiches obsolètes ou erronées et questions aux responsables des guichets (analyse du 9 novembre 2026,
 * §7). L'administration voit tout ; un responsable de suivi ne voit que les signalements qui lui sont routés (API).
 */
interface FicheReport {
  id: string;
  reference: string;
  pagePath: string;
  pageKindLabel: string;
  objectRef: string;
  guichetCode: string | null;
  reason: string;
  reasonLabel: string;
  description: string;
  contactName: string;
  contactEmail: string;
  routedToLabel: string;
  routedToName: string | null;
  status: string;
  statusLabel: string;
  adminNotes: string;
  closedAt: string | null;
  createdAt: string;
}

export function FicheReportsAdmin() {
  const [status, setStatus] = useState("");
  const [guichet, setGuichet] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data: reports, isLoading, error, refetch } = useQuery({
    queryKey: ["admin", "fiche-reports", status, guichet, search],
    queryFn: async () =>
      (await apiClient.get<FicheReport[]>(`/admin/fiches/signalements${query({ status, guichet: guichet.trim(), q: search.trim() })}`)).data ?? [],
  });
  const selected = (reports ?? []).find((r) => r.id === selectedId) ?? null;

  return (
    <div className="min-w-0 space-y-6">
      <AdminHeading title="Signalements de fiches">
        Signalements déposés depuis les fiches des guichets, des sujets et des verrous (« Signaler une fiche obsolète ou erronée »),
        et questions adressées aux responsables des guichets. Chacun est routé vers le responsable de suivi du guichet, sinon vers
        l&apos;Incubateur.
      </AdminHeading>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <div className="min-w-0">
            <Label htmlFor="fr-status">Statut</Label>
            <Select id="fr-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous les statuts</option>
              {Object.entries(REPORT_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="fr-guichet">Guichet (code)</Label>
            <Input id="fr-guichet" placeholder="GCL-MVCS" value={guichet} onChange={(e) => setGuichet(e.target.value)} />
          </div>
          <div className="min-w-0">
            <Label htmlFor="fr-search">Recherche</Label>
            <Input id="fr-search" placeholder="Référence, page, texte" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="min-w-0 space-y-3" data-testid="fiche-reports-list">
          <QueryState
            isLoading={isLoading}
            error={reports ? null : error}
            onRetry={() => void refetch()}
            isEmpty={!reports?.length}
            emptyTitle="Aucun signalement"
            emptyDescription="Aucun signalement ne correspond aux filtres."
          >
            {(reports ?? []).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                aria-pressed={selectedId === r.id}
                className="focus-ring block w-full min-w-0 rounded-2xl border border-border bg-surface p-4 text-left hover:bg-surface-muted/60 aria-pressed:border-primary"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={r.status} labels={REPORT_STATUS_LABELS} />
                  <span className="font-mono text-xs text-muted-foreground">{r.reference}</span>
                  <span className="text-xs text-muted-foreground">{formatDateTime(r.createdAt)}</span>
                </div>
                <p className="mt-2 truncate font-medium text-foreground">{r.reasonLabel}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {r.guichetCode ?? "Guichet non déterminé"} · {r.pagePath}
                </p>
              </button>
            ))}
          </QueryState>
        </div>
        <div className="min-w-0">{selected ? <ReportDetail key={selected.id} report={selected} /> : <EmptyState title="Sélectionnez un signalement" />}</div>
      </div>
    </div>
  );
}

function ReportDetail({ report }: { report: FicheReport }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState(report.adminNotes);
  const [editingNotes, setEditingNotes] = useState(false);
  const [busy, setBusy] = useState(false);

  async function update(body: Record<string, unknown>, title: string): Promise<boolean> {
    setBusy(true);
    try {
      await apiClient.patch(`/admin/fiches/signalements/${report.id}`, body);
      push({ title, variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["admin", "fiche-reports"] });
      return true;
    } catch (e) {
      push({ title: "Modification impossible", description: errorMessage(e), variant: "error" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const rows: [string, React.ReactNode][] = [
    ["Page", <Link key="p" href={report.pagePath} className="break-all text-primary hover:underline">{report.pagePath}</Link>],
    ["Type de page", report.pageKindLabel],
    ["Objet", report.objectRef || "-"],
    ["Guichet", report.guichetCode ?? "Non déterminé"],
    ["Destinataire", report.routedToName ? `${report.routedToLabel} (${report.routedToName})` : report.routedToLabel],
    ["Contact", [report.contactName, report.contactEmail].filter(Boolean).join(" · ") || "Anonyme"],
    ["Reçu le", formatDateTime(report.createdAt)],
    ["Clos le", formatDateTime(report.closedAt)],
  ];

  return (
    <Card data-testid="fiche-report-detail">
      <CardContent className="space-y-5 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={report.status} labels={REPORT_STATUS_LABELS} />
          <span className="font-mono text-sm text-muted-foreground">{report.reference}</span>
          <span className="text-sm font-medium">{report.reasonLabel}</span>
        </div>
        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 break-words text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="whitespace-pre-line break-words rounded-xl bg-surface-muted/60 p-3 text-sm text-foreground">{report.description}</p>
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Notes internes</p>
          <p className="whitespace-pre-line break-words text-sm text-muted-foreground">{report.adminNotes || "Aucune note."}</p>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => {
              setNotes(report.adminNotes);
              setEditingNotes(true);
            }}
          >
            Modifier les notes
          </Button>
          <FormModal
            open={editingNotes}
            onClose={() => setEditingNotes(false)}
            title={`Notes internes · ${report.reference}`}
            submitLabel="Enregistrer les notes"
            canSubmit={notes !== report.adminNotes}
            onSubmit={async () => {
              if (await update({ adminNotes: notes }, "Notes enregistrées")) setEditingNotes(false);
            }}
          >
            <Label htmlFor="fr-notes">Notes internes</Label>
            <Textarea id="fr-notes" rows={6} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormModal>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          {Object.entries(REPORT_STATUS_LABELS)
            .filter(([value]) => value !== report.status)
            .map(([value, label]) => (
              <Button key={value} variant="outline" size="sm" disabled={busy} onClick={() => update({ status: value }, "Statut modifié")}>
                {label}
              </Button>
            ))}
        </div>
      </CardContent>
    </Card>
  );
}
