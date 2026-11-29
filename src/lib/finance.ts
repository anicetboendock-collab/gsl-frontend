/**
 * Transparence financiere (dossier v3.1, Partie E) : types, formats et requetes partages par les
 * tableaux de bord internes (/finances, /chef-projet, /validation-depenses, /coordination,
 * /audit-financier) et l'espace partenaire (/partenaire/transparence). Les chiffres sont calcules
 * par le serveur (une seule formule par indicateur) : le front ne fait aucune somme.
 */

"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient, ApiClientError } from "@/lib/api-client";

export type Money = string;

export interface SyncStatus {
  connector?: string;
  connectorLabel?: string;
  lastRunAt?: string | null;
  lastSuccessAt: string | null;
  lastStatus?: string;
  lastError?: string;
  concordance?: { status: string; reportDate: string; maxGap: Money; runAt: string } | null;
}

export interface ConventionBrief {
  id: string;
  reference: string;
  title: string;
  partner: { id: string; name: string; kind: string; isExample: boolean };
  currency: "USD" | "CDF";
  totalAmount: Money;
  accessLevel: 1 | 2 | 3;
  accessLevelLabel: string;
  status: string;
  isExample: boolean;
}

export interface Summary {
  received: Money | null;
  committed: Money;
  pending?: Money;
  disbursed: Money;
  balance: Money | null;
  budget: Money;
  budgetAvailable: Money;
  executionRate: string | null;
}

export interface Row {
  label: string;
  planned: Money;
  committed: Money;
  pending?: Money;
  disbursed: Money;
  available: Money;
  executionRate: string | null;
}

export interface LineRow extends Row {
  id: string;
  conventionId: string;
  code: string;
  rubrique: string;
  dispositif: string;
  project: { id: string; code: string; name: string } | null;
  nature: string | null;
  currency: string;
  consumptionRate: string | null;
}

export interface MonthRow {
  month: string;
  received: Money;
  committed: Money;
  disbursed: Money;
}

export interface Alert {
  level: "danger" | "warning" | "info";
  code: string;
  message: string;
}

export interface ExpenseBrief {
  id: string;
  reference: string;
  convention: { id: string; reference: string; currency: string };
  line: { id: string; code: string; label: string };
  project: { id: string; code: string; name: string } | null;
  nature: { code: string; label: string };
  label: string;
  beneficiaryLabel: string;
  amount: Money;
  currency: string;
  rate: { value: string; date: string };
  amountUsd: Money;
  amountCdf: Money;
  amountConvention: Money;
  paymentMeans: string;
  competitionOffers: number | null;
  status: ExpenseStatus;
  statusLabel: string;
  origin: string | null;
  committedBy: { id: string; fullName: string } | null;
  committedAt: string;
  rejectionReason: string | null;
  isExample: boolean;
  hasSupportingDocument: boolean;
  needsSecondSignature: boolean;
  needsCompetitionProof: boolean;
}

export interface ExpenseDetail extends ExpenseBrief {
  signatures: { step: string; decision: string; user: { fullName: string } | null; roles: string[]; noConflictDeclared: boolean; comment: string; createdAt: string }[];
  documents: { id: string; documentId: string; kind: string; name: string; sha256: string; mimeType: string; attachedAt: string }[];
  payments: { id: string; kind: string; amount: Money; paidOn: string; means: string; account: string; reference: string; paidBy: { fullName: string } | null; reason: string }[];
  lineAvailable: Money;
  thresholds: { doubleSignatureUsd: Money; competitionUsd: Money; cashCeilingUsd: Money; provisional: boolean };
  actions?: { canEdit: boolean; canValidate: boolean; canPay: boolean; canReverse: boolean; canAttach: boolean; separationBlocked: boolean };
}

export type ExpenseStatus = "ENGAGEE" | "A_CONTRESIGNER" | "VALIDEE" | "PAYEE" | "REJETEE" | "CONTREPASSEE";

