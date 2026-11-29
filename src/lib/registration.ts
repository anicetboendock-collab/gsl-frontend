/**
 * Fiches d'enregistrement des profils (FE-GCL-ETUDIANT-2026, FE-GCL-ENCADREUR-2026,
 * FE-GCL-LABORATOIRE-2026, FE-GCL-DONNEUR-ORDRES-2026) : types de l'API et outils partages
 * entre « Ma fiche d'enregistrement » (espaces) et l'examen par l'administration.
 *
 * La definition de chaque fiche (sections, champs, cases, pieces, declarations) est servie par
 * l'API (`registration.definitions`) : le front la rend telle quelle, sans dupliquer les textes.
 * Les cles des reponses (`answers`, `linkedAnswers`, `reviewAnswers`) restent en snake_case.
 */
import { useQuery } from "@tanstack/react-query";
import { apiClient, ApiClientError } from "@/lib/api-client";

export type FicheSlug = "etudiant" | "encadreur" | "laboratoire" | "donneur-ordres";
export type FicheKind = "ETUDIANT" | "ENCADREUR" | "LABORATOIRE" | "DONNEUR_ORDRES";
export type FicheStatus = "NOT_STARTED" | "DRAFT" | "SUBMITTED" | "RECEVABLE" | "AJOURNEE" | "REJETEE";
export type FieldType =
  | "text"
  | "textarea"
  | "date"
  | "email"
  | "phone"
  | "number"
  | "choice"
  | "multi"
  | "checkbox"
  | "matrix"
  | "table";

export type Answers = Record<string, unknown>;

export interface FicheCondition {
  field: string;
  values: unknown[];
  negate: boolean;
}

export interface FicheOption {
  value: string;
  label: string;
  precision: boolean;
  precisionLabel?: string | null;
}

export interface FicheFieldDef {
  name: string;
  label: string;
  type: FieldType;
  required: boolean;
  requiredIf: FicheCondition | null;
  showIf: FicheCondition | null;
  help: string | null;
  options: FicheOption[];
  rows: { name: string; label: string; input: string }[];
  columns: { name: string; label: string; options: { value: string; label: string }[] }[];
  rowHeader: string | null;
  maxLength: number | null;
  minimum: number | null;
  maximum: number | null;
  sensitive: boolean;
  linked: boolean;
  placeholder: string | null;
}

export interface FicheSectionDef {
  id: string;
  title: string;
  badge: string | null;
  intro: string | null;
  level: number;
  showIf: FicheCondition | null;
  notice: string | null;
  notes: { title: string; text: string }[];
  fields: FicheFieldDef[];
}

export interface FicheDocumentSlot {
  code: string;
  label: string;
  required: boolean;
  requiredIf: FicheCondition | null;
}

export interface FicheDefinition {
  kind: FicheKind;
  slug: FicheSlug;
  formCode: string;
  version: string;
  title: string;
  subtitle: string;
  confidentiality: string;
  sourceOptions: FicheOption[];
  hasApplicationType: boolean;
  sections: FicheSectionDef[];
  documentsTitle: string;
  documents: FicheDocumentSlot[];
  declarationsTitle: string;
  declarations: { name: string; label: string }[];
  declarationFields: FicheFieldDef[];
  signatureLabel: string;
  signatureFunctionLabel: string | null;
}

export interface FicheDocument {
  id: string;
  slot: string;
  document: { id: string; originalName: string; mimeType: string; sizeBytes: number; scanStatus: string; createdAt: string };
}

export interface MissingItem {
  field: string;
  label: string;
  section: string;
}

