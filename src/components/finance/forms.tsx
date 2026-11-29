"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import { MEANS_LABEL, financeError, useReferentials, type ExpenseDetail } from "@/lib/finance";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, HelpText } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { uploadPiece } from "@/components/finance/expense-detail";

function useSubmit() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function submit<T>(call: () => Promise<T>, success: string): Promise<T | null> {
    setBusy(true);
    try {
      const res = await call();
      push({ title: success, variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["finances"] });
      return res;
    } catch (error) {
      push({ title: "Opération refusée", description: financeError(error), variant: "error" });
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, submit };
}

/** Engagement d'une depense : gestion financiere (toute ligne) ou chef de projet (lignes de son projet, filtrees par le serveur). */
export function CommitExpenseForm({ basePath }: { basePath: string }) {
  const refs = useReferentials();
  const router = useRouter();
  const { busy, submit } = useSubmit();
  const [conventionId, setConventionId] = useState("");
  const [lineId, setLineId] = useState("");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("");
  const [means, setMeans] = useState("VIREMENT");
  const [beneficiary, setBeneficiary] = useState("");
  const [offers, setOffers] = useState("");
  const lines = useMemo(() => (refs.data?.lines ?? []).filter((l) => !conventionId || l.conventionId === conventionId), [refs.data, conventionId]);
  const line = lines.find((l) => l.id === lineId);

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(ev) => {
        ev.preventDefault();
        void submit(
          () =>
            apiClient.post<ExpenseDetail>("/finances/depenses", {
              budgetLineId: lineId,
              label,
              amount,
              currency: currency || line?.currency,
              paymentMeans: means,
              beneficiaryLabel: beneficiary,
              competitionOffers: offers ? Number(offers) : null,
            }),
          "Dépense engagée",
        ).then((res) => {
          if (res?.data) router.push(`${basePath}/${res.data.id}`);
        });
      }}
    >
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
        <Select id="commit-line" value={lineId} onChange={(e) => setLineId(e.target.value)} required>
          <option value="">Choisir…</option>
          {lines.map((l) => (
            <option key={l.id} value={l.id}>
              {l.code} · {l.label} ({l.currency})
            </option>
          ))}
        </Select>
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="commit-label">Objet</Label>
        <Input id="commit-label" value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={240} />
      </div>
      <div>
        <Label htmlFor="commit-amount">Montant</Label>
        <Input id="commit-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(",", "."))} required />
      </div>
      <div>
        <Label htmlFor="commit-currency">Devise d&apos;origine</Label>
        <Select id="commit-currency" value={currency || line?.currency || "USD"} onChange={(e) => setCurrency(e.target.value)}>
          <option value="USD">USD</option>
          <option value="CDF">CDF</option>
        </Select>
        <HelpText>La contre-valeur au taux BCC du jour est calculée et conservée.</HelpText>
      </div>
      <div>
        <Label htmlFor="commit-means">Moyen de paiement prévu</Label>
        <Select id="commit-means" value={means} onChange={(e) => setMeans(e.target.value)}>
          {Object.entries(MEANS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="commit-offers">Offres reçues (mise en concurrence)</Label>
        <Input id="commit-offers" inputMode="numeric" value={offers} onChange={(e) => setOffers(e.target.value.replace(/\D/g, ""))} />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="commit-beneficiary">Fournisseur ou bénéficiaire (jamais montré au partenaire)</Label>
        <Input id="commit-beneficiary" value={beneficiary} onChange={(e) => setBeneficiary(e.target.value)} maxLength={200} />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" loading={busy} disabled={!lineId || !label || !amount}>
          Engager la dépense
        </Button>
      </div>
    </form>
  );
}

export function ReceiptForm() {
  const refs = useReferentials();
  const { busy, submit } = useSubmit();
  const [form, setForm] = useState({ conventionId: "", accountId: "", receivedOn: new Date().toISOString().slice(0, 10), amount: "", currency: "USD", label: "", payerReference: "" });
  const [file, setFile] = useState<File | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!file) return;
        void submit(async () => {
          const proofDocumentId = await uploadPiece(file);
          return apiClient.post("/finances/recettes", { ...form, proofDocumentId });
        }, "Versement enregistré");
      }}
    >
      <div>
        <Label htmlFor="rec-conv">Convention</Label>
        <Select id="rec-conv" value={form.conventionId} onChange={set("conventionId")} required>
          <option value="">Choisir…</option>
          {(refs.data?.conventions ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.reference} · {c.partner.name}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="rec-account">Compte crédité</Label>
        <Select id="rec-account" value={form.accountId} onChange={set("accountId")} required>
          <option value="">Choisir…</option>
          {(refs.data?.accounts ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.code} · {a.name}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="rec-date">Date de réception</Label>
        <Input id="rec-date" type="date" value={form.receivedOn} onChange={set("receivedOn")} required />
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <Label htmlFor="rec-amount">Montant</Label>
          <Input id="rec-amount" inputMode="decimal" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value.replace(",", ".") }))} required />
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
        <Input id="rec-label" value={form.label} onChange={set("label")} required />
      </div>
      <div>
        <Label htmlFor="rec-ref">Référence du virement</Label>
        <Input id="rec-ref" value={form.payerReference} onChange={set("payerReference")} />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="rec-proof">Preuve du versement (PDF ou image, obligatoire)</Label>
        <Input id="rec-proof" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} required />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" loading={busy} disabled={!file}>
          Enregistrer le versement
        </Button>
      </div>
    </form>
  );
}

/** Import d'un fichier (releve bancaire ou Mobile Money, ou journal du logiciel comptable). */
export function FileImportForm({ kind }: { kind: "releve" | "comptabilite" }) {
  const refs = useReferentials();
  const { busy, submit } = useSubmit();
  const [file, setFile] = useState<File | null>(null);
  const [accountId, setAccountId] = useState("");
  const id = `import-${kind}`;
  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!file) return;
        const form = new FormData();
        form.append("file", file);
        if (kind === "releve") form.append("account_id", accountId);
        void submit(() => apiClient.upload(kind === "releve" ? "/finances/releves" : "/finances/comptabilite/import", form), "Fichier importé");
      }}
    >
      {kind === "releve" && (
        <div>
          <Label htmlFor={`${id}-account`}>Compte</Label>
          <Select id={`${id}-account`} value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
            <option value="">Choisir…</option>
            {(refs.data?.accounts ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} · {a.name}
              </option>
            ))}
          </Select>
        </div>
      )}
      <div className={kind === "releve" ? "" : "sm:col-span-2"}>
        <Label htmlFor={`${id}-file`}>Fichier CSV ou Excel (5 Mo au plus)</Label>
        <Input id={`${id}-file`} type="file" accept=".csv,.xlsx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} required />
      </div>
      <Button type="submit" loading={busy} disabled={!file || (kind === "releve" && !accountId)}>
        Importer
      </Button>
    </form>
  );
}
