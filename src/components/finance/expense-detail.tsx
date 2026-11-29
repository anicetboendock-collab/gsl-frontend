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
  financeError,
  formatDate,
  formatDateTime,
  formatMoney,
  useReferentials,
  type ExpenseDetail,
} from "@/lib/finance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { ErrorBlock, LoadingBlock, PageHeader, Section, StatusBadge } from "@/components/finance/common";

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

  if (query.isLoading) return <LoadingBlock />;
  if (query.error || !query.data) return <ErrorBlock error={query.error} />;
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
        {e.rejectionReason && <p className="mt-3 text-sm text-danger">Motif du rejet : {e.rejectionReason}</p>}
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
        {a?.canAttach && <AttachForm expenseId={e.id} onDone={refresh} />}
      </Section>

      <Section title="Circuit de validation">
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
        {a?.canValidate && <ValidationForm expenseId={e.id} second={e.status === "A_CONTRESIGNER"} onDone={refresh} />}
      </Section>

      <Section title="Paiement">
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
        {a?.canPay && <PaymentForm expenseId={e.id} currency={e.currency} onDone={refresh} />}
        {a?.canReverse && <ReverseForm expenseId={e.id} onDone={refresh} />}
      </Section>
    </div>
  );
}

function useAction(onDone: (data?: ExpenseDetail) => void) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  async function run(call: () => Promise<{ data?: ExpenseDetail }>, success: string) {
    setBusy(true);
    try {
      const res = await call();
      push({ title: success, variant: "success" });
      onDone(res.data);
    } catch (error) {
      push({ title: "Opération refusée", description: financeError(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}

function AttachForm({ expenseId, onDone }: { expenseId: string; onDone: (d?: ExpenseDetail) => void }) {
  const { busy, run } = useAction(onDone);
  const [kind, setKind] = useState("FACTURE");
  const [file, setFile] = useState<File | null>(null);
  return (
    <form
      className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!file) return;
        void run(async () => {
          const documentId = await uploadPiece(file);
          return apiClient.post<ExpenseDetail>(`/finances/depenses/${expenseId}/pieces`, { documentId, kind });
        }, "Pièce rattachée");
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
        <Input id="piece-file" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </div>
      <Button type="submit" loading={busy} disabled={!file}>
        Rattacher
      </Button>
    </form>
  );
}

function ValidationForm({ expenseId, second, onDone }: { expenseId: string; second: boolean; onDone: (d?: ExpenseDetail) => void }) {
  const { busy, run } = useAction(onDone);
  const [declared, setDeclared] = useState<"" | "none" | "interest">("");
  const [statement, setStatement] = useState("");
  const [comment, setComment] = useState("");
  const submit = (decision: "APPROVE" | "REJECT") =>
    run(
      () =>
        apiClient.post<ExpenseDetail>(`/finances/depenses/${expenseId}/validation`, {
          decision,
          comment,
          conflictOfInterest: declared ? { noConflict: declared === "none", statement } : undefined,
        }),
      decision === "APPROVE" ? (second ? "Seconde signature enregistrée" : "Dépense validée") : "Dépense rejetée",
    );
  return (
    <div className="mt-4 space-y-3 border-t border-border pt-4">
      <fieldset>
        <legend className="text-sm font-medium text-foreground">Déclaration de conflit d&apos;intérêts (obligatoire)</legend>
        <label className="mt-2 flex items-start gap-2 text-sm">
          <input type="radio" name="coi" className="mt-1" checked={declared === "none"} onChange={() => setDeclared("none")} />
          Je déclare n&apos;avoir aucun intérêt personnel, familial ou financier dans cette dépense.
        </label>
        <label className="mt-1 flex items-start gap-2 text-sm">
          <input type="radio" name="coi" className="mt-1" checked={declared === "interest"} onChange={() => setDeclared("interest")} />
          J&apos;ai un intérêt dans cette dépense (je ne participerai pas à sa décision).
        </label>
        {declared === "interest" && (
          <Textarea className="mt-2" aria-label="Nature de l'intérêt" value={statement} onChange={(e) => setStatement(e.target.value)} placeholder="Nature de l'intérêt" />
        )}
      </fieldset>
      <div>
        <Label htmlFor="validation-comment">Commentaire (obligatoire en cas de rejet)</Label>
        <Textarea id="validation-comment" value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void submit("APPROVE")} loading={busy} disabled={!declared}>
          {second ? "Contresigner" : "Valider"}
        </Button>
        <Button variant="outline" onClick={() => void submit("REJECT")} loading={busy} disabled={!declared}>
          Rejeter
        </Button>
      </div>
    </div>
  );
}

function PaymentForm({ expenseId, currency, onDone }: { expenseId: string; currency: string; onDone: (d?: ExpenseDetail) => void }) {
  const { busy, run } = useAction(onDone);
  const refs = useReferentials();
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [means, setMeans] = useState("VIREMENT");
  const [accountId, setAccountId] = useState("");
  const [reference, setReference] = useState("");
  return (
    <form
      className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        void run(() => apiClient.post<ExpenseDetail>(`/finances/depenses/${expenseId}/paiement`, { paidOn, means, accountId, reference }), "Paiement enregistré");
      }}
    >
      <div>
        <Label htmlFor="pay-date">Date</Label>
        <Input id="pay-date" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} required />
      </div>
      <div>
        <Label htmlFor="pay-means">Moyen</Label>
        <Select id="pay-means" value={means} onChange={(e) => setMeans(e.target.value)}>
          {Object.entries(MEANS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="pay-account">Compte</Label>
        <Select id="pay-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
          <option value="">Choisir…</option>
          {(refs.data?.accounts ?? []).map((acc) => (
            <option key={acc.id} value={acc.id}>
              {acc.code} · {acc.name} ({acc.currency})
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="pay-ref">Référence</Label>
        <Input id="pay-ref" value={reference} onChange={(e) => setReference(e.target.value)} />
      </div>
      <div className="sm:col-span-2 lg:col-span-4">
        <Button type="submit" loading={busy} disabled={!accountId}>
          Payer ({currency})
        </Button>
      </div>
    </form>
  );
}

function ReverseForm({ expenseId, onDone }: { expenseId: string; onDone: (d?: ExpenseDetail) => void }) {
  const { busy, run } = useAction(onDone);
  const [reason, setReason] = useState("");
  return (
    <form
      className="mt-4 space-y-2 border-t border-border pt-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        void run(() => apiClient.post<ExpenseDetail>(`/finances/depenses/${expenseId}/contrepassation`, { reason }), "Paiement contre-passé");
      }}
    >
      <Label htmlFor="reverse-reason">Corriger une erreur : contre-passation (écriture inverse)</Label>
      <Textarea id="reverse-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif obligatoire" />
      <Button type="submit" variant="danger" loading={busy} disabled={!reason.trim()}>
        Contre-passer le paiement
      </Button>
    </form>
  );
}
