"use client";

import { useEffect, useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Ban, CheckCircle2, Gavel, History, Pencil, Plus, Save, Trash2, Wallet } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import {
  DELIVERABLE_TYPES,
  FOLLOWUP_STATUS,
  STATUS_ACTIONS,
  formatMoney,
  type Deliverable,
  type DeliverableType,
  type FollowUpDetail,
  type FollowUpStatus,
  type OfficerIndicators,
  type Payment,
} from "@/lib/followup";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { canShowAmounts, validateDecision, type DecisionOutcome } from "@/lib/followup-logic";
import { AnnexError } from "@/components/admin-programme/kit";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

type OnChange = (detail: FollowUpDetail) => void;

async function uploadFile(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("confidentiality", "CONFIDENTIAL");
  return (await apiClient.upload<{ id: string }>("/documents", form)).data!.id;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

// --- Fiche du dossier -----------------------------------------------------------------------------------------

/** Fiche : projet, financeur, montant, tuteur, dates et convention. Montant, devise, financeur et convention figes apres signature. */
export function FicheForm({ followUp, onChange }: { followUp: FollowUpDetail; onChange: OnChange }) {
  const { push } = useToast();
  const signed = followUp.status !== "EN_PREPARATION";
  const closed = followUp.status === "TERMINE" || followUp.status === "ABANDONNE";
  const initial = () => ({
    projectTitle: followUp.projectTitle,
    technicalObjective: followUp.technicalObjective ?? "",
    funderKind: followUp.funder.kind,
    totalAmount: followUp.totalAmount ?? "0",
    currency: followUp.currency ?? "USD",
    tutorName: followUp.tutor?.fullName ?? "",
    tutorEmail: followUp.tutor?.email ?? "",
    startDate: followUp.startDate ?? "",
    plannedEndDate: followUp.plannedEndDate ?? "",
    conventionReference: followUp.convention.reference ?? "",
    conventionSignedAt: followUp.convention.signedAt ?? "",
    amountsVisibleToSupervision: Boolean(followUp.amountsVisibleToSupervision),
    tutorValidationRequired: followUp.tutorValidationRequired,
    promotion: followUp.promotion ?? "",
    officerId: followUp.officer?.id ?? "",
    reason: "",
  });
  const officers = useQuery({
    queryKey: ["suivi-memoire", "indicateurs", ""],
    queryFn: async () => (await apiClient.get<OfficerIndicators>("/suivi-memoire/indicateurs")).data!,
    retry: false,
  });
  const [form, setForm] = useState(initial);
  const [convention, setConvention] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setForm(initial()), [followUp.id, followUp.status]);

  async function save() {
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        projectTitle: form.projectTitle.trim(),
        technicalObjective: form.technicalObjective.trim(),
        tutorName: form.tutorName.trim(),
        tutorEmail: form.tutorEmail.trim(),
        startDate: form.startDate || null,
        plannedEndDate: form.plannedEndDate || null,
        amountsVisibleToSupervision: form.amountsVisibleToSupervision,
        promotion: form.promotion.trim(),
        officerId: form.officerId || null,
      };
      if (!signed) {
        Object.assign(body, {
          funderKind: form.funderKind,
          totalAmount: form.totalAmount || "0",
          currency: form.currency,
          conventionReference: form.conventionReference.trim(),
          conventionSignedAt: form.conventionSignedAt || null,
          tutorValidationRequired: form.tutorValidationRequired,
        });
        if (convention) body.conventionDocumentId = await uploadFile(convention);
      } else {
        body.reason = form.reason.trim();
      }
      const res = await apiClient.patch<FollowUpDetail>(`/admin/suivis/${followUp.id}`, body);
      push({ variant: "success", title: "Fiche enregistrée" });
      setConvention(null);
      setOpen(false);
      onChange(res.data!);
    } catch (error) {
      push({ variant: "error", title: "Enregistrement impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  const set = (key: keyof ReturnType<typeof initial>) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm({ ...form, [key]: e.target.value });

  // Validation par étape : retourne vrai si l'on peut avancer.
  function fail(message: string | null): boolean {
    setStepError(message);
    return message === null;
  }
  const checkProject = () => {
    if (!form.projectTitle.trim()) return fail("Le titre du projet est obligatoire.");
    if (form.tutorEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.tutorEmail.trim())) return fail("L'e-mail du tuteur n'est pas valide.");
    if (form.startDate && form.plannedEndDate && form.plannedEndDate < form.startDate) return fail("La fin prévue précède le début du projet.");
    return fail(null);
  };
  const checkGrant = () => {
    if (!signed && !/^\d+([.,]\d{1,2})?$/.test((form.totalAmount || "0").trim())) return fail("Le montant total doit être un nombre positif (deux décimales au plus).");
    return fail(null);
  };
  const money = (amount: string | null | undefined) => formatMoney(amount, followUp.currency);

  const stepBody = (children: React.ReactNode) => (
    <fieldset disabled={closed} className="grid gap-4 md:grid-cols-2">
      {stepError && (
        <div className="md:col-span-2">
          <FieldError message={stepError} />
        </div>
      )}
      {children}
    </fieldset>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Fiche du dossier</CardTitle>
        <CardDescription>
          {signed
            ? "Convention signée : le montant, la devise, le financeur et la convention ne changent que par avenant au plan. Les autres ajustements sont historisés."
            : "Renseignez la convention tripartite et le montant de la bourse avant de marquer la convention signée."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4" data-testid="fiche-form">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">Projet</dt>
            <dd className="break-words text-foreground">{followUp.projectTitle}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">Financeur</dt>
            <dd className="text-foreground">{followUp.funder.kind === "COMPANY" ? "Entreprise du verrou" : "Programme"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">Montant total de la bourse</dt>
            <dd className="text-foreground">{money(followUp.totalAmount)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">Tuteur industriel</dt>
            <dd className="text-foreground">{followUp.tutor?.fullName || "Non renseigné"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">Convention</dt>
            <dd className="text-foreground">{followUp.convention.reference || "Référence non renseignée"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">Période</dt>
            <dd className="text-foreground">
              {followUp.startDate ? formatDate(followUp.startDate) : "-"} au {followUp.plannedEndDate ? formatDate(followUp.plannedEndDate) : "-"}
            </dd>
          </div>
        </dl>
        {closed ? (
          <p className="text-sm text-muted-foreground">Dossier clos : la fiche n&apos;est plus modifiable.</p>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setStepError(null);
              setOpen(true);
            }}
            data-testid="fiche-open"
          >
            <Pencil className="h-4 w-4" aria-hidden /> Modifier la fiche
          </Button>
        )}
      </CardContent>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title="Fiche du dossier"
        description="Projet, bourse et convention, puis visibilité des montants."
        submitLabel="Enregistrer la fiche"
        submitting={busy}
        onSubmit={save}
        steps={[
          {
            id: "projet",
            label: "Projet et tuteur",
            validate: checkProject,
            content: stepBody(
              <>
                <div className="min-w-0 md:col-span-2">
                  <Label htmlFor="fu-title">Titre du projet</Label>
                  <Input id="fu-title" value={form.projectTitle} onChange={set("projectTitle")} maxLength={300} required />
                </div>
                <div className="min-w-0 md:col-span-2">
                  <Label htmlFor="fu-objective">Objectif technique mesurable</Label>
                  <Textarea id="fu-objective" rows={2} value={form.technicalObjective} onChange={set("technicalObjective")} maxLength={5000} />
                </div>
                <div className="min-w-0">
                  <Label htmlFor="fu-tutor-name">Tuteur industriel</Label>
                  <Input id="fu-tutor-name" value={form.tutorName} onChange={set("tutorName")} maxLength={200} placeholder="Nom et fonction" />
                </div>
                <div className="min-w-0">
                  <Label htmlFor="fu-tutor-email">E-mail du tuteur</Label>
                  <Input id="fu-tutor-email" type="email" value={form.tutorEmail} onChange={set("tutorEmail")} />
                  <HelpText>
                    {COURRIEL_BRANCHE
                      ? "S'il a un compte entreprise, il donne son avis sur la plateforme ; sinon il est prévenu par e-mail."
                      : "S'il a un compte entreprise, il donne son avis sur la plateforme. Sinon, il n'est pas prévenu : l'envoi de courriels n'est pas encore actif."}
                  </HelpText>
                </div>
                <div className="min-w-0">
                  <Label htmlFor="fu-start">Début du projet</Label>
                  <Input id="fu-start" type="date" value={form.startDate} onChange={set("startDate")} />
                </div>
                <div className="min-w-0">
                  <Label htmlFor="fu-end">Fin prévue</Label>
                  <Input id="fu-end" type="date" value={form.plannedEndDate} onChange={set("plannedEndDate")} />
                </div>
              </>,
            ),
          },
          {
            id: "bourse",
            label: "Bourse et convention",
            validate: checkGrant,
            content: stepBody(
              <>
                <div className="min-w-0">
                  <Label htmlFor="fu-funder">Financeur</Label>
                  <Select id="fu-funder" value={form.funderKind} onChange={set("funderKind")} disabled={signed}>
                    <option value="COMPANY" disabled={!followUp.problem}>
                      Entreprise du verrou
                    </option>
                    <option value="PROGRAMME">Programme</option>
                  </Select>
                </div>
                <div className="grid min-w-0 grid-cols-[1fr_auto] gap-2">
                  <div className="min-w-0">
                    <Label htmlFor="fu-total">Montant total de la bourse</Label>
                    <Input id="fu-total" inputMode="decimal" value={form.totalAmount} onChange={set("totalAmount")} disabled={signed} />
                  </div>
                  <div>
                    <Label htmlFor="fu-currency">Devise</Label>
                    <Select id="fu-currency" value={form.currency} onChange={set("currency")} disabled={signed}>
                      <option value="USD">USD</option>
                      <option value="CDF">CDF</option>
                    </Select>
                  </div>
                </div>
                <div className="min-w-0">
                  <Label htmlFor="fu-conv-ref">Référence de la convention</Label>
                  <Input id="fu-conv-ref" value={form.conventionReference} onChange={set("conventionReference")} maxLength={80} disabled={signed} />
                </div>
                <div className="min-w-0">
                  <Label htmlFor="fu-conv-date">Date de signature</Label>
                  <Input id="fu-conv-date" type="date" value={form.conventionSignedAt} onChange={set("conventionSignedAt")} disabled={signed} />
                </div>
                {!signed && (
                  <div className="min-w-0 md:col-span-2">
                    <Label htmlFor="fu-conv-file">Convention signée (PDF)</Label>
                    <input
                      id="fu-conv-file"
                      type="file"
                      accept="application/pdf"
                      onChange={(e) => setConvention(e.target.files?.[0] ?? null)}
                      className="mt-1 block w-full min-w-0 text-sm"
                    />
                    <HelpText>
                      {followUp.convention.fileName ? `Fichier actuel : ${followUp.convention.fileName}. ` : ""}
                      Rangée telle quelle dans « Mes documents officiels » du boursier à la signature.
                    </HelpText>
                  </div>
                )}
                <label className="flex items-start gap-2 text-sm md:col-span-2">
                  <input
                    id="fu-tutor-validation"
                    type="checkbox"
                    className="mt-0.5 h-4 w-4"
                    checked={form.tutorValidationRequired}
                    disabled={signed}
                    onChange={(e) => setForm({ ...form, tutorValidationRequired: e.target.checked })}
                  />
                  <span>
                    La convention exige la validation du tuteur industriel pour chaque tranche
                    <span className="block text-xs text-muted-foreground">
                      Sinon, la validation du directeur de mémoire suffit. Figé par la signature de la convention.
                    </span>
                  </span>
                </label>
              </>,
            ),
          },
          {
            id: "suivi",
            label: "Suivi et visibilité",
            content: stepBody(
              <>
                <div className="min-w-0">
                  <Label htmlFor="fu-promotion">Promotion</Label>
                  <Input id="fu-promotion" value={form.promotion} onChange={set("promotion")} maxLength={20} placeholder="Ex. 2026" />
                </div>
                <div className="min-w-0">
                  <Label htmlFor="fu-officer">Responsable du suivi attitré</Label>
                  <Select id="fu-officer" value={form.officerId} onChange={set("officerId")}>
                    <option value="">Aucun (tous les responsables du suivi)</option>
                    {/* Responsable déjà désigné gardé affiché même si la liste manque. */}
                    {followUp.officer && !(officers.data?.facets.officers ?? []).some((o) => o.value === followUp.officer?.id) && (
                      <option value={followUp.officer.id}>{followUp.officer.fullName}</option>
                    )}
                    {(officers.data?.facets.officers ?? []).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                  <AnnexError query={officers} message="La liste des responsables du suivi n'a pas pu être chargée." />
                  <HelpText>S&apos;il est désigné, lui seul valide les tranches de ce projet (avec l&apos;administration).</HelpText>
                </div>
                <label className="flex items-start gap-2 text-sm md:col-span-2">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4"
                    checked={form.amountsVisibleToSupervision}
                    onChange={(e) => setForm({ ...form, amountsVisibleToSupervision: e.target.checked })}
                  />
                  <span>
                    Montrer les montants à l&apos;encadreur et au laboratoire d&apos;accueil
                    <span className="block text-xs text-muted-foreground">Par défaut, ils ne les voient pas (confidentialité de la bourse).</span>
                  </span>
                </label>
                {signed && (
                  <div className="min-w-0 md:col-span-2">
                    <Label htmlFor="fu-reason">Motif de l&apos;ajustement</Label>
                    <Input id="fu-reason" value={form.reason} onChange={set("reason")} maxLength={2000} placeholder="Ex. report de la fin du projet accepté par les trois parties" />
                  </div>
                )}
              </>,
            ),
          },
        ]}
      />
    </Card>
  );
}

// --- Plan de livrables -------------------------------------------------------------------------------------------

interface PlanRow {
  key: string;
  id?: string;
  type: DeliverableType;
  title: string;
  expectedContent: string;
  dueDate: string;
  trancheAmount: string;
  locked: boolean;
  decided: boolean;
}

function toRows(followUp: FollowUpDetail): PlanRow[] {
  return followUp.deliverables.map((d) => ({
    key: d.id,
    id: d.id,
    type: d.type,
    title: d.title,
    expectedContent: d.expectedContent ?? "",
    dueDate: d.dueDate,
    trancheAmount: d.trancheAmount ?? "0",
    locked: d.status === "VALIDE" || d.status === "REJETE" || Boolean(d.paymentRequest) || (d.payments?.length ?? 0) > 0,
    decided: d.status === "VALIDE" || d.status === "REJETE",
  }));
}

const cents = (value: string) => Math.round((Number(value.replace(",", ".")) || 0) * 100);

/** Plan de livrables : libre avant signature ; avenant motive ensuite. Aide au pourcentage, controle de la somme. */
export function PlanEditor({ followUp, onChange }: { followUp: FollowUpDetail; onChange: OnChange }) {
  const { push } = useToast();
  const signed = followUp.status !== "EN_PREPARATION";
  const closed = followUp.status === "TERMINE" || followUp.status === "ABANDONNE";
  const [rows, setRows] = useState<PlanRow[]>(() => toRows(followUp));
  const [total, setTotal] = useState(followUp.totalAmount ?? "0");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setRows(toRows(followUp));
    setTotal(followUp.totalAmount ?? "0");
  }, [followUp]);

  const totalCents = cents(total);
  const sumCents = rows.reduce((acc, r) => acc + cents(r.trancheAmount), 0);
  const balanced = totalCents > 0 && sumCents === totalCents;
  const pct = (r: PlanRow) => (totalCents ? Math.round((cents(r.trancheAmount) / totalCents) * 1000) / 10 : 0);
  const update = (key: string, patch: Partial<PlanRow>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function evenSplit() {
    const editable = rows.filter((r) => !r.locked);
    const lockedCents = rows.filter((r) => r.locked).reduce((acc, r) => acc + cents(r.trancheAmount), 0);
    const rest = totalCents - lockedCents;
    if (!editable.length || rest < 0) return;
    const share = Math.floor(rest / editable.length);
    let remainder = rest - share * editable.length;
    setRows(
      rows.map((r) => {
        if (r.locked) return r;
        const extra = remainder > 0 && r === editable[editable.length - 1] ? remainder : 0;
        if (extra) remainder = 0;
        return { ...r, trancheAmount: ((share + extra) / 100).toFixed(2) };
      }),
    );
  }

  async function save() {
    setBusy(true);
    try {
      const res = await apiClient.put<FollowUpDetail>(`/admin/suivis/${followUp.id}/plan`, {
        deliverables: rows.map((r) => ({
          ...(r.id ? { id: r.id } : {}),
          type: r.type,
          title: r.title.trim(),
          expectedContent: r.expectedContent.trim(),
          dueDate: r.dueDate,
          trancheAmount: (cents(r.trancheAmount) / 100).toFixed(2),
        })),
        ...(signed ? { totalAmount: (totalCents / 100).toFixed(2), reason: reason.trim() } : {}),
      });
      push({ variant: "success", title: signed ? "Avenant enregistré" : "Plan enregistré" });
      setReason("");
      setOpen(false);
      onChange(res.data!);
    } catch (error) {
      push({ variant: "error", title: "Plan non enregistré", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  const rowsOf = toRows(followUp);
  const planDisabled = busy || (signed && (!balanced || reason.trim().length < 5));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Plan de livrables et tranches</CardTitle>
        <CardDescription>
          Livrables minimaux du modèle D1 : plan de recherche, rapport à mi-parcours, mémoire, livrable technique. La répartition proposée (25 % chacun)
          est à valider par la direction. {signed ? "Après la signature, toute modification est un avenant motivé." : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {rowsOf.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="plan-summary">
            Aucun livrable défini pour l&apos;instant.
          </p>
        ) : (
          <ol className="divide-y divide-border rounded-xl border border-border" data-testid="plan-summary">
            {rowsOf.map((r, index) => (
              <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="min-w-0 break-words text-foreground">
                  {index + 1}. {r.title || "Sans intitulé"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {DELIVERABLE_TYPES.find((t) => t.value === r.type)?.label ?? r.type} · échéance {r.dueDate ? formatDate(r.dueDate) : "-"} ·{" "}
                  {formatMoney(r.trancheAmount, followUp.currency)}
                </span>
              </li>
            ))}
          </ol>
        )}
        {closed ? (
          <p className="text-sm text-muted-foreground">Dossier clos : le plan n&apos;est plus modifiable.</p>
        ) : (
          <Button type="button" variant="outline" onClick={() => setOpen(true)} data-testid="plan-open">
            <Pencil className="h-4 w-4" aria-hidden /> {signed ? "Modifier le plan (avenant)" : "Modifier le plan"}
          </Button>
        )}
      </CardContent>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        locked={busy}
        size="lg"
        title={signed ? "Plan de livrables : avenant" : "Plan de livrables et tranches"}
        description={signed ? "Après la signature, toute modification est un avenant motivé." : "Libre avant la signature de la convention."}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy} className="text-muted-foreground">
              Annuler
            </Button>
            <Button type="button" onClick={() => void save()} loading={busy} disabled={planDisabled}>
              <Save className="h-4 w-4" aria-hidden /> {signed ? "Enregistrer l'avenant" : "Enregistrer le plan"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
        <ol className="space-y-3" data-testid="plan-editor">
          {rows.map((r, index) => (
            <li key={r.key} className="grid gap-3 rounded-xl border border-border p-3 md:grid-cols-12" data-testid={`plan-row-${index + 1}`}>
              <div className="min-w-0 md:col-span-3">
                <Label htmlFor={`plan-type-${r.key}`}>Type</Label>
                <Select
                  id={`plan-type-${r.key}`}
                  value={r.type}
                  disabled={r.locked || closed}
                  onChange={(e) => update(r.key, { type: e.target.value as DeliverableType })}
                >
                  {DELIVERABLE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="min-w-0 md:col-span-4">
                <Label htmlFor={`plan-title-${r.key}`}>Intitulé</Label>
                <Input id={`plan-title-${r.key}`} value={r.title} disabled={closed} onChange={(e) => update(r.key, { title: e.target.value })} maxLength={220} />
              </div>
              <div className="min-w-0 md:col-span-2">
                <Label htmlFor={`plan-due-${r.key}`}>Échéance</Label>
                <Input
                  id={`plan-due-${r.key}`}
                  type="date"
                  value={r.dueDate}
                  disabled={closed || r.decided}
                  onChange={(e) => update(r.key, { dueDate: e.target.value })}
                />
              </div>
              <div className="min-w-0 md:col-span-3">
                <Label htmlFor={`plan-amount-${r.key}`}>
                  Tranche ({followUp.currency ?? "USD"}) · {pct(r)} %
                </Label>
                <div className="flex gap-2">
                  <Input
                    id={`plan-amount-${r.key}`}
                    inputMode="decimal"
                    value={r.trancheAmount}
                    disabled={r.locked || closed}
                    onChange={(e) => update(r.key, { trancheAmount: e.target.value })}
                  />
                  {!r.locked && !closed && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="shrink-0"
                      aria-label={`Retirer le livrable ${index + 1}`}
                      onClick={() => setRows(rows.filter((x) => x.key !== r.key))}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  )}
                </div>
              </div>
              <div className="min-w-0 md:col-span-12">
                <Label htmlFor={`plan-content-${r.key}`}>Contenu attendu</Label>
                <Textarea
                  id={`plan-content-${r.key}`}
                  rows={2}
                  className="min-h-[56px]"
                  value={r.expectedContent}
                  disabled={closed}
                  onChange={(e) => update(r.key, { expectedContent: e.target.value })}
                />
                {r.locked && <HelpText>Livrable validé, rejeté ou déjà payé : son type et sa tranche sont figés.</HelpText>}
              </div>
            </li>
          ))}
        </ol>
        {!closed && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setRows([
                  ...rows,
                  { key: crypto.randomUUID(), type: "AUTRE", title: "", expectedContent: "", dueDate: followUp.plannedEndDate ?? today(), trancheAmount: "0", locked: false, decided: false },
                ])
              }
            >
              <Plus className="h-4 w-4" aria-hidden /> Ajouter un livrable
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={evenSplit} disabled={totalCents <= 0}>
              Répartir à parts égales
            </Button>
          </div>
        )}
        <div className="flex flex-col gap-3 rounded-xl bg-surface-muted/60 p-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            {signed && (
              <div className="min-w-0">
                <Label htmlFor="plan-total">Montant total (avenant)</Label>
                <Input id="plan-total" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} disabled={closed} className="w-40" />
              </div>
            )}
            <p className="text-sm" data-testid="plan-sum">
              Somme des tranches : <span className="font-semibold tabular-nums">{formatMoney(sumCents / 100, followUp.currency)}</span> sur{" "}
              <span className="font-semibold tabular-nums">{formatMoney(totalCents / 100, followUp.currency)}</span>{" "}
              {balanced ? (
                <Badge tone="success">
                  <CheckCircle2 className="h-3 w-3" aria-hidden /> Équilibré
                </Badge>
              ) : (
                <Badge tone="warning">Écart de {formatMoney((totalCents - sumCents) / 100, followUp.currency)}</Badge>
              )}
            </p>
          </div>
        </div>
        {signed && !closed && (
          <div>
            <Label htmlFor="plan-reason">Motif de l&apos;avenant</Label>
            <Textarea id="plan-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} className="min-h-[56px]" />
          </div>
        )}
        </div>
      </Modal>
    </Card>
  );
}

// --- Statut du dossier ------------------------------------------------------------------------------------------

const NEEDS_REASON: FollowUpStatus[] = ["SUSPENDU", "ABANDONNE"];

export function StatusActions({ followUp, onChange }: { followUp: FollowUpDetail; onChange: OnChange }) {
  const { push } = useToast();
  const [target, setTarget] = useState<FollowUpStatus | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const closeTarget = () => {
    setTarget(null);
    setReason("");
  };
  const transitions = followUp.allowedTransitions ?? [];
  if (!transitions.length) return null;
  const reasonRequired = target !== null && (NEEDS_REASON.includes(target) || (followUp.status === "SUSPENDU" && target === "EN_COURS"));

  async function confirm() {
    if (!target) return;
    setBusy(true);
    try {
      const res = await apiClient.post<FollowUpDetail>(`/admin/suivis/${followUp.id}/statut`, { status: target, reason: reason.trim() });
      push({ variant: "success", title: `Statut : ${FOLLOWUP_STATUS[target].label}` });
      closeTarget();
      setReason("");
      onChange(res.data!);
    } catch (error) {
      push({ variant: "error", title: "Changement impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Statut du dossier</CardTitle>
        <CardDescription>
          {followUp.status === "EN_PREPARATION"
            ? followUp.planSumMatches
              ? "La somme des tranches égale le montant de la bourse."
              : "La somme des tranches doit égaler le montant de la bourse avant la signature."
            : "Toute transition est historisée ; suspendre ou arrêter le projet bloque les tranches suivantes."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {transitions.map((s) => (
          <Button
            key={s}
            variant={s === "ABANDONNE" ? "danger" : s === "SUSPENDU" ? "outline" : "primary"}
            size="sm"
            onClick={() => setTarget(s)}
          >
            {s === "EN_COURS" && followUp.status === "SUSPENDU" ? "Reprendre le projet" : STATUS_ACTIONS[s]}
          </Button>
        ))}
      </CardContent>
      <Modal
        open={target !== null}
        onClose={closeTarget}
        title={target ? STATUS_ACTIONS[target] : ""}
        description={target === "CONVENTION_SIGNEE" ? "La convention sera rangée dans « Mes documents officiels » du boursier ; le suivi des livrables commence." : undefined}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void confirm();
          }}
        >
          <div>
            <Label htmlFor="status-reason">Motif{reasonRequired ? "" : " (facultatif)"}</Label>
            <Textarea id="status-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required={reasonRequired} maxLength={2000} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={closeTarget}>
              Annuler
            </Button>
            <Button type="submit" loading={busy} disabled={reasonRequired && reason.trim().length < 5}>
              Confirmer
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}

// --- Decision, versement, contre-passation ---------------------------------------------------------------------------

const SUPERVISION_LABEL: Record<string, string> = { VALIDER: "validé", CORRIGER: "correction demandée", REJETER: "rejet recommandé" };

/** Etat des validations de la supervision sur la derniere version (directeur de memoire, tuteur si la convention l'exige). */
export function SupervisionStatus({ deliverable }: { deliverable: Deliverable }) {
  const { director, tutor, tutorRequired, complete } = deliverable.supervision;
  const item = (label: string, value: string | null, required = true) => (
    <li className="flex flex-wrap items-center gap-1.5">
      <span className="text-muted-foreground">{label} :</span>
      <Badge tone={value === "VALIDER" ? "success" : value ? "warning" : "muted"}>
        {value ? SUPERVISION_LABEL[value] : required ? "en attente" : "facultatif"}
      </Badge>
    </li>
  );
  return (
    <div className="space-y-1 text-sm">
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {item("Directeur de mémoire", director)}
        {item("Tuteur industriel", tutor, tutorRequired)}
      </ul>
      <p className={complete ? "text-xs text-success" : "text-xs text-muted-foreground"}>
        {complete
          ? "Tranche payable : vérifiez la conformité puis validez-la."
          : `La tranche devient payable après la validation du directeur de mémoire${tutorRequired ? " et du tuteur industriel (prévue par la convention)" : ""}.`}
      </p>
    </div>
  );
}

/**
 * Contrôle de conformité (dossier v3.1), en modale : valider la tranche (la demande de paiement est créée dans le
 * circuit de la dépense, sans saisie de montant) ou refuser avec les corrections attendues.
 */
export function DecisionForm({
  followUp,
  deliverable,
  onChange,
  endpoint = "admin",
}: {
  followUp: FollowUpDetail;
  deliverable: Deliverable;
  onChange: OnChange;
  endpoint?: "admin" | "officer";
}) {
  const id = useId();
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<DecisionOutcome>(deliverable.canValidateTranche ? "VALIDE" : "A_CORRIGER");
  const [motivation, setMotivation] = useState("");
  const [corrections, setCorrections] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const url =
    endpoint === "officer" ? `/suivi-memoire/livrables/${deliverable.id}/validation` : `/admin/suivis/livrables/${deliverable.id}/decision`;
  const version = deliverable.versions[deliverable.versions.length - 1]?.number;
  const showAmount = canShowAmounts(followUp) && deliverable.trancheAmount !== undefined;

  function close() {
    if (busy) return;
    setOpen(false);
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = validateDecision({ outcome, motivation, corrections, canValidateTranche: deliverable.canValidateTranche });
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await apiClient.post<FollowUpDetail>(url, {
        outcome,
        motivation: motivation.trim(),
        ...(corrections.trim() ? { corrections: corrections.trim() } : {}),
        ...(outcome === "A_CORRIGER" && newDueDate ? { newDueDate } : {}),
      });
      push({
        variant: "success",
        title: outcome === "VALIDE" ? "Tranche validée" : "Refus enregistré",
        description:
          outcome === "VALIDE"
            ? "La demande de paiement est transmise au circuit de la dépense."
            : "L'étudiant et son directeur de mémoire sont prévenus.",
      });
      setMotivation("");
      setCorrections("");
      setOpen(false);
      onChange(res.data!);
    } catch (err) {
      setError(errorMessage(err));
      push({ variant: "error", title: "Décision impossible", description: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  const formId = `${id}-decision`;
  return (
    <div className="space-y-2 rounded-xl bg-primary-50/40 p-3">
      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        <Gavel className="h-4 w-4" aria-hidden /> Contrôle de conformité (version {version})
      </p>
      <SupervisionStatus deliverable={deliverable} />
      <Button type="button" size="sm" onClick={() => setOpen(true)} data-testid={`decision-open-${deliverable.order}`}>
        Enregistrer la décision
      </Button>
      <Modal
        open={open}
        onClose={close}
        locked={busy}
        title="Contrôle de conformité"
        description={`Livrable ${deliverable.order} : ${deliverable.title} · version ${version}`}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={close} disabled={busy} className="text-muted-foreground">
              Annuler
            </Button>
            <Button type="submit" form={formId} loading={busy}>
              Enregistrer la décision
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={submit} className="space-y-4" data-testid={`decision-form-${deliverable.order}`} noValidate>
          <SupervisionStatus deliverable={deliverable} />
          {outcome === "VALIDE" && (
            <p className="rounded-xl bg-primary-50 px-3 py-2 text-sm text-foreground" role="note">
              Valider la tranche crée une <strong>demande de paiement</strong> dans le module financier. Aucun paiement réel n&apos;est
              effectué ici : le versement est saisi ensuite par les fonctions financières.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <Label htmlFor={`${id}-outcome`}>Décision</Label>
              <Select id={`${id}-outcome`} value={outcome} onChange={(e) => setOutcome(e.target.value as DecisionOutcome)}>
                <option value="VALIDE" disabled={!deliverable.canValidateTranche}>
                  Valider la tranche{showAmount ? ` (${formatMoney(deliverable.trancheAmount, followUp.currency)} prévus)` : ""}
                </option>
                <option value="A_CORRIGER">Refuser : corrections attendues</option>
                <option value="REJETE">Rejeter le livrable</option>
              </Select>
            </div>
            {outcome === "A_CORRIGER" && (
              <div className="min-w-0">
                <Label htmlFor={`${id}-due`}>Nouvelle échéance (facultatif)</Label>
                <Input id={`${id}-due`} type="date" value={newDueDate} onChange={(e) => setNewDueDate(e.target.value)} />
              </div>
            )}
          </div>
          <div>
            <Label htmlFor={`${id}-motivation`}>Motivation</Label>
            <Textarea id={`${id}-motivation`} rows={3} value={motivation} onChange={(e) => setMotivation(e.target.value)} maxLength={5000} />
          </div>
          {outcome !== "VALIDE" && (
            <div>
              <Label htmlFor={`${id}-corrections`}>Corrections attendues{outcome === "A_CORRIGER" ? "" : " (facultatif)"}</Label>
              <Textarea id={`${id}-corrections`} rows={3} value={corrections} onChange={(e) => setCorrections(e.target.value)} maxLength={5000} />
              <HelpText>Notifiées à l&apos;étudiant et à son directeur de mémoire.</HelpText>
            </div>
          )}
          <FieldError message={error ?? undefined} />
        </form>
      </Modal>
    </div>
  );
}

/** Demande de paiement transmise au circuit de la depense : le paiement n'est jamais saisi ici. */
export function PaymentRequestStatus({ followUp, deliverable }: { followUp: FollowUpDetail; deliverable: Deliverable }) {
  if (!deliverable.paymentRequest) return null;
  const showAmount = canShowAmounts(followUp) && deliverable.trancheAmount !== undefined;
  const paid = deliverable.trancheStatus === "PAYE";
  return (
    <div className="space-y-1 rounded-xl border border-border bg-muted/40 p-3 text-sm" data-testid={`payment-request-${deliverable.order}`}>
      <p className="flex items-center gap-1.5 font-medium text-foreground">
        <Wallet className="h-4 w-4" aria-hidden /> Demande de paiement {deliverable.paymentRequest.id.slice(0, 8)}
        <Badge tone={paid ? "success" : "accent"}>{paid ? "Payée" : "Dans le circuit de la dépense"}</Badge>
      </p>
      <p className="text-xs text-muted-foreground">
        {showAmount ? `Montant prévu ${formatMoney(deliverable.trancheAmount, followUp.currency)}` : "Montant confidentiel"}
        {deliverable.paymentRequest.requestedAt ? ` · transmise le ${formatDate(deliverable.paymentRequest.requestedAt)}` : ""}. La validation
        financière et le paiement sont faits par les fonctions financières ; le versement apparaît ici dès son exécution.
      </p>
    </div>
  );
}

export function ReversalButton({ payment, onChange }: { payment: Payment; onChange: OnChange }) {
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    try {
      const res = await apiClient.post<FollowUpDetail>(`/admin/suivis/versements/${payment.id}/contrepassation`, { reason: reason.trim() });
      push({ variant: "success", title: "Versement contre-passé" });
      setOpen(false);
      onChange(res.data!);
    } catch (error) {
      push({ variant: "error", title: "Contre-passation impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <Ban className="h-4 w-4" aria-hidden /> Contre-passer {formatMoney(payment.amount, payment.currency)} du {formatDate(payment.paidOn)}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Contre-passer un versement"
        description="Le versement d'origine n'est jamais modifié : une écriture négative motivée l'annule."
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void confirm();
          }}
        >
          <div>
            <Label htmlFor={`reversal-${payment.id}`}>Motif</Label>
            <Textarea id={`reversal-${payment.id}`} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={3000} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="danger" loading={busy} disabled={reason.trim().length < 5}>
              Contre-passer
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

// --- Historique -------------------------------------------------------------------------------------------------

const EVENT_LABELS: Record<string, string> = {
  CREATED: "Dossier ouvert",
  STATUS_CHANGED: "Changement de statut",
  PLAN_AMENDMENT: "Avenant au plan de livrables",
  UPDATED: "Ajustement de la fiche",
  DUE_DATE_CHANGED: "Nouvelle échéance",
};

export function EventHistory({ followUp }: { followUp: FollowUpDetail }) {
  const events = followUp.events ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="h-4 w-4" aria-hidden /> Historique
        </CardTitle>
        <CardDescription>Ouverture, transitions, avenants et ajustements, avec leur motif (en ajout seul ; le détail est aussi au journal d&apos;audit).</CardDescription>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun événement.</p>
        ) : (
          <ul className="space-y-3" data-testid="event-history">
            {events.map((e) => (
              <li key={e.id} className="border-l-2 border-border pl-3 text-sm">
                <p className="font-medium text-foreground">
                  {EVENT_LABELS[e.kind] ?? e.kind}
                  {e.toStatus && FOLLOWUP_STATUS[e.toStatus as FollowUpStatus] ? ` : ${FOLLOWUP_STATUS[e.toStatus as FollowUpStatus].label}` : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {new Date(e.createdAt).toLocaleString("fr-FR")} · {e.actorName ?? "Système"}
                  {e.payload && (e.payload as { automatic?: boolean }).automatic ? " · automatique" : ""}
                </p>
                {e.reason && <p className="mt-0.5 text-sm text-foreground [overflow-wrap:anywhere]">Motif : {e.reason}</p>}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
