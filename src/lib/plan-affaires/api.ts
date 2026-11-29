/**
 * Assistant plan d'affaires (Foi et Prospérité) : types de l'API `/plans-affaires` et outils partagés.
 *
 * Les textes du questionnaire (questions, aides et exemples, contrôles, titres du plan) sont servis par l'API
 * (`dcl_assistant.locales`) et rendus tels quels : aucun texte du document de conception n'est dupliqué ici.
 * Les réponses (`answers`) et les calculs (`planComputed`) gardent leurs clés snake_case (champs JSON libres) ;
 * le reste des réponses de l'API est en camelCase.
 */
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { FormulaParams, FormulaResult } from "@/lib/plan-affaires/formulas";

export const PLAN_API = "/plans-affaires";
/** Page de l'assistant dans l'espace du fidèle. */
export const ASSISTANT_PATH = "/foi-et-prosperite/espace/plan-affaires";
/**
 * Dépôt du projet (module Foi et Prospérité, autre équipe) : le plan finalisé y est joint par son UUID
 * (`business_plan_id`). Adresse à confirmer avec le module dcl ; `?plan=<uuid>` pré-sélectionne le plan.
 */
export const DEPOSIT_PATH = "/foi-et-prosperite/espace/projet/nouveau";

export type Answers = Record<string, unknown>;
export type PlanStatus = "DRAFT" | "FINALISE" | "A_RETRAVAILLER" | "REMPLACE";

export type FieldKind =
  | "text"
  | "textarea"
  | "number"
  | "integer"
  | "bool"
  | "choice"
  | "multi"
  | "metier"
  | "pole"
  | "legal_form"
  | "lines"
  | "lines_owned"
  | "products"
  | "risks"
  | "coefficients"
  | "milestones"
  | "date";

export interface FieldDef {
  key: string;
  kind: FieldKind;
  label: string | null;
  maxLength: number | null;
  options: { value: string; label: string }[];
  showIf: { field: string; value: unknown } | null;
  rewordable: boolean;
  part: string | null;
}

export interface QuestionDef {
  id: string;
  label: string;
  answerType: string;
  help: string;
  required: boolean;
  perItem: "produits" | "risques" | null;
  attachment: "COMMANDE" | "DEVIS" | null;
  added: boolean;
  fields: FieldDef[];
}

export interface StepDef {
  step: number;
  title: string;
  objective: string;
  controls: string[];
  feeds: string;
  questions: QuestionDef[];
}

export interface Metier {
  code: string;
  family: string;
  label: string;
  equipment: string[];
  stock: string[];
  monthlyCosts: string[];
  saleUnits: string[];
  vigilance: string;
  offeredTo: string[];
  offeredToText: string;
  active: boolean;
}

export interface Definition {
  language: string;
  languages: string[];
  assistantTexts: Record<string, string>;
  questionnaire: {
    steps: StepDef[];
    final: { title: string; items: string[]; engagements: { key: string; label: string }[]; noGuarantee: string };
    milestones: { code: string; month: number; label: string }[];
  };
  catalogue: {
    families: { code: string; label: string; metiers: Metier[] }[];
    other: { code: string; label: string; text: string };
  };
  parameters: {
    montantMinUsd: number;
    montantMaxUsd: number;
    tauxCdfUsd: number | null;
    ecartPrixPct: number;
    arrondiFondsRoulementUsd: number;
    arrondiFondsRoulementCdf: number;
    fourchetteBloquante: boolean;
  };
  rewordingEnabled: boolean;
}

export interface Issue {
  step: number;
  question: string;
  field?: string;
  code?: string;
  message: string;
}

export interface PlanSection {
  number: number;
  title: string;
  lines?: [string | null, string][];
  table?: { columns: string[]; rows: string[][] };
  highlightContribution?: boolean;
}

export interface PlanDocument {
  header: { title: string; project: string; owner: string; community: string; city: string; date: string | null };
  sections: PlanSection[];
  fiche: {
    title: string;
    s51: { title: string; columns: string[]; rows: string[][] };
    s52: { title: string; columns: string[]; rows: string[][] };
    s53: { title: string; columns: string[]; extract: { cells: string[]; negative: boolean }[]; rows: { cells: string[]; negative: boolean }[]; note: string };
  };
  footer: string;
}

export interface Accompaniment {
  id: string;
  accompanistName: string;
  quality: "AMBASSADEUR" | "VOLONTAIRE";
  isRelative: boolean;
  startedAt: string;
  endedAt: string | null;
  approvedAt: string | null;
  answersChanged: number;
}

