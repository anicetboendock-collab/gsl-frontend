"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import { MEANS_LABEL, formatMoney, useReferentials, type ExpenseDetail } from "@/lib/finance";
import {
  commitBeneficiarySchema,
  commitExpenseSchema,
  commitImputationSchema,
  normalizeAmount,
  payloadAmount,
  receiptWhatSchema,
  receiptWhereSchema,
  validateImportFile,
  validatePieceFile,
  zodErrors,
  type FieldErrors,
} from "@/lib/finance-forms";
import { Button } from "@/components/ui/button";
import { FieldError, HelpText, Input, Label, Select } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { uploadPiece } from "@/components/finance/expense-detail";
import { FormModal, NoPaymentNotice, errProps, useFinanceSubmit } from "@/components/finance/modals";

/** Libellé de l'unique référentiel utilisé par les listes (chargement et erreur visibles dans la modale). */
function RefsHint({ loading, failed }: { loading: boolean; failed: boolean }) {
  if (loading) return <p className="text-sm text-muted-foreground" role="status">Chargement des listes (conventions, lignes, comptes)…</p>;
  if (failed) return <p className="text-sm text-danger" role="alert">Les listes de référence sont indisponibles : réessayez dans un instant.</p>;
  return null;
}

/**
 * Engagement d'une dépense en trois étapes (imputation, dépense, bénéficiaire et récapitulatif).
 * Gestion financière : toute ligne ; chef de projet : lignes de son projet (filtrées par le serveur).
 * L'engagement ne paie rien : il réserve la ligne budgétaire et ouvre le circuit de validation.
 */
