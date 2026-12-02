"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { FORM_KIND_LABELS, MESSAGE_STATUS_LABELS, PAYLOAD_LABELS } from "@/lib/public-forms";
import { AdminHeading, CsvButton, formatDateTime, query, StatusBadge } from "@/components/public-forms/admin-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { FormModal, MotifModal } from "@/components/admin/motif-modal";
import { appendMotifToNotes } from "@/lib/admin-motif";

interface FormSubmission {
  id: string;
  reference: string;
  kind: string;
  fullName: string;
  email: string;
  payload: Record<string, string | number>;
  status: string;
  routedTo: string;
  adminNotes: string;
  documentSentAt: string | null;
  anonymizedAt: string | null;
  createdAt: string;
}

const KIND_SLUGS: Record<string, string> = {
  PACK_MATURITE: "pack-maturite",
  DEMANDE_PRESENTATION: "demande-presentation",
  DIAGNOSTIC: "diagnostic",
  RENDEZ_VOUS_INVESTISSEUR: "rendez-vous-investisseur",
  PRESENTATION_PROGRAMME: "presentation-programme",
  CAMPUS_TOUR: "campus-tour",
  AMBASSADEUR: "ambassadeur",
  NMVF: "nmvf",
  PARTENARIAT: "partenariat",
  CFD_INVESTISSEUR: "cash-flow-direct-investisseurs",
};

export default function AdminFormulairesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <SubmissionsView />
    </Suspense>
  );
}

function SubmissionsView() {
  const params = useSearchParams();
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useState<string | null>(params.get("id"));

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "formulaires", kind, status],
    queryFn: async () => (await apiClient.get<FormSubmission[]>(`/admin/formulaires${query({ kind, status })}`)).data ?? [],
  });

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <AdminHeading title="Formulaires publics">
          Demandes reçues par les formulaires du site (Pack Maturité 2027, diagnostic, investisseurs, investisseurs Cash-Flow Direct, Campus Tour,
          ambassadeurs, NMVF, partenariats). Les données sont anonymisées 2 ans après le dernier échange.
        </AdminHeading>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/formulaires/pack-maturite"
            className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-muted"
          >
            <FileUp className="h-4 w-4" aria-hidden /> Pack Maturité 2027
          </Link>
          <CsvButton
            path={`/admin/formulaires/export${query({ kind, status })}`}
            filename={`formulaires-${kind ? KIND_SLUGS[kind] : "tous"}.csv`}
          />
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
          <div className="min-w-0">
            <Label htmlFor="forms-kind">Formulaire</Label>
            <Select id="forms-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">Tous les formulaires</option>
              {Object.entries(FORM_KIND_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="forms-status">Statut</Label>
            <Select id="forms-status" value={status} onChange={(e) => setStatus(e.target.value)}>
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
            description="Les demandes n'ont pas pu être récupérées."
            action={
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Réessayer
              </Button>
            }
          />
        )}
        {!isLoading && !isError && (data ?? []).length === 0 && (
          <EmptyState title="Aucune demande" description="Aucune demande ne correspond aux filtres." />
        )}
        {(data ?? []).map((submission) => (
          <SubmissionCard
            key={submission.id}
            submission={submission}
            open={openId === submission.id}
            onToggle={() => setOpenId((id) => (id === submission.id ? null : submission.id))}
          />
        ))}
      </div>
    </div>
  );
}