export interface PlanState {
  id: string;
  status: PlanStatus;
  version: number;
  previousPlanId: string | null;
  language: string;
  currentStep: number;
  currentQuestion: string;
  progress: { percent: number; steps: { step: number; answered: number; total: number; remaining: string[] }[]; engagementsDone: boolean };
  answers: Answers;
  approvedReformulations: Record<string, { text: string; source_hash: string; rewording_id: string }>;
  planComputed: FormulaResult;
  missing: Issue[];
  warnings: Issue[];
  engagements: Record<string, boolean>;
  proposedMilestones: Record<string, string>;
  accompaniment: Accompaniment | null;
  accompanimentsCount: number;
  attachments: { id: string; slot: "COMMANDE" | "DEVIS"; documentId: string; name: string; mimeType: string; createdAt: string }[];
  rewordings: { id: string; field: string; original: string; proposal: string; status: "PROPOSEE" | "ACCEPTEE" | "REFUSEE" }[];
  reviews: { id: string; remarks: Record<string, string>; createdAt: string; planVersion: number }[];
  editable: boolean;
  canFinalize: boolean;
  finalizedAt: string | null;
  /** Référence du plan, identique à l'en-tête du PDF (« Plan AE20326E »). */
  reference: string;
  contentHash: string | null;
  linkedProjectRef: string | null;
  pdfPath: string;
  document: PlanDocument | null;
  createdAt: string;
  updatedAt: string;
}

export interface DraftEnvelope {
  status: "NOT_STARTED" | PlanStatus;
  plan: PlanState | null;
  latestPlanId: string | null;
}

export interface PlanSummary {
  id: string;
  status: PlanStatus;
  version: number;
  projectName: string | null;
  projectSentence: string | null;
  currency: string;
  requestedAmount: number | null;
  requestedAmountUsd: number | null;
  amountBand: string | null;
  jobsCreated: number | null;
  progress: number;
  finalizedAt: string | null;
  updatedAt: string;
}

export function useDefinition(language = "fr") {
  return useQuery({
    queryKey: ["plan-affaires", "definition", language],
    queryFn: async () => (await apiClient.get<Definition>(`${PLAN_API}/questionnaire?langue=${encodeURIComponent(language)}`)).data!,
    staleTime: 5 * 60_000,
  });
}

export function useDraft() {
  return useQuery({
    queryKey: ["plan-affaires", "brouillon"],
    queryFn: async () => (await apiClient.get<DraftEnvelope>(`${PLAN_API}/brouillon`)).data!,
    staleTime: 0,
  });
}

export function useMyPlans() {
  return useQuery({
    queryKey: ["plan-affaires", "liste"],
    queryFn: async () => (await apiClient.get<PlanSummary[]>(PLAN_API)).data ?? [],
  });
}

export function usePlan(id: string | null) {
  return useQuery({
    queryKey: ["plan-affaires", "plan", id],
    queryFn: async () => (await apiClient.get<PlanState>(`${PLAN_API}/${id}`)).data!,
    enabled: !!id,
  });
}

/** Paramètres des calculettes pour le calcul instantané (mêmes valeurs que le serveur). */
export function formulaParams(def: Definition, currency: string): FormulaParams {
  const p = def.parameters;
  return {
    montant_min_usd: p.montantMinUsd,
    montant_max_usd: p.montantMaxUsd,
    taux_cdf_usd: p.tauxCdfUsd,
    ecart_prix_pct: p.ecartPrixPct,
    arrondi_fonds_roulement: currency === "CDF" ? p.arrondiFondsRoulementCdf : p.arrondiFondsRoulementUsd,
  };
}

/** Clés lues par les calculettes (miroir de `questionnaire.FORMULA_KEYS`). */
export const FORMULA_KEYS = [
  "devise",
  "produits",
  "prix_concurrents",
  "materiel",
  "stock",
  "frais",
  "fonds_roulement",
  "apport_montant",
  "charges",
  "remuneration_porteur",
  "saison_varie",
  "saison_coefficients",
  "date_demarrage",
] as const;

export function calcTemplates(def: Definition): Record<string, string> {
  return Object.fromEntries(Object.entries(def.assistantTexts).filter(([k]) => k.startsWith("calc.") || k.startsWith("alert.")));
}

/** « Dates proposées » : date de démarrage + 3, 6, 12, 18 et 24 mois (miroir de `questionnaire.proposed_milestones`). */
export function proposedMilestones(start: string | null | undefined, milestones: { code: string; month: number }[]): Record<string, string> {
  if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return {};
  const [y, m, d] = start.split("-").map(Number) as [number, number, number];
  const out: Record<string, string> = {};
  for (const { code, month } of milestones) {
    const index = m - 1 + month;
    const year = y + Math.floor(index / 12);
    const mon = (index % 12) + 1;
    const last = new Date(Date.UTC(year, mon, 0)).getUTCDate();
    out[code] = `${year}-${String(mon).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
  }
  return out;
}

export function isVisible(field: FieldDef, answers: Answers): boolean {
  return !field.showIf || answers[field.showIf.field] === field.showIf.value;
}

export function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}
