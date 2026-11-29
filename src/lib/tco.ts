/**
 * Calculateurs TCO : types du contrat `/api/v1/tco` et utilitaires d'affichage.
 *
 * Le front ne calcule jamais un TCO : il rend le formulaire decrit par le schema du
 * serveur, envoie la saisie a `POST /tco/calcul` et affiche les blocs du rapport.
 * Les seules operations numeriques faites ici sont des mises en forme et la
 * conversion d'affichage CDF <-> USD des montants saisis (equivalents indicatifs).
 */

export type TcoTool = "DO" | "PME" | "ETU";
export type TcoTab = "equip" | "intrant" | "service" | "imp" | "etu";
export type DossierStatus = "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "ACCEPTED";
export type Currency = "USD" | "CDF";
export type PayMode = "USD" | "CDF_fixe" | "CDF_indexe";

export type FieldValue = string | number | null;
export type Row = Record<string, FieldValue>;
/** `{settings: {...}, offers?: [...], costs?: [...], stages?: [...]}`. */
export type Hypotheses = Record<string, Row | Row[]>;

export interface Finances {
  r: number | string;
  g: number | string;
  pay: PayMode;
  dep: number | string;
}

export interface VisibleWhen {
  field: string;
  equals: string;
}

export interface TcoRange {
  lo: number;
  hi: number;
  source: string;
  note?: string;
}

export interface TcoField {
  key: string;
  label: string;
  type: "number" | "text" | "select";
  monetary: boolean;
  hint?: string;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
  range?: TcoRange;
  placeholder?: string;
  visibleWhen?: VisibleWhen;
}

export interface TcoFieldsSection {
  id: string;
  title: string;
  lead: string;
  kind: "fields";
  path: string;
  fields: TcoField[];
  visibleWhen?: VisibleWhen;
}

export interface TcoMatrixSection {
  id: string;
  title: string;
  lead: string;
  kind: "matrix";
  path: string;
  columns: string[];
  groups: { title: string; fields: TcoField[] }[];
  visibleWhen?: VisibleWhen;
}

export type TcoSection = TcoFieldsSection | TcoMatrixSection;

export interface TcoPreset {
  id: string;
  label: string;
  hint?: string;
  path: string;
  values: Record<string, FieldValue>;
  visibleWhen?: VisibleWhen;
}

export interface TcoSchema {
  tool: TcoTool;
  tab: TcoTab;
  toolLabel: string;
  tabLabel: string;
  title: string;
  intro: string;
  warning?: string;
  sections: TcoSection[];
  presets: TcoPreset[];
  variants: { id: string; label: string }[];
  financeFields: TcoField[];
}

export interface TcoFormBundle {
  tool: TcoTool;
  tab: TcoTab;
  schema: TcoSchema;
  blank: Hypotheses;
  examples: Record<string, Hypotheses>;
  financesDefault: Finances;
  paramsVersion: number;
}

export interface TcoToolAccess {
  tool: TcoTool;
  label: string;
  tabs: { tab: TcoTab; label: string }[];
}

export interface ExchangeRate {
  id: string;
  date: string;
  rate: string;
  source: string;
  sourceLabel: string;
  note: string;
  createdAt: string;
}

/** Instantane du taux fige dans une version. */
export interface RateSnapshot {
  id: string | null;
  rate: string;
  date: string | null;
  source: string;
}

// --- Blocs du rapport ------------------------------------------------------------------

export type ColorToken =
  | "navy"
  | "navy-2"
  | "copper"
  | "copper-2"
  | "copper-3"
  | "malachite"
  | "alert"
  | "violet"
  | "slate"
  | "blue";

export type Tone = "ok" | "ko" | "neutral" | string;

