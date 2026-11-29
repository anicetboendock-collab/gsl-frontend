/**
 * Registre GCL de la propriété réelle des MPME (dossier v7.5, Partie F ; règlement GCL-RPR-2026-01).
 * Types des réponses de `/api/v1/propriete-reelle/*` et `/api/v1/registre/*` (clés camelCase) et libellés.
 *
 * Rédaction : le Registre est un outil propre au Programme GCL. Aucun écran ne doit le présenter comme un
 * « registre officiel », un « registre national » ou un service de l'État.
 */

export const REGISTRY_NAME = "Registre GCL de la propriété réelle";
export const PRIVATE_TOOL_NOTE =
  "Le Registre GCL de la propriété réelle est un outil propre au Programme Génération Contenu Local : il ne constitue ni un registre de l'État, ni un acte administratif.";
export const DISCLAIMER = "Calcul du Programme GCL, sans valeur d'appréciation administrative";
export const ARSP_MENTION = "Préparé à partir du Registre GCL : ne vaut pas attestation de l'ARSP";

export type Status =
  | "BROUILLON"
  | "DEPOSEE"
  | "INCOMPLETE"
  | "EN_INSTRUCTION"
  | "EN_ATTENTE"
  | "PROPOSITION"
  | "DECISION_NOTIFIEE"
  | "EN_RECOURS";
export type Outcome = "VERIFIEE" | "VERIFIEE_RESERVES" | "EN_ATTENTE" | "NON_VERIFIEE" | "REJETEE";
export type Nature = "INITIALE" | "MISE_A_JOUR" | "RENOUVELLEMENT";
export type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

export const STATUS_LABELS: Record<Status, string> = {
  BROUILLON: "Brouillon",
  DEPOSEE: "Déposé",
  INCOMPLETE: "Incomplet",
  EN_INSTRUCTION: "En instruction",
  EN_ATTENTE: "En attente",
  PROPOSITION: "Proposition de décision",
  DECISION_NOTIFIEE: "Décision notifiée",
  EN_RECOURS: "En recours",
};
export const STATUS_ORDER = Object.keys(STATUS_LABELS) as Status[];
export const STATUS_TONES: Record<Status, Tone> = {
  BROUILLON: "muted",
  DEPOSEE: "primary",
  INCOMPLETE: "warning",
  EN_INSTRUCTION: "primary",
  EN_ATTENTE: "warning",
  PROPOSITION: "accent",
  DECISION_NOTIFIEE: "success",
  EN_RECOURS: "danger",
};
export const OUTCOME_LABELS: Record<Outcome, string> = {
  VERIFIEE: "Vérifiée",
  VERIFIEE_RESERVES: "Vérifiée avec réserves",
  EN_ATTENTE: "En attente",
  NON_VERIFIEE: "Non vérifiée",
  REJETEE: "Rejetée",
};
export const OUTCOME_TONES: Record<Outcome, Tone> = {
  VERIFIEE: "success",
  VERIFIEE_RESERVES: "warning",
  EN_ATTENTE: "warning",
  NON_VERIFIEE: "danger",
  REJETEE: "danger",
};
export const NATURE_LABELS: Record<Nature, string> = {
  INITIALE: "Déclaration initiale",
  MISE_A_JOUR: "Mise à jour (Art. 12)",
  RENOUVELLEMENT: "Renouvellement de l'Attestation GCL",
};
export const INTEREST_LABELS: Record<string, string> = {
  CAPITAL: "Capital",
  VOTES: "Droits de vote",
  CONTROLE: "Contrôle par d'autres moyens",
  DIRIGEANT: "Dirigeant (à défaut)",
};
export const CONTROL_KINDS: Record<string, string> = {
  PACTE: "Pacte d'associés",
  PROCURATION: "Procuration",
  NOMINATION: "Droit de nomination des dirigeants",
  FINANCEMENT: "Financement conditionnel",
  CONTRAT_GESTION: "Contrat de gestion",
  AUTRE: "Autre accord conférant un pouvoir de décision",
};
export const FLOW_KINDS: Record<string, string> = {
  FRAIS_GESTION: "Frais de gestion, redevances ou honoraires",
  CONTRAT_LIE: "Contrat avec un associé ou une société liée",
  PRET_ASSOCIE: "Prêt d'associé",
};
export const MEASURE_KINDS: Record<string, string> = {
  RAPPEL: "Rappel avec délai de régularisation",
  STATUT: "Passage au statut « Vérifiée avec réserves » ou « En attente »",
  SUSPENSION: "Suspension de l'Attestation GCL et du référencement",
  RETRAIT: "Retrait de l'Attestation GCL et statut « Rejetée »",
  EXCLUSION: "Exclusion des services du Programme (3 ans au plus)",
};
export const REQUEST_KINDS: Record<string, string> = {
  PIECES: "Demande de pièces",
  EXPLICATIONS: "Demande d'explications",
  ENTRETIEN: "Invitation à l'entretien",
};