export function CommitExpenseModal({ basePath, open, onClose }: { basePath: string; open: boolean; onClose: () => void }) {
  const refs = useReferentials();
  const router = useRouter();
  const { busy, submit } = useFinanceSubmit();
  const [conventionId, setConventionId] = useState("");
  const [lineId, setLineId] = useState("");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("");
  const [means, setMeans] = useState("VIREMENT");
  const [beneficiary, setBeneficiary] = useState("");
  const [offers, setOffers] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const lines = useMemo(() => (refs.data?.lines ?? []).filter((l) => !conventionId || l.conventionId === conventionId), [refs.data, conventionId]);
  const line = lines.find((l) => l.id === lineId);
  const effectiveCurrency = currency || line?.currency || "USD";

  const check = (schema: Parameters<typeof zodErrors>[0], values: unknown) => {
    const e = zodErrors(schema, values);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  function reset() {
    setConventionId("");
    setLineId("");
    setLabel("");
    setAmount("");
    setCurrency("");
    setMeans("VIREMENT");
    setBeneficiary("");
    setOffers("");
    setErrors({});
  }

  async function send() {
    const res = await submit(
      () =>
        apiClient.post<ExpenseDetail>("/finances/depenses", {
          budgetLineId: lineId,
          label: label.trim(),
          amount: payloadAmount(amount),
          currency: effectiveCurrency,
          paymentMeans: means,
          beneficiaryLabel: beneficiary,
          competitionOffers: offers ? Number(offers) : null,
        }),
      "Dépense engagée",
    );
    if (res?.data) {
      reset();
      onClose();
      router.push(`${basePath}/${res.data.id}`);
    }
  }

  return (
    <MultiStepModal
      open={open}
      onClose={onClose}
      size="lg"
      title="Engager une dépense"
      description="Contrôles automatiques : disponibilité de la ligne, plafond des espèces, taux BCC du jour. L'engagement ne paie rien."
      submitLabel="Engager la dépense"
      submitting={busy}
      onSubmit={send}
      steps={[
        {
          id: "imputation",
          label: "Imputation",
          validate: () => check(commitImputationSchema, { budgetLineId: lineId }),
          content: (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <RefsHint loading={refs.isLoading} failed={!!refs.error} />
              </div>
              <div>
                <Label htmlFor="commit-conv">Convention</Label>
                <Select id="commit-conv" value={conventionId} onChange={(e) => (setConventionId(e.target.value), setLineId(""))}>
                  <option value="">Toutes</option>
                  {(refs.data?.conventions ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.reference} · {c.partner.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="commit-line">Ligne budgétaire</Label>
                <Select id="commit-line" value={lineId} onChange={(e) => setLineId(e.target.value)} {...errProps(errors, "budgetLineId", "commit-line")}>
                  <option value="">Choisir…</option>
                  {lines.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} · {l.label} ({l.currency})
                    </option>
                  ))}
                </Select>
                <FieldError id="commit-line-error" message={errors.budgetLineId} />
                {lines.length === 0 && !refs.isLoading && <HelpText>Aucune ligne budgétaire disponible pour ce périmètre.</HelpText>}
              </div>
            </div>
          ),
        },
        {
          id: "depense",
          label: "Dépense",
          validate: () => check(commitExpenseSchema, { label, amount }),
          content: (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="commit-label">Objet</Label>
                <Input id="commit-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={240} {...errProps(errors, "label", "commit-label")} />
                <FieldError id="commit-label-error" message={errors.label} />
              </div>
              <div>
                <Label htmlFor="commit-amount">Montant</Label>
                <Input id="commit-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} {...errProps(errors, "amount", "commit-amount")} />
                <FieldError id="commit-amount-error" message={errors.amount} />
              </div>
              <div>
                <Label htmlFor="commit-currency">Devise d&apos;origine</Label>
                <Select id="commit-currency" value={effectiveCurrency} onChange={(e) => setCurrency(e.target.value)}>
                  <option value="USD">USD</option>
                  <option value="CDF">CDF</option>
                </Select>
                <HelpText>La contre-valeur au taux BCC du jour est calculée et conservée.</HelpText>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="commit-means">Moyen de paiement prévu</Label>
                <Select id="commit-means" value={means} onChange={(e) => setMeans(e.target.value)}>
                  {Object.entries(MEANS_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
                <HelpText>Moyen prévu seulement : le paiement sera saisi plus tard, une fois effectué ailleurs.</HelpText>
              </div>
            </div>
          ),
        },
        {
          id: "beneficiaire",
          label: "Bénéficiaire et récapitulatif",
          validate: () => check(commitBeneficiarySchema, { beneficiary, offers }),
          content: (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="commit-beneficiary">Fournisseur ou bénéficiaire (jamais montré au partenaire)</Label>
                  <Input id="commit-beneficiary" value={beneficiary} onChange={(e) => setBeneficiary(e.target.value)} maxLength={200} {...errProps(errors, "beneficiary", "commit-beneficiary")} />
                  <FieldError id="commit-beneficiary-error" message={errors.beneficiary} />
                </div>
                <div>
                  <Label htmlFor="commit-offers">Offres reçues (mise en concurrence)</Label>
                  <Input id="commit-offers" inputMode="numeric" value={offers} onChange={(e) => setOffers(e.target.value.replace(/\D/g, ""))} {...errProps(errors, "offers", "commit-offers")} />
                  <FieldError id="commit-offers-error" message={errors.offers} />
                </div>
              </div>
              <dl className="grid gap-2 rounded-lg border border-border bg-surface-muted/50 p-3 text-sm sm:grid-cols-2" aria-label="Récapitulatif de l'engagement">
                <div>
                  <dt className="text-xs text-muted-foreground">Ligne</dt>
                  <dd>{line ? `${line.code} · ${line.label}` : "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Montant</dt>
                  <dd className="tabular-nums">{formatMoney(normalizeAmount(amount), effectiveCurrency)}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Objet</dt>
                  <dd>{label || "-"}</dd>
                </div>
              </dl>
            </div>
          ),
        },
      ]}
    />
  );
}

/** Bouton + modale d'engagement. */
export function CommitExpenseLauncher({ basePath }: { basePath: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Engager une dépense</Button>
      <CommitExpenseModal basePath={basePath} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Saisie d'un versement reçu (deux étapes) : c'est l'enregistrement d'un virement déjà arrivé, avec sa preuve. */
export function ReceiptModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const refs = useReferentials();
  const { busy, submit } = useFinanceSubmit();
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ conventionId: "", accountId: "", receivedOn: today, amount: "", currency: "USD", label: "", payerReference: "" });
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function send() {
    const fileError = validatePieceFile(file);
    if (fileError || !file) {
      setErrors({ proof: fileError ?? "Joignez une preuve." });
      return;
    }
    const res = await submit(async () => {
      const proofDocumentId = await uploadPiece(file);
      return apiClient.post("/finances/recettes", { ...form, amount: payloadAmount(form.amount), proofDocumentId });
    }, "Versement enregistré");
    if (res) {
      setForm({ conventionId: "", accountId: "", receivedOn: today, amount: "", currency: "USD", label: "", payerReference: "" });
      setFile(null);
      setErrors({});
      onClose();
    }
  }

  const check = (schema: Parameters<typeof zodErrors>[0], values: unknown) => {
    const e = zodErrors(schema, values);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  return (
    <MultiStepModal
      open={open}
      onClose={onClose}
      title="Saisir un versement reçu"
      description="Enregistrement d'un versement déjà arrivé sur un compte, avec sa preuve."
      submitLabel="Enregistrer le versement"
      submitting={busy}
      onSubmit={send}
      steps={[
        {
          id: "ou",
          label: "Convention et compte",
          validate: () => check(receiptWhereSchema, form),
          content: (
            <div className="space-y-3">
              <NoPaymentNotice>Vous saisissez un virement déjà reçu sur un compte.</NoPaymentNotice>
              <RefsHint loading={refs.isLoading} failed={!!refs.error} />
              <div>
                <Label htmlFor="rec-conv">Convention</Label>
                <Select id="rec-conv" value={form.conventionId} onChange={set("conventionId")} {...errProps(errors, "conventionId", "rec-conv")}>
                  <option value="">Choisir…</option>
                  {(refs.data?.conventions ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.reference} · {c.partner.name}
                    </option>
                  ))}
                </Select>
                <FieldError id="rec-conv-error" message={errors.conventionId} />
              </div>
              <div>
                <Label htmlFor="rec-account">Compte crédité</Label>
                <Select id="rec-account" value={form.accountId} onChange={set("accountId")} {...errProps(errors, "accountId", "rec-account")}>
                  <option value="">Choisir…</option>
                  {(refs.data?.accounts ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} · {a.name}
                    </option>
                  ))}
                </Select>
                <FieldError id="rec-account-error" message={errors.accountId} />
              </div>
              <div>
                <Label htmlFor="rec-date">Date de réception</Label>
                <Input id="rec-date" type="date" max={today} value={form.receivedOn} onChange={set("receivedOn")} {...errProps(errors, "receivedOn", "rec-date")} />
                <FieldError id="rec-date-error" message={errors.receivedOn} />
              </div>
            </div>
          ),
        },
        {
          id: "montant",
          label: "Montant et preuve",
          validate: () => {
            const ok = check(receiptWhatSchema, form);
            const proof = validatePieceFile(file);
            if (proof) setErrors((e) => ({ ...e, proof }));
            return ok && !proof;
          },
          content: (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid grid-cols-[1fr_auto] gap-2 sm:col-span-2">
                <div>
                  <Label htmlFor="rec-amount">Montant</Label>
                  <Input id="rec-amount" inputMode="decimal" value={form.amount} onChange={set("amount")} {...errProps(errors, "amount", "rec-amount")} />
                  <FieldError id="rec-amount-error" message={errors.amount} />
                </div>
                <div>
                  <Label htmlFor="rec-currency">Devise</Label>
                  <Select id="rec-currency" value={form.currency} onChange={set("currency")}>
                    <option value="USD">USD</option>
                    <option value="CDF">CDF</option>
                  </Select>
                </div>
              </div>
              <div>
                <Label htmlFor="rec-label">Libellé</Label>
                <Input id="rec-label" value={form.label} onChange={set("label")} {...errProps(errors, "label", "rec-label")} />
                <FieldError id="rec-label-error" message={errors.label} />
              </div>
              <div>
                <Label htmlFor="rec-ref">Référence du virement</Label>
                <Input id="rec-ref" value={form.payerReference} onChange={set("payerReference")} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="rec-proof">Preuve du versement (PDF ou image, obligatoire)</Label>
                <Input id="rec-proof" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} {...errProps(errors, "proof", "rec-proof")} />
                <FieldError id="rec-proof-error" message={errors.proof} />
              </div>
            </div>
          ),
        },
      ]}
    />
  );
}