function SubmissionCard({ submission, open, onToggle }: { submission: FormSubmission; open: boolean; onToggle: () => void }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState(submission.adminNotes);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<"notes" | "clore" | null>(null);

  /** Envoie une ou plusieurs modifications dans l'ordre (chacune au format habituel de la route). */
  async function update(bodies: Record<string, unknown> | Record<string, unknown>[], title: string): Promise<boolean> {
    setBusy(true);
    try {
      for (const body of Array.isArray(bodies) ? bodies : [bodies]) {
        await apiClient.patch(`/admin/formulaires/${submission.id}`, body);
      }
      push({ title, variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["admin", "formulaires"] });
      return true;
    } catch (error) {
      push({ title: "Modification impossible", description: errorMessage(error), variant: "error" });
      return false;
    } finally {
      setBusy(false);
    }
  }
  const locked = Boolean(submission.anonymizedAt);

  return (
    <Card>
      <button type="button" onClick={onToggle} aria-expanded={open} className="focus-ring block w-full min-w-0 p-4 text-left">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={submission.status} labels={MESSAGE_STATUS_LABELS} />
          <span className="text-sm font-medium text-foreground">{FORM_KIND_LABELS[submission.kind] ?? submission.kind}</span>
          <span className="font-mono text-xs text-muted-foreground">{submission.reference}</span>
          <span className="text-xs text-muted-foreground">{formatDateTime(submission.createdAt)}</span>
        </div>
        <p className="mt-1 truncate text-sm text-muted-foreground">
          {locked ? "Demande anonymisée" : `${submission.fullName} · ${submission.email}`}
        </p>
      </button>
      {open && (
        <CardContent className="space-y-4 border-t border-border p-4">
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[14rem_minmax(0,1fr)]">
            {Object.entries(submission.payload).map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="text-muted-foreground">{PAYLOAD_LABELS[key] ?? key}</dt>
                <dd className="min-w-0 whitespace-pre-line break-words text-foreground">{String(value) || "-"}</dd>
              </div>
            ))}
            {submission.kind === "PACK_MATURITE" && (
              <div className="contents">
                <dt className="text-muted-foreground">Envoi du PDF</dt>
                <dd>{submission.documentSentAt ? formatDateTime(submission.documentSentAt) : "En attente de publication"}</dd>
              </div>
            )}
          </dl>
          <div>
            <p className="text-sm font-medium text-foreground">Notes internes</p>
            <p className="mt-1 whitespace-pre-line break-words rounded-xl bg-surface-muted/60 p-3 text-sm text-foreground">
              {submission.adminNotes || "Aucune note."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={locked || busy} onClick={() => setDialog("notes")}>
              Modifier les notes
            </Button>
            {submission.status !== "IN_PROGRESS" && (
              <Button
                variant="outline"
                size="sm"
                disabled={locked || busy}
                onClick={() => update({ status: "IN_PROGRESS" }, "Demande en cours")}
              >
                Marquer en cours
              </Button>
            )}
            {submission.status !== "CLOSED" && (
              <Button size="sm" disabled={locked || busy} onClick={() => setDialog("clore")}>
                Clore
              </Button>
            )}
            {submission.email && !locked && (
              <a
                href={`mailto:${submission.email}?subject=${encodeURIComponent(`Votre demande ${submission.reference}`)}`}
                className="inline-flex h-8 items-center px-2 text-sm font-medium text-primary hover:underline"
              >
                Répondre par courriel
              </a>
            )}
          </div>
        </CardContent>
      )}
      <FormModal
        open={dialog === "notes"}
        onClose={() => setDialog(null)}
        title="Notes internes"
        description={`Demande ${submission.reference}`}
        submitLabel="Enregistrer les notes"
        canSubmit={notes !== submission.adminNotes}
        onSubmit={async () => {
          if (await update({ adminNotes: notes }, "Notes enregistrées")) setDialog(null);
        }}
      >
        <Label htmlFor={`notes-${submission.id}`}>Notes internes</Label>
        <Textarea id={`notes-${submission.id}`} maxLength={5000} rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </FormModal>
      <MotifModal
        open={dialog === "clore"}
        onClose={() => setDialog(null)}
        title="Clore la demande"
        description={`Demande ${submission.reference}. Indiquez la suite donnée avant de la clore.`}
        confirmLabel="Clore la demande"
        onConfirm={async (motif) => {
          const ok = await update(
            [{ adminNotes: appendMotifToNotes(submission.adminNotes, "Clôture", motif) }, { status: "CLOSED" }],
            "Demande close",
          );
          if (ok) setDialog(null);
        }}
      />
    </Card>
  );
}