/** Pays fréquents (codes ISO) ; toute autre valeur à deux lettres reste acceptée. */
export const COUNTRIES: Record<string, string> = {
  CD: "RD Congo",
  CG: "Congo",
  AO: "Angola",
  ZM: "Zambie",
  TZ: "Tanzanie",
  RW: "Rwanda",
  UG: "Ouganda",
  ZA: "Afrique du Sud",
  BE: "Belgique",
  FR: "France",
  CN: "Chine",
  IN: "Inde",
  LB: "Liban",
  AE: "Émirats arabes unis",
  GB: "Royaume-Uni",
  US: "États-Unis",
  CA: "Canada",
  CH: "Suisse",
  NG: "Nigeria",
  PT: "Portugal",
  VG: "Îles Vierges britanniques",
};
export const countryLabel = (code?: string | null) => (code ? (COUNTRIES[code] ?? code) : "-");

export interface Indicator {
  value: string;
  display: string;
  threshold: string | null;
  thresholdDisplay: string;
  gap: string | null;
  gapDisplay?: string;
  reached: boolean | null;
}
export interface Computation {
  ok: boolean;
  error?: { code: string; message: string };
  disclaimer: string;
  threshold?: { code: string; label: string; naturalPerson: string | null; workers: string | null; sectorLegislation: boolean; mention: string };
  indicator1?: Indicator;
  pcr?: Indicator;
  workers?: Indicator;
  exclusiveZone?: Indicator;
  pcrDetail?: { personId: string; name: string; congolese: boolean; dualNationality: boolean; nominee: boolean; direct: string; indirect: string; total: string; counted: boolean }[];
  indicator1Detail?: { holder: string; capital: string; counted: boolean; reason: string }[];
  dualNationals?: string[];
  excludedNominees?: string[];
  suggestedOutcome?: Outcome;
}

export interface Issue {
  step: number;
  stepLabel: string;
  code: string;
  message: string;
  personId?: string;
}
export interface MandatoryPerson {
  personId: string;
  name: string;
  reasons: string[];
  reasonLabels: string[];
  capital: string;
  votes: string;
  complete: boolean;
  missing: string[];
}
export interface RequiredPiece {
  kind: string;
  label: string;
  personId: string | null;
  entityId: string | null;
  fiscalYear: number | null;
  provided: boolean;
  pieceIds: string[];
}
export interface Controls {
  issues: Issue[];
  readyToSign: boolean;
  canDeposit: boolean;
  mandatoryPersons: MandatoryPerson[];
  requiredPieces: RequiredPiece[];
  consents: { personId: string; name: string; signed: boolean; signedAt: string | null; linkSentAt: string | null }[];
  declarantSigned: boolean;
  documentHash: string;
  computation: Computation;
}