export interface InternalDashboard {
  scope: "ALL" | "PROJECTS" | "DISPOSITIFS";
  generatedAt: string;
  lastUpdate: string | null;
  sync: SyncStatus;
  conventions: { convention: ConventionBrief; summary: Summary; rubriques: Row[]; thresholdsProvisional: boolean }[];
  lines: LineRow[];
  projects: Row[];
  monthly: MonthRow[];
  pending: ExpenseBrief[];
  missingDocuments: { id: string; reference: string; label: string; status: string; amount: Money; currency: string; missing: string[] }[];
  alerts: Alert[];
  treasury?: { id: string; code: string; name: string; kind: string; institution: string; numberMasked: string; currency: string; balance: Money; isExample: boolean }[];
  mobilisation?: {
    conventionId: string;
    reference: string;
    partner: string;
    currency: string;
    total: Money;
    expectedToDate: Money;
    received: Money;
    mobilisationRate: string | null;
    overdue: boolean;
    nextInstalment: { dueDate: string; amount: Money } | null;
  }[];
  /** Somme des conventions en contre-valeur USD (memes formules que chaque synthese) ; null sans aucun taux BCC enregistre. */
  consolidatedUsd?: (Summary & { currency: "USD" }) | null;
  awaitingDirection?: ExpenseBrief[];
  myExpenses?: ExpenseBrief[];
}

export interface FinanceContext {
  roles: string[];
  permissions: string[];
  mfaEnabled: boolean;
  scope: "ALL" | "PROJECTS" | "DISPOSITIFS" | "PARTNER" | "NONE";
  projects: { id: string; code: string; name: string }[];
  auditorAccess: { validFrom: string; validUntil: string } | null;
  partner: { id: string; name: string } | null;
  sync: SyncStatus;
}

export interface Referentials {
  conventions: ConventionBrief[];
  projects: { id: string; code: string; name: string; dispositif: string }[];
  lines: { id: string; conventionId: string; code: string; label: string; rubrique: string; projectId: string | null; nature: string | null; currency: string }[];
  natures: { id: string; code: string; label: string; aggregatedForPartner: boolean }[];
  dispositifs: { code: string; name: string }[];
  accounts: { id: string; code: string; name: string; kind: string; currency: string; numberMasked: string }[];
}

export interface OperationRow {
  date: string;
  kind: "DEPENSE" | "RECETTE" | "ECRITURE_COMPTABLE";
  reference: string | null;
  label: string | null;
  line: string | null;
  project: string | null;
  nature: string | null;
  amount: Money;
  currency: string | null;
  amountConvention: Money | null;
  status: string;
  count: number;
}

export interface TransparencyData {
  partner: { name: string; isExample: boolean };
  conventions: ConventionBrief[];
  convention: ConventionBrief;
  level: 1 | 2 | 3;
  levelNote: string | null;
  generatedAt: string;
  lastUpdate: string | null;
  sync: { lastSuccessAt: string | null; connectorLabel?: string };
  filters: { from: string | null; to: string | null; project: string | null; line: string | null; nature: string | null };
  summary: Summary;
  rubriques: Row[];
  progress: {
    research: { available: boolean; projects?: number; byStatus?: Record<string, number>; deliverablesPlanned?: number; deliverablesValidated?: number; completed?: number; scope?: string };
    pme: { available: boolean; accompanied?: number; diagnosed?: number; byClass?: Record<string, number> };
    results: { available: boolean; companiesCreated?: number; jobs?: number; subcontractsSigned?: number | null };
  };
  pendingReallocations: { id: string; fromLine: string; toLine: string; amount: Money; reason: string; requestedAt: string }[];
  lines?: LineRow[];
  projects?: Row[];
  monthly?: MonthRow[];
  operations?: { rows: OperationRow[]; total: number; truncated: boolean };
  filterOptions?: { projects: { id: string; code: string; name: string }[]; lines: { id: string; code: string; label: string }[]; natures: { id: string; label: string }[] };
  notice?: string;
}

// --- Formats ---------------------------------------------------------------------------------------------

