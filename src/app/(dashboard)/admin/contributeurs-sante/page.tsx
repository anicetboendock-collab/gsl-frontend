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
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { FormModal } from "@/components/admin/motif-modal";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { appendMotifToNotes, motifError, MOTIF_MAX_LENGTH } from "@/lib/admin-motif";
import { LoadError } from "@/components/admin-programme/kit";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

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
  const { data, isLoading, isError, refetch } = useQuery({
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
        {isError && (
          <EmptyState
            title="Chargement impossible"
            description="Les dossiers n'ont pas pu être récupérés."
            action={
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Réessayer
              </Button>
            }
          />
        )}
        {!isLoading && !isError && (data ?? []).length === 0 && <EmptyState title="Aucun dossier" description="Aucune fiche ne correspond aux filtres." />}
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
  const { data, isError, error: loadError, refetch } = useQuery({
    queryKey: ["admin", "contributeurs-sante", "parametres"],
    queryFn: async () => (await apiClient.get<{ thresholds: { currency: string; amount: string }[] }>("/admin/contributeurs-sante/parametres")).data,
  });
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const current = draft ?? Object.fromEntries((data?.thresholds ?? []).map((t) => [t.currency, t.amount]));
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function save() {
    setBusy(true);
    try {
      const thresholds = Object.entries(current)
        .filter(([, v]) => v.trim())
        .map(([currency, amount]) => ({ currency, amount: amount.replace(",", ".").replace(/\s/g, "") }));
      await apiClient.put("/admin/contributeurs-sante/parametres", { thresholds });
      push({ variant: "success", title: "Seuils enregistrés" });
      setDraft(null);
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["admin", "contributeurs-sante", "parametres"] });
    } catch (error) {
      push({ variant: "error", title: "Enregistrement impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  // Sans les seuils enregistrés, ne rien afficher de modifiable : un envoi les effacerait.
  if (isError && !data) return <LoadError error={loadError} onRetry={() => void refetch()} />;

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <h2 className="text-sm font-semibold text-foreground">Seuil des sections 4 et 5 (origine des fonds et pièce justificative)</h2>
        <p className="text-sm text-muted-foreground">
          Seuil « à confirmer » par GCL. Tant qu&apos;aucun seuil n&apos;est fixé pour une devise, les sections 4 et 5 sont facultatives
          (« peut être demandé par GCL »). Un montant égal ou supérieur au seuil les rend obligatoires ; le palier est figé à
          l&apos;enregistrement de chaque fiche.
        </p>
        <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm" data-testid="seuils-actuels">
          {CURRENCIES.map((currency) => (
            <li key={currency}>
              <span className="text-muted-foreground">{currency} : </span>
              <span className="font-medium text-foreground">{(data?.thresholds ?? []).find((t) => t.currency === currency)?.amount || "aucun seuil"}</span>
            </li>
          ))}
        </ul>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setDraft(null);
            setOpen(true);
          }}
        >
          Modifier les seuils
        </Button>
        <FormModal
          open={open}
          onClose={() => setOpen(false)}
          title="Seuils des sections 4 et 5"
          description="Laissez vide pour retirer le seuil d'une devise."
          submitLabel="Enregistrer les seuils"
          canSubmit={draft !== null && !busy}
          onSubmit={save}
        >
          <div className="grid gap-3 sm:grid-cols-2">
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
        </FormModal>
      </CardContent>
    </Card>
  );
}

function ContributionDetail({ id }: { id: string }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [confirmAttestation, setConfirmAttestation] = useState(false);
  const { data: c, isError, error: loadError, refetch } = useQuery({
    queryKey: ["admin", "contributeurs-sante", "detail", id],
    queryFn: async () => (await apiClient.get<Contribution>(`/admin/contributeurs-sante/${id}`)).data!,
  });
  if (isError && !c) {
    return (
      <div className="p-4">
        <LoadError error={loadError} onRetry={() => void refetch()} />
      </div>
    );
  }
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
      push({
        variant: "success",
        title: "Attestation de don émise",
        description: COURRIEL_BRANCHE ? "Le contributeur la reçoit par courriel." : "L'envoi de courriels n'est pas encore actif : le contributeur ne la reçoit pas.",
      });
      setConfirmAttestation(false);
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
            <Button size="sm" variant="outline" disabled={locked || c.admissibility !== "RECEVABLE"} onClick={() => setConfirmAttestation(true)}>
              <Stamp className="h-4 w-4" aria-hidden /> Émettre l&apos;attestation de don
            </Button>
            <FormModal
              open={confirmAttestation}
              onClose={() => setConfirmAttestation(false)}
              title="Émettre l'attestation de don"
              size="sm"
              submitLabel="Émettre l'attestation"
              onSubmit={issueAttestation}
            >
              <p className="text-sm text-foreground">
                {COURRIEL_BRANCHE
                  ? "Un document officiel numéroté est créé et envoyé par courriel au contributeur. Cette émission est définitive."
                  : "Un document officiel numéroté est créé. L'envoi de courriels n'est pas encore actif : le contributeur ne le reçoit pas. Cette émission est définitive."}
              </p>
            </FormModal>
          </>
        )}
      </div>
    </CardContent>
  );
}

