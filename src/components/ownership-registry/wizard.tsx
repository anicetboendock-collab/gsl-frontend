"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChevronLeft, ChevronRight, Plus, Send, Trash2, Upload } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  CONTROL_KINDS,
  COUNTRIES,
  FLOW_KINDS,
  INTEREST_LABELS,
  MPME_BASE,
  NATURE_LABELS,
  countryLabel,
  formatDateTime,
  pct,
  personName,
  uuid,
  type Answers,
  type CompanyData,
  type ControlRow,
  type Controls,
  type Detail,
  type DividendRow,
  type EmployeeRow,
  type EntityRow,
  type FlowRow,
  type HoldingRow,
  type OtpSent,
  type PersonRow,
  type Referentials,
} from "@/lib/ownership-registry";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { ErrorNote, IndicatorsPanel, OtpSignature, PrivateToolNote, Section, maskPhone } from "./shared";
import { LoadError } from "@/components/admin-programme/kit";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";
import { scrollToTop } from "@/lib/scroll";

const STEPS: { key: number; label: string }[] = [
  { key: 1, label: "1. Nature" },
  { key: 2, label: "2. Entreprise (A)" },
  { key: 3, label: "3. Associés directs (B)" },
  { key: 4, label: "4. Chaîne de détention (E)" },
  { key: 5, label: "5. Bénéficiaires effectifs (C)" },
  { key: 6, label: "6. Contrôle par d'autres moyens (D)" },
  { key: 7, label: "7. Flux financiers (F)" },
  { key: 71, label: "7 bis. Travailleurs actionnaires" },
  { key: 72, label: "7 ter. Dividendes" },
  { key: 8, label: "8. Pièces (H)" },
  { key: 9, label: "9. Signatures (I)" },
];

interface Draft {
  company: CompanyData;
  sectorCode: string;
  sectorCodes: string[];
  answers: Answers;
  entities: EntityRow[];
  persons: PersonRow[];
  holdings: HoldingRow[];
  controls: ControlRow[];
  flows: FlowRow[];
  employees: EmployeeRow[];
  dividends: DividendRow[];
}
type SectionKey = "company" | "sector" | "answers" | "structure" | "controls" | "flows" | "employees" | "dividends";

function emptyPerson(): PersonRow {
  return {
    id: uuid(),
    lastName: "",
    middleName: "",
    firstName: "",
    birthDate: null,
    birthPlace: "",
    nationalities: ["CD"],
    address: "",
    idDocumentType: "",
    idDocumentNumber: "",
    idDocumentExpiry: null,
    function: "",
    interests: ["CAPITAL", "VOTES"],
    beneficialOwnerSince: null,
    isPep: null,
    pepFunction: "",
    pepPeriod: "",
    isEffectiveManager: false,
    declaredByDefault: false,
    email: "",
    phone: "",
  };
}

function toDraft(d: Detail): Draft {
  const c = d.content;
  return {
    company: c.company ?? {},
    sectorCode: c.sectorCode ?? "",
    sectorCodes: c.sectorCodes ?? [],
    answers: c.answers ?? {},
    entities: c.entities,
    persons: c.persons,
    holdings: c.holdings,
    controls: c.controls,
    flows: c.flows,
    employees: c.employees,
    dividends: c.dividends,
  };
}

/** Corps de la requête de sauvegarde automatique : seules les sections modifiées sont envoyées. */
function payload(draft: Draft, dirty: Set<SectionKey>) {
  const body: Record<string, unknown> = {};
  if (dirty.has("company")) body.company = draft.company;
  if (dirty.has("sector")) {
    body.sectorCode = draft.sectorCode;
    body.sectorCodes = draft.sectorCodes;
  }
  if (dirty.has("answers")) body.answers = draft.answers;
  if (dirty.has("structure")) {
    body.structure = {
      entities: draft.entities.filter((e) => !e.isSubject).map(({ id, name, country, registrationNumber, isGclGroup }) => ({ id, name, country, registrationNumber, isGclGroup })),
      persons: draft.persons.map((p) => {
        const { fullName: _f, nomineeEstablished: _n, ...rest } = p;
        void _f;
        void _n;
        return { ...rest, birthDate: rest.birthDate || null, idDocumentExpiry: rest.idDocumentExpiry || null, beneficialOwnerSince: rest.beneficialOwnerSince || null };
      }),
      holdings: draft.holdings.map((h) => ({ ...h, startDate: h.startDate || null })),
    };
  }
  if (dirty.has("controls")) body.controls = draft.controls;
  if (dirty.has("flows")) body.flows = draft.flows.map((f) => ({ ...f, annualAmount: f.annualAmount || null }));
  if (dirty.has("employees")) body.employees = draft.employees;
  if (dirty.has("dividends")) body.dividends = draft.dividends;
  return body;
}

