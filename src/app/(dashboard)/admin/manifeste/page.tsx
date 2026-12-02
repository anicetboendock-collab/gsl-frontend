"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Mail, Phone, ShieldQuestion } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { FormModal, MotifModal } from "@/components/admin/motif-modal";

type Status = "PENDING_EMAIL" | "CONFIRMED" | "VALIDATED" | "REJECTED";

interface Attestation {
  found: boolean;
  matchedOn?: "email" | "organisation";
  number?: string;
  holderName?: string;
  issuedAt?: string;
  validUntil?: string | null;
  status?: "VALID" | "EXPIRED" | "REVOKED";
  statusLabel?: string;
  message: string | null;
}

interface Signature {
  id: string;
  fullName: string;
  quality: string;
  organisation: string | null;
  category: string;
  categoryLabel: string;
  province: string;
  validatedAt: string | null;
  email: string;
  phone: string;
  status: Status;
  statusLabel: string;
  isOrganisation: boolean;
  identityVerified: boolean;
  verificationNote: string | null;
  rejectionReason: string | null;
  attestation: Attestation | null;
  isDemo: boolean;
  createdAt: string;
  confirmedAt: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
}

const TABS: { value: Status; label: string }[] = [
  { value: "CONFIRMED", label: "À valider" },
  { value: "PENDING_EMAIL", label: "Courriel non confirmé" },
  { value: "VALIDATED", label: "Publiées" },
  { value: "REJECTED", label: "Refusées" },
];

const TONE: Record<Status, "warning" | "muted" | "success" | "danger"> = {
  CONFIRMED: "warning",
  PENDING_EMAIL: "muted",
  VALIDATED: "success",
  REJECTED: "danger",
};

/**
 * Signatures du Manifeste GCL-MAN-2026-01 : l'Incubateur valide (publication) ou refuse avec un motif. Organisations :
 * vérification d'identité (case et note) ; MPME : statut de l'Attestation GCL rapprochée automatiquement. Les
 * coordonnées ne servent qu'à la vérification et ne sont jamais publiées. Décisions journalisées.
 */
