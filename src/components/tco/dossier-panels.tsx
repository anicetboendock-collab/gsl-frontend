"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Download, Eye, FileText, MessageSquare, ShieldCheck } from "lucide-react";
import { FormError, QueryState } from "@/components/admin-programme/kit";
import { apiClient, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/tco/dialog";
import { useTcoComments, useTcoHistory, useTcoVersions } from "@/components/tco/queries";
import { MIN_CORRECTION_REASON, validateComment, validateDecision, type TcoDecision } from "@/lib/tco-forms";
import {
  DECLARATION_TEXT,
  flattenFields,
  formatDateTime,
  formatHistoryValue,
  shortFingerprint,
  type TcoDossierDetail,
  type TcoSchema,
} from "@/lib/tco";

export function exportUrl(dossierId: string, version: number, kind: "csv" | "pdf") {
  return `/api/v1/tco/dossiers/${dossierId}/versions/${version}/export.${kind}`;
}

export function ExportLinks({ dossierId, version, compact }: { dossierId: string; version: number; compact?: boolean }) {
  const cls =
    "focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-surface-muted";
  return (
    <>
      <a href={exportUrl(dossierId, version, "csv")} download className={cls} aria-label={`Exporter la version ${version} en CSV`}>
        <Download className="h-4 w-4" aria-hidden />
        {compact ? "CSV" : "Exporter en CSV"}
      </a>
      <a href={exportUrl(dossierId, version, "pdf")} download className={cls} aria-label={`Exporter la version ${version} en PDF`}>
        <FileText className="h-4 w-4" aria-hidden />
        {compact ? "PDF" : "Rapport PDF"}
      </a>
    </>
  );
}

export function CopyFingerprint({ fingerprint, full }: { fingerprint: string; full?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
      <code className="min-w-0 truncate rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs" title={fingerprint} data-testid="tco-fingerprint">
        {full ? fingerprint : shortFingerprint(fingerprint)}
      </code>
      <button
        type="button"
        className="focus-ring shrink-0 rounded p-1 text-muted-foreground hover:text-foreground"
        aria-label="Copier l'empreinte complète"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(fingerprint);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
          } catch {
            /* presse-papiers indisponible (contexte non securise) */
          }
        }}
      >
        {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </span>
  );
}

// --- Versions -------------------------------------------------------------------------------

