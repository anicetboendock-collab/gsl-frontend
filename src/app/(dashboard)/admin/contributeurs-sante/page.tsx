"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Stamp } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  ADMISSIBILITY,
  ALLOCATIONS,
  ATTESTATION_ISSUED,
  CONTRIBUTION_NATURES,
  CONTRIBUTION_PIECES,
  CONTRIBUTION_SOURCES,
  CONTRIBUTOR_TYPES,
  CURRENCIES,
  FUNDS_CHECKS,
  FUNDS_ORIGINS,
  labelsOf,
  REVIEW_TIERS,
} from "@/lib/soutiens";
import { AdminHeading, CsvButton, formatDateTime, query } from "@/components/public-forms/admin-kit";
import { AdmissibilityBadge, ChoiceSelect, DetailList, NotesField, PiecesPanel, type Attachment } from "@/components/soutiens/admin-shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface Contribution {
  id: string;
  reference: string;
  source: string;
  sourceOther: string;
  contributorType: string;
  contributorTypeOther: string;
  fullName: string;
  country: string;
  city: string;
  phone: string;
  email: string;
  amount: string;
  currency: string;
  nature: string;
  periodicity: string;
  thresholdApplied: string | null;
  enhancedRequired: boolean;
  allocation: string;
  allocationOther: string;
  wantsReport: boolean;
  wantsAttestation: boolean;
  publicListing: boolean;
  details: { fundsOrigin?: string; fundsOriginOther?: string; companySector?: string; companyRegistration?: string };
  declarations: { code: string; text: string }[];
  signatureName: string;
  signedOn: string;
  admissibility: string;
  reviewTier: string;
  fundsCheck: string;
  attestationIssued: string;
  allocationConfirmed: string;
  followUp: string;
  adminNotes: string;
  decidedAt: string | null;
  decidedByName: string | null;
  attestationSummary: { id: string; number: string; verificationCode: string } | null;
  piecesRequestedAt: string | null;
  anonymizedAt: string | null;
  createdAt: string;
  attachments?: Attachment[];
}

