"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  ADMISSIBILITY,
  ENGAGEMENT_CONFIRMED,
  ENGAGEMENT_LEVELS,
  EXPECTED_RETURNS,
  labelsOf,
  PARTNER_PIECES,
  PARTNER_SOURCES,
  PARTNER_TYPES,
  PAYMENT_METHODS,
  REPUTATION_CHECKS,
  SUPPORT_FREQUENCIES,
  SUPPORT_NATURES,
} from "@/lib/soutiens";
import { AdminHeading, CsvButton, formatDateTime, query } from "@/components/public-forms/admin-kit";
import { AdmissibilityBadge, ChoiceSelect, DetailList, NotesField, PiecesPanel, type Attachment } from "@/components/soutiens/admin-shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { FieldError } from "@/components/ui/form-fields";
import { FormError, QueryState, LoadError } from "@/components/admin-programme/kit";
import { hasErrors, validatePartnerDecision, type FieldErrors } from "@/lib/admin-programme";
import { useToast } from "@/components/ui/toast";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

interface Partner {
  id: string;
  reference: string;
  source: string;
  sourceOther: string;
  partnerType: string;
  partnerTypeOther: string;
  fullName: string;
  currentFunction: string;
  institution: string;
  phone: string;
  email: string;
  supportNature: string;
  isFinancial: boolean;
  engagementLevel: string;
  engagementDuration: string;
  supportAmount: string | null;
  supportCurrency: string;
  hasFinancialInterest: boolean;
  hasPublicFunction: boolean;
  details: {
    supportCombination?: string[];
    supportCombinationDetails?: string;
    supportFrequency?: string;
    supportPeriodicity?: string;
    supportValueDetails?: string;
    expectedReturns?: string[];
    expectedReturnOther?: string;
    integrityCertified?: boolean;
    integrityDetails?: string;
    financialInterestDetails?: string;
    publicFunctionDetails?: string;
  };
  paymentMethod: string;
  hasPaymentDetails: boolean;
  accountLast4: string;
  declarations: { code: string; text: string }[];
  signatureName: string;
  signedOn: string;
  admissibility: string;
  engagementConfirmed: string;
  reputationCheck: string;
  reputationReserves: string;
  conflictBlocking: boolean | null;
  followUp: string;
  adminNotes: string;
  decidedAt: string | null;
  decidedByName: string | null;
  piecesRequestedAt: string | null;
  anonymizedAt: string | null;
  createdAt: string;
  attachments?: Attachment[];
}

