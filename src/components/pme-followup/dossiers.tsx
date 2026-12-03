"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gavel, Send } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import { DOSSIER_STATUS_LABELS, DOSSIER_TONES, type AttestationDossier, type DossierStatus } from "@/lib/pme-followup";
import { useSession } from "@/hooks/use-session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { ClassBadge, FileLink, FilePicker, ModalSection, SubmitRow, useAction } from "@/components/pme-followup/shared";
import { LoadError } from "@/components/admin-programme/kit";

/** Décision de l'Incubateur : réservée à `pme-followup:decide`, jamais à qui a préparé, soumis ou alimenté le dossier. */
function DecisionForm({ dossier, onChanged }: { dossier: AttestationDossier; onChanged: () => void }) {
  const id = useId();
  const [outcome, setOutcome] = useState<"ACCORDEE" | "REFUSEE">("ACCORDEE");
  const [motivation, setMotivation] = useState("");
  const { busy, run } = useAction<AttestationDossier>(() => onChanged());
  return (
    <form
      className="space-y-3 rounded-xl bg-primary-50/40 p-3"
      data-testid={`decision-form-${dossier.id}`}
      onSubmit={async (e) => {
        e.preventDefault();
        await run(
          () => apiClient.post<AttestationDossier>(`/suivi-pme/attestations/${dossier.id}/decision`, { outcome, motivation: motivation.trim() }),
          outcome === "ACCORDEE" ? "Attestation GCL accordée" : "Attestation refusée",
          outcome === "ACCORDEE" ? "L'attestation, valable deux ans, est rangée dans les documents officiels de la MPME." : "La MPME et le responsable du suivi sont prévenus.",
        );
      }}
    >
      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        <Gavel className="h-4 w-4" aria-hidden /> Décision de l&apos;Incubateur
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <Label htmlFor={`${id}-outcome`}>Décision</Label>
          <Select id={`${id}-outcome`} value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
            <option value="ACCORDEE">Accorder l&apos;Attestation GCL</option>
            <option value="REFUSEE">Refuser</option>
          </Select>
        </div>
        <div className="min-w-0">
          <Label htmlFor={`${id}-motivation`}>Motivation</Label>
          <Textarea id={`${id}-motivation`} rows={2} value={motivation} onChange={(e) => setMotivation(e.target.value)} maxLength={5000} required />
        </div>
      </div>
      <SubmitRow busy={busy} disabled={motivation.trim().length < 5}>
        Enregistrer la décision
      </SubmitRow>
    </form>
  );
}

function DossierPieceForm({ dossier, onChanged }: { dossier: AttestationDossier; onChanged: () => void }) {
  const id = useId();
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [key, setKey] = useState(0);
  const { busy, run } = useAction<AttestationDossier>(() => onChanged());
  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await run(() => apiClient.post<AttestationDossier>(`/suivi-pme/attestations/${dossier.id}/pieces`, { documentId, note: note.trim() }), "Pièce versée au dossier");
        if (ok) {
          setDocumentId(null);
          setNote("");
          setKey((k) => k + 1);
        }
      }}
    >
      <FilePicker key={key} label="Pièce du dossier" onUploaded={(value) => setDocumentId(value)} required />
      <div className="min-w-0">
        <Label htmlFor={`${id}-note`}>Note (facultatif)</Label>
        <Input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={3000} />
      </div>
      <Button type="submit" size="sm" loading={busy} disabled={!documentId}>
        Verser
      </Button>
    </form>
  );
}