const L = {
  admissibility: labelsOf(ADMISSIBILITY),
  type: labelsOf(CONTRIBUTOR_TYPES),
  source: labelsOf(CONTRIBUTION_SOURCES),
  nature: labelsOf(CONTRIBUTION_NATURES),
  allocation: labelsOf(ALLOCATIONS),
  origin: labelsOf(FUNDS_ORIGINS),
};
const yesNo = (v: boolean) => (v ? "Oui" : "Non");
const money = (amount: string, currency: string) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(Number(amount))} ${currency}`;

export default function AdminContributeursSantePage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <ContributionsView />
    </Suspense>
  );
}

function ContributionsView() {
  const params = useSearchParams();
  const [filters, setFilters] = useState({ admissibility: "", contributorType: "", allocation: "", enhanced: "", q: "" });
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const qs = query(filters);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "contributeurs-sante", qs],
    queryFn: async () => (await apiClient.get<Contribution[]>(`/admin/contributeurs-sante${qs}`)).data ?? [],
  });
  const setFilter = (key: keyof typeof filters) => (value: string) => setFilters((f) => ({ ...f, [key]: value }));

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <AdminHeading title="Contributeurs santé">
          Fiches FE-GCL-CONTRIBUTEUR-SANTE-2026 de la campagne « Soutenir la Santé » (sans paiement en ligne) et cadre réservé à GCL.
        </AdminHeading>
        <CsvButton path={`/admin/contributeurs-sante/export${qs}`} filename="contributeurs-sante.csv" />
      </div>

      <ThresholdSettings />

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <ChoiceSelect
            id="f-adm"
            label="Recevabilité"
            options={[{ value: "EN_ATTENTE", label: "En attente d'examen" }, ...ADMISSIBILITY]}
            value={filters.admissibility}
            onChange={setFilter("admissibility")}
          />
          <ChoiceSelect id="f-type" label="Type de contributeur" options={CONTRIBUTOR_TYPES} value={filters.contributorType} onChange={setFilter("contributorType")} />
          <ChoiceSelect id="f-alloc" label="Affectation souhaitée" options={ALLOCATIONS} value={filters.allocation} onChange={setFilter("allocation")} />
          <ChoiceSelect
            id="f-enh"
            label="Sections 4 et 5"
            options={[
              { value: "true", label: "Obligatoires (au-delà du seuil)" },
              { value: "false", label: "Facultatives" },
            ]}
            value={filters.enhanced}
            onChange={setFilter("enhanced")}
          />
          <div className="min-w-0">
            <Label htmlFor="f-q">Recherche</Label>
            <Input id="f-q" placeholder="Nom, courriel, N° de dossier" value={filters.q} onChange={(e) => setFilter("q")(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {isLoading && <Skeleton className="h-24" />}
        {!isLoading && (data ?? []).length === 0 && <EmptyState title="Aucun dossier" description="Aucune fiche ne correspond aux filtres." />}
        {(data ?? []).map((c) => (
          <Card key={c.id}>
            <button
              type="button"
              onClick={() => setOpenId((id) => (id === c.id ? null : c.id))}
              aria-expanded={openId === c.id}
              className="focus-ring block w-full min-w-0 p-4 text-left"
            >
              <div className="flex flex-wrap items-center gap-2">
                <AdmissibilityBadge value={c.admissibility} labels={L.admissibility} />
                {c.enhancedRequired && <Badge tone="warning">Palier renforcé requis</Badge>}
                <span className="font-mono text-xs text-muted-foreground">{c.reference}</span>
                <span className="text-xs text-muted-foreground">{formatDateTime(c.createdAt)}</span>
              </div>
              <p className="mt-1 truncate text-sm text-foreground">
                {c.anonymizedAt ? "Dossier anonymisé" : `${c.fullName} · ${money(c.amount, c.currency)} · ${L.allocation[c.allocation] ?? c.allocation}`}
              </p>
            </button>
            {openId === c.id && <ContributionDetail id={c.id} />}
          </Card>
        ))}
      </div>
    </div>
  );
}

function ThresholdSettings() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin", "contributeurs-sante", "parametres"],
    queryFn: async () => (await apiClient.get<{ thresholds: { currency: string; amount: string }[] }>("/admin/contributeurs-sante/parametres")).data,
  });
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const current = draft ?? Object.fromEntries((data?.thresholds ?? []).map((t) => [t.currency, t.amount]));
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      const thresholds = Object.entries(current)
        .filter(([, v]) => v.trim())
        .map(([currency, amount]) => ({ currency, amount: amount.replace(",", ".").replace(/\s/g, "") }));
      await apiClient.put("/admin/contributeurs-sante/parametres", { thresholds });
      push({ variant: "success", title: "Seuils enregistrés" });
      setDraft(null);
      void queryClient.invalidateQueries({ queryKey: ["admin", "contributeurs-sante", "parametres"] });
    } catch (error) {
      push({ variant: "error", title: "Enregistrement impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <h2 className="text-sm font-semibold text-foreground">Seuil des sections 4 et 5 (origine des fonds et pièce justificative)</h2>
        <p className="text-sm text-muted-foreground">
          Seuil « à confirmer » par GCL. Tant qu&apos;aucun seuil n&apos;est fixé pour une devise, les sections 4 et 5 sont facultatives
          (« peut être demandé par GCL »). Un montant égal ou supérieur au seuil les rend obligatoires ; le palier est figé à
          l&apos;enregistrement de chaque fiche.
        </p>
        <div className="grid gap-3 sm:grid-cols-4">
          {CURRENCIES.map((currency) => (
            <div key={currency} className="min-w-0">
              <Label htmlFor={`seuil-${currency}`}>{currency}</Label>
              <Input
                id={`seuil-${currency}`}
                inputMode="numeric"
                placeholder="Aucun seuil"
                value={current[currency] ?? ""}
                onChange={(e) => setDraft({ ...current, [currency]: e.target.value })}
              />
            </div>
          ))}
        </div>
        <Button size="sm" onClick={save} loading={busy} disabled={draft === null}>
          Enregistrer les seuils
        </Button>
      </CardContent>
    </Card>
  );
}

function ContributionDetail({ id }: { id: string }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data: c, refetch } = useQuery({
    queryKey: ["admin", "contributeurs-sante", "detail", id],
    queryFn: async () => (await apiClient.get<Contribution>(`/admin/contributeurs-sante/${id}`)).data!,
  });
  if (!c) return <Skeleton className="m-4 h-40" />;
  const refresh = () => {
    void refetch();
    void queryClient.invalidateQueries({ queryKey: ["admin", "contributeurs-sante"] });
  };
  const other = (label: string, extra: string) => (extra ? `${label} : ${extra}` : label);
  const locked = Boolean(c.anonymizedAt);

  async function issueAttestation() {
    try {
      await apiClient.post(`/admin/contributeurs-sante/${id}/attestation`);
      push({ variant: "success", title: "Attestation de don émise", description: "Le contributeur la reçoit par courriel." });
      refresh();
    } catch (error) {
      push({ variant: "error", title: "Émission impossible", description: errorMessage(error) });
    }
  }

  return (
    <CardContent className="space-y-6 border-t border-border p-4">
      <DetailList
        rows={[
          ["N° de dossier", c.reference],
          ["Source de la contribution", other(L.source[c.source] ?? c.source, c.sourceOther)],
          ["1. Type de contributeur", other(L.type[c.contributorType] ?? c.contributorType, c.contributorTypeOther)],
          ["Nom et prénom, ou raison sociale", c.fullName],
          ["Pays et ville de résidence", [c.country, c.city].filter(Boolean).join(", ")],
          ["Téléphone / e-mail", [c.phone, c.email].filter(Boolean).join(" · ")],
          ["3. Montant déclaré", money(c.amount, c.currency)],
          ["Nature de la contribution", other(L.nature[c.nature] ?? c.nature, c.periodicity)],
          [
            "Sections 4 et 5",
            c.enhancedRequired
              ? `Obligatoires (seuil ${money(c.thresholdApplied ?? "0", c.currency)})`
              : c.thresholdApplied
                ? `Facultatives (sous le seuil de ${money(c.thresholdApplied, c.currency)})`
                : "Facultatives (aucun seuil fixé à l'enregistrement)",
          ],
          ["4. Origine des fonds", c.details?.fundsOrigin ? other(L.origin[c.details.fundsOrigin] ?? c.details.fundsOrigin, c.details.fundsOriginOther ?? "") : ""],
          ["Secteur et immatriculation", [c.details?.companySector, c.details?.companyRegistration].filter(Boolean).join(" · ")],
          ["6. Affectation souhaitée", other(L.allocation[c.allocation] ?? c.allocation, c.allocationOther)],
          ["Rapport périodique", yesNo(c.wantsReport)],
          ["Attestation de don souhaitée", yesNo(c.wantsAttestation)],
          ["Liste publique des contributeurs", c.publicListing ? "Oui" : "Non, souhaite rester anonyme"],
          ["9. Déclarations", c.declarations.map((x) => `☑ ${x.text}`).join("\n")],
          ["Validation électronique", `${c.signatureName} · ${c.signedOn}`],
        ]}
      />
      <PiecesPanel
        basePath={`/admin/contributeurs-sante/${id}`}
        attachments={c.attachments ?? []}
        pieces={CONTRIBUTION_PIECES}
        requestedAt={c.piecesRequestedAt}
        locked={locked}
        onChanged={refresh}
      />
      <ContributionDecision c={c} onSaved={refresh} />
      <div className="space-y-2 rounded-lg border border-border p-3">
        <h3 className="text-sm font-semibold text-foreground">Attestation de don</h3>
        {c.attestationSummary ? (
          <p className="text-sm">
            Émise : n° <span className="font-mono">{c.attestationSummary.number}</span>, code de vérification{" "}
            <span className="font-mono">{c.attestationSummary.verificationCode}</span> ·{" "}
            <a className="text-primary underline" href={`/api/v1/documents-officiels/${c.attestationSummary.id}/pdf`} download>
              PDF
            </a>
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Document officiel numéroté, vérifiable sur la page « Vérifier une attestation » sans le montant. Réservée aux dossiers recevables.
            </p>
            <Button size="sm" variant="outline" disabled={locked || c.admissibility !== "RECEVABLE"} onClick={issueAttestation}>
              <Stamp className="h-4 w-4" aria-hidden /> Émettre l&apos;attestation de don
            </Button>
          </>
        )}
      </div>
    </CardContent>
  );
}

function ContributionDecision({ c, onSaved }: { c: Contribution; onSaved: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState({
    admissibility: c.admissibility,
    reviewTier: c.reviewTier || (c.enhancedRequired ? "RENFORCE" : ""),
    fundsCheck: c.fundsCheck,
    attestationIssued: c.attestationIssued,
    allocationConfirmed: c.allocationConfirmed,
    followUp: c.followUp,
    adminNotes: c.adminNotes,
    notify: true,
  });
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const locked = Boolean(c.anonymizedAt);

  async function save() {
    if (!form.admissibility) {
      push({ variant: "error", title: "Choisissez la recevabilité" });
      return;
    }
    setBusy(true);
    try {
      const body: Record<string, unknown> = { ...form };
      if (c.attestationSummary) delete body.attestationIssued;
      await apiClient.post(`/admin/contributeurs-sante/${c.id}/decision`, body);
      push({ variant: "success", title: "Cadre réservé à GCL enregistré" });
      onSaved();
    } catch (error) {
      push({ variant: "error", title: "Enregistrement impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface-muted/40 p-3">
      <h3 className="text-sm font-semibold text-foreground">Cadre réservé à GCL (usage interne)</h3>
      {c.decidedAt && (
        <p className="text-xs text-muted-foreground">
          Dernière décision : {formatDateTime(c.decidedAt)} {c.decidedByName ? `par ${c.decidedByName}` : ""}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <ChoiceSelect id={`adm-${c.id}`} label="Recevabilité" options={ADMISSIBILITY} value={form.admissibility} onChange={set("admissibility")} />
        <ChoiceSelect id={`tier-${c.id}`} label="Palier appliqué" options={REVIEW_TIERS} value={form.reviewTier} onChange={set("reviewTier")} />
        <ChoiceSelect id={`fc-${c.id}`} label="Vérification origine des fonds" options={FUNDS_CHECKS} value={form.fundsCheck} onChange={set("fundsCheck")} />
        {c.attestationSummary ? (
          <div className="min-w-0">
            <p className="mb-1.5 text-sm font-medium">Attestation de don émise</p>
            <p className="text-sm">Oui</p>
          </div>
        ) : (
          <ChoiceSelect
            id={`att-${c.id}`}
            label="Attestation de don émise"
            options={ATTESTATION_ISSUED.filter((o) => o.value !== "OUI")}
            value={form.attestationIssued === "OUI" ? "" : form.attestationIssued}
            onChange={set("attestationIssued")}
          />
        )}
        <div className="min-w-0 sm:col-span-2">
          <Label htmlFor={`ac-${c.id}`}>Affectation confirmée</Label>
          <Input id={`ac-${c.id}`} maxLength={300} value={form.allocationConfirmed} onChange={(e) => set("allocationConfirmed")(e.target.value)} />
        </div>
        <NotesField id={`fu-${c.id}`} label="Suite donnée" value={form.followUp} onChange={set("followUp")} />
        <NotesField id={`notes-${c.id}`} label="Notes internes" value={form.adminNotes} onChange={set("adminNotes")} max={5000} />
        <div className="min-w-0 sm:col-span-2">
          <Label htmlFor={`notify-${c.id}`}>Prévenir le contributeur</Label>
          <Select
            id={`notify-${c.id}`}
            value={form.notify ? "1" : "0"}
            onChange={(e) => setForm((f) => ({ ...f, notify: e.target.value === "1" }))}
          >
            <option value="1">Oui, par courriel si la recevabilité change (sans le contenu du cadre interne)</option>
            <option value="0">Non</option>
          </Select>
        </div>
      </div>
      <Button size="sm" onClick={save} loading={busy} disabled={locked}>
        Enregistrer la décision
      </Button>
    </div>
  );
}
