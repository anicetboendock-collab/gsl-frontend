/**
 * Guichet Co-Research & Tech Transfer (Guichet international) : « Binôme d'Innovation & Co-Création de MPME
 * Technologiques ». Types et libellés des routes `/co-research/*` et `/admin/co-research/*`.
 */

type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

export const BINOME_STEPS: { value: string; label: string; short: string }[] = [
  { value: "SOURCING", label: "Sourcing des verrous", short: "Verrou" },
  { value: "MATCHING", label: "Appel à candidatures international & matching", short: "Matching" },
  { value: "IMMERSION", label: "Immersion & co-création", short: "Immersion" },
  { value: "PME_CREATION", label: "Création de la MPME & bourse R&D", short: "MPME" },
  { value: "SUBCONTRACTING", label: "Passation du contrat de sous-traitance", short: "Contrat" },
];
export const BINOME_STEP_LABELS: Record<string, string> = Object.fromEntries(BINOME_STEPS.map((s) => [s.value, s.label]));

export const BINOME_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  ACTIVE: { label: "En cours", tone: "primary" },
  COMPLETED: { label: "Parcours achevé", tone: "success" },
  ABANDONED: { label: "Abandonné", tone: "danger" },
};

export const LOCAL_COOWNERS = [
  { value: "NONE", label: "Aucune (part détenue par le seul membre congolais)" },
  { value: "INCUBATOR", label: "Incubateur" },
  { value: "FONDS_RD", label: "Fonds R&D" },
];
export const MANAGEMENT_OPTIONS = [
  { value: "CONGOLESE_GENERAL_MANAGEMENT", label: "Direction générale / gérance assurée par le membre congolais" },
  { value: "FOREIGN_TECHNICAL_DIRECTION", label: "Direction technique assurée par le chercheur étranger" },
  { value: "BOTH", label: "Direction générale congolaise et direction technique étrangère" },
];
export const CONTRIBUTION_TYPES = [
  { value: "EXCLUSIVE_LICENCE", label: "Contrat de licence d'exploitation exclusive au profit de la MPME" },
  { value: "INDUSTRY_CONTRIBUTION", label: "Apport en industrie valorisé au capital (dans la limite des 49 %)" },
];
export const MEMOIR_STATUSES = [
  { value: "NOT_STARTED", label: "Non commencé" },
  { value: "IN_PROGRESS", label: "En rédaction" },
  { value: "SUBMITTED", label: "Remis" },
  { value: "VALIDATED", label: "Validé" },
];
export const MILESTONE_STATUSES: { value: string; label: string; tone: Tone }[] = [
  { value: "PLANNED", label: "Prévu", tone: "muted" },
  { value: "IN_PROGRESS", label: "En cours", tone: "warning" },
  { value: "DONE", label: "Atteint", tone: "success" },
  { value: "CANCELLED", label: "Abandonné", tone: "danger" },
];
export const GRANT_STATUSES = [
  { value: "NONE", label: "Non instruite" },
  { value: "PROPOSED", label: "Proposée" },
  { value: "GRANTED", label: "Octroyée" },
  { value: "PAID", label: "Versée" },
];
export const CASHFLOW_STATUSES = [
  { value: "NOT_REQUESTED", label: "Non demandé" },
  { value: "ELIGIBLE", label: "Éligible" },
  { value: "REFERRED", label: "Orienté vers Cash-Flow Direct" },
];
export const PACKAGE_STATUSES: { value: string; label: string; tone: Tone }[] = [
  { value: "NOT_STARTED", label: "À engager", tone: "muted" },
  { value: "IN_PROGRESS", label: "En cours", tone: "warning" },
  { value: "GRANTED", label: "Accordé", tone: "success" },
  { value: "NOT_APPLICABLE", label: "Sans objet", tone: "default" },
];

export function labelOf(options: { value: string; label: string }[], value: string | null | undefined): string {
  return options.find((o) => o.value === value)?.label ?? value ?? "-";
}

