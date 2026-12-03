"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, FileCheck2, ShieldCheck } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  DOCUMENT_KIND_LABEL,
  MEANS_LABEL,
  downloadFile,
  formatDate,
  formatDateTime,
  formatMoney,
  useReferentials,
  type ExpenseDetail,
} from "@/lib/finance";
import { Badge } from "@/components/ui/badge";
import {
  circuitSteps,
  paymentSchema,
  reversalSchema,
  validateDecision,
  validatePieceFile,
  zodErrors,
  type CircuitState,
  type ConflictDeclaration,
  type FieldErrors,
} from "@/lib/finance-forms";
import { Button } from "@/components/ui/button";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { ErrorBlock, LoadingBlock, PageHeader, Section, StatusBadge } from "@/components/finance/common";
import { FormModal, NoPaymentNotice, errProps, useFinanceSubmit } from "@/components/finance/modals";
import { AnnexError } from "@/components/admin-programme/kit";

type OpenModal = null | "attach" | "approve" | "reject" | "pay" | "reverse";

/** Televerse une piece (PDF ou image) par POST /documents : type reel verifie, antivirus, empreinte SHA-256. */
export async function uploadPiece(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("confidentiality", "CONFIDENTIAL");
  const res = await apiClient.upload<{ id: string }>("/documents", form);
  return res.data!.id;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm text-foreground">{children}</dd>
    </div>
  );
}