/** Dossier d'Attestation GCL : pièces, soumission à l'Incubateur, décision. */
export function DossierCard({
  dossier,
  canManage,
  onChanged,
  showPme = false,
}: {
  dossier: AttestationDossier;
  canManage: boolean;
  onChanged: () => void;
  showPme?: boolean;
}) {
  const submit = useAction<AttestationDossier>(() => onChanged());
  return (
    <article className="min-w-0 space-y-3 rounded-xl border border-border p-4" aria-label={`Dossier d'Attestation GCL${dossier.journey ? ` de ${dossier.journey.entityName}` : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {showPme && dossier.journey && (
            <h2 className="text-base font-semibold text-foreground">
              <Link href={`/suivi-pme/pme/${dossier.journey.id}`} className="focus-ring rounded hover:underline">
                {dossier.journey.entityName}
              </Link>
            </h2>
          )}
          <p className="text-sm text-muted-foreground">
            {dossier.isRenewal ? "Renouvellement" : "Première demande"} · préparé par {dossier.preparedBy} le {formatDate(dossier.createdAt)}
            {dossier.submittedAt ? ` · soumis par ${dossier.submittedBy} le ${formatDate(dossier.submittedAt)}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ClassBadge value={dossier.classification} />
          <Badge tone={DOSSIER_TONES[dossier.status]}>{dossier.statusLabel}</Badge>
        </div>
      </div>
      {dossier.summary && <p className="text-sm text-foreground">{dossier.summary}</p>}
      <div>
        <h3 className="text-sm font-medium text-foreground">Pièces</h3>
        {dossier.pieces.length ? (
          <ul className="mt-1 space-y-1 text-sm">
            {dossier.pieces.map((p) => (
              <li key={p.id} className="flex min-w-0 flex-wrap items-center gap-x-2">
                <FileLink file={p.file} />
                <span className="text-xs text-muted-foreground">
                  versée par {p.depositedBy}, {formatDate(p.depositedAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Aucune pièce versée.</p>
        )}
      </div>
      {dossier.decision && (
        <p className="text-sm">
          <strong>{dossier.decision.outcome === "ACCORDEE" ? "Accordée" : "Refusée"}</strong> par {dossier.decision.decidedBy} le {formatDate(dossier.decision.createdAt)} :{" "}
          {dossier.decision.motivation}
          {dossier.officialDocumentNumber && ` · attestation n° ${dossier.officialDocumentNumber}, valable jusqu'au ${formatDate(dossier.validUntil)}`}
        </p>
      )}
      {canManage && dossier.status === "PREPARE" && (
        <div className="space-y-3">
          <ModalSection summary="Verser une pièce au dossier" title="Verser une pièce">
            <DossierPieceForm dossier={dossier} onChanged={onChanged} />
          </ModalSection>
          <Button
            size="sm"
            variant="accent"
            disabled={!dossier.canSubmit}
            loading={submit.busy}
            onClick={() => submit.run(() => apiClient.post<AttestationDossier>(`/suivi-pme/attestations/${dossier.id}/soumission`), "Dossier soumis à l'Incubateur", "L'administration est prévenue.")}
          >
            <Send className="h-4 w-4" aria-hidden /> Soumettre à l&apos;Incubateur
          </Button>
        </div>
      )}
      {dossier.status === "SOUMIS" &&
        (dossier.canDecide ? (
          <ModalSection summary="Décider de l'attestation" title="Décision de l'Incubateur" variant="primary">
            <DecisionForm dossier={dossier} onChanged={onChanged} />
          </ModalSection>
        ) : (
          <p className="text-xs text-muted-foreground">En attente de la décision de l&apos;Incubateur (une personne qui n&apos;a ni préparé, ni soumis, ni alimenté ce dossier).</p>
        ))}
    </article>
  );
}

/** Dossiers d'Attestation GCL : préparation, soumission et décisions de l'Incubateur. */
export function DossiersPage() {
  const id = useId();
  const { hasRole } = useSession();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<"" | DossierStatus>("");
  const list = useQuery({
    queryKey: ["suivi-pme", "attestations", status],
    queryFn: async () => (await apiClient.get<AttestationDossier[]>(`/suivi-pme/attestations${status ? `?status=${status}` : ""}`)).data ?? [],
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["suivi-pme"] });
  const canManage = hasRole("PME_OFFICER") || hasRole("ADMIN");
  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-foreground">Dossiers d&apos;Attestation GCL</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Préparés par le responsable du suivi, décidés par l&apos;Incubateur selon sa procédure. L&apos;attestation accordée est valable deux ans.
          </p>
        </div>
        <div className="min-w-0 sm:w-56">
          <Label htmlFor={`${id}-status`}>Statut</Label>
          <Select id={`${id}-status`} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="">Tous</option>
            {(Object.keys(DOSSIER_STATUS_LABELS) as DossierStatus[]).map((s) => (
              <option key={s} value={s}>
                {DOSSIER_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {list.isLoading ? (
        <Skeleton className="h-48" />
      ) : list.isError && !list.data ? (
        <LoadError error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data?.length ? (
        <Card>
          <CardContent className="space-y-3 p-3 sm:p-4" data-testid="dossier-list">
            {list.data.map((dossier) => (
              <DossierCard key={dossier.id} dossier={dossier} canManage={canManage} onChanged={refresh} showPme />
            ))}
          </CardContent>
        </Card>
      ) : (
        <EmptyState title="Aucun dossier" description="Préparez un dossier depuis la fiche d'une MPME dont les étapes sont clôturées." />
      )}
    </div>
  );
}