export function VersionsPanel({
  dossier,
  viewing,
  onView,
}: {
  dossier: TcoDossierDetail;
  viewing: number | null;
  onView: (n: number | null) => void;
}) {
  const { data, isLoading, error, refetch } = useTcoVersions(dossier.id);
  if (isLoading || error || !data?.length) {
    return (
      <QueryState
        isLoading={isLoading}
        error={error}
        onRetry={() => void refetch()}
        isEmpty
        emptyTitle="Aucune version enregistrée"
        emptyDescription="Chaque enregistrement crée une version figée, jamais modifiée."
        skeletonCount={2}
      >
        {null}
      </QueryState>
    );
  }
  return (
    <ol className="space-y-3">
      {data.map((v) => (
        <li key={v.number} className={cn("rounded-xl border border-border bg-surface p-4", viewing === v.number && "border-primary-300 ring-1 ring-primary-200")}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="font-display text-base font-semibold text-foreground">
                Version {v.number}
                {v.number === dossier.latestVersionNumber && <span className="ml-2 text-xs font-normal text-muted-foreground">(dernière)</span>}
              </p>
              <p className="text-sm text-muted-foreground">
                {formatDateTime(v.createdAt)} · {v.authorName}
                {v.authorOrganisation ? ` (${v.authorOrganisation})` : ""}
              </p>
              {v.note && <p className="mt-1 text-sm text-foreground">« {v.note} »</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <Badge tone="default">Paramètres v{v.paramsVersion}</Badge>
                <Badge tone="default">Saisie en {v.currency}</Badge>
                {v.number > 1 && <Badge tone="muted">{v.changesCount} modification{v.changesCount > 1 ? "s" : ""}</Badge>}
                {v.signature ? (
                  <Badge tone="success">
                    <ShieldCheck className="h-3 w-3" aria-hidden /> Signée par {v.signature.signerName}
                  </Badge>
                ) : (
                  <Badge tone="muted">Non signée</Badge>
                )}
              </div>
              <div className="mt-2">
                <CopyFingerprint fingerprint={v.fingerprint} />
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button type="button" size="sm" variant={viewing === v.number ? "primary" : "outline"} onClick={() => onView(viewing === v.number ? null : v.number)}>
                <Eye className="h-4 w-4" aria-hidden />
                {viewing === v.number ? "Consultée" : "Consulter"}
              </Button>
              <ExportLinks dossierId={dossier.id} version={v.number} compact />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

// --- Historique -------------------------------------------------------------------------------

export function HistoryPanel({ dossierId }: { dossierId: string }) {
  const { data, isLoading, error, refetch } = useTcoHistory(dossierId);
  if (isLoading || error || !data?.length) {
    return (
      <QueryState
        isLoading={isLoading}
        error={error}
        onRetry={() => void refetch()}
        isEmpty
        emptyTitle="Aucun historique"
        emptyDescription="L'historique se remplit à chaque version enregistrée."
        skeletonCount={2}
      >
        {null}
      </QueryState>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-surface">
      <table className="table-stack w-full text-sm" data-testid="tco-history">
        <thead className="bg-surface-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Champ</th>
            <th className="px-3 py-2 font-medium">Version</th>
            <th className="px-3 py-2 font-medium">Ancienne valeur</th>
            <th className="px-3 py-2 font-medium">Nouvelle valeur</th>
            <th className="px-3 py-2 font-medium">Par</th>
            <th className="px-3 py-2 font-medium">Le</th>
          </tr>
        </thead>
        <tbody>
          {data.map((entry, i) => (
            <tr key={`${entry.version}-${entry.path}-${i}`} className="border-t border-border align-top">
              <td data-primary className="px-3 py-2 font-medium text-foreground">
                {entry.label}
              </td>
              <td data-label="Version" className="px-3 py-2 tabular-nums">
                v{entry.version}
              </td>
              <td data-label="Ancienne valeur" className="px-3 py-2 text-muted-foreground [overflow-wrap:anywhere]">
                {entry.path ? formatHistoryValue(entry.old) : ""}
              </td>
              <td data-label="Nouvelle valeur" className="px-3 py-2 font-medium text-foreground [overflow-wrap:anywhere]">
                {entry.path ? <>→ {formatHistoryValue(entry.new)}</> : ""}
              </td>
              <td data-label="Par" className="px-3 py-2">
                {entry.authorName}
              </td>
              <td data-label="Le" className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                {formatDateTime(entry.at)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// --- Echanges -------------------------------------------------------------------------------

export function CommentsPanel({ dossier, schema }: { dossier: TcoDossierDetail; schema: TcoSchema | undefined }) {
  const { data, isLoading, error, refetch } = useTcoComments(dossier.id);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [fieldPath, setFieldPath] = useState("");
  const [onVersion, setOnVersion] = useState(true);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const fields = useMemo(() => (schema ? flattenFields(schema) : []), [schema]);
  const labelOf = useMemo(() => new Map(fields.map((f) => [f.path, f.label])), [fields]);
  const invalid = validateComment(body);

  async function send() {
    if (invalid) return;
    setSending(true);
    setFailure(null);
    try {
      await apiClient.post(`/tco/dossiers/${dossier.id}/commentaires`, {
        body: body.trim(),
        version: onVersion && dossier.latestVersionNumber ? dossier.latestVersionNumber : null,
        fieldPath: fieldPath || null,
      });
      setBody("");
      setFieldPath("");
      setOpen(false);
      toast.push({ variant: "success", title: "Commentaire publié" });
      await queryClient.invalidateQueries({ queryKey: ["tco", "dossier", dossier.id, "commentaires"] });
    } catch (err) {
      setFailure(errorMessage(err));
      toast.push({ variant: "error", title: "Commentaire non publié", description: errorMessage(err) });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      {dossier.canComment && (
        <div className="flex justify-end">
          <Button
            type="button"
            onClick={() => {
              setFailure(null);
              setOpen(true);
            }}
          >
            <MessageSquare className="h-4 w-4" aria-hidden />
            Ajouter un commentaire
          </Button>
        </div>
      )}
      <QueryState
        isLoading={isLoading}
        error={error}
        onRetry={() => void refetch()}
        isEmpty={!data?.length}
        emptyTitle="Aucun échange pour l'instant"
        emptyDescription="Le porteur, l'encadrement et le Jury Spécial échangent ici sur les hypothèses."
        skeletonCount={1}
      >
        <ol className="space-y-3" data-testid="tco-comments">
          {(data ?? []).map((c) => (
            <li key={c.id} className="rounded-xl border border-border bg-surface p-4">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
                <span className="font-semibold text-foreground">{c.authorName}</span>
                <Badge tone={c.authorRoleLabel === "Jury Spécial" ? "primary" : "default"}>{c.authorRoleLabel}</Badge>
                <span className="text-xs text-muted-foreground">{formatDateTime(c.createdAt)}</span>
                {c.versionNumber && <span className="text-xs text-muted-foreground">· version {c.versionNumber}</span>}
              </div>
              {c.fieldPath && <p className="mt-1 text-xs text-primary-700">À propos de : {labelOf.get(c.fieldPath) ?? c.fieldPath}</p>}
              <p className="mt-2 whitespace-pre-line text-sm text-foreground">{c.body}</p>
            </li>
          ))}
        </ol>
      </QueryState>
      {dossier.canComment && (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          locked={sending}
          title="Ajouter un commentaire"
          description="Un commentaire publié ne peut pas être modifié : pour le corriger, publiez-en un nouveau."
          footer={
            <>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={sending}>
                Annuler
              </Button>
              <Button type="button" onClick={send} loading={sending} disabled={Boolean(invalid)}>
                <MessageSquare className="h-4 w-4" aria-hidden />
                Publier le commentaire
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <div>
              <label htmlFor="tco-comment" className="text-sm font-medium text-foreground">
                Votre commentaire
              </label>
              <textarea
                id="tco-comment"
                value={body}
                maxLength={4000}
                onChange={(e) => setBody(e.target.value)}
                className="focus-ring mt-1 min-h-[96px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="tco-comment-field" className="text-sm font-medium text-foreground">
                Hypothèse concernée (facultatif)
              </label>
              <select
                id="tco-comment-field"
                value={fieldPath}
                onChange={(e) => setFieldPath(e.target.value)}
                className="focus-ring mt-1 h-10 w-full min-w-0 rounded-lg border border-border bg-surface px-2.5 text-sm"
              >
                <option value="">Le dossier dans son ensemble</option>
                {fields.map((f) => (
                  <option key={f.path} value={f.path}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            {dossier.latestVersionNumber && (
              <label className="flex items-center gap-2 text-sm text-foreground">
                <input type="checkbox" checked={onVersion} onChange={(e) => setOnVersion(e.target.checked)} className="h-4 w-4" />
                Viser la version {dossier.latestVersionNumber}
              </label>
            )}
          </div>
          <FormError message={failure} />
        </Modal>
      )}
    </div>
  );
}

// --- Signatures et decisions ---------------------------------------------------------------------

export function SignaturesPanel({ dossier }: { dossier: TcoDossierDetail }) {
  return (
    <div className="space-y-6">
      <section>
        <h3 className="font-display text-base font-semibold text-foreground">Signatures</h3>
        {dossier.signatures.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Aucune version signée : la signature intervient à la soumission au Jury Spécial.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {dossier.signatures.map((s) => (
              <li key={s.versionNumber} className="rounded-xl border border-border bg-surface p-4 text-sm">
                <p className="font-medium text-foreground">
                  Version {s.versionNumber} signée par {s.signerName}
                  {s.signerOrganisation ? ` (${s.signerOrganisation})` : ""}
                </p>
                <p className="text-muted-foreground">{formatDateTime(s.signedAt)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">Empreinte SHA-256 :</span>
                  <CopyFingerprint fingerprint={s.fingerprint} />
                  <Link href={`/tco/verification/${s.fingerprint}`} className="text-xs font-medium text-primary-700 hover:underline" target="_blank">
                    Vérification publique
                  </Link>
                </div>
                <p className="mt-2 text-xs italic text-muted-foreground">« {s.declaration} »</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 className="font-display text-base font-semibold text-foreground">Décisions du Jury Spécial</h3>
        {dossier.reviews.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Aucune décision pour l&apos;instant.</p>
        ) : (
          <ul className="mt-3 space-y-3" data-testid="tco-reviews">
            {dossier.reviews.map((r, i) => (
              <li key={i} className="rounded-xl border border-border bg-surface p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={r.decision === "ACCEPT" ? "success" : "warning"}>
                    {r.decision === "ACCEPT" ? "Accepté" : "Correction demandée"}
                  </Badge>
                  <span className="text-muted-foreground">
                    version {r.versionNumber} · {r.decidedByName} · {formatDateTime(r.createdAt)}
                  </span>
                </div>
                {r.comment && <p className="mt-2 whitespace-pre-line text-foreground">{r.comment}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// --- Decision du Jury -------------------------------------------------------------------------------

export function DecisionPanel({ dossier, onDone }: { dossier: TcoDossierDetail; onDone: () => void }) {
  const toast = useToast();
  const [decision, setDecision] = useState<TcoDecision>("ACCEPT");
  const [open, setOpen] = useState(false);
  // Un texte par type de décision : un motif de correction n'est jamais repris à l'acceptation.
  const [comments, setComments] = useState<Record<TcoDecision, string>>({ ACCEPT: "", REQUEST_CHANGES: "" });
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const comment = comments[decision];
  const correction = decision === "REQUEST_CHANGES";
  const invalid = validateDecision(decision, comment);
  const missing = MIN_CORRECTION_REASON - comment.trim().length;

  function start(next: TcoDecision) {
    setDecision(next);
    setFailure(null);
    setOpen(true);
  }

  async function decide() {
    if (invalid) return;
    setSending(true);
    setFailure(null);
    try {
      await apiClient.post(`/tco/dossiers/${dossier.id}/decision`, { decision, comment: comment.trim() });
      toast.push({
        variant: "success",
        title: correction ? "Correction demandée" : "Dossier accepté",
        description: "La décision est enregistrée ; le porteur est prévenu dans la plateforme.",
      });
      setComments({ ACCEPT: "", REQUEST_CHANGES: "" });
      setOpen(false);
      onDone();
    } catch (error) {
      setFailure(errorMessage(error));
      toast.push({ variant: "error", title: "Décision non enregistrée", description: errorMessage(error) });
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="tco-no-print rounded-2xl bg-primary-50/40 p-4 sm:p-5" aria-labelledby="tco-decision-title">
      <h2 id="tco-decision-title" className="font-display text-base font-semibold text-foreground">
        Décision du Jury Spécial sur la version {dossier.latestVersionNumber}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Une demande de correction rouvre le dossier au porteur ; son motif (10 caractères au moins) lui est transmis.
      </p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => start("REQUEST_CHANGES")}>
          Demander une correction
        </Button>
        <Button type="button" onClick={() => start("ACCEPT")}>
          Accepter le dossier
        </Button>
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        locked={sending}
        title={`${correction ? "Correction de" : "Acceptation de"} la version ${dossier.latestVersionNumber}`}
        description={
          correction
            ? "Le dossier est rouvert au porteur, qui devra enregistrer et signer une nouvelle version."
            : "L'acceptation est définitive : le dossier ne pourra plus être modifié."
        }
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={sending}>
              Annuler
            </Button>
            <Button type="button" onClick={decide} loading={sending} disabled={Boolean(invalid)}>
              {correction ? "Envoyer la demande de correction" : "Confirmer l'acceptation"}
            </Button>
          </>
        }
      >
        <label htmlFor="tco-decision-comment" className="block text-sm font-medium text-foreground">
          Motif ou observations
        </label>
        <textarea
          id="tco-decision-comment"
          value={comment}
          maxLength={4000}
          onChange={(e) => setComments((c) => ({ ...c, [decision]: e.target.value }))}
          aria-describedby="tco-decision-help"
          className="focus-ring mt-1 min-h-[112px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
        />
        <p id="tco-decision-help" className="mt-1 text-xs text-muted-foreground">
          {!correction
            ? "Facultatif pour une acceptation."
            : missing > 0
              ? `Obligatoire : encore ${missing} caractère(s) pour motiver la demande de correction.`
              : "Ce motif sera transmis au porteur."}
        </p>
        <FormError message={failure} />
      </Modal>
    </section>
  );
}

// --- Soumission ----------------------------------------------------------------------------------

export function SubmitDialog({
  open,
  onClose,
  dossier,
  signerName,
  onSubmitted,
}: {
  open: boolean;
  onClose: () => void;
  dossier: TcoDossierDetail;
  signerName: string;
  onSubmitted: () => void;
}) {
  const toast = useToast();
  const [accepted, setAccepted] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const latest = dossier.latestVersion;

  // La déclaration doit être cochée à chaque ouverture : jamais de consentement mémorisé.
  useEffect(() => {
    if (open) {
      setAccepted(false);
      setFailure(null);
    }
  }, [open]);

  async function submit() {
    if (!latest || !accepted) return;
    setSending(true);
    setFailure(null);
    try {
      await apiClient.post(`/tco/dossiers/${dossier.id}/soumettre`, { version: latest.number, declaration: true });
      toast.push({ variant: "success", title: "Dossier soumis au Jury Spécial", description: `Version ${latest.number} signée.` });
      onSubmitted();
      onClose();
    } catch (error) {
      setFailure(errorMessage(error));
      toast.push({ variant: "error", title: "Soumission refusée", description: errorMessage(error) });
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={sending}
      title="Signer et soumettre au Jury Spécial"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={sending}>
            Annuler
          </Button>
          <Button type="button" onClick={submit} disabled={!accepted || !latest} loading={sending}>
            <ShieldCheck className="h-4 w-4" aria-hidden />
            Signer et soumettre
          </Button>
        </>
      }
    >
      {latest && (
        <div className="space-y-4 text-sm">
          <p className="text-muted-foreground">
            La version {latest.number} sera figée : plus aucune modification ne sera possible tant que le Jury Spécial n&apos;aura pas demandé de
            correction.
          </p>
          <dl className="grid gap-2 rounded-xl border border-border bg-surface-muted/50 p-3">
            <div>
              <dt className="text-xs text-muted-foreground">Signataire</dt>
              <dd className="font-medium text-foreground" data-testid="tco-signer">
                {signerName}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Empreinte SHA-256 qui sera signée</dt>
              <dd className="break-all font-mono text-xs text-foreground">{latest.fingerprint}</dd>
            </div>
          </dl>
          <label className="flex items-start gap-2.5 text-foreground">
            <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            <span>{DECLARATION_TEXT}</span>
          </label>
        </div>
      )}
      <FormError message={failure} />
    </Modal>
  );
}