export interface FicheState {
  id: string | null;
  kind: FicheKind;
  formCode: string;
  schemaVersion: string;
  reference: string | null;
  status: FicheStatus;
  statusLabel: string;
  candidateStatus: "ETUDIANT" | "INDEPENDANT" | null;
  source: string | null;
  sourcePrecision: string | null;
  applicationType: "FIRST" | "RESUBMISSION";
  previousReference: string | null;
  signatoryName: string;
  signatoryFunction: string;
  answers: Answers;
  linkedAnswers: Answers;
  readonlyFields: string[];
  linkedOrigins: { field: string; label: string }[];
  kyuReference: string | null;
  documents: FicheDocument[];
  reusedDocuments: { slot: string; label: string }[];
  progress: number;
  missing: MissingItem[];
  editable: boolean;
  canResubmit: boolean;
  submittedAt: string | null;
  decision: { decision: string; label: string; decidedAt: string | null; message: string | null } | null;
  parcours: { field: string; label: string; value: string }[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MyFiche {
  definition: FicheDefinition;
  fiche: FicheState;
}

export interface FicheOverviewItem {
  kind: FicheKind;
  slug: FicheSlug;
  formCode: string;
  title: string;
  status: FicheStatus;
  reference: string | null;
  progress: number;
  href: string | null;
}

export interface AdminFicheItem {
  id: string;
  kind: FicheKind;
  formCode: string;
  reference: string | null;
  status: Exclude<FicheStatus, "NOT_STARTED">;
  statusLabel: string;
  displayName: string;
  email: string;
  candidateStatus: "ETUDIANT" | "INDEPENDANT" | null;
  domainLabel: string | null;
  applicationType: "FIRST" | "RESUBMISSION";
  progress: number;
  documentsCount: number;
  submittedAt: string | null;
  decidedAt: string | null;
}

export interface AdminFicheDetail {
  definition: FicheDefinition;
  reviewDefinition: { decisions: { value: string; label: string }[]; fields: FicheFieldDef[]; sourceOptions: FicheOption[] };
  fiche: FicheState & {
    user: { id: string; fullName: string; email: string; roles: string[] };
    review: {
      decision: string | null;
      reviewAnswers: Answers;
      followUp: string;
      applicantMessage: string;
      decidedAt: string | null;
      decidedBy: string | null;
    };
    history: {
      id: string;
      decision: string;
      decisionLabel: string;
      reviewer: string | null;
      followUp: string;
      applicantMessage: string;
      notified: boolean;
      createdAt: string;
    }[];
    previousFicheId: string | null;
  };
}

export interface RegistrationParameter {
  key: string;
  label: string;
  value: string;
  default: string;
  isDefault: boolean;
  note: string;
}

export const FICHE_KIND_LABELS: Record<FicheKind, string> = {
  ETUDIANT: "Étudiant-chercheur ou chercheur indépendant",
  ENCADREUR: "Encadreur scientifique",
  LABORATOIRE: "Laboratoire ou centre de recherche",
  DONNEUR_ORDRES: "Entreprise donneuse d'ordres",
};

export const FICHE_STATUS_META: Record<FicheStatus, { label: string; tone: "muted" | "primary" | "accent" | "success" | "warning" | "danger" }> = {
  NOT_STARTED: { label: "Non commencée", tone: "muted" },
  DRAFT: { label: "Brouillon", tone: "accent" },
  SUBMITTED: { label: "Soumise, en cours d'examen", tone: "primary" },
  RECEVABLE: { label: "Recevable", tone: "success" },
  AJOURNEE: { label: "Ajournée", tone: "warning" },
  REJETEE: { label: "Rejetée", tone: "danger" },
};

export const CANDIDATE_STATUS_LABELS = {
  ETUDIANT: "Étudiant",
  INDEPENDANT: "Chercheur indépendant",
} as const;

export const PRECISION_SUFFIX = "_precision";
export const DOCUMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png,.docx";

/** Page « Ma fiche d'enregistrement » de chaque espace. */
export const FICHE_PAGE = "fiche-enregistrement";

export function useMyFiche(slug: FicheSlug) {
  return useQuery({
    queryKey: ["fiche-enregistrement", slug],
    queryFn: async () => (await apiClient.get<MyFiche>(`/fiches-enregistrement/${slug}`)).data ?? null,
    // Profil sans fiche (expert de l'espace professeur...) : refus definitif, inutile de reessayer.
    retry: (count, error) => !(error instanceof ApiClientError && error.status < 500) && count < 2,
  });
}

export function useMyFiches(enabled = true) {
  return useQuery({
    queryKey: ["fiches-enregistrement"],
    queryFn: async () => (await apiClient.get<FicheOverviewItem[]>("/fiches-enregistrement")).data ?? [],
    retry: (count, error) => !(error instanceof ApiClientError && error.status < 500) && count < 2,
    enabled,
  });
}

// --- Conditions « Obligatoire si » / « Affiché si » (memes regles que registration.validation) ---------------

export function holds(condition: FicheCondition | null | undefined, ctx: Answers): boolean {
  if (!condition) return true;
  const value = ctx[condition.field];
  const hit = Array.isArray(value) ? value.some((v) => condition.values.includes(v)) : condition.values.includes(value);
  return hit !== condition.negate;
}

export function isVisible(field: { showIf: FicheCondition | null }, ctx: Answers): boolean {
  return holds(field.showIf, ctx);
}

export function isRequired(field: FicheFieldDef, ctx: Answers): boolean {
  if (!isVisible(field, ctx)) return false;
  return field.required || (field.requiredIf ? holds(field.requiredIf, ctx) : false);
}

export function isSlotRequired(slot: FicheDocumentSlot, ctx: Answers): boolean {
  return slot.required || (slot.requiredIf ? holds(slot.requiredIf, ctx) : false);
}

/** Contexte des conditions : reponses, valeurs liees (compte, profil, KYU) et statut du candidat. */
export function contextOf(fiche: Pick<FicheState, "answers" | "linkedAnswers" | "candidateStatus">, local?: Answers): Answers {
  return { ...fiche.answers, ...fiche.linkedAnswers, ...(local ?? {}), candidate_status: fiche.candidateStatus };
}

// --- Affichage d'une reponse ---------------------------------------------------------------------------------

function optionLabel(field: FicheFieldDef, value: unknown, ctx: Answers): string {
  const option = field.options.find((o) => o.value === value);
  if (!option) return String(value);
  const precision = ctx[field.name + PRECISION_SUFFIX];
  return option.precision && typeof precision === "string" && precision.trim() ? `${option.label} : ${precision}` : option.label;
}

/** Valeur lisible d'une reponse (lecture seule, examen par l'administration). */
export function displayValue(field: FicheFieldDef, ctx: Answers): string | string[][] | null {
  const value = ctx[field.name];
  if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) return null;
  switch (field.type) {
    case "checkbox":
      return value === true ? "Oui (case cochée)" : null;
    case "choice":
      return optionLabel(field, value, ctx);
    case "multi":
      return (value as unknown[]).map((v) => optionLabel(field, v, ctx)).join(" ; ");
    case "date":
      return formatDate(String(value));
    case "matrix": {
      const cells = value as Record<string, Record<string, string>>;
      return field.rows.map((row) => [
        row.label,
        ...field.columns.map((col) => col.options.find((o) => o.value === cells[row.name]?.[col.name])?.label ?? "-"),
      ]);
    }
    case "table": {
      const cells = value as Record<string, unknown>;
      return field.rows.map((row) => [row.label, cells[row.name] === undefined || cells[row.name] === "" ? "-" : String(cells[row.name])]);
    }
    default:
      return String(value);
  }
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function fieldDomId(name: string): string {
  return `fiche-${name.replace(/[^a-z0-9_-]/gi, "-")}`;
}