function ContributionDecision({ c, onSaved }: { c: Contribution; onSaved: () => void }) {
  const { push } = useToast();
  const initial = () => ({
    admissibility: c.admissibility,
    reviewTier: c.reviewTier || (c.enhancedRequired ? "RENFORCE" : ""),
    fundsCheck: c.fundsCheck,
    attestationIssued: c.attestationIssued,
    allocationConfirmed: c.allocationConfirmed,
    followUp: c.followUp,
    adminNotes: c.adminNotes,
    notify: true,
  });
  const [form, setForm] = useState(initial);
  const [open, setOpen] = useState(false);
  const [motif, setMotif] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const locked = Boolean(c.anonymizedAt);
  // Ajourner ou rejeter un dossier est une décision refusante : le motif est obligatoire.
  const needsMotif = (form.admissibility === "REJETEE" || form.admissibility === "AJOURNEE") && form.admissibility !== c.admissibility;
  const admissibilityLabel = L.admissibility[c.admissibility] ?? "En attente d'examen";

  async function save() {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { ...form };
      if (needsMotif) {
        body.adminNotes = appendMotifToNotes(form.adminNotes, form.admissibility === "REJETEE" ? "Rejet" : "Ajournement", motif);
      }
      if (c.attestationSummary) delete body.attestationIssued;
      await apiClient.post(`/admin/contributeurs-sante/${c.id}/decision`, body);
      push({ variant: "success", title: "Cadre réservé à GCL enregistré" });
      setOpen(false);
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
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[14rem_minmax(0,1fr)]">
        <dt className="text-muted-foreground">Recevabilité</dt>
        <dd>{admissibilityLabel}</dd>
        <dt className="text-muted-foreground">Palier appliqué</dt>
        <dd>{labelsOf(REVIEW_TIERS)[c.reviewTier] ?? "-"}</dd>
        <dt className="text-muted-foreground">Suite donnée</dt>
        <dd className="whitespace-pre-line break-words">{c.followUp || "-"}</dd>
      </dl>
      <Button
        size="sm"
        disabled={locked}
        onClick={() => {
          setForm(initial());
          setMotif("");
          setTouched(false);
          setOpen(true);
        }}
      >
        Modifier la décision
      </Button>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Cadre réservé à GCL"
        description={`Dossier ${c.reference}`}
        size="lg"
        submitLabel="Enregistrer la décision"
        submitting={busy}
        onSubmit={save}
        steps={[
          {
            id: "recevabilite",
            label: "Recevabilité",
            validate: () => {
              if (!form.admissibility) {
                push({ variant: "error", title: "Choisissez la recevabilité" });
                return false;
              }
              return true;
            },
            content: (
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
              </div>
            ),
          },
          {
            id: "suite",
            label: "Suite et notes",
            validate: () => {
              setTouched(true);
              return !needsMotif || motifError(motif) === null;
            },
            content: (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 sm:col-span-2">
                  <Label htmlFor={`ac-${c.id}`}>Affectation confirmée</Label>
                  <Input id={`ac-${c.id}`} maxLength={300} value={form.allocationConfirmed} onChange={(e) => set("allocationConfirmed")(e.target.value)} />
                </div>
                <NotesField id={`fu-${c.id}`} label="Suite donnée" value={form.followUp} onChange={set("followUp")} />
                <NotesField id={`notes-${c.id}`} label="Notes internes" value={form.adminNotes} onChange={set("adminNotes")} max={5000} />
                {needsMotif && (
                  <div className="min-w-0 sm:col-span-2">
                    <Label htmlFor={`motif-${c.id}`}>
                      Motif {form.admissibility === "REJETEE" ? "du rejet" : "de l'ajournement"} (obligatoire)
                    </Label>
                    <Textarea
                      id={`motif-${c.id}`}
                      rows={3}
                      maxLength={MOTIF_MAX_LENGTH}
                      value={motif}
                      aria-invalid={touched && motifError(motif) ? true : undefined}
                      onChange={(e) => setMotif(e.target.value)}
                    />
                    <FieldError message={touched ? (motifError(motif) ?? undefined) : undefined} />
                    <HelpText>Le motif est ajouté aux notes internes.</HelpText>
                  </div>
                )}
                <div className="min-w-0 sm:col-span-2">
                  <Label htmlFor={`notify-${c.id}`}>Prévenir le contributeur</Label>
                  <Select
                    id={`notify-${c.id}`}
                    value={form.notify ? "1" : "0"}
                    onChange={(e) => setForm((f) => ({ ...f, notify: e.target.value === "1" }))}
                  >
                    <option value="1">
                      {COURRIEL_BRANCHE
                        ? "Oui, par courriel si la recevabilité change (sans le contenu du cadre interne)"
                        : "Oui, si la recevabilité change (courriel pas encore actif : rien ne part)"}
                    </option>
                    <option value="0">Non</option>
                  </Select>
                </div>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