/** Import d'un fichier (relevé bancaire ou Mobile Money, ou journal du logiciel comptable), en modale. */
export function FileImportModal({ kind, open, onClose }: { kind: "releve" | "comptabilite"; open: boolean; onClose: () => void }) {
  const refs = useReferentials();
  const { busy, submit } = useFinanceSubmit();
  const [file, setFile] = useState<File | null>(null);
  const [accountId, setAccountId] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const id = `import-${kind}`;
  return (
    <FormModal
      open={open}
      onClose={onClose}
      formId={`${id}-form`}
      title={kind === "releve" ? "Importer un relevé" : "Importer le journal comptable"}
      description={kind === "releve" ? "Relevé bancaire ou Mobile Money : les lignes sont à affecter ensuite à une convention." : "Journal exporté par le logiciel comptable (données de démonstration : EXEMPLE)."}
      submitLabel="Importer"
      busy={busy}
      size="sm"
    >
      <form
        id={`${id}-form`}
        className="space-y-3"
        noValidate
        onSubmit={async (ev) => {
          ev.preventDefault();
          const e: FieldErrors = {};
          const fileError = validateImportFile(file);
          if (fileError) e.file = fileError;
          if (kind === "releve" && !accountId) e.account = "Choisissez le compte concerné.";
          setErrors(e);
          if (Object.keys(e).length > 0 || !file) return;
          const form = new FormData();
          form.append("file", file);
          if (kind === "releve") form.append("account_id", accountId);
          const res = await submit(() => apiClient.upload(kind === "releve" ? "/finances/releves" : "/finances/comptabilite/import", form), "Fichier importé");
          if (res) {
            setFile(null);
            onClose();
          }
        }}
      >
        {kind === "releve" && (
          <div>
            <Label htmlFor={`${id}-account`}>Compte</Label>
            <Select id={`${id}-account`} value={accountId} onChange={(e) => setAccountId(e.target.value)} {...errProps(errors, "account", `${id}-account`)}>
              <option value="">Choisir…</option>
              {(refs.data?.accounts ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} · {a.name}
                </option>
              ))}
            </Select>
            <FieldError id={`${id}-account-error`} message={errors.account} />
          </div>
        )}
        <div>
          <Label htmlFor={`${id}-file`}>Fichier CSV ou Excel (5 Mo au plus)</Label>
          <Input id={`${id}-file`} type="file" accept=".csv,.xlsx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} {...errProps(errors, "file", `${id}-file`)} />
          <FieldError id={`${id}-file-error`} message={errors.file} />
        </div>
      </form>
    </FormModal>
  );
}