export function DeclarationWizard({ declaration }: { declaration: Detail }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [draft, setDraft] = useState<Draft>(() => toDraft(declaration));
  const [step, setStep] = useState(1);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const dirty = useRef<Set<SectionKey>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const id = declaration.id;

  const refs = useQuery({
    queryKey: ["propriete-reelle", "referentiels"],
    queryFn: async () => (await apiClient.get<Referentials>("/propriete-reelle/referentiels")).data!,
  });
  const controls = useQuery({
    queryKey: ["propriete-reelle", "controles", id],
    queryFn: async () => (await apiClient.get<Controls>(`/propriete-reelle/declarations/${id}/controles`)).data!,
    initialData: declaration.controls,
  });

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    if (!dirty.current.size) return;
    const sections = new Set(dirty.current);
    dirty.current.clear();
    setSaving(true);
    try {
      await apiClient.patch(`/propriete-reelle/declarations/${id}`, payload(draftRef.current, sections));
      setSavedAt(new Date().toISOString());
      setSaveError(null);
      await controls.refetch();
    } catch (error) {
      sections.forEach((s) => dirty.current.add(s));
      setSaveError(error);
    } finally {
      setSaving(false);
    }
  }, [id, controls]);

  const update = useCallback(
    (section: SectionKey, change: (d: Draft) => Draft) => {
      setDraft((d) => change(d));
      dirty.current.add(section);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 1500);
    },
    [flush],
  );
  useEffect(() => () => void flush(), [flush]);

  const go = async (next: number) => {
    await flush();
    setStep(next);
    scrollToTop();
  };

  const subject = draft.entities.find((e) => e.isSubject);
  const issuesByStep = useMemo(() => {
    const map = new Map<number, number>();
    controls.data?.issues.forEach((i) => map.set(i.step, (map.get(i.step) ?? 0) + 1));
    return map;
  }, [controls.data]);
  const index = STEPS.findIndex((s) => s.key === step);

  if (refs.isError && !refs.data) return <LoadError error={refs.error} onRetry={() => void refs.refetch()} />;
  if (!refs.data) return <Skeleton className="h-96 w-full" />;
  const props = { draft, update, refs: refs.data, controls: controls.data, declaration, subjectId: subject?.id ?? "" };

  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_1fr]">
      <nav aria-label="Étapes de la déclaration" className="lg:sticky lg:top-4 lg:self-start">
        <ol className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
          {STEPS.map((s) => {
            const count = issuesByStep.get(s.key) ?? 0;
            return (
              <li key={s.key} className="shrink-0">
                <button
                  type="button"
                  onClick={() => go(s.key)}
                  aria-current={step === s.key ? "step" : undefined}
                  className={`focus-ring flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm ${step === s.key ? "bg-primary-50 font-semibold text-primary-700" : "text-muted-foreground hover:bg-surface-muted"}`}
                >
                  <span>{s.label}</span>
                  {count ? (
                    <Badge tone="warning" aria-label={`${count} point(s) à corriger`}>
                      {count}
                    </Badge>
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-success" aria-label="Aucun point bloquant" />
                  )}
                </button>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-xs text-muted-foreground" aria-live="polite">
          {saving ? "Enregistrement…" : savedAt ? `Brouillon enregistré (${formatDateTime(savedAt)})` : "Sauvegarde automatique du brouillon"}
        </p>
      </nav>
      <div className="min-w-0 space-y-4">
        {saveError ? <ErrorNote error={saveError} /> : null}
        {declaration.status === "INCOMPLETE" && !!declaration.missingItems?.length && (
          <div role="alert" className="rounded-lg bg-warning/5 p-4 text-sm">
            <p className="font-semibold text-foreground">La Cellule a déclaré le dossier incomplet :</p>
            <ul className="mt-1 list-disc pl-5">
              {declaration.missingItems.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        )}
        <StepIssues controls={controls.data} step={step} />
        {step === 1 && <StepNature declaration={declaration} />}
        {step === 2 && <StepCompany {...props} />}
        {step === 3 && <StepDirect {...props} />}
        {step === 4 && <StepChain {...props} />}
        {step === 5 && <StepPersons {...props} />}
        {step === 6 && <StepControls {...props} onUploaded={() => controls.refetch()} />}
        {step === 7 && <StepFlows {...props} />}
        {step === 71 && <StepEmployees {...props} />}
        {step === 72 && <StepDividends {...props} />}
        {step === 8 && <StepPieces {...props} onUploaded={() => controls.refetch()} />}
        {step === 9 && (
          <StepSignatures
            {...props}
            flush={flush}
            onChange={() => controls.refetch()}
            onDeposited={async () => {
              push({
                  title: "Déclaration déposée",
                  description: COURRIEL_BRANCHE ? "Un accusé de dépôt vous a été envoyé." : "L'envoi de courriels n'est pas encore actif : aucun accusé de dépôt n'est envoyé par courriel.",
                  variant: "success",
                });
              await queryClient.invalidateQueries({ queryKey: ["propriete-reelle"] });
            }}
          />
        )}
        <div className="flex justify-between gap-3">
          <Button variant="outline" onClick={() => go(STEPS[Math.max(0, index - 1)]?.key ?? 1)} disabled={index === 0}>
            <ChevronLeft className="h-4 w-4" aria-hidden /> Étape précédente
          </Button>
          <Button onClick={() => go(STEPS[Math.min(STEPS.length - 1, index + 1)]?.key ?? 9)} disabled={index === STEPS.length - 1}>
            Étape suivante <ChevronRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
        <PrivateToolNote />
      </div>
    </div>
  );
}

function StepIssues({ controls, step }: { controls?: Controls; step: number }) {
  const issues = controls?.issues.filter((i) => i.step === step) ?? [];
  if (!issues.length) return null;
  return (
    <div role="status" className="rounded-lg bg-warning/5 p-4 text-sm">
      <p className="font-semibold text-foreground">Contrôles automatiques à satisfaire avant le dépôt :</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {issues.map((i, n) => (
          <li key={`${i.code}-${n}`}>{i.message}</li>
        ))}
      </ul>
    </div>
  );
}

type StepProps = {
  draft: Draft;
  update: (section: SectionKey, change: (d: Draft) => Draft) => void;
  refs: Referentials;
  controls?: Controls;
  declaration: Detail;
  subjectId: string;
};

function StepNature({ declaration }: { declaration: Detail }) {
  return (
    <Section title="Nature de la déclaration" description="Une seule déclaration en cours par entreprise.">
      <p className="text-sm">
        <span className="font-semibold">{NATURE_LABELS[declaration.content.nature]}</span>, version {declaration.version}, dossier n° {declaration.fileNumber}.
      </p>
      {declaration.content.nature !== "INITIALE" && (
        <p className="text-sm text-muted-foreground">
          La structure de la version qui fait foi a été reprise : modifiez ce qui a changé. L&apos;ancienne version reste consultable dans l&apos;historique.
        </p>
      )}
    </Section>
  );
}

function Field({ label, children, hint, htmlFor }: { label: string; children: React.ReactNode; hint?: string; htmlFor: string }) {
  return (
    <div>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

const COMPANY_FIELDS: [string, string, string?][] = [
  ["name", "Dénomination sociale"],
  ["legalForm", "Forme juridique"],
  ["rccm", "N° RCCM", "Format : CD/KNG/RCCM/23-B-01234"],
  ["idNat", "Identification nationale"],
  ["taxNumber", "Numéro Impôt"],
  ["arspNumber", "N° d'enregistrement ARSP (le cas échéant)"],
  ["headOffice", "Siège social"],
  ["mainActivity", "Activité principale inscrite au RCCM"],
  ["guichet", "Guichet sectoriel GCL"],
  ["employeesTotal", "Effectif salarié total"],
  ["employeesCongolese", "Dont salariés congolais"],
  ["shareCapital", "Capital social"],
  ["capitalCurrency", "Devise du capital"],
  ["legalRepName", "Représentant légal : nom"],
  ["legalRepFunction", "Représentant légal : fonction"],
  ["legalRepPhone", "Représentant légal : téléphone"],
  ["legalRepEmail", "Représentant légal : courriel"],
];
const NUMERIC = new Set(["employeesTotal", "employeesCongolese"]);

function StepCompany({ draft, update, refs }: StepProps) {
  const set = (key: string, value: string) =>
    update("company", (d) => ({ ...d, company: { ...d.company, [key]: NUMERIC.has(key) ? (value === "" ? null : Number(value)) : value } }));
  const sector = refs.sectors.find((s) => s.code === draft.sectorCode);
  return (
    <Section title="A. Identification de l'entreprise" description="Données reprises du Parcours MPME quand elles sont connues ; les champs sont obligatoires sauf mention contraire.">
      <div className="grid gap-4 sm:grid-cols-2">
        {COMPANY_FIELDS.map(([key, label, hint]) => (
          <Field key={key} label={label} hint={hint} htmlFor={`company-${key}`}>
            <Input
              id={`company-${key}`}
              type={NUMERIC.has(key) ? "number" : key === "legalRepEmail" ? "email" : "text"}
              min={NUMERIC.has(key) ? 0 : undefined}
              value={(draft.company[key] as string | number | undefined) ?? ""}
              onChange={(e) => set(key, e.target.value)}
            />
          </Field>
        ))}
        <Field label="Sous-traitant enregistré à l'ARSP ?" htmlFor="company-arsp">
          <Select
            id="company-arsp"
            value={draft.company.arspRegistered === true ? "oui" : draft.company.arspRegistered === false ? "non" : ""}
            onChange={(e) => update("company", (d) => ({ ...d, company: { ...d.company, arspRegistered: e.target.value === "" ? null : e.target.value === "oui" } }))}
          >
            <option value="">Choisir</option>
            <option value="non">Non</option>
            <option value="oui">Oui</option>
          </Select>
        </Field>
        {draft.company.arspRegistered === true && (
          <Field label="N° d'attestation ARSP" htmlFor="company-arsp-number">
            <Input id="company-arsp-number" value={(draft.company.arspAttestationNumber as string) ?? ""} onChange={(e) => set("arspAttestationNumber", e.target.value)} />
          </Field>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Secteur au sens de l'Art. 22, Loi n° 26/018 (Annexe 5)" htmlFor="company-sector" hint={sector ? (sector.sectorLegislation ? sector.mention : `Seuil personnes physiques : ${pct(sector.naturalPerson)} ; travailleurs : ${sector.workers ? pct(sector.workers) : "aucune part fixée"}`) : undefined}>
          <Select id="company-sector" value={draft.sectorCode} onChange={(e) => update("sector", (d) => ({ ...d, sectorCode: e.target.value }))}>
            <option value="">Choisir le secteur</option>
            {refs.sectors.map((s) => (
              <option key={s.code} value={s.code}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Autres activités (facultatif)" htmlFor="company-sectors" hint="En cas d'activités multiples, le seuil le plus élevé s'applique sauf justification retenue par la Cellule.">
          <Select
            id="company-sectors"
            multiple
            className="h-28"
            value={draft.sectorCodes}
            onChange={(e) => update("sector", (d) => ({ ...d, sectorCodes: Array.from(e.target.selectedOptions).map((o) => o.value) }))}
          >
            {refs.sectors
              .filter((s) => s.code !== draft.sectorCode)
              .map((s) => (
                <option key={s.code} value={s.code}>
                  {s.label}
                </option>
              ))}
          </Select>
        </Field>
      </div>
    </Section>
  );
}

function holderName(draft: Draft, holderId: string) {
  const e = draft.entities.find((x) => x.id === holderId);
  if (e) return e.name || "Société sans nom";
  const p = draft.persons.find((x) => x.id === holderId);
  return p ? personName(p) : "-";
}

function HoldersEditor({ draft, update, heldId, title }: StepProps & { heldId: string; title: string }) {
  const rows = draft.holdings.map((h, i) => ({ h, i })).filter(({ h }) => h.heldId === heldId);
  const totalCapital = rows.reduce((s, { h }) => s + Number(h.capitalPct || 0), 0);
  const totalVotes = rows.reduce((s, { h }) => s + Number(h.votesPct || 0), 0);
  const ok = Math.abs(totalCapital - 100) <= 0.01 && Math.abs(totalVotes - 100) <= 0.01;
  const setHolding = (i: number, patch: Partial<HoldingRow>) =>
    update("structure", (d) => ({ ...d, holdings: d.holdings.map((h, n) => (n === i ? { ...h, ...patch } : h)) }));
  const setHolderName = (holderId: string, value: string) =>
    update("structure", (d) => ({
      ...d,
      entities: d.entities.map((e) => (e.id === holderId ? { ...e, name: value } : e)),
      persons: d.persons.map((p) => (p.id === holderId ? { ...p, lastName: value } : p)),
    }));
  const setNationality = (holderId: string, value: string) =>
    update("structure", (d) => ({
      ...d,
      entities: d.entities.map((e) => (e.id === holderId ? { ...e, country: value } : e)),
      persons: d.persons.map((p) => (p.id === holderId ? { ...p, nationalities: [value, ...p.nationalities.filter((n) => n !== value).slice(1)] } : p)),
    }));
  const add = (kind: "person" | "entity") =>
    update("structure", (d) => {
      const newId = uuid();
      const entities = kind === "entity" ? [...d.entities, { id: newId, name: "", country: "CD", registrationNumber: "", isSubject: false, isGclGroup: false }] : d.entities;
      const persons = kind === "person" ? [...d.persons, { ...emptyPerson(), id: newId }] : d.persons;
      return { ...d, entities, persons, holdings: [...d.holdings, { holderId: newId, heldId, capitalPct: "", votesPct: "", startDate: null }] };
    });
  const remove = (i: number) => update("structure", (d) => ({ ...d, holdings: d.holdings.filter((_, n) => n !== i) }));
  const reuse = (holderId: string) =>
    update("structure", (d) => ({ ...d, holdings: [...d.holdings, { holderId, heldId, capitalPct: "", votesPct: "", startDate: null }] }));
  const candidates = [...draft.persons.map((p) => ({ id: p.id, label: personName(p) })), ...draft.entities.filter((e) => !e.isSubject && e.id !== heldId).map((e) => ({ id: e.id, label: e.name || "Société sans nom" }))].filter(
    (c) => !rows.some(({ h }) => h.holderId === c.id),
  );

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold">{title}</h4>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="py-1 pr-2 font-medium">Associé</th>
              <th className="py-1 pr-2 font-medium">Nationalité / pays d&apos;immatriculation</th>
              <th className="py-1 pr-2 font-medium">% du capital</th>
              <th className="py-1 pr-2 font-medium">% des votes</th>
              <th className="py-1 pr-2 font-medium">Depuis le</th>
              <th className="py-1 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ h, i }) => {
              const entity = draft.entities.find((e) => e.id === h.holderId);
              const person = draft.persons.find((p) => p.id === h.holderId);
              return (
                <tr key={`${h.holderId}-${i}`} className="border-t border-border align-top">
                  <td className="py-2 pr-2">
                    <Input aria-label={`Nom de l'associé ${i + 1}`} value={entity ? entity.name : person ? person.lastName : ""} onChange={(e) => setHolderName(h.holderId, e.target.value)} placeholder={entity ? "Dénomination" : "Nom de la personne"} />
                    <span className="text-xs text-muted-foreground">{entity ? "Personne morale" : "Personne physique"}</span>
                  </td>
                  <td className="py-2 pr-2">
                    <Select aria-label="Nationalité ou pays" value={entity ? entity.country : (person?.nationalities[0] ?? "")} onChange={(e) => setNationality(h.holderId, e.target.value)}>
                      {Object.entries(COUNTRIES).map(([code, label]) => (
                        <option key={code} value={code}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="py-2 pr-2">
                    <Input aria-label="Pourcentage du capital" type="number" step="0.01" min={0} max={100} value={h.capitalPct} onChange={(e) => setHolding(i, { capitalPct: e.target.value, votesPct: h.votesPct === h.capitalPct ? e.target.value : h.votesPct })} />
                  </td>
                  <td className="py-2 pr-2">
                    <Input aria-label="Pourcentage des droits de vote" type="number" step="0.01" min={0} max={100} value={h.votesPct} onChange={(e) => setHolding(i, { votesPct: e.target.value })} />
                  </td>
                  <td className="py-2 pr-2">
                    <Input aria-label="Date de début de la détention" type="date" value={h.startDate ?? ""} onChange={(e) => setHolding(i, { startDate: e.target.value || null })} />
                  </td>
                  <td className="py-2">
                    <Button variant="ghost" size="icon" onClick={() => remove(i)} aria-label={`Retirer ${holderName(draft, h.holderId)}`}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-border text-sm font-semibold">
              <td className="py-2" colSpan={2}>
                Total
              </td>
              <td className={ok ? "text-success" : "text-warning"}>{pct(totalCapital)}</td>
              <td className={ok ? "text-success" : "text-warning"}>{pct(totalVotes)}</td>
              <td colSpan={2} className="text-xs font-normal text-muted-foreground">
                Attendu : 100 % (tolérance 0,01)
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => add("person")}>
          <Plus className="h-4 w-4" aria-hidden /> Personne physique
        </Button>
        <Button variant="outline" size="sm" onClick={() => add("entity")}>
          <Plus className="h-4 w-4" aria-hidden /> Personne morale
        </Button>
        {candidates.length > 0 && (
          <Select aria-label="Ajouter un associé déjà déclaré" className="w-auto" value="" onChange={(e) => e.target.value && reuse(e.target.value)}>
            <option value="">Ajouter un associé déjà déclaré…</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        )}
      </div>
    </div>
  );
}

function StepDirect(props: StepProps) {
  return (
    <Section title="B. Associés directs" description="Tels qu'inscrits dans les statuts et le registre des titres. Les totaux du capital et des votes doivent être égaux à 100 %.">
      <HoldersEditor {...props} heldId={props.subjectId} title="Associés de l'entreprise" />
    </Section>
  );
}

function StepChain(props: StepProps) {
  const { draft, update } = props;
  const chain = draft.entities.filter((e) => !e.isSubject);
  if (!chain.length) {
    return (
      <Section title="E. Chaîne de détention indirecte">
        <p className="text-sm text-muted-foreground">Aucun associé personne morale : la chaîne de détention est sans objet (« Néant »).</p>
      </Section>
    );
  }
  const setEntity = (id: string, patch: Partial<EntityRow>) => update("structure", (d) => ({ ...d, entities: d.entities.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  return (
    <Section title="E. Chaîne de détention indirecte" description="Pour chaque société, déclarez ses propres associés jusqu'aux personnes physiques (Art. 8). Une boucle (A détient B qui détient A) est refusée.">
      {chain.map((e) => (
        <div key={e.id} className="space-y-3 rounded-xl border border-border p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Dénomination" htmlFor={`entity-name-${e.id}`}>
              <Input id={`entity-name-${e.id}`} value={e.name} onChange={(ev) => setEntity(e.id, { name: ev.target.value })} />
            </Field>
            <Field label="Pays d'immatriculation" htmlFor={`entity-country-${e.id}`}>
              <Select id={`entity-country-${e.id}`} value={e.country} onChange={(ev) => setEntity(e.id, { country: ev.target.value })}>
                {Object.entries(COUNTRIES).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="N° d'immatriculation" htmlFor={`entity-number-${e.id}`}>
              <Input id={`entity-number-${e.id}`} value={e.registrationNumber} onChange={(ev) => setEntity(e.id, { registrationNumber: ev.target.value })} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={e.isGclGroup} onChange={(ev) => setEntity(e.id, { isGclGroup: ev.target.checked })} />
            Il s&apos;agit de GCL Group SAS
          </label>
          <HoldersEditor {...props} heldId={e.id} title={`Associés de ${e.name || "cette société"}`} />
        </div>
      ))}
    </Section>
  );
}

function StepPersons({ draft, update, controls }: StepProps) {
  const mandatory = new Map((controls?.mandatoryPersons ?? []).map((m) => [m.personId, m]));
  const setPerson = (id: string, patch: Partial<PersonRow>) => update("structure", (d) => ({ ...d, persons: d.persons.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  const addManager = () => update("structure", (d) => ({ ...d, persons: [...d.persons, { ...emptyPerson(), interests: ["DIRIGEANT"], isEffectiveManager: true, declaredByDefault: true }] }));
  return (
    <Section
      title="C. Bénéficiaires effectifs"
      description="Le système liste les personnes à déclarer obligatoirement (Art. 6) : 5 % ou plus du capital ou des votes, contrôle par d'autres moyens, toute personne de nationalité congolaise détenant une participation ; à défaut, le ou les dirigeants effectifs."
    >
      {draft.persons.length === 0 && <p className="text-sm text-muted-foreground">Déclarez d&apos;abord les associés (étapes 3 et 4).</p>}
      {draft.persons.map((p) => {
        const m = mandatory.get(p.id);
        const f = (key: keyof PersonRow) => `person-${String(key)}-${p.id}`;
        return (
          <details key={p.id} open={!!m && !m.complete} className="rounded-xl border border-border p-4">
            <summary className="cursor-pointer text-sm font-semibold">
              {personName(p)}{" "}
              {m ? <Badge tone={m.complete ? "success" : "warning"}>{m.complete ? "À déclarer, fiche complète" : "À déclarer, fiche incomplète"}</Badge> : <Badge tone="muted">Non exigé</Badge>}
              {m && <span className="ml-2 text-xs font-normal text-muted-foreground">{m.reasonLabels.join(" ; ")} · capital {pct(m.capital)}, votes {pct(m.votes)}</span>}
            </summary>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Field label="Nom" htmlFor={f("lastName")}>
                <Input id={f("lastName")} value={p.lastName} onChange={(e) => setPerson(p.id, { lastName: e.target.value })} />
              </Field>
              <Field label="Post-nom" htmlFor={f("middleName")}>
                <Input id={f("middleName")} value={p.middleName} onChange={(e) => setPerson(p.id, { middleName: e.target.value })} />
              </Field>
              <Field label="Prénom" htmlFor={f("firstName")}>
                <Input id={f("firstName")} value={p.firstName} onChange={(e) => setPerson(p.id, { firstName: e.target.value })} />
              </Field>
              <Field label="Date de naissance" htmlFor={f("birthDate")}>
                <Input id={f("birthDate")} type="date" value={p.birthDate ?? ""} onChange={(e) => setPerson(p.id, { birthDate: e.target.value || null })} />
              </Field>
              <Field label="Lieu de naissance" htmlFor={f("birthPlace")}>
                <Input id={f("birthPlace")} value={p.birthPlace} onChange={(e) => setPerson(p.id, { birthPlace: e.target.value })} />
              </Field>
              <Field label="Nationalité(s)" htmlFor={f("nationalities")} hint="Plusieurs choix possibles : une double nationalité dont congolaise est comptée et signalée.">
                <Select
                  id={f("nationalities")}
                  multiple
                  className="h-24"
                  value={p.nationalities}
                  onChange={(e) => setPerson(p.id, { nationalities: Array.from(e.target.selectedOptions).map((o) => o.value) })}
                >
                  {Object.entries(COUNTRIES).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Adresse de résidence" htmlFor={f("address")}>
                <Input id={f("address")} value={p.address ?? ""} onChange={(e) => setPerson(p.id, { address: e.target.value })} />
              </Field>
              <Field label="Type de pièce d'identité" htmlFor={f("idDocumentType")}>
                <Select id={f("idDocumentType")} value={p.idDocumentType} onChange={(e) => setPerson(p.id, { idDocumentType: e.target.value })}>
                  <option value="">Choisir</option>
                  <option>Carte d&apos;électeur</option>
                  <option>Passeport</option>
                  <option>Titre de séjour</option>
                </Select>
              </Field>
              <Field label="Numéro de la pièce" htmlFor={f("idDocumentNumber")}>
                <Input id={f("idDocumentNumber")} value={p.idDocumentNumber ?? ""} onChange={(e) => setPerson(p.id, { idDocumentNumber: e.target.value })} />
              </Field>
              <Field label="Date d'expiration de la pièce" htmlFor={f("idDocumentExpiry")}>
                <Input id={f("idDocumentExpiry")} type="date" value={p.idDocumentExpiry ?? ""} onChange={(e) => setPerson(p.id, { idDocumentExpiry: e.target.value || null })} />
              </Field>
              <Field label="Fonction dans l'entreprise" htmlFor={f("function")}>
                <Input id={f("function")} value={p.function} onChange={(e) => setPerson(p.id, { function: e.target.value })} />
              </Field>
              <Field label="Bénéficiaire effectif depuis le" htmlFor={f("beneficialOwnerSince")}>
                <Input id={f("beneficialOwnerSince")} type="date" value={p.beneficialOwnerSince ?? ""} onChange={(e) => setPerson(p.id, { beneficialOwnerSince: e.target.value || null })} />
              </Field>
              <Field label="Courriel (lien de consentement)" htmlFor={f("email")}>
                <Input id={f("email")} type="email" value={p.email ?? ""} onChange={(e) => setPerson(p.id, { email: e.target.value })} />
              </Field>
              <Field label="Téléphone (lien de consentement)" htmlFor={f("phone")}>
                <Input id={f("phone")} type="tel" value={p.phone ?? ""} onChange={(e) => setPerson(p.id, { phone: e.target.value })} />
              </Field>
              <Field label="Personne politiquement exposée ?" htmlFor={f("isPep")}>
                <Select id={f("isPep")} value={p.isPep === true ? "oui" : p.isPep === false ? "non" : ""} onChange={(e) => setPerson(p.id, { isPep: e.target.value === "" ? null : e.target.value === "oui" })}>
                  <option value="">Choisir</option>
                  <option value="non">Non</option>
                  <option value="oui">Oui</option>
                </Select>
              </Field>
            </div>
            {p.isPep && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Fonction exercée (PPE)" htmlFor={f("pepFunction")}>
                  <Input id={f("pepFunction")} value={p.pepFunction} onChange={(e) => setPerson(p.id, { pepFunction: e.target.value })} />
                </Field>
                <Field label="Période" htmlFor={f("pepPeriod")}>
                  <Input id={f("pepPeriod")} value={p.pepPeriod} onChange={(e) => setPerson(p.id, { pepPeriod: e.target.value })} />
                </Field>
              </div>
            )}
            <fieldset className="mt-3">
              <legend className="text-sm font-medium">Nature de l&apos;intérêt</legend>
              <div className="mt-1 flex flex-wrap gap-4">
                {Object.entries(INTEREST_LABELS).map(([code, label]) => (
                  <label key={code} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={p.interests.includes(code)}
                      onChange={(e) => setPerson(p.id, { interests: e.target.checked ? [...p.interests, code] : p.interests.filter((x) => x !== code) })}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={p.isEffectiveManager} onChange={(e) => setPerson(p.id, { isEffectiveManager: e.target.checked })} />
                Dirigeant effectif
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={p.declaredByDefault} onChange={(e) => setPerson(p.id, { declaredByDefault: e.target.checked })} />
                Déclaré à défaut
              </label>
            </div>
            {m && !m.complete && <p className="mt-2 text-xs text-warning">À compléter : {m.missing.join(", ")}.</p>}
          </details>
        );
      })}
      <Button variant="outline" size="sm" onClick={addManager}>
        <Plus className="h-4 w-4" aria-hidden /> Ajouter un dirigeant effectif (déclaré à défaut)
      </Button>
    </Section>
  );
}

function YesNo({ id, label, value, onChange }: { id: string; label: string; value?: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-1 flex gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="radio" name={id} checked={value === false} onChange={() => onChange(false)} /> Non
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name={id} checked={value === true} onChange={() => onChange(true)} /> Oui
        </label>
      </div>
    </fieldset>
  );
}

function UploadButton({ declarationId, kind, label, personId, entityId, fiscalYear, onUploaded }: { declarationId: string; kind: string; label: string; personId?: string | null; entityId?: string | null; fiscalYear?: number | null; onUploaded: () => void }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const inputId = `upload-${kind}-${personId ?? ""}${entityId ?? ""}${fiscalYear ?? ""}`;
  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      push({ title: "Fichier trop volumineux", description: "10 Mo au maximum par pièce.", variant: "error" });
      return;
    }
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    form.append("kind", kind);
    if (personId) form.append("personId", personId);
    if (entityId) form.append("entityId", entityId);
    if (fiscalYear) form.append("fiscalYear", String(fiscalYear));
    try {
      await apiClient.upload(`/propriete-reelle/declarations/${declarationId}/pieces`, form);
      push({ title: "Pièce téléversée", description: label, variant: "success" });
      onUploaded();
    } catch (error) {
      push({ title: "Pièce refusée", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <label htmlFor={inputId} className="focus-within:ring-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-surface-muted">
      <Upload className="h-4 w-4" aria-hidden />
      {busy ? "Envoi…" : "Téléverser"}
      <span className="sr-only"> : {label}</span>
      <input id={inputId} type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} disabled={busy} />
    </label>
  );
}

function StepControls({ draft, update, declaration, onUploaded }: StepProps & { onUploaded: () => void }) {
  const set = (i: number, patch: Partial<ControlRow>) => update("controls", (d) => ({ ...d, controls: d.controls.map((c, n) => (n === i ? { ...c, ...patch } : c)) }));
  return (
    <Section title="D. Contrôle par d'autres moyens" description="Pacte d'associés, procuration, droit de nomination des dirigeants, financement conditionnel, contrat de gestion ou tout autre accord conférant un pouvoir de décision.">
      <YesNo id="has-control" label="Un tel accord existe-t-il ?" value={draft.answers.hasOtherControl} onChange={(v) => update("answers", (d) => ({ ...d, answers: { ...d.answers, hasOtherControl: v } }))} />
      {draft.answers.hasOtherControl && (
        <>
          {draft.controls.map((c, i) => (
            <div key={i} className="grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-2">
              <Field label="Nature de l'accord" htmlFor={`control-kind-${i}`}>
                <Select id={`control-kind-${i}`} value={c.kind} onChange={(e) => set(i, { kind: e.target.value })}>
                  {Object.entries(CONTROL_KINDS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Personne qui exerce le contrôle" htmlFor={`control-beneficiary-${i}`}>
                <Select id={`control-beneficiary-${i}`} value={c.beneficiaryId ?? ""} onChange={(e) => set(i, { beneficiaryId: e.target.value || null })}>
                  <option value="">Choisir</option>
                  {draft.persons.map((p) => (
                    <option key={p.id} value={p.id}>
                      {personName(p)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Parties" htmlFor={`control-parties-${i}`}>
                <Input id={`control-parties-${i}`} value={c.parties} onChange={(e) => set(i, { parties: e.target.value })} />
              </Field>
              <Field label="Pouvoirs conférés" htmlFor={`control-powers-${i}`}>
                <Textarea id={`control-powers-${i}`} value={c.powers} onChange={(e) => set(i, { powers: e.target.value })} />
              </Field>
              <Button variant="ghost" size="sm" onClick={() => update("controls", (d) => ({ ...d, controls: d.controls.filter((_, n) => n !== i) }))}>
                <Trash2 className="h-4 w-4" aria-hidden /> Retirer
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => update("controls", (d) => ({ ...d, controls: [...d.controls, { kind: "PACTE", beneficiaryId: null, parties: "", powers: "", pieceId: null }] }))}>
              <Plus className="h-4 w-4" aria-hidden /> Ajouter un accord
            </Button>
            <UploadButton declarationId={declaration.id} kind="PACTE_CONTROLE" label="Pacte, procuration ou contrat (obligatoire)" onUploaded={onUploaded} />
          </div>
        </>
      )}
    </Section>
  );
}

function StepFlows({ draft, update }: StepProps) {
  const set = (i: number, patch: Partial<FlowRow>) => update("flows", (d) => ({ ...d, flows: d.flows.map((f, n) => (n === i ? { ...f, ...patch } : f)) }));
  return (
    <Section title="F. Relations d'affaires et flux financiers" description="Frais de gestion, contrats avec des sociétés liées, prêts d'associés, participation de GCL Group SAS.">
      {draft.flows.map((f, i) => (
        <div key={i} className="grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-3">
          <Field label="Nature" htmlFor={`flow-kind-${i}`}>
            <Select id={`flow-kind-${i}`} value={f.kind} onChange={(e) => set(i, { kind: e.target.value })}>
              {Object.entries(FLOW_KINDS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Bénéficiaire ou contrepartie" htmlFor={`flow-cp-${i}`}>
            <Input id={`flow-cp-${i}`} value={f.counterparty} onChange={(e) => set(i, { counterparty: e.target.value })} />
          </Field>
          <Field label="Pays" htmlFor={`flow-country-${i}`}>
            <Select id={`flow-country-${i}`} value={f.counterpartyCountry} onChange={(e) => set(i, { counterpartyCountry: e.target.value })}>
              <option value="">-</option>
              {Object.entries(COUNTRIES).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Montant annuel" htmlFor={`flow-amount-${i}`}>
            <Input id={`flow-amount-${i}`} type="number" min={0} value={f.annualAmount ?? ""} onChange={(e) => set(i, { annualAmount: e.target.value })} />
          </Field>
          <Field label="Devise" htmlFor={`flow-currency-${i}`}>
            <Select id={`flow-currency-${i}`} value={f.currency} onChange={(e) => set(i, { currency: e.target.value })}>
              <option>USD</option>
              <option>CDF</option>
            </Select>
          </Field>
          <Field label="Conditions (remboursement, durée)" htmlFor={`flow-cond-${i}`}>
            <Input id={`flow-cond-${i}`} value={f.conditions} onChange={(e) => set(i, { conditions: e.target.value })} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.counterpartyIsShareholder} onChange={(e) => set(i, { counterpartyIsShareholder: e.target.checked })} />
            Associé de l&apos;entreprise
          </label>
          <Button variant="ghost" size="sm" onClick={() => update("flows", (d) => ({ ...d, flows: d.flows.filter((_, n) => n !== i) }))}>
            <Trash2 className="h-4 w-4" aria-hidden /> Retirer
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        onClick={() => update("flows", (d) => ({ ...d, flows: [...d.flows, { kind: "FRAIS_GESTION", counterparty: "", counterpartyCountry: "", counterpartyIsShareholder: false, nature: "", annualAmount: null, currency: "USD", conditions: "" }] }))}
      >
        <Plus className="h-4 w-4" aria-hidden /> Ajouter un flux
      </Button>
      <YesNo id="gcl-group" label="GCL Group SAS détient-elle une participation au capital ?" value={draft.answers.gclGroupParticipation} onChange={(v) => update("answers", (d) => ({ ...d, answers: { ...d.answers, gclGroupParticipation: v } }))} />
      {draft.answers.gclGroupParticipation && (
        <div className="max-w-xs">
          <Field label="Pourcentage détenu par GCL Group SAS" htmlFor="gcl-group-pct" hint="Cette participation est signalée aux donneurs d'ordres consultant la fiche (Art. 18).">
            <Input id="gcl-group-pct" type="number" min={0} max={100} step="0.01" value={draft.answers.gclGroupPct ?? ""} onChange={(e) => update("answers", (d) => ({ ...d, answers: { ...d.answers, gclGroupPct: e.target.value } }))} />
          </Field>
        </div>
      )}
      <YesNo id="older" label="L'entreprise existe-t-elle depuis plus d'un an ?" value={draft.answers.olderThanOneYear} onChange={(v) => update("answers", (d) => ({ ...d, answers: { ...d.answers, olderThanOneYear: v } }))} />
    </Section>
  );
}

function StepEmployees({ draft, update }: StepProps) {
  const set = (i: number, patch: Partial<EmployeeRow>) => update("employees", (d) => ({ ...d, employees: d.employees.map((e, n) => (n === i ? { ...e, ...patch } : e)) }));
  const total = draft.employees.filter((e) => e.nationalities.includes("CD")).reduce((s, e) => s + Number(e.capitalPct || 0), 0);
  return (
    <Section title="F bis. Travailleurs congolais actionnaires" description="Liste distincte (nom, fonction, part détenue), que le seuil de 5 % soit atteint ou non. Cohérence contrôlée avec la structure et le registre du personnel téléversé.">
      {draft.employees.map((e, i) => (
        <div key={i} className="grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-4">
          <Field label="Associé correspondant" htmlFor={`emp-person-${i}`}>
            <Select
              id={`emp-person-${i}`}
              value={e.personId ?? ""}
              onChange={(ev) => {
                const p = draft.persons.find((x) => x.id === ev.target.value);
                set(i, { personId: ev.target.value || null, fullName: p ? personName(p) : e.fullName, nationalities: p ? p.nationalities : e.nationalities });
              }}
            >
              <option value="">Choisir</option>
              {draft.persons.map((p) => (
                <option key={p.id} value={p.id}>
                  {personName(p)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Fonction" htmlFor={`emp-fn-${i}`}>
            <Input id={`emp-fn-${i}`} value={e.function} onChange={(ev) => set(i, { function: ev.target.value })} />
          </Field>
          <Field label="Nationalité" htmlFor={`emp-nat-${i}`}>
            <Input id={`emp-nat-${i}`} readOnly value={e.nationalities.map(countryLabel).join(", ")} />
          </Field>
          <Field label="% du capital" htmlFor={`emp-pct-${i}`}>
            <Input id={`emp-pct-${i}`} type="number" step="0.01" min={0} max={100} value={e.capitalPct} onChange={(ev) => set(i, { capitalPct: ev.target.value })} />
          </Field>
          <Button variant="ghost" size="sm" onClick={() => update("employees", (d) => ({ ...d, employees: d.employees.filter((_, n) => n !== i) }))}>
            <Trash2 className="h-4 w-4" aria-hidden /> Retirer
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => update("employees", (d) => ({ ...d, employees: [...d.employees, { personId: null, fullName: "", function: "", nationalities: ["CD"], capitalPct: "" }] }))}>
        <Plus className="h-4 w-4" aria-hidden /> Ajouter un salarié actionnaire
      </Button>
      <p className="text-sm">
        Total travailleurs congolais : <span className="font-semibold">{pct(total)}</span>
      </p>
    </Section>
  );
}

function StepDividends({ draft, update }: StepProps) {
  const year = new Date().getFullYear();
  const years = [year - 3, year - 2, year - 1];
  const get = (y: number): DividendRow => draft.dividends.find((d) => d.fiscalYear === y) ?? { fiscalYear: y, distributed: false, totalAmount: null, congoleseAmount: null, currency: "USD", paidInRdcAccounts: null, noDistributionReason: "" };
  const set = (y: number, patch: Partial<DividendRow>) =>
    update("dividends", (d) => {
      const rows = years.map((yy) => (yy === y ? { ...get(yy), ...patch } : get(yy)));
      return { ...d, dividends: rows };
    });
  return (
    <Section title="F ter. Dividendes des trois derniers exercices" description="Si des dividendes ont été distribués, la preuve du versement est obligatoire ; sinon, joignez le procès-verbal de perte ou de réinvestissement (étape 8).">
      {years.map((y) => {
        const d = get(y);
        return (
          <fieldset key={y} className="grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-4">
            <legend className="px-1 text-sm font-semibold">Exercice {y}</legend>
            <Field label="Dividendes distribués ?" htmlFor={`div-dist-${y}`}>
              <Select id={`div-dist-${y}`} value={d.distributed ? "oui" : "non"} onChange={(e) => set(y, { distributed: e.target.value === "oui" })}>
                <option value="non">Non</option>
                <option value="oui">Oui</option>
              </Select>
            </Field>
            {d.distributed ? (
              <>
                <Field label="Total distribué" htmlFor={`div-total-${y}`}>
                  <Input id={`div-total-${y}`} type="number" min={0} value={d.totalAmount ?? ""} onChange={(e) => set(y, { totalAmount: e.target.value || null })} />
                </Field>
                <Field label="Dont versé aux associés congolais" htmlFor={`div-cd-${y}`}>
                  <Input id={`div-cd-${y}`} type="number" min={0} value={d.congoleseAmount ?? ""} onChange={(e) => set(y, { congoleseAmount: e.target.value || null })} />
                </Field>
                <Field label="Comptes bancaires en RDC ?" htmlFor={`div-rdc-${y}`}>
                  <Select id={`div-rdc-${y}`} value={d.paidInRdcAccounts === true ? "oui" : d.paidInRdcAccounts === false ? "non" : ""} onChange={(e) => set(y, { paidInRdcAccounts: e.target.value === "" ? null : e.target.value === "oui" })}>
                    <option value="">Choisir</option>
                    <option value="oui">Oui</option>
                    <option value="non">Non</option>
                  </Select>
                </Field>
              </>
            ) : (
              <Field label="Motif" htmlFor={`div-reason-${y}`}>
                <Select id={`div-reason-${y}`} value={d.noDistributionReason} onChange={(e) => set(y, { noDistributionReason: e.target.value })}>
                  <option value="">Choisir</option>
                  <option value="PERTE">Perte</option>
                  <option value="REINVESTISSEMENT">Réinvestissement des bénéfices</option>
                </Select>
              </Field>
            )}
          </fieldset>
        );
      })}
    </Section>
  );
}

function StepPieces({ controls, declaration, onUploaded }: StepProps & { onUploaded: () => void }) {
  const pieces = controls?.requiredPieces ?? [];
  return (
    <Section title="H. Pièces jointes (Annexe 2)" description="PDF, JPG ou PNG, 10 Mo au maximum par fichier. La liste s'adapte à vos réponses. Les pièces d'identité sont conservées dans un espace distinct, sous une clé de chiffrement distincte.">
      <ul className="divide-y divide-border">
        {pieces.map((p) => (
          <li key={`${p.kind}-${p.personId}-${p.entityId}-${p.fiscalYear}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span className="flex items-center gap-2 text-sm">
              {p.provided ? <CheckCircle2 className="h-4 w-4 text-success" aria-label="Fournie" /> : <span className="h-4 w-4 rounded-full border-2 border-warning" aria-label="Manquante" />}
              {p.label}
            </span>
            <UploadButton declarationId={declaration.id} kind={p.kind} label={p.label} personId={p.personId} entityId={p.entityId} fiscalYear={p.fiscalYear} onUploaded={onUploaded} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function StepSignatures({ controls, declaration, draft, onChange, onDeposited, flush }: StepProps & { onChange: () => void; onDeposited: () => Promise<void>; flush: () => Promise<void> }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const [links, setLinks] = useState<{ personId: string; name: string; sent: boolean; reason?: string; demoLink?: string }[]>([]);
  const id = declaration.id;
  const texts = declaration.texts;
  async function sendLinks(personId?: string) {
    setBusy(true);
    try {
      await flush();
      const res = await apiClient.post<{ links: typeof links }>(`/propriete-reelle/declarations/${id}/consentements`, personId ? { personId } : {});
      setLinks(res.data!.links);
      push({ title: "Liens de consentement envoyés", variant: "success" });
      onChange();
    } catch (error) {
      push({ title: "Envoi impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }
  async function deposit() {
    setBusy(true);
    try {
      await flush();
      await apiClient.post(`/propriete-reelle/declarations/${id}/depot`, {});
      await onDeposited();
    } catch (error) {
      push({ title: "Dépôt impossible", description: errorMessage(error), variant: "error" });
      onChange();
    } finally {
      setBusy(false);
    }
  }
  const blocking = controls?.issues ?? [];
  const legalRepPhone = String(draft.company.legalRepPhone ?? "").trim();
  return (
    <div className="space-y-4">
      <IndicatorsPanel computation={controls?.computation} />
      <Section title="Consentements des bénéficiaires effectifs" description="Chaque bénéficiaire effectif reçoit un lien sécurisé à usage unique (sans compte) pour vérifier ses informations et signer son consentement (Art. 11).">
        <ul className="divide-y divide-border">
          {(controls?.consents ?? []).map((c) => (
            <li key={c.personId} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
              <span>
                {c.name} :{" "}
                {c.signed ? <Badge tone="success">Signé le {formatDateTime(c.signedAt)}</Badge> : c.linkSentAt ? <Badge tone="warning">Lien envoyé le {formatDateTime(c.linkSentAt)}</Badge> : <Badge tone="muted">À envoyer</Badge>}
              </span>
              {!c.signed && (
                <Button variant="ghost" size="sm" onClick={() => sendLinks(c.personId)} disabled={busy}>
                  <Send className="h-4 w-4" aria-hidden /> {c.linkSentAt ? "Renvoyer" : "Envoyer"}
                </Button>
              )}
            </li>
          ))}
        </ul>
        {/* Rien a envoyer quand chaque consentement est deja signe. */}
        {(controls?.consents ?? []).some((c) => !c.signed) && (
          <Button variant="outline" onClick={() => sendLinks()} loading={busy}>
            <Send className="h-4 w-4" aria-hidden /> Envoyer les liens manquants
          </Button>
        )}
        {links.some((l) => l.demoLink) && (
          <ul className="text-xs text-muted-foreground">
            {links
              .filter((l) => l.demoLink)
              .map((l) => (
                <li key={l.personId}>
                  Démonstration : lien de {l.name} :{" "}
                  <Link className="underline" href={new URL(l.demoLink!).pathname}>
                    ouvrir
                  </Link>
                </li>
              ))}
          </ul>
        )}
      </Section>
      {texts && (
        <OtpSignature
          title="Déclaration sur l'honneur du représentant légal"
          text={texts.declaration}
          disabled={!controls?.readyToSign}
          destinationHint={(channel) =>
            channel === "SMS"
              ? legalRepPhone
                ? `Le code sera envoyé par SMS au ${maskPhone(legalRepPhone)}, téléphone du représentant légal déclaré à l'étape 2 (section A).`
                : "Aucun téléphone du représentant légal n'est déclaré à l'étape 2 (section A) : complétez-le ou choisissez le courriel."
              : "Le code sera envoyé à l'adresse électronique de votre compte."
          }
          onRequestCode={async (channel) => {
            await flush();
            return (await apiClient.post<OtpSent>(`/propriete-reelle/declarations/${id}/signature/code`, { channel })).data!;
          }}
          onSign={async (code, textId) => {
            await apiClient.post(`/propriete-reelle/declarations/${id}/signature`, { code, textId, accepted: true });
            onChange();
          }}
        />
      )}
      {!controls?.readyToSign && <p className="text-sm text-warning">Corrigez d&apos;abord les points bloquants des étapes 1 à 8 avant de signer.</p>}
      {controls?.declarantSigned && <p className="text-sm text-success">Déclaration sur l&apos;honneur signée pour la version actuelle.</p>}
      <Section title="Dépôt" description="Le dépôt n'est possible que lorsque toutes les signatures sont recueillies.">
        {blocking.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-warning">
            {blocking.map((i, n) => (
              <li key={n}>
                {i.stepLabel} : {i.message}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-3">
          <Button onClick={deposit} loading={busy} disabled={!controls?.canDeposit}>
            Déposer ma déclaration
          </Button>
          <Link href={MPME_BASE} className="focus-ring inline-flex items-center rounded-lg px-3 text-sm text-primary-700 hover:underline">
            Revenir à mon dossier
          </Link>
        </div>
      </Section>
    </div>
  );
}