const L = {
  admissibility: labelsOf(ADMISSIBILITY),
  type: labelsOf(PARTNER_TYPES),
  source: labelsOf(PARTNER_SOURCES),
  nature: labelsOf(SUPPORT_NATURES),
  level: labelsOf(ENGAGEMENT_LEVELS),
  frequency: labelsOf(SUPPORT_FREQUENCIES),
  returns: labelsOf(EXPECTED_RETURNS),
  payment: labelsOf(PAYMENT_METHODS),
};
const money = (amount: string, currency: string) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(Number(amount))} ${currency}`;
const other = (label: string, extra?: string) => (extra ? `${label} : ${extra}` : label);

export default function AdminPartenairesSponsorsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <PartnersView />
    </Suspense>
  );
}

function PartnersView() {
  const params = useSearchParams();
  const [filters, setFilters] = useState({ admissibility: "", partnerType: "", engagementLevel: "", financial: "", q: "" });
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const qs = query(filters);
  const listQuery = useQuery({
    queryKey: ["admin", "partenaires-sponsors", qs],
    queryFn: async () => (await apiClient.get<Partner[]>(`/admin/partenaires-sponsors${qs}`)).data ?? [],
  });
  const data = listQuery.data;
  const setFilter = (key: keyof typeof filters) => (value: string) => setFilters((f) => ({ ...f, [key]: value }));

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <AdminHeading title="Partenaires et sponsors">
          Fiches FE-GCL-PARTENAIRE-2026 (Collège des Parrains Institutionnels et soutiens au Programme) et cadre réservé à GCL. Les
          coordonnées de versement sont chiffrées et ne s&apos;affichent qu&apos;avec l&apos;habilitation dédiée.
        </AdminHeading>
        <CsvButton path={`/admin/partenaires-sponsors/export${qs}`} filename="partenaires-sponsors.csv" />
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <ChoiceSelect
            id="p-adm"
            label="Recevabilité"
            options={[{ value: "EN_ATTENTE", label: "En attente d'examen" }, ...ADMISSIBILITY]}
            value={filters.admissibility}
            onChange={setFilter("admissibility")}
          />
          <ChoiceSelect id="p-type" label="Type de partenaire" options={PARTNER_TYPES} value={filters.partnerType} onChange={setFilter("partnerType")} />
          <ChoiceSelect id="p-level" label="Niveau d'engagement souhaité" options={ENGAGEMENT_LEVELS} value={filters.engagementLevel} onChange={setFilter("engagementLevel")} />
          <ChoiceSelect
            id="p-fin"
            label="Soutien financier"
            options={[
              { value: "true", label: "Oui" },
              { value: "false", label: "Non" },
            ]}
            value={filters.financial}
            onChange={setFilter("financial")}
          />
          <div className="min-w-0">
            <Label htmlFor="p-q">Recherche</Label>
            <Input id="p-q" placeholder="Nom, courriel, N° de dossier" value={filters.q} onChange={(e) => setFilter("q")(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <QueryState
          isLoading={listQuery.isLoading}
          error={listQuery.error}
          onRetry={() => void listQuery.refetch()}
          isEmpty={(data ?? []).length === 0}
          emptyTitle="Aucun dossier"
          emptyDescription="Aucune fiche ne correspond aux filtres."
          skeletonCount={2}
        >
        {(data ?? []).map((p) => (
          <Card key={p.id}>
            <button
              type="button"
              onClick={() => setOpenId((id) => (id === p.id ? null : p.id))}
              aria-expanded={openId === p.id}
              className="focus-ring block w-full min-w-0 p-4 text-left"
            >
              <div className="flex flex-wrap items-center gap-2">
                <AdmissibilityBadge value={p.admissibility} labels={L.admissibility} />
                {(p.hasFinancialInterest || p.hasPublicFunction) && <Badge tone="warning">Conflit d&apos;intérêts déclaré</Badge>}
                {p.isFinancial && <Badge tone="primary">Soutien financier</Badge>}
                <span className="font-mono text-xs text-muted-foreground">{p.reference}</span>
                <span className="text-xs text-muted-foreground">{formatDateTime(p.createdAt)}</span>
              </div>
              <p className="mt-1 truncate text-sm text-foreground">
                {p.anonymizedAt ? "Dossier anonymisé" : `${p.fullName} · ${L.level[p.engagementLevel] ?? p.engagementLevel}`}
              </p>
            </button>
            {openId === p.id && <PartnerDetail id={p.id} />}
          </Card>
        ))}
        </QueryState>
      </div>
    </div>
  );
}

function PaymentDetails({ p }: { p: Partner }) {
  const { push } = useToast();
  const [details, setDetails] = useState<{ paymentMethod: string; paymentMethodOther: string; accountNumber: string; bankNameCountry: string } | null>(null);
  if (!p.hasPaymentDetails) return <span>-</span>;

  async function reveal() {
    try {
      const res = await apiClient.get<NonNullable<typeof details>>(`/admin/partenaires-sponsors/${p.id}/coordonnees-versement`);
      setDetails(res.data ?? null);
    } catch (error) {
      push({ variant: "error", title: "Coordonnées indisponibles", description: errorMessage(error) });
    }
  }

  if (!details) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <span>
          {L.payment[p.paymentMethod] ?? p.paymentMethod} · compte •••• {p.accountLast4}
        </span>
        <Button size="sm" variant="outline" onClick={reveal}>
          <Eye className="h-4 w-4" aria-hidden /> Afficher (consultation journalisée)
        </Button>
      </span>
    );
  }
  return (
    <span>
      {other(L.payment[details.paymentMethod] ?? details.paymentMethod, details.paymentMethodOther)}
      {"\n"}Numéro de compte : <span className="font-mono">{details.accountNumber}</span>
      {"\n"}Banque et pays : {details.bankNameCountry}
    </span>
  );
}

function PartnerDetail({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const { data: p, isError, error: loadError, refetch } = useQuery({
    queryKey: ["admin", "partenaires-sponsors", "detail", id],
    queryFn: async () => (await apiClient.get<Partner>(`/admin/partenaires-sponsors/${id}`)).data!,
  });
  if (isError && !p) {
    return (
      <div className="p-4">
        <LoadError error={loadError} onRetry={() => void refetch()} />
      </div>
    );
  }
  if (!p) return <Skeleton className="m-4 h-40" />;
  const refresh = () => {
    void refetch();
    void queryClient.invalidateQueries({ queryKey: ["admin", "partenaires-sponsors"] });
  };
  const d = p.details ?? {};
  const combination = (d.supportCombination ?? []).map((v) => L.nature[v] ?? v).join(" ; ");
  return (
    <CardContent className="space-y-6 border-t border-border p-4">
      <DetailList
        rows={[
          ["N° de dossier", p.reference],
          ["Source de la candidature", other(L.source[p.source] ?? p.source, p.sourceOther)],
          ["1. Type de partenaire", other(L.type[p.partnerType] ?? p.partnerType, p.partnerTypeOther)],
          ["Nom et prénom, ou raison sociale", p.fullName],
          ["Fonction actuelle", p.currentFunction],
          ["Institution ou structure de rattachement", p.institution],
          ["Téléphone / e-mail", [p.phone, p.email].filter(Boolean).join(" · ")],
          ["3. Nature du soutien", [L.nature[p.supportNature] ?? p.supportNature, combination, d.supportCombinationDetails].filter(Boolean).join("\n")],
          ["4. Niveau d'engagement souhaité", L.level[p.engagementLevel] ?? p.engagementLevel],
          ["Durée envisagée", p.engagementDuration],
          [
            "5. Valeur du soutien",
            p.supportAmount
              ? [money(p.supportAmount, p.supportCurrency), other(L.frequency[d.supportFrequency ?? ""] ?? "", d.supportPeriodicity), d.supportValueDetails]
                  .filter(Boolean)
                  .join("\n")
              : "",
          ],
          ["6. Contrepartie attendue", [...(d.expectedReturns ?? []).map((v) => L.returns[v] ?? v), d.expectedReturnOther].filter(Boolean).join("\n")],
          ["7. Déclaration d'intégrité", d.integrityCertified ? "Certifiée sur l'honneur" : "Non"],
          ["Précisions volontaires", d.integrityDetails],
          ["8. Intérêt financier direct", p.hasFinancialInterest ? other("Oui", d.financialInterestDetails) : "Non"],
          ["Fonction publique", p.hasPublicFunction ? other("Oui", d.publicFunctionDetails) : "Non"],
          ["9. Coordonnées de versement", <PaymentDetails key="pay" p={p} />],
          ["11. Déclarations", p.declarations.map((x) => `☑ ${x.text}`).join("\n")],
          ["Validation électronique", `${p.signatureName} · ${p.signedOn}`],
        ]}
      />
      <PiecesPanel
        basePath={`/admin/partenaires-sponsors/${id}`}
        attachments={p.attachments ?? []}
        pieces={PARTNER_PIECES}
        requestedAt={p.piecesRequestedAt}
        locked={Boolean(p.anonymizedAt)}
        onChanged={refresh}
      />
      <PartnerDecision p={p} onSaved={refresh} />
    </CardContent>
  );
}

function PartnerDecision({ p, onSaved }: { p: Partner; onSaved: () => void }) {
  const { push } = useToast();
  const initial = () => ({
    admissibility: p.admissibility,
    engagementConfirmed: p.engagementConfirmed,
    reputationCheck: p.reputationCheck,
    reputationReserves: p.reputationReserves,
    conflictBlocking: p.conflictBlocking === null ? "" : p.conflictBlocking ? "true" : "false",
    followUp: p.followUp,
    adminNotes: p.adminNotes,
    notify: true,
  });
  const [form, setForm] = useState(initial);
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  function openModal() {
    setForm(initial());
    setErrors({});
    setSubmitError(null);
    setOpen(true);
  }

  async function save() {
    setBusy(true);
    setSubmitError(null);
    try {
      await apiClient.post(`/admin/partenaires-sponsors/${p.id}/decision`, {
        ...form,
        conflictBlocking: form.conflictBlocking === "" ? null : form.conflictBlocking === "true",
      });
      push({ variant: "success", title: "Cadre réservé à GCL enregistré" });
      setOpen(false);
      onSaved();
    } catch (error) {
      setSubmitError(errorMessage(error));
      push({ variant: "error", title: "Enregistrement impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface-muted/40 p-3">
      <h3 className="text-sm font-semibold text-foreground">Cadre réservé à GCL (usage interne)</h3>
      {p.decidedAt ? (
        <p className="text-xs text-muted-foreground">
          Dernière décision : {formatDateTime(p.decidedAt)} {p.decidedByName ? `par ${p.decidedByName}` : ""}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Aucune décision enregistrée : le dossier est en attente d&apos;examen.</p>
      )}
      {p.followUp && (
        <p className="whitespace-pre-line break-words text-sm text-foreground">
          <span className="font-medium">Motif / suite donnée : </span>
          {p.followUp}
        </p>
      )}
      <Button size="sm" onClick={openModal} disabled={Boolean(p.anonymizedAt)}>
        Saisir la décision
      </Button>

      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Cadre réservé à GCL"
        description={`${p.reference} : décision interne sur la recevabilité du dossier.`}
        size="lg"
        submitLabel="Enregistrer la décision"
        submitting={busy}
        onSubmit={save}
        steps={[
          {
            id: "examen",
            label: "Examen",
            validate: () => {
              const found = validatePartnerDecision({ ...form, followUp: "x".repeat(10) });
              setErrors(found);
              return !hasErrors(found);
            },
            content: (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <ChoiceSelect id={`padm-${p.id}`} label="Recevabilité" options={ADMISSIBILITY} value={form.admissibility} onChange={set("admissibility")} />
                  <FieldError message={errors.admissibility} />
                </div>
                <ChoiceSelect
                  id={`peng-${p.id}`}
                  label="Niveau d'engagement confirmé"
                  options={ENGAGEMENT_CONFIRMED}
                  value={form.engagementConfirmed}
                  onChange={set("engagementConfirmed")}
                />
                <ChoiceSelect id={`prep-${p.id}`} label="Vérification réputationnelle" options={REPUTATION_CHECKS} value={form.reputationCheck} onChange={set("reputationCheck")} />
                <ChoiceSelect
                  id={`pcon-${p.id}`}
                  label="Conflit d'intérêts jugé bloquant"
                  options={[
                    { value: "true", label: "Oui" },
                    { value: "false", label: "Non" },
                  ]}
                  value={form.conflictBlocking}
                  onChange={set("conflictBlocking")}
                />
                {form.reputationCheck === "RESERVES" && (
                  <div className="sm:col-span-2">
                    <NotesField id={`pres-${p.id}`} label="Réserves (préciser)" value={form.reputationReserves} onChange={set("reputationReserves")} />
                    <FieldError message={errors.reputationReserves} />
                  </div>
                )}
              </div>
            ),
          },
          {
            id: "motif",
            label: "Motif et notification",
            validate: () => {
              const found = validatePartnerDecision(form);
              setErrors(found);
              return !hasErrors(found);
            },
            content: (
              <div className="space-y-3">
                <div>
                  <NotesField id={`pfu-${p.id}`} label="Motif de la décision et suite donnée (obligatoire)" value={form.followUp} onChange={set("followUp")} />
                  <FieldError message={errors.followUp ?? errors.admissibility} />
                </div>
                <NotesField id={`pnotes-${p.id}`} label="Notes internes" value={form.adminNotes} onChange={set("adminNotes")} max={5000} />
                <div className="min-w-0">
                  <Label htmlFor={`pnotify-${p.id}`}>Prévenir le candidat</Label>
                  <Select id={`pnotify-${p.id}`} value={form.notify ? "1" : "0"} onChange={(e) => setForm((f) => ({ ...f, notify: e.target.value === "1" }))}>
                    <option value="1">
                      {COURRIEL_BRANCHE
                        ? "Oui, par courriel si la recevabilité change (sans le contenu du cadre interne)"
                        : "Oui, si la recevabilité change (courriel pas encore actif : rien ne part)"}
                    </option>
                    <option value="0">Non</option>
                  </Select>
                </div>
                <FormError message={submitError} />
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