export function formatMoney(value: Money | null | undefined, currency?: string | null): string {
  if (value === null || value === undefined || value === "") return "-";
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  const text = n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency ? `${text} ${currency}` : text;
}

/** Valeur compacte pour les axes de graphique (12 k, 1,2 M). */
export function compactMoney(n: number): string {
  return n.toLocaleString("fr-FR", { notation: "compact", maximumFractionDigits: 1 });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "-";
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "jamais";
  return new Date(value).toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatMonth(value: string): string {
  const [y, m] = value.split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });
}

export const STATUS_TONE: Record<string, "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted"> = {
  ENGAGEE: "primary",
  A_CONTRESIGNER: "warning",
  VALIDEE: "accent",
  PAYEE: "success",
  REJETEE: "danger",
  CONTREPASSEE: "muted",
  ENCAISSEE: "success",
  ENCAISSEMENT: "success",
  DECAISSEMENT: "default",
};

export const STATUS_LABEL: Record<string, string> = {
  ENGAGEE: "Engagée",
  A_CONTRESIGNER: "Seconde signature",
  VALIDEE: "Validée",
  PAYEE: "Payée",
  REJETEE: "Rejetée",
  CONTREPASSEE: "Contre-passée",
  ENCAISSEE: "Encaissée",
  ENCAISSEMENT: "Encaissement",
  DECAISSEMENT: "Décaissement",
};

export const MEANS_LABEL: Record<string, string> = {
  VIREMENT: "Virement bancaire",
  MOBILE_MONEY: "Mobile Money tracé",
  CHEQUE: "Chèque",
  ESPECES: "Espèces",
};

export const DOCUMENT_KIND_LABEL: Record<string, string> = {
  FACTURE: "Facture",
  CONTRAT: "Contrat",
  ETAT_PAIEMENT: "État de paiement signé",
  MISE_EN_CONCURRENCE: "Preuve de mise en concurrence",
  PREUVE_PAIEMENT: "Preuve de paiement",
  AUTRE: "Autre pièce",
};

/** Message d'erreur metier lisible (les codes du circuit sont explicites). */
export function financeError(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  return "Une erreur est survenue.";
}

export function isMfaRequired(error: unknown): boolean {
  return error instanceof ApiClientError && error.code === "MFA_REQUIRED";
}

// --- Requetes --------------------------------------------------------------------------------------------

export function queryString(params: Record<string, string | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : "";
}

export function useFinanceContext() {
  return useQuery({
    queryKey: ["finances", "contexte"],
    queryFn: async () => (await apiClient.get<FinanceContext>("/finances/contexte")).data!,
    retry: false,
  });
}

export function useFinanceDashboard(params: Record<string, string | null | undefined> = {}, path = "/finances/tableau-de-bord") {
  return useQuery({
    queryKey: ["finances", "tableau-de-bord", path, params],
    queryFn: async () => (await apiClient.get<InternalDashboard>(`${path}${queryString(params)}`)).data!,
    retry: false,
  });
}

export function useReferentials() {
  return useQuery({
    queryKey: ["finances", "referentiels"],
    queryFn: async () => (await apiClient.get<Referentials>("/finances/referentiels")).data!,
    retry: false,
  });
}

export function useExpenses(params: Record<string, string | null | undefined> = {}) {
  return useQuery({
    queryKey: ["finances", "depenses", params],
    queryFn: async () => (await apiClient.get<ExpenseBrief[]>(`/finances/depenses${queryString(params)}`)).data ?? [],
    retry: false,
  });
}

/** Telechargement d'un fichier servi par l'API (pieces, exports) sans URL directe dans le DOM. */
export async function downloadFile(path: string, fallbackName: string) {
  const { blob, headers } = await apiClient.getBlob(path);
  const disposition = headers.get("Content-Disposition") ?? "";
  const match = /filename\*=UTF-8''([^;]+)/.exec(disposition);
  const name = match?.[1] ? decodeURIComponent(match[1]) : fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