export type ReportBlock =
  | { type: "heading"; text: string }
  | { type: "verdict"; tone: Tone; text: string }
  | { type: "paragraph"; text: string; tone?: Tone }
  | { type: "formula"; text: string }
  | { type: "kpis"; items: { label: string; value: number | null; unit: string; tone?: Tone }[] }
  | { type: "table"; columns: string[]; rows: string[][] }
  | { type: "list"; items: string[] }
  | {
      type: "stacked-bars";
      title?: string;
      categories: { key: string; label: string; color: ColorToken }[];
      series: {
        label: string;
        sublabel?: string;
        note?: string;
        highlight?: boolean;
        values: Record<string, number | null>;
        total: number | null;
      }[];
    }
  | {
      type: "line-chart";
      xLabel: string;
      yLabel: string;
      lines: { label: string; points: [number, number | null][]; style: "solid" | "dashed"; color: ColorToken }[];
      markers: { x: number; label: string }[];
      bands: { from: number; to: number; label: string }[];
    }
  | {
      type: "gauge";
      value: number | null;
      threshold: number;
      label: string;
      max?: number;
      segments: { label: string; value: number | null; color: ColorToken }[];
    }
  | { type: "note"; text: string };

export interface TcoComputation {
  results: Record<string, unknown>;
  rows: [string, number | null, string][];
  report: ReportBlock[];
}

export interface TcoCalculation extends TcoComputation {
  hypotheses: Hypotheses;
  finances: Finances;
  currency: Currency;
  paramsVersion: number;
  exchangeRate: ExchangeRate | null;
}

// --- Dossiers --------------------------------------------------------------------------

export interface TcoSignature {
  versionNumber: number;
  signerName: string;
  signerOrganisation: string;
  signedAt: string;
  fingerprint: string;
  declaration: string;
}

export interface TcoVersionSummary {
  id: string;
  number: number;
  createdAt: string;
  createdBy: string;
  authorName: string;
  authorOrganisation: string;
  note: string;
  currency: Currency;
  exchangeRate: RateSnapshot | null;
  paramsVersion: number;
  fingerprint: string;
  changesCount: number;
  signature: TcoSignature | null;
}

export interface TcoVersion extends TcoVersionSummary {
  hypotheses: Hypotheses;
  finances: Finances;
  results: TcoComputation;
  changes: { path: string; label: string; old: unknown; new: unknown }[];
}

export interface TcoDossierSummary {
  id: string;
  tool: TcoTool;
  tab: TcoTab;
  toolLabel: string;
  tabLabel: string;
  title: string;
  status: DossierStatus;
  ownerId: string;
  ownerName: string;
  applicationId: string | null;
  latestVersionNumber: number | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TcoReview {
  versionNumber: number;
  decision: "REQUEST_CHANGES" | "ACCEPT";
  comment: string;
  decidedByName: string;
  createdAt: string;
}

export interface TcoDossierDetail extends TcoDossierSummary {
  versionsCount: number;
  latestVersion: TcoVersion | null;
  signatures: TcoSignature[];
  reviews: TcoReview[];
  canEdit: boolean;
  canSubmit: boolean;
  canComment: boolean;
  canDecide: boolean;
  /** Saisie de depart pre-remplie avec les donnees du profil (porteur, dossier sans version). */
  prefill?: Hypotheses | null;
  /** Porteur d'un argumentaire MPME : partage possible avec un donneur d'ordre. */
  canShare?: boolean;
  shares?: TcoShare[];
  /** Dossier partage avec l'appelant par son porteur (lecture et commentaires). */
  sharedWithMe?: boolean;
}

export interface TcoShare {
  id: string;
  recipientId: string;
  recipientName: string;
  createdAt: string;
  revokedAt: string | null;
}

export interface TcoComparison {
  a: { number: number; createdAt: string; authorName: string; note: string; paramsVersion: number; fingerprint: string };
  b: { number: number; createdAt: string; authorName: string; note: string; paramsVersion: number; fingerprint: string };
  hypotheses: { path: string; label: string; a: unknown; b: unknown }[];
  unchangedCount: number;
  results: { label: string; unit: string; a: unknown; b: unknown; changed: boolean }[];
}

export interface TcoHistoryEntry {
  version: number;
  path: string | null;
  label: string;
  old: unknown;
  new: unknown;
  authorName: string;
  createdBy: string;
  at: string;
}

export interface TcoComment {
  id: string;
  versionNumber: number | null;
  authorId: string;
  authorName: string;
  authorRoleLabel: string;
  body: string;
  fieldPath: string | null;
  createdAt: string;
}

export interface TcoParameterRange {
  key: string;
  label: string;
  lo: number;
  hi: number;
  source: string;
  note: string;
}

export interface TcoParameterValues {
  factors: TcoParameterRange[];
  localRisks: TcoParameterRange[];
  ivpThreshold: number;
  ivpBonusCoefficient: number;
  nonResidentWithholding: number;
  defaultUncertainty: number;
  defaultLearningRate: number;
  etuRiskDiscount: { lo: number; hi: number };
}

export interface TcoParameterSet {
  id: string;
  version: number;
  values: TcoParameterValues;
  note: string;
  createdBy: string | null;
  createdByName?: string | null;
  createdAt: string;
  isActive: boolean;
}

export interface TcoPublicVerification {
  fingerprint: string;
  tool: TcoTool;
  toolLabel: string;
  tab: TcoTab;
  tabLabel: string;
  version: number;
  signed: boolean;
  signedAt: string | null;
  signerName: string | null;
  status: DossierStatus;
}

// --- Libelles -------------------------------------------------------------------------

type BadgeTone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

export const DOSSIER_STATUS_LABELS: Record<DossierStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  SUBMITTED: { label: "Soumis au Jury Spécial", tone: "primary" },
  CHANGES_REQUESTED: { label: "Correction demandée", tone: "warning" },
  ACCEPTED: { label: "Accepté", tone: "success" },
};