export function ExpenseDetailView({ id, backHref }: { id: string; backHref: string }) {
  const query = useQuery({
    queryKey: ["finances", "depense", id],
    queryFn: async () => (await apiClient.get<ExpenseDetail>(`/finances/depenses/${id}`)).data!,
    retry: false,
  });
  const queryClient = useQueryClient();
  const refresh = (data?: ExpenseDetail) => {
    if (data) queryClient.setQueryData(["finances", "depense", id], data);
    void queryClient.invalidateQueries({ queryKey: ["finances"] });
  };

  const [modal, setModal] = useState<OpenModal>(null);
  const close = () => setModal(null);

  if (query.isLoading) return <LoadingBlock />;
  if (query.error || !query.data) return <ErrorBlock error={query.error} onRetry={() => void query.refetch()} />;
  const e = query.data;
  const a = e.actions;

  return (
    <div className="space-y-6">
      <Link href={backHref} className="focus-ring inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Retour
      </Link>
      <PageHeader
        title={`${e.reference} · ${e.label}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <StatusBadge status={e.status} /> {e.convention.reference} · ligne {e.line.code} {e.line.label}
            {e.isExample && <Badge tone="muted">EXEMPLE</Badge>}
          </span>
        }
      />
      {a?.separationBlocked && (
        <p className="rounded-lg bg-warning/5 px-3 py-2 text-sm text-foreground">
          Séparation des tâches : vous êtes déjà intervenu sur cette dépense ; vous ne pouvez ni la valider ni la payer.
        </p>
      )}
      <Section title="Engagement">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Montant">{formatMoney(e.amount, e.currency)}</Field>
          <Field label="Contre-valeur">
            {formatMoney(e.amountUsd, "USD")} · {formatMoney(e.amountCdf, "CDF")}
          </Field>
          <Field label="Taux BCC conservé">
            {Number(e.rate.value).toLocaleString("fr-FR")} CDF / USD ({formatDate(e.rate.date)})
          </Field>
          <Field label="Nature">{e.nature.label}</Field>
          <Field label="Projet">{e.project ? `${e.project.code} · ${e.project.name}` : "Hors projet"}</Field>
          <Field label="Moyen de paiement prévu">{MEANS_LABEL[e.paymentMeans] ?? e.paymentMeans}</Field>
          <Field label="Bénéficiaire">{e.beneficiaryLabel || "-"}</Field>
          <Field label="Engagée par">
            {e.committedBy?.fullName ?? "-"} · {formatDateTime(e.committedAt)}
            {e.origin && <span className="block text-xs text-muted-foreground">Demande de paiement : {e.origin}</span>}
          </Field>
          <Field label="Disponible sur la ligne">{formatMoney(e.lineAvailable, e.convention.currency)}</Field>
        </dl>
        <ul className="mt-4 flex flex-wrap gap-2 text-xs">
          {e.needsSecondSignature && <Badge tone="warning">Double signature (&gt; {formatMoney(e.thresholds.doubleSignatureUsd, "USD")})</Badge>}
          {e.needsCompetitionProof && <Badge tone="warning">Mise en concurrence (&gt; {formatMoney(e.thresholds.competitionUsd, "USD")})</Badge>}
          <Badge tone="muted">Espèces plafonnées à {formatMoney(e.thresholds.cashCeilingUsd, "USD")}</Badge>
          {e.thresholds.provisional && <Badge tone="primary">Seuils provisoires, à valider par la direction</Badge>}
        </ul>
        {e.rejectionReason && <p className="mt-3 text-sm text-danger" role="note">Motif du rejet : {e.rejectionReason}</p>}
      </Section>

      <Section title="Pièces justificatives" description="PDF ou image ; chaque pièce porte son empreinte SHA-256.">
        {e.documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune pièce : le paiement est impossible sans pièce justificative.</p>
        ) : (
          <ul className="divide-y divide-border">
            {e.documents.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="min-w-0">
                  <FileCheck2 className="mr-1.5 inline h-4 w-4 text-success" aria-hidden="true" />
                  {DOCUMENT_KIND_LABEL[d.kind] ?? d.kind} · {d.name}
                  <span className="block truncate font-mono text-xs text-muted-foreground" title={d.sha256}>
                    SHA-256 {d.sha256.slice(0, 16)}…
                  </span>
                </span>
                <Button size="sm" variant="outline" onClick={() => void downloadFile(`/finances/pieces/${d.id}/fichier`, d.name)}>
                  <Download className="h-4 w-4" aria-hidden="true" /> Consulter
                </Button>
              </li>
            ))}
          </ul>
        )}
        {a?.canAttach && (
          <Actions>
            <Button variant="outline" onClick={() => setModal("attach")}>
              Rattacher une pièce
            </Button>
          </Actions>
        )}
        <AttachModal expenseId={e.id} open={modal === "attach"} onClose={close} onDone={refresh} />
      </Section>

      <Section title="Circuit de validation" description="Séparation des tâches : chaque étape est faite par une personne différente, et inscrite au journal d'audit.">
        <CircuitTimeline status={e.status} needsSecondSignature={e.needsSecondSignature} />
        {e.signatures.length === 0 ? (
          <p className="text-sm text-muted-foreground">En attente de validation.</p>
        ) : (
          <ol className="space-y-2 text-sm">
            {e.signatures.map((s, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary-700" aria-hidden="true" />
                <span className="font-medium">{s.step === "SECOND_SIGNATURE" ? "Seconde signature" : "Validation"}</span>
                <Badge tone={s.decision === "APPROVE" ? "success" : "danger"}>{s.decision === "APPROVE" ? "approuvée" : "rejetée"}</Badge>
                <span className="text-muted-foreground">
                  {s.user?.fullName} · {formatDateTime(s.createdAt)} · absence de conflit d&apos;intérêts déclarée
                </span>
                {s.comment && <span className="w-full pl-6 text-muted-foreground">« {s.comment} »</span>}
              </li>
            ))}
          </ol>
        )}
        {a?.canValidate && (
          <Actions>
            <Button onClick={() => setModal("approve")} data-testid="expense-approve">
              {e.status === "A_CONTRESIGNER" ? "Contresigner" : "Valider"}
            </Button>
            <Button variant="outline" onClick={() => setModal("reject")} data-testid="expense-reject">
              Rejeter
            </Button>
          </Actions>
        )}
        {a?.canValidate && modal === "approve" && <DecisionModal expenseId={e.id} decision="APPROVE" second={e.status === "A_CONTRESIGNER"} open onClose={close} onDone={refresh} />}
        {a?.canValidate && modal === "reject" && <DecisionModal expenseId={e.id} decision="REJECT" second={e.status === "A_CONTRESIGNER"} open onClose={close} onDone={refresh} />}
      </Section>

      <Section title="Paiement" description="Saisie d'opérations faites ailleurs : la plateforme ne déplace aucun argent (pas de paiement en ligne).">
        {e.payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun paiement.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {e.payments.map((p) => (
              <li key={p.id}>
                {p.kind === "CONTREPASSATION" ? "Contre-passation" : "Paiement"} de {formatMoney(p.amount, e.currency)} le {formatDate(p.paidOn)} ·{" "}
                {MEANS_LABEL[p.means] ?? p.means} · compte {p.account} · {p.reference || "sans référence"} · {p.paidBy?.fullName}
                {p.reason && <span className="block text-muted-foreground">Motif : {p.reason}</span>}
              </li>
            ))}
          </ul>
        )}
        {(a?.canPay || a?.canReverse) && (
          <Actions>
            {a?.canPay && (
              <Button onClick={() => setModal("pay")} data-testid="expense-pay">
                Saisir le paiement
              </Button>
            )}
            {a?.canReverse && (
              <Button variant="danger" onClick={() => setModal("reverse")}>
                Contre-passer le paiement
              </Button>
            )}
          </Actions>
        )}
        {a?.canPay && modal === "pay" && <PaymentModal expenseId={e.id} amount={e.amount} currency={e.currency} open onClose={close} onDone={refresh} />}
        {a?.canReverse && modal === "reverse" && <ReverseModal expenseId={e.id} open onClose={close} onDone={refresh} />}
      </Section>
    </div>
  );
}

function AttachModal({ expenseId, open, onClose, onDone }: { expenseId: string; open: boolean; onClose: () => void; onDone: (d?: ExpenseDetail) => void }) {
  const { busy, submit } = useFinanceSubmit();
  const [kind, setKind] = useState("FACTURE");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  return (
    <FormModal open={open} onClose={onClose} formId="piece-form" title="Rattacher une pièce" description="Chaque pièce est conservée avec son empreinte SHA-256." submitLabel="Rattacher" busy={busy} size="sm">
      <form
        id="piece-form"
        className="space-y-3"
        noValidate
        onSubmit={async (ev) => {
          ev.preventDefault();
          const fileError = validatePieceFile(file);
          setErrors(fileError ? { file: fileError } : {});
          if (fileError || !file) return;
          const res = await submit(async () => {
            const documentId = await uploadPiece(file);
            return apiClient.post<ExpenseDetail>(`/finances/depenses/${expenseId}/pieces`, { documentId, kind });
          }, "Pièce rattachée");
          if (res) {
            setFile(null);
            onClose();
            onDone(res.data);
          }
        }}
      >
        <div>
          <Label htmlFor="piece-kind">Type de pièce</Label>
          <Select id="piece-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            {Object.entries(DOCUMENT_KIND_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="piece-file">Fichier (PDF ou image)</Label>
          <Input id="piece-file" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} {...errProps(errors, "file", "piece-file")} />
          <FieldError id="piece-file-error" message={errors.file} />
          <HelpText>L&apos;antivirus n&apos;est pas branché : la pièce est acceptée avec la mention « non analysé ».</HelpText>
        </div>
      </form>
    </FormModal>
  );
}

/** Rangée de boutons d'action d'une section : chaque saisie s'ouvre dans sa modale. */
function Actions({ children }: { children: React.ReactNode }) {
  return <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">{children}</div>;
}

function DecisionModal({
  expenseId,
  decision,
  second,
  open,
  onClose,
  onDone,
}: {
  expenseId: string;
  decision: "APPROVE" | "REJECT";
  second: boolean;
  open: boolean;
  onClose: () => void;
  onDone: (d?: ExpenseDetail) => void;
}) {
  const { busy, submit } = useFinanceSubmit();
  const [declared, setDeclared] = useState<ConflictDeclaration>("");
  const [statement, setStatement] = useState("");
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const reject = decision === "REJECT";
  const approveLabel = second ? "Contresigner" : "Valider";
  const formId = `decision-${decision.toLowerCase()}-form`;
  return (
    <FormModal
      open={open}
      onClose={onClose}
      formId={formId}
      title={reject ? "Rejeter la dépense" : second ? "Seconde signature" : "Valider la dépense"}
      description={reject ? "Le rejet doit être motivé ; il est inscrit au journal d'audit." : "Votre décision est inscrite au journal d'audit."}
      submitLabel={reject ? "Rejeter" : approveLabel}
      submitVariant={reject ? "danger" : "primary"}
      busy={busy}
    >
      <form
        id={formId}
        className="space-y-4"
        noValidate
        onSubmit={async (ev) => {
          ev.preventDefault();
          const e = validateDecision({ decision, declared, statement, comment });
          setErrors(e);
          if (Object.keys(e).length > 0) return;
          const res = await submit(
            () =>
              apiClient.post<ExpenseDetail>(`/finances/depenses/${expenseId}/validation`, {
                decision,
                comment: comment.trim(),
                conflictOfInterest: { noConflict: declared === "none", statement },
              }),
            reject ? "Dépense rejetée" : second ? "Seconde signature enregistrée" : "Dépense validée",
          );
          if (res) {
            onClose();
            onDone(res.data);
          }
        }}
      >
        <fieldset aria-describedby={errors.declared ? "coi-error" : undefined}>
          <legend className="text-sm font-medium text-foreground">Déclaration de conflit d&apos;intérêts (obligatoire)</legend>
          <label className="mt-2 flex items-start gap-2 text-sm">
            <input type="radio" name={`coi-${decision}`} className="mt-1" checked={declared === "none"} onChange={() => setDeclared("none")} />
            Je déclare n&apos;avoir aucun intérêt personnel, familial ou financier dans cette dépense.
          </label>
          <label className="mt-1 flex items-start gap-2 text-sm">
            <input type="radio" name={`coi-${decision}`} className="mt-1" checked={declared === "interest"} onChange={() => setDeclared("interest")} />
            J&apos;ai un intérêt dans cette dépense (je ne participerai pas à sa décision).
          </label>
          <FieldError id="coi-error" message={errors.declared} />
          {declared === "interest" && (
            <div className="mt-2">
              <Textarea aria-label="Nature de l'intérêt" value={statement} onChange={(e) => setStatement(e.target.value)} placeholder="Nature de l'intérêt" {...errProps(errors, "statement", "coi-statement")} />
              <FieldError id="coi-statement-error" message={errors.statement} />
            </div>
          )}
        </fieldset>
        <div>
          <Label htmlFor={`${formId}-comment`}>{reject ? "Motif du rejet (obligatoire)" : "Commentaire (facultatif)"}</Label>
          <Textarea id={`${formId}-comment`} value={comment} onChange={(e) => setComment(e.target.value)} {...errProps(errors, "comment", `${formId}-comment`)} />
          <FieldError id={`${formId}-comment-error`} message={errors.comment} />
        </div>
      </form>
    </FormModal>
  );
}

function PaymentModal({ expenseId, amount, currency, open, onClose, onDone }: { expenseId: string; amount: string; currency: string; open: boolean; onClose: () => void; onDone: (d?: ExpenseDetail) => void }) {
  const { busy, submit } = useFinanceSubmit();
  const refs = useReferentials();
  const today = new Date().toISOString().slice(0, 10);
  const [paidOn, setPaidOn] = useState(today);
  const [means, setMeans] = useState("VIREMENT");
  const [accountId, setAccountId] = useState("");
  const [reference, setReference] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  return (
    <FormModal open={open} onClose={onClose} formId="pay-form" title="Saisir le paiement" description={`Dépense de ${formatMoney(amount, currency)}.`} submitLabel="Enregistrer le paiement" busy={busy}>
      <form
        id="pay-form"
        className="grid gap-3 sm:grid-cols-2"
        noValidate
        onSubmit={async (ev) => {
          ev.preventDefault();
          const e = zodErrors(paymentSchema, { paidOn, accountId, reference });
          setErrors(e);
          if (Object.keys(e).length > 0) return;
          const res = await submit(() => apiClient.post<ExpenseDetail>(`/finances/depenses/${expenseId}/paiement`, { paidOn, means, accountId, reference }), "Paiement enregistré");
          if (res) {
            onClose();
            onDone(res.data);
          }
        }}
      >
        <div className="sm:col-span-2">
          <NoPaymentNotice>Vous saisissez un paiement déjà effectué (virement, Mobile Money, chèque ou espèces).</NoPaymentNotice>
        </div>
        <div>
          <Label htmlFor="pay-date">Date du paiement</Label>
          <Input id="pay-date" type="date" max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} {...errProps(errors, "paidOn", "pay-date")} />
          <FieldError id="pay-date-error" message={errors.paidOn} />
        </div>
        <div>
          <Label htmlFor="pay-means">Moyen utilisé</Label>
          <Select id="pay-means" value={means} onChange={(e) => setMeans(e.target.value)}>
            {Object.entries(MEANS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="pay-account">Compte débité</Label>
          <Select id="pay-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} {...errProps(errors, "accountId", "pay-account")}>
            <option value="">Choisir…</option>
            {(refs.data?.accounts ?? []).map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.code} · {acc.name} ({acc.currency})
              </option>
            ))}
          </Select>
          <FieldError id="pay-account-error" message={errors.accountId} />
          <AnnexError query={refs} message="La liste des comptes n'a pas pu être chargée." />
        </div>
        <div>
          <Label htmlFor="pay-ref">Référence de l&apos;opération</Label>
          <Input id="pay-ref" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={120} {...errProps(errors, "reference", "pay-ref")} />
          <FieldError id="pay-ref-error" message={errors.reference} />
        </div>
      </form>
    </FormModal>
  );
}

function ReverseModal({ expenseId, open, onClose, onDone }: { expenseId: string; open: boolean; onClose: () => void; onDone: (d?: ExpenseDetail) => void }) {
  const { busy, submit } = useFinanceSubmit();
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  return (
    <FormModal open={open} onClose={onClose} formId="reverse-form" title="Contre-passer le paiement" description="Correction d'une erreur par écriture inverse : le paiement d'origine reste visible." submitLabel="Contre-passer" submitVariant="danger" busy={busy} size="sm">
      <form
        id="reverse-form"
        className="space-y-3"
        noValidate
        onSubmit={async (ev) => {
          ev.preventDefault();
          const e = zodErrors(reversalSchema, { reason });
          setErrors(e);
          if (Object.keys(e).length > 0) return;
          const res = await submit(() => apiClient.post<ExpenseDetail>(`/finances/depenses/${expenseId}/contrepassation`, { reason: reason.trim() }), "Paiement contre-passé");
          if (res) {
            onClose();
            onDone(res.data);
          }
        }}
      >
        <NoPaymentNotice>La contre-passation corrige une saisie ; la plateforme ne restitue aucun argent.</NoPaymentNotice>
        <div>
          <Label htmlFor="reverse-reason">Motif (obligatoire)</Label>
          <Textarea id="reverse-reason" value={reason} onChange={(e) => setReason(e.target.value)} {...errProps(errors, "reason", "reverse-reason")} />
          <FieldError id="reverse-reason-error" message={errors.reason} />
        </div>
      </form>
    </FormModal>
  );
}

const STEP_STYLE: Record<CircuitState, string> = {
  done: "border-success bg-success/10 text-foreground",
  current: "border-primary bg-primary-50 text-foreground font-semibold",
  todo: "border-border text-muted-foreground",
  rejected: "border-danger bg-danger/5 text-danger font-semibold",
};
const STEP_STATE_LABEL: Record<CircuitState, string> = { done: "fait", current: "en cours", todo: "à venir", rejected: "rejetée" };

function CircuitTimeline({ status, needsSecondSignature }: { status: string; needsSecondSignature: boolean }) {
  return (
    <ol className="mb-4 flex flex-wrap gap-2 text-xs" aria-label="Étapes du circuit" data-testid="expense-circuit">
      {circuitSteps(status, needsSecondSignature).map((s) => (
        <li key={s.key} className={`rounded-full border px-3 py-1 ${STEP_STYLE[s.state]}`} aria-current={s.state === "current" ? "step" : undefined}>
          {s.label} <span className="font-normal">({STEP_STATE_LABEL[s.state]})</span>
        </li>
      ))}
    </ol>
  );
}