export default function AdminManifestePage() {
  const [tab, setTab] = useState<Status>("CONFIRMED");
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "manifeste", tab],
    queryFn: async () =>
      (await apiClient.get<{ counts: Record<Status, number>; items: Signature[] }>(`/admin/manifeste/signatures?status=${tab}`)).data!,
  });

  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight">Signatures du Manifeste</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Une signature confirmée par courriel n&apos;est publiée qu&apos;après votre validation. Pour une organisation, vérifiez son identité et
          consignez la vérification. Le courriel et le téléphone ne sont jamais publiés.
        </p>
      </div>
      <div role="tablist" aria-label="Statut des signatures" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => setTab(t.value)}
            className={`focus-ring rounded-full border px-4 py-1.5 text-sm font-medium ${
              tab === t.value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-foreground hover:bg-surface-muted"
            }`}
          >
            {t.label}
            {data && <span className="ml-1.5 tabular-nums opacity-80">({data.counts[t.value] ?? 0})</span>}
          </button>
        ))}
      </div>
      {isError && (
        <EmptyState
          title="Chargement impossible"
          description="Les signatures n'ont pas pu être récupérées."
          action={
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Réessayer
            </Button>
          }
        />
      )}
      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : isError ? null : data && data.items.length === 0 ? (
        <EmptyState title="Aucune signature" description="Aucune signature n'a ce statut." />
      ) : (
        <ul className="space-y-4">
          {data?.items.map((s) => (
            <li key={s.id}>
              <SignatureCard signature={s} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AttestationPanel({ attestation }: { attestation: Attestation }) {
  if (!attestation.found) {
    return (
      <p className="flex items-start gap-2 rounded-md bg-warning/5 p-3 text-sm text-foreground">
        <ShieldQuestion className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
        {attestation.message ?? "Aucune Attestation GCL ne correspond : vérification manuelle."}
      </p>
    );
  }
  return (
    <div className="rounded-md border border-border bg-surface-muted/40 p-3 text-sm">
      <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
        <BadgeCheck className="h-4 w-4 text-primary" aria-hidden />
        Attestation GCL {attestation.number}
        <Badge tone={attestation.status === "VALID" ? "success" : "danger"}>{attestation.statusLabel}</Badge>
      </p>
      <p className="mt-1 text-muted-foreground">
        Titulaire : {attestation.holderName} · délivrée le {formatDate(attestation.issuedAt)}
        {attestation.validUntil ? `, valable jusqu'au ${formatDate(attestation.validUntil)}` : ""} · rapprochée par{" "}
        {attestation.matchedOn === "email" ? "le courriel du compte MPME" : "la raison sociale"}
      </p>
    </div>
  );
}

function SignatureCard({ signature: s }: { signature: Signature }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [identity, setIdentity] = useState(false);
  const [note, setNote] = useState("");
  const [dialog, setDialog] = useState<"valider" | "refuser" | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin", "manifeste"] });

  const validate = useMutation({
    mutationFn: () => apiClient.post(`/admin/manifeste/signatures/${s.id}/valider`, { identityVerified: identity, note }),
    onSuccess: () => {
      push({ variant: "success", title: "Signature validée", description: "Elle figure désormais parmi les signataires publics." });
      refresh();
    },
    onError: (error) => push({ variant: "error", title: "Validation impossible", description: errorMessage(error) }),
  });
  const reject = useMutation({
    mutationFn: (reason: string) => apiClient.post(`/admin/manifeste/signatures/${s.id}/rejeter`, { reason }),
    onSuccess: () => {
      push({ variant: "success", title: "Signature refusée" });
      refresh();
    },
    onError: (error) => push({ variant: "error", title: "Refus impossible", description: errorMessage(error) }),
  });

  const needsIdentity = s.isOrganisation;
  const canValidate = s.status === "CONFIRMED" && (!needsIdentity || (identity && note.trim().length >= 3));

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-semibold text-foreground [overflow-wrap:anywhere]">
              {s.fullName}
              {s.isDemo && <span className="ml-2 text-xs font-normal text-muted-foreground">(démonstration)</span>}
            </h2>
            <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {[s.quality, s.organisation, s.categoryLabel, s.province].filter(Boolean).join(" · ")}
            </p>
          </div>
          <Badge tone={TONE[s.status]} className="self-start">
            {s.statusLabel}
          </Badge>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="flex min-w-0 items-center gap-2">
            <Mail className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <dt className="sr-only">Courriel</dt>
            <dd className="[overflow-wrap:anywhere]">{s.email}</dd>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <Phone className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <dt className="sr-only">Téléphone</dt>
            <dd>{s.phone}</dd>
          </div>
          <div className="text-muted-foreground sm:col-span-2">
            <dt className="inline">Reçue le </dt>
            <dd className="inline">
              {formatDate(s.createdAt)}
              {s.confirmedAt ? `, courriel confirmé le ${formatDate(s.confirmedAt)}` : ""}
              {s.decidedAt ? `, décision le ${formatDate(s.decidedAt)}${s.decidedByName ? ` par ${s.decidedByName}` : ""}` : ""}
            </dd>
          </div>
        </dl>
        {s.attestation && <AttestationPanel attestation={s.attestation} />}
        {s.verificationNote && <p className="text-sm text-foreground">Vérification consignée : {s.verificationNote}</p>}
        {s.rejectionReason && <p className="text-sm text-danger">Motif du refus : {s.rejectionReason}</p>}

        {s.status === "CONFIRMED" && (
          <div className="border-t border-border pt-4">
            <Button onClick={() => setDialog("valider")} className="w-full sm:w-auto">
              Valider et publier
            </Button>
          </div>
        )}

        {s.status !== "REJECTED" && (
          <div className="border-t border-border pt-4">
            <Button variant="outline" size="sm" onClick={() => setDialog("refuser")}>
              {s.status === "VALIDATED" ? "Retirer la publication" : "Refuser"}
            </Button>
          </div>
        )}
      </CardContent>
      <FormModal
        open={dialog === "valider"}
        onClose={() => setDialog(null)}
        title="Valider et publier la signature"
        description={`${s.fullName} figurera parmi les signataires publics. Le courriel et le téléphone ne sont jamais publiés.`}
        submitLabel="Valider et publier"
        canSubmit={canValidate}
        onSubmit={async () => {
          try {
            await validate.mutateAsync();
            setDialog(null);
          } catch {
            /* l'erreur est déjà affichée par la mutation */
          }
        }}
      >
        <div className="space-y-3">
          {needsIdentity && (
            <div className="flex items-start gap-3">
              <input
                id={`identite-${s.id}`}
                type="checkbox"
                checked={identity}
                onChange={(e) => setIdentity(e.target.checked)}
                className="focus-ring mt-0.5 h-5 w-5 shrink-0 rounded border-border accent-primary"
              />
              <label htmlFor={`identite-${s.id}`} className="text-sm text-foreground">
                J&apos;ai vérifié l&apos;identité de l&apos;organisation et le mandat du signataire
              </label>
            </div>
          )}
          <div>
            <Label htmlFor={`note-${s.id}`}>Note de vérification{needsIdentity ? " (au moins 3 caractères)" : " (facultative)"}</Label>
            <Textarea id={`note-${s.id}`} rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
      </FormModal>
      <MotifModal
        open={dialog === "refuser"}
        onClose={() => setDialog(null)}
        title={s.status === "VALIDATED" ? "Retirer la publication" : "Refuser la signature"}
        description={`${s.fullName}. Le motif est enregistré avec la décision.`}
        confirmLabel={s.status === "VALIDATED" ? "Retirer la publication" : "Refuser"}
        motifLabel="Motif du refus"
        danger
        help="Au moins 10 caractères."
        onConfirm={async (motif) => {
          try {
            await reject.mutateAsync(motif);
            setDialog(null);
          } catch {
            /* l'erreur est déjà affichée par la mutation */
          }
        }}
      />
    </Card>
  );
}