export const TOOL_SHORT_LABELS: Record<TcoTool, string> = {
  DO: "Donneur d'ordre",
  PME: "MPME",
  ETU: "Étudiants-chercheurs",
};

/** Texte de la declaration signee (identique a `tco.services.DECLARATION`). */
export const DECLARATION_TEXT =
  "Je certifie que les hypothèses de cette version sont sincères et établies de bonne foi à partir des informations dont je dispose, " +
  "et que je les soumets au Jury Spécial sous mon nom. Toute modification ultérieure fera l'objet d'une nouvelle version.";

// --- Nombres et dates ---------------------------------------------------------------------

const NF0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const NF2 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const NF4 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 4 });

/** Mise en forme fr-FR (espace fine insecable U+202F) ; les grands montants sans decimale. */
export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  const abs = Math.abs(value);
  if (abs >= 100) return NF0.format(value);
  if (abs >= 1) return NF2.format(value);
  return NF4.format(value);
}

/** Valeur d'indicateur suivie de son unite. */
export function formatKpi(value: number | null | undefined, unit?: string): string {
  const text = formatNumber(value);
  return unit && text !== "-" ? `${text} ${unit}` : text;
}

/** Ecriture compacte pour les axes des graphiques (1,2 M ; 850 k). */
export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${NF2.format(value / 1_000_000)} M`;
  if (abs >= 10_000) return `${NF0.format(value / 1_000)} k`;
  return formatNumber(value);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Lecture d'un nombre saisi comme le `n()` des prototypes : virgule decimale acceptee, 0 si illisible. */
export function parseNumber(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const parsed = parseFloat(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function shortFingerprint(fp: string | null | undefined): string {
  if (!fp) return "-";
  return `${fp.slice(0, 8)}…${fp.slice(-6)}`;
}

// --- Chemins dans la saisie ----------------------------------------------------------------

/** `settings.nat`, `finances.pay`, `offers[1].prix`, `costs[0]`. */
export function getPath(root: Record<string, unknown>, path: string): unknown {
  let current: unknown = root;
  for (const part of path.split(".")) {
    if (current === null || current === undefined) return undefined;
    const match = /^([^[\]]+)(?:\[(\d+)\])?$/.exec(part);
    if (!match) return undefined;
    current = (current as Record<string, unknown>)[match[1]!];
    if (match[2] !== undefined) {
      if (!Array.isArray(current)) return undefined;
      current = current[Number(match[2])];
    }
  }
  return current;
}

export function isVisible(rule: VisibleWhen | undefined, scope: Record<string, unknown>): boolean {
  if (!rule) return true;
  return String(getPath(scope, rule.field) ?? "") === rule.equals;
}

/** Copie de la saisie ou `row` de `section` (indice `index` pour une matrice) recoit `key = value`. */
export function setValue(hyp: Hypotheses, path: string, index: number | null, key: string, value: FieldValue): Hypotheses {
  const next: Hypotheses = { ...hyp };
  if (index === null) {
    next[path] = { ...((hyp[path] as Row) ?? {}), [key]: value };
  } else {
    const rows = [...((hyp[path] as Row[]) ?? [])];
    rows[index] = { ...(rows[index] ?? {}), [key]: value };
    next[path] = rows;
  }
  return next;
}

/** Applique un preglage `{path: "settings" | "costs[0]", values}`. */
export function applyPreset(hyp: Hypotheses, preset: TcoPreset): Hypotheses {
  const match = /^([^[\]]+)(?:\[(\d+)\])?$/.exec(preset.path);
  if (!match) return hyp;
  const path = match[1]!;
  const index = match[2] === undefined ? null : Number(match[2]);
  let next = hyp;
  for (const [key, value] of Object.entries(preset.values)) next = setValue(next, path, index, key, value);
  return next;
}

export function sectionFields(section: TcoSection): TcoField[] {
  return section.kind === "fields" ? section.fields : section.groups.flatMap((g) => g.fields);
}

/** (chemin, libelle) de chaque champ, comme `schema.flatten` du serveur : sert aux references de commentaires. */
export function flattenFields(schema: TcoSchema): { path: string; label: string }[] {
  const out: { path: string; label: string }[] = [];
  for (const section of schema.sections) {
    if (section.kind === "fields") {
      for (const f of section.fields) out.push({ path: `hypotheses.${section.path}.${f.key}`, label: f.label });
    } else {
      for (const f of sectionFields(section)) {
        section.columns.forEach((column, i) =>
          out.push({ path: `hypotheses.${section.path}[${i}].${f.key}`, label: `${f.label} : ${column}` }),
        );
      }
    }
  }
  for (const f of schema.financeFields) out.push({ path: `finances.${f.key}`, label: f.label });
  return out;
}

/**
 * Conversion d'affichage des montants (champs `monetary`) quand l'utilisateur change de
 * devise de saisie : `factor` = taux (USD -> CDF) ou 1/taux (CDF -> USD). Arrondi au centime.
 */
export function convertMonetary(schema: TcoSchema, hyp: Hypotheses, factor: number): Hypotheses {
  let next = hyp;
  for (const section of schema.sections) {
    const keys = sectionFields(section)
      .filter((f) => f.monetary)
      .map((f) => f.key);
    if (section.kind === "fields") {
      for (const key of keys) {
        const raw = (next[section.path] as Row | undefined)?.[key];
        next = setValue(next, section.path, null, key, Math.round(parseNumber(raw) * factor * 100) / 100);
      }
    } else {
      section.columns.forEach((_, i) => {
        for (const key of keys) {
          const raw = (next[section.path] as Row[] | undefined)?.[i]?.[key];
          next = setValue(next, section.path, i, key, Math.round(parseNumber(raw) * factor * 100) / 100);
        }
      });
    }
  }
  return next;
}

/**
 * Forme canonique pour comparer deux saisies (indicateur « modifications non enregistrees ») :
 * les nombres saisis en texte (« 12,5 ») valent leur nombre, cles triees.
 */
export function canonical(value: unknown): string {
  const norm = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === "object") {
      return Object.fromEntries(
        Object.keys(v as Record<string, unknown>)
          .sort()
          .map((k) => [k, norm((v as Record<string, unknown>)[k])]),
      );
    }
    if (typeof v === "string" && /^\s*-?\d+([.,]\d+)?\s*$/.test(v)) return parseNumber(v);
    return v;
  };
  return JSON.stringify(norm(value));
}

/** Valeur d'historique lisible (nombres fr-FR, textes tels quels). */
export function formatHistoryValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "number") return NF4.format(value);
  return String(value);
}