export interface BinomePerson {
  id: string;
  fullName: string;
  email: string | null;
}
export interface BinomeCandidate extends BinomePerson {
  space: "etudiant" | "chercheur";
  institution: string | null;
  detail: string | null;
}
export interface BinomeHolder extends BinomePerson {
  organization: string | null;
  holderType: string | null;
  country: string | null;
}
export interface BinomeWork {
  immersionLocation: string;
  immersionStartDate: string | null;
  immersionEndDate: string | null;
  memoirTitle: string;
  memoirStatus: string;
  candidateShare: string | null;
  localCoowner: string;
  localCoownerShare: string;
  foreignShare: string | null;
  management: string | null;
  contributionType: string | null;
  contributionValueUsd: string | null;
  contributionDescription: string;
  capitalValidatedAt: string | null;
  planDurationMonths: number | null;
  planStartDate: string | null;
  planObjectives: string;
  pmeName: string;
  pmeLegalForm: string;
  pmeRccm: string;
  pmeNif: string;
  pmeArsp: string;
  pmeRegisteredOn: string | null;
  grantStatus: string;
  grantAmountUsd: string | null;
  grantReference: string;
  grantDecidedOn: string | null;
  grantPaidOn: string | null;
  contractPrincipal: string;
  contractReference: string;
  contractObject: string;
  contractSignedOn: string | null;
  contractAmountUsd: string | null;
  cashflowStatus: string;
}
export interface BinomeMilestone {
  id: string;
  title: string;
  description: string;
  month: number;
  status: string;
  completedOn: string | null;
}
export interface BinomePackageItem {
  key: "MOBILITY" | "VISA" | "FINANCING";
  label: string;
  status: string;
  note: string;
  updatedAt: string | null;
}
export interface BinomeEvent {
  id: string;
  kind: string;
  step: string;
  message: string;
  createdAt: string;
  actorLabel: string;
}
export interface GrantBounds {
  bourseMinUsd: string;
  bourseMaxUsd: string;
  bourseBoundsConfirmed: boolean;
  updatedAt: string | null;
}
export interface Binome {
  id: string;
  reference: string;
  step: string;
  status: string;
  viewer: "admin" | "holder" | "candidate";
  confidentialityRequired: boolean;
  confidentialityText: string;
  candidateConfidentialityAt: string | null;
  candidateConfidentialityName: string | null;
  matchedAt: string | null;
  immersionStartedAt: string | null;
  pmeStepAt: string | null;
  subcontractingStepAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  candidate: BinomeCandidate;
  holder: BinomeHolder | null;
  technology: { id: string; reference: string | null; title: string; trl: number | null; sectors: string[]; patentStatus: string | null; status?: string } | null;
  problem: { id: string; title: string; isAnonymous: boolean; company: { name: string }; guichet: { id: string; name: string; code: string; slug: string } } | null;
  work: BinomeWork | null;
  milestones: BinomeMilestone[];
  welcomePackage: BinomePackageItem[];
  events: BinomeEvent[];
  missingForNextStep: string[];
  grantBounds: GrantBounds;
  selectionNote?: string;
  technologyId?: string | null;
}
export interface BinomeListItem {
  id: string;
  reference: string;
  step: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  holder: { fullName: string; organization: string | null } | null;
  candidate: { fullName: string; space: string; institution?: string | null };
  technologyTitle: string | null;
  pmeName: string | null;
  confidentialityRequired: boolean;
}
export interface CandidateSearchItem extends BinomeCandidate {
  hasActiveBinome: boolean;
}

/** Règle des 51 / 49 de la note (même contrôle que le serveur, pour une validation en direct). */
export function capitalErrors(input: {
  candidateShare: string;
  localCoowner: string;
  localCoownerShare: string;
  foreignShare: string;
  contributionType?: string;
}): string[] {
  const parse = (v: string) => (v.trim() === "" ? NaN : Number(v.replace(",", ".")));
  const candidate = parse(input.candidateShare);
  const coowner = input.localCoowner === "NONE" && input.localCoownerShare.trim() === "" ? 0 : parse(input.localCoownerShare);
  const foreign = parse(input.foreignShare);
  if ([candidate, coowner, foreign].some((v) => Number.isNaN(v))) return ["Renseignez les trois parts du capital."];
  const errors: string[] = [];
  if ([candidate, coowner, foreign].some((v) => v < 0 || v > 100)) errors.push("Chaque part est comprise entre 0 et 100 %.");
  if (candidate <= 0) errors.push("Le membre congolais doit détenir une part du capital.");
  if (input.localCoowner === "NONE" && coowner !== 0) errors.push("Sans copropriétaire (incubateur ou Fonds R&D), sa part doit être nulle.");
  if (input.localCoowner !== "NONE" && coowner <= 0) errors.push("Indiquez la part du copropriétaire congolais (incubateur ou Fonds R&D).");
  // Comparaison au centième (les parts sont saisies avec deux décimales au plus).
  const cents = (v: number) => Math.round(v * 100);
  if (cents(candidate) + cents(coowner) < 5100) errors.push("L'actionnariat congolais doit atteindre 51 % au moins.");
  if (cents(foreign) > 4900) errors.push("L'actionnariat étranger est limité à 49 %.");
  if (cents(candidate) + cents(coowner) + cents(foreign) !== 10000) errors.push("Le total des parts doit être égal à 100 %.");
  if (input.contributionType === "INDUSTRY_CONTRIBUTION" && foreign <= 0) {
    errors.push("Un apport en industrie valorisé au capital suppose une part étrangère.");
  }
  return errors;
}

export function formatUsd(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isNaN(n) ? value : `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n)} USD`;
}