export interface EntityRow {
  id: string;
  name: string;
  country: string;
  registrationNumber: string;
  isSubject: boolean;
  isGclGroup: boolean;
}
export interface PersonRow {
  id: string;
  lastName: string;
  middleName: string;
  firstName: string;
  fullName?: string;
  birthDate: string | null;
  birthPlace: string;
  nationalities: string[];
  address?: string;
  idDocumentType: string;
  idDocumentNumber?: string;
  idDocumentExpiry?: string | null;
  function: string;
  interests: string[];
  beneficialOwnerSince: string | null;
  isPep: boolean | null;
  pepFunction: string;
  pepPeriod: string;
  isEffectiveManager: boolean;
  declaredByDefault: boolean;
  nomineeEstablished?: boolean;
  email?: string;
  phone?: string;
}
export interface HoldingRow {
  holderId: string;
  heldId: string;
  capitalPct: string;
  votesPct: string;
  startDate: string | null;
}
export interface ControlRow {
  kind: string;
  beneficiaryId: string | null;
  parties: string;
  powers: string;
  pieceId: string | null;
}
export interface FlowRow {
  kind: string;
  counterparty: string;
  counterpartyCountry: string;
  counterpartyIsShareholder: boolean;
  nature: string;
  annualAmount: string | null;
  currency: string;
  conditions: string;
}
export interface EmployeeRow {
  personId: string | null;
  fullName: string;
  function: string;
  nationalities: string[];
  capitalPct: string;
}
export interface DividendRow {
  fiscalYear: number;
  distributed: boolean;
  totalAmount: string | null;
  congoleseAmount: string | null;
  currency: string;
  paidInRdcAccounts: boolean | null;
  noDistributionReason: string;
}
export type CompanyData = Record<string, string | number | boolean | null | undefined>;
export interface Answers {
  hasOtherControl?: boolean | null;
  gclGroupParticipation?: boolean | null;
  gclGroupPct?: string | null;
  olderThanOneYear?: boolean | null;
}
export interface Content {
  nature: Nature;
  version: number;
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
export interface PieceRow {
  id?: string;
  kind: string;
  kindLabel: string;
  personId?: string | null;
  entityId?: string | null;
  fiscalYear?: number | null;
  controlStatus?: string;
  controlLabel?: string;
  originalName?: string;
  sha256?: string;
  uploadedAt?: string;
  identityStorage?: boolean;
  mention?: string;
  controlNote?: string;
}
export interface Summary {
  id: string;
  companyId: string;
  companyName: string;
  fileNumber: string;
  version: number;
  nature: Nature;
  natureLabel: string;
  status: Status;
  statusLabel: string;
  outcome: Outcome | null;
  outcomeLabel: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  assignedAgent?: { id: string; name: string } | null;
  pcr: string | null;
  isCurrent: boolean;
  isExample: boolean;
  gclGroup: boolean;
  sla?: { elapsedBusinessDays: number | null; limit: number; late: boolean };
}
export interface TextVersion {
  id: string;
  code: string;
  version: string;
  body: string;
  provisional: boolean;
}
export interface SignalRow {
  code: string;
  label: string;
  checks: string;
  automatic: boolean;
  annex3: boolean;
  checked: boolean;
  autoDetected: boolean;
  autoDetail: string;
  companyExplanation: string;
  appreciation: string;
  unappreciated: boolean;
}
export interface Detail extends Summary {
  content: Content;
  pieces: PieceRow[];
  computation: Computation;
  reserve: { text: string; deadline: string | null } | null;
  pepMention: string | null;
  gclGroupPct?: string | null;
  disclaimer: string;
  missingItems?: string[];
  signatures?: { id: string; kind: string; signer: string; textVersion: string; documentHash: string; channel: string; signedAt: string }[];
  requests?: { id: string; kind: string; kindLabel: string; message: string; dueDate: string | null; createdAt: string; answer: string; answeredAt: string | null }[];
  decisions?: { outcome: Outcome; outcomeLabel: string; motivation: string; source: string; reserveDeadline: string | null; at: string }[];
  appeals?: { id: string; grounds: string; filedAt: string; status: string; outcome: string | null; newOutcome: Outcome | null; motivation: string; decidedAt: string | null; measureId: string | null }[];
  history?: { from: string; to: Status; toLabel: string; at: string; note: string }[];
  controls?: Controls;
  texts?: { declaration: TextVersion; consent: TextVersion };
  appealDeadline?: string | null;
  instruction?: {
    interviewReport: string;
    visitReport: string;
    documentaryReview: string;
    crossChecks: string;
    proposal: Outcome | null;
    proposalLabel: string | null;
    proposalMotivation: string;
    proposalReserveDeadline: string | null;
    proposedBy: string | null;
    proposedAt: string | null;
  } | null;
  signals?: SignalRow[];
  sectorOverride?: { code: string; reason: string } | null;
  measures?: Measure[];
  consultations?: ConsultationLog[];
  agents?: { id: string; name: string; mfaEnabled: boolean; independentOfInvestments: boolean; declaredLinks: number }[] | null;
}
export interface Measure {
  id: string;
  kind: string;
  kindLabel: string;
  step: string;
  stepLabel: string;
  facts: string;
  factsNotifiedAt: string | null;
  observationsDeadline: string | null;
  observations: string;
  observationsAt: string | null;
  applied: boolean | null;
  decisionMotivation: string;
  decidedAt: string | null;
}
export interface ConsultationLog {
  at: string;
  action: string;
  label: string;
  organisation: string | null;
  motive: string | null;
  market: string | null;
}
export interface Card {
  status: string;
  statusLabel?: string;
  outcome?: Outcome;
  outcomeLabel?: string;
  message: string;
  action: string;
  nextDeadline: string | null;
  declarationId?: string;
  enabled?: boolean;
}
export interface MyFile {
  company: { id: string; name: string; rccm: string; fileNumber: string; nextAnnualConfirmation: string | null; renewalDue: string | null; suspended: boolean; isExample: boolean } | null;
  card: Card;
  declarations: Summary[];
  current: Summary | null;
  open: Summary | null;
  measures: Measure[];
  consultations: ConsultationLog[];
  texts: { confirmation: TextVersion };
}
export interface Sector {
  code: string;
  label: string;
  group: string;
  naturalPerson: string | null;
  workers: string | null;
  generalRule: boolean;
  sectorLegislation: boolean;
  mention: string;
}
export interface Referentials {
  sectors: Sector[];
  pieces: { kind: string; label: string; condition: string }[];
  texts: Record<string, TextVersion>;
  parameters: Record<string, string>;
  mention: string;
}
export interface Consultation {
  id: string;
  company: { id: string; name: string; rccm: string; fileNumber: string };
  version: number;
  organisation: string;
  marketReference: string;
  motive: string;
  createdAt: string;
  engaged: boolean;
  engagementText: TextVersion | null;
  declaration: Detail | null;
}
export interface OtpSent {
  channel: "SMS" | "EMAIL";
  destination: string;
  expiresInSeconds: number;
  demoCode?: string;
}

export function formatDate(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}
export function formatDateTime(value?: string | null): string {
  if (!value) return "-";
  return new Date(value).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}
export function pct(value?: string | number | null): string {
  if (value === null || value === undefined || value === "") return "-";
  return `${Number(value).toFixed(2).replace(".", ",")} %`;
}
export function personName(p: Pick<PersonRow, "lastName" | "middleName" | "firstName">): string {
  return [p.lastName, p.middleName, p.firstName].filter(Boolean).join(" ") || "Personne sans nom";
}
export function uuid(): string {
  return crypto.randomUUID();
}

/** Pages MPME : déclarant SME (espace MPME) ou COMPANY (espace entreprise). */
export const MPME_BASE = "/tableau-de-bord/pme/propriete-reelle";
