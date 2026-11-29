/**
 * Types, libelles et regles d'affichage du moteur d'arbitrage (MoU Partie III,
 * Cahier d'Orientation V3.6), partages par les espaces MPME, donneur d'ordre,
 * Comite d'evaluation LSO, auditeur, brigade et l'administration.
 *
 * Les formes suivent exactement le contrat JSON de l'API Django
 * (backend/arbitrage/api.py, backend/collecte/api.py) : cles camelCase,
 * decimaux en chaine sans zeros inutiles ("94", "827700"). Aucun calcul
 * faisant foi n'est fait ici : le moteur reste cote serveur.
 */

type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

export type GridCode = "IVP" | "PCL" | "IAC" | "IIAC" | "SIC";
export type EntityKind = "SME" | "PRINCIPAL";
export type EvaluationStatus = "DRAFT" | "SUBMITTED" | "UNDER_AUDIT" | "VALIDATED" | "CONTESTED" | "SUPERSEDED";
export type DecisionOutcome = "LICENSED" | "INTEGRITY_REJECTED" | "PCL_DISQUALIFIED" | "COMMUNITY_VETO" | "DISCORDANCE";
export type LsoClass = "A" | "B" | "C" | "D";

// --- Referentiels ---------------------------------------------------------------

export interface Criterion {
  id: string;
  ref: string;
  label: string;
  scale: string;
  maxPoints: string;
  proof: string;
  controlBody: string;
  sheetRow: number;
  isLock: boolean;
  order: number;
}

export interface Pillar {
  id: string;
  code: string;
  kind: string;
  title: string;
  maxPoints: string;
  order: number;
  criteria: Criterion[];
}

export interface GridHistoryItem {
  id: string;
  version: number;
  status: string;
  changeNote: string;
  publishedAt: string | null;
}

export interface Grid {
  id: string;
  code: GridCode;
  version: number;
  title: string;
  status: string;
  maxTotal: string;
  pillarMinimums: Record<string, number | string>;
  sourceUrl: string;
  sourceDate: string | null;
  changeNote: string;
  createdAt: string;
  publishedAt: string | null;
  pillars: Pillar[];
  history?: GridHistoryItem[];
}

export interface ThresholdSet {
  id: string;
  version: number;
  isActive: boolean;
  classAMin: string;
  classBMin: string;
  classCMin: string;
  iiacRejectBelow: string;
  iiacClearFrom: string;
  iacVetoBelow: string;
  discordanceMinGap: string;
  lsoWeightPcl: string;
  lsoWeightIac: string;
  rseMaxDelayMonths: number;
  rseZeroedPclPillar: string;
  note: string;
  createdById: string | null;
  createdAt: string;
}

// --- Entites, evaluations, decisions ----------------------------------------------

export interface Entity {
  id: string;
  kind: EntityKind;
  name: string;
  rccm: string;
  nif: string;
  arspNumber: string;
  sector: string;
  territory: string;
  ownerId: string;
  isBlocked: boolean;
  blockedReason: string;
  createdAt: string;
  updatedAt: string;
}

export interface BeneficialOwner {
  id: string;
  fullName: string;
  nationality: string;
  sharePercent: string;
  isPep: boolean;
  verifiedAt: string | null;
  createdAt: string;
}

export interface RseDotation {
  id: string;
  period: string;
  amountDue: string;
  dueDate: string;
  amountPaid: string;
  paidAt: string | null;
  proofId: string | null;
  createdAt: string;
}

export interface Evaluation {
  id: string;
  entityId: string;
  gridId: string;
  gridCode: GridCode;
  gridVersion: number;
  period: string;
  status: EvaluationStatus;
  totalScore: string | null;
  classification: string;
  isDisqualified: boolean;
  lockReasons: string[];
  pillarScores: Record<string, string>;
  sumproductChecksum: string | null;
  contentHash: string;
  campaignId: string | null;
  revisionOfId: string | null;
  revisionReason: string;
  createdById: string;
  submittedAt: string | null;
  validatedById: string | null;
  validatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EvidenceRef {
  id: string;
  originalName: string;
  scanStatus: string;
}

export interface ScoreEntry {
  ref: string;
  score: string;
  comment: string;
  evidence: EvidenceRef[];
}

export interface Contestation {
  id: string;
  raisedById: string;
  reason: string;
  status: "OPEN" | "ACCEPTED" | "REJECTED";
  resolution: string;
  resolvedById: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface Certification {
  id: string;
  invitationId: string;
  opinion: string;
  report: string;
  reportDocumentId: string | null;
  signedHash: string;
  signedAt: string;
}

export interface EvaluationDetail extends Evaluation {
  scores: ScoreEntry[];
  contestations: Contestation[];
  certifications: Certification[];
}

export interface DecisionLock {
  code: string;
  message: string;
  authority: string;
}

/** Histogramme bi-axial (Cahier V3.6 §3.2) : present sur les decisions rendues avec un IAC. */
export interface DecisionAxis {
  label: string;
  pclPercent: string;
  iacPercent: string;
  gap: string;
  status: "CONFORME" | "SOUS_SURVEILLANCE" | "CRITIQUE" | string;
  discordant: boolean;
}

export interface Decision {
  id: string;
  entityId: string;
  entityName: string;
  period: string;
  thresholdSetId: string;
  thresholdVersion: number;
  iiacEvaluationId: string;
  pclEvaluationId: string;
  iacEvaluationId: string | null;
  iiacScore: string;
  pclScore: string;
  pclScoreEffective: string;
  iacScore: string | null;
  lsoScore: string | null;
  classification: LsoClass | string;
  outcome: DecisionOutcome;
  integrityGate: "CLEARED" | "CONDITIONAL" | "REJECTED" | string;
  forensicAuditRequired: boolean;
  locks: DecisionLock[];
  axes?: DecisionAxis[];
  rationale: string;
  contentHash: string;
  decidedById: string;
  decidedAt: string;
  publishedAt: string | null;
  publishedById: string | null;
  decisionDocumentId: string | null;
  // Dossier LSO du site (specification GCL-LSO-2026-01-DEV).
  site: string;
  province: string;
  lsoSector: LsoSector | "";
  eliminatoryClause: boolean;
  totalNote: number | null;
  pillarNotes: number[];
  indicatorNotes: number[];
  gclGroupLink: boolean;
  stage: LsoStage;
  projectNotifiedOn: string | null;
  committeeDecidedOn: string | null;
  committeeReasons: string;
  committeeValidatedById: string | null;
  committeeValidatedAt: string | null;
  supersedesId: string | null;
  attestationNumber: string | null;
  validUntil: string | null;
  attestationStatus: AttestationStatus | "";
  withdrawnAt: string | null;
  withdrawalReason: string;
}

/** Detail d'une decision (GET /arbitrage/decisions/{id}) : dossier LSO complet, reserve a l'entreprise et aux comptes internes. */
export interface LsoDecision extends Decision {
  fileNumber: string;
  degree: string;
  decisionLabel: string;
  contradictionEndsOn: string | null;
  publicationBlockers: string[];
  observations: { id: string; body: string; createdAt: string; authorName: string | null }[];
  history: AttestationHistoryLine[];
}

export interface EntityDetail extends Entity {
  beneficialOwners: BeneficialOwner[];
  rseDotations: RseDotation[];
  evaluations: Evaluation[];
  decisions: Decision[];
}

// --- Index public LSO (specification GCL-LSO-2026-01-DEV) ----------------------------------------------

export type LsoStage = "DRAFT" | "NOTIFIED" | "DECIDED" | "PUBLISHED";
export type AttestationStatus = "IN_FORCE" | "EXPIRED" | "UNDER_REVIEW" | "WITHDRAWN" | "REPLACED";
export type LsoSector = "MINES" | "HYDROCARBURES" | "ENERGIE" | "AGRO_INDUSTRIE" | "FORETS" | "INFRASTRUCTURES" | "INDUSTRIE" | "AUTRE";

export interface AttestationHistoryLine {
  date: string;
  kind: "PUBLICATION" | "CORRECTION" | "WITHDRAWAL" | "REEVALUATION" | "REPLACEMENT" | "EXPIRY";
  label: string;
  summary: string;
  reason: string;
}

/** Champs publics d'une attestation LSO (section 5.1) : jamais les notes par indicateur ni le numero de dossier. */
export interface PublicAttestation {
  attestationNumber: string | null;
  entityName: string;
  site: string;
  province: string;
  sector: LsoSector;
  sectorLabel: string;
  classification: "A" | "B";
  degree: string;
  decision: string;
  totalNote: number;
  pillars: { code: string; label: string; note: number }[];
  decisionDate: string;
  publishedAt: string | null;
  validUntil: string | null;
  status: AttestationStatus | null;
  statusLabel: string;
  withdrawnAt: string | null;
  withdrawalReason: string;
  replacedBy: string | null;
  gclGroupMention: string | null;
  history?: AttestationHistoryLine[];
}

export interface PublicIndexPage {
  published: boolean;
  openingAt: string;
  items: PublicAttestation[];
  total: number;
  page: number;
  pageSize: number;
}

export interface IndexActionEntry {
  id: string;
  action: "ACTIVATE" | "DEACTIVATE" | "REHEARSAL_START" | "REHEARSAL_END";
  actionLabel: string;
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  statusLabel: string;
  reason: string;
  requestedById: string;
  requestedByName: string | null;
  requestedAt: string;
  expiresAt: string;
  confirmedByName: string | null;
  confirmedAt: string | null;
  closedByName: string | null;
  closedAt: string | null;
}

export interface IndexActivationState {
  published: boolean;
  rehearsal: boolean;
  openingAt: string;
  activationAllowed: boolean;
  pending: IndexActionEntry | null;
  journal: IndexActionEntry[];
}

export const LSO_SECTORS: { value: LsoSector; label: string }[] = [
  { value: "MINES", label: "Mines et carrières" },
  { value: "HYDROCARBURES", label: "Hydrocarbures" },
  { value: "ENERGIE", label: "Énergie" },
  { value: "AGRO_INDUSTRIE", label: "Agro-industrie et plantations" },
  { value: "FORETS", label: "Forêts" },
  { value: "INFRASTRUCTURES", label: "Infrastructures" },
  { value: "INDUSTRIE", label: "Industrie" },
  { value: "AUTRE", label: "Autre" },
];

export const LSO_PILLARS = [
  "Retombées locales",
  "Dialogue et équité",
  "Respect des engagements",
  "Plaintes et impacts",
  "Confiance des parties prenantes",
] as const;

export const LSO_STAGE_LABELS: Record<LsoStage, { label: string; tone: Tone }> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  NOTIFIED: { label: "Projet notifié, en contradiction", tone: "warning" },
  DECIDED: { label: "Décision rendue", tone: "primary" },
  PUBLISHED: { label: "Publiée", tone: "success" },
};

export const ATTESTATION_STATUS_LABELS: Record<AttestationStatus, { label: string; tone: Tone }> = {
  IN_FORCE: { label: "En vigueur", tone: "success" },
  UNDER_REVIEW: { label: "En réévaluation", tone: "warning" },
  EXPIRED: { label: "Expirée", tone: "muted" },
  WITHDRAWN: { label: "Retirée", tone: "danger" },
  REPLACED: { label: "Remplacée", tone: "muted" },
};

/** Les 26 provinces (backend contact.catalog.PROVINCES). */
export const PROVINCES = [
  "Bas-Uele", "Équateur", "Haut-Katanga", "Haut-Lomami", "Haut-Uele", "Ituri", "Kasaï", "Kasaï-Central", "Kasaï-Oriental",
  "Kinshasa", "Kongo-Central", "Kwango", "Kwilu", "Lomami", "Lualaba", "Mai-Ndombe", "Maniema", "Mongala", "Nord-Kivu",
  "Nord-Ubangi", "Sankuru", "Sud-Kivu", "Sud-Ubangi", "Tanganyika", "Tshopo", "Tshuapa",
] as const;

/** Date JJ/MM/AAAA (heure de Kinshasa), format exige par la specification (section 9). */
export function formatDateFr(value: string | null | undefined, withTime = false): string {
  if (!value) return "–";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+01:00`) : new Date(value);
  const opts: Intl.DateTimeFormatOptions = { timeZone: "Africa/Kinshasa", day: "2-digit", month: "2-digit", year: "numeric" };
  if (withTime) Object.assign(opts, { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleString("fr-FR", opts);
}

// --- Auditeurs, tableau de bord -------------------------------------------------------

export interface Invitation {
  id: string;
  auditorId: string;
  entityId: string;
  issuedById: string;
  mission: string;
  startsAt: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  entityName: string;
  auditorName: string;
}

export interface GapRow {
  entityId: string;
  entityName: string;
  period: string;
  pcl: string;
  iac: string | null;
  gap: string | null;
  outcome: DecisionOutcome;
  classification: string;
  forensicAuditRequired: boolean;
}

/** MoU tableau 4 : delai dossier complet → decision (cible 15 jours ouvrables), part des campagnes IAC recevables (cible 100 %). */
export interface DashboardIndicators {
  decisionDelayMedianDays: number | string | null;
  decisionsWithinTarget: number;
  decisionDelayTargetDays: number;
  closedCampaigns: number;
  receivableCampaigns: number;
  receivableRate: number | string | null;
}

export interface RegulatorDashboard {
  indicators?: DashboardIndicators;
  entities: number;
  blockedEntities: number;
  pendingValidations: number;
  openContestations: number;
  byClass: Record<string, number>;
  byOutcome: Record<string, number>;
  gapAnalysis: GapRow[];
}

// --- Collecte IAC -------------------------------------------------------------------

export interface CampaignProgress {
  households: number;
  chefferies: number;
  quorumReached: boolean;
  missing: string[];
  rejected: number;
  ussd: { votes: number; favorable: number; favorablePercent: string; ac13Points: string };
}

export interface Campaign {
  id: string;
  entityId: string;
  entityName: string;
  title: string;
  period: string;
  territory: string;
  polygon: { type: "Polygon"; coordinates: number[][][] };
  chefferies: string[];
  minHouseholds: number;
  minChefferies: number;
  maxGpsAccuracyM: string;
  maxClockSkewMinutes: number;
  minPhotos: number;
  status: "DRAFT" | "OPEN" | "CLOSED";
  ussdCode: string;
  supervisorOrganization: string;
  createdById: string;
  createdAt: string;
  closedAt: string | null;
}

export interface CampaignDetail extends Campaign {
  questions: { ref: string; pillar: string; label: string; scale: string }[];
  progress: CampaignProgress;
  surveyors?: { id: string; fullName: string; email: string }[];
}

// --- Libelles ------------------------------------------------------------------------

export const GRID_LABELS: Record<GridCode, { short: string; long: string }> = {
  IVP: { short: "IVP", long: "Indice de Valeur Partagée (MPME)" },
  PCL: { short: "PCL", long: "Plan de Conformité au Contenu Local" },
  IAC: { short: "IAC", long: "Baromètre citoyen d'acceptabilité communautaire" },
  IIAC: { short: "IIAC", long: "Indice d'intégrité et anti-corruption" },
  SIC: { short: "SIC", long: "Score international complémentaire" },
};

export const EVALUATION_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  SUBMITTED: { label: "Soumise", tone: "primary" },
  UNDER_AUDIT: { label: "En audit", tone: "accent" },
  VALIDATED: { label: "Validée", tone: "success" },
  CONTESTED: { label: "Contestée", tone: "warning" },
  SUPERSEDED: { label: "Remplacée", tone: "muted" },
};

export const OUTCOME_LABELS: Record<string, { label: string; tone: Tone }> = {
  LICENSED: { label: "LSO validée", tone: "success" },
  INTEGRITY_REJECTED: { label: "Rejet : disjoncteur d'intégrité", tone: "danger" },
  PCL_DISQUALIFIED: { label: "Rejet : verrou contenu local", tone: "danger" },
  COMMUNITY_VETO: { label: "Veto communautaire", tone: "danger" },
  DISCORDANCE: { label: "Discordance majeure", tone: "warning" },
};

export const CLASS_LABELS: Record<string, { label: string; tone: Tone; description: string }> = {
  A: { label: "Classe A", tone: "success", description: "Excellence (≥ 85)" },
  B: { label: "Classe B", tone: "primary", description: "Conforme (60 à 84)" },
  C: { label: "Classe C", tone: "warning", description: "Sous surveillance (35 à 59)" },
  D: { label: "Classe D", tone: "danger", description: "Non conforme (< 35 ou verrou)" },
};

/** Verrous du moteur et autorite competente (engine.py, LOCK_*). */
export const LOCK_LABELS: Record<string, { label: string; authority: string }> = {
  DISJONCTEUR_IIAC: { label: "Disjoncteur d'intégrité IIAC", authority: "CENAREF / IGF" },
  VERROU_CONTENU_LOCAL: { label: "Verrou contenu local", authority: "ARSP" },
  VETO_COMMUNAUTAIRE: { label: "Veto communautaire", authority: "Chefferies / société civile" },
  DISCORDANCE: { label: "Discordance majeure PCL / IAC", authority: "ARSP / Ministère des Mines" },
  VERROU_RSE: {
    label: "Verrou RSE (dotation 0,3 %)",
    authority: "Ministère des Mines et Ministère d'État aux Affaires Sociales",
  },
};

export const GATE_LABELS: Record<string, { label: string; tone: Tone; description: string }> = {
  CLEARED: { label: "Débloqué", tone: "success", description: "IIAC ≥ 60 : instruction débloquée." },
  CONDITIONAL: {
    label: "Conditionnel",
    tone: "warning",
    description: "IIAC entre 35 et 59 : audit forensic requis avant toute commande ferme.",
  },
  REJECTED: {
    label: "Rejeté",
    tone: "danger",
    description: "IIAC < 35 : élimination d'office, compte bloqué.",
  },
};

export const AXIS_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  CONFORME: { label: "Conforme", tone: "success" },
  SOUS_SURVEILLANCE: { label: "Sous surveillance", tone: "warning" },
  CRITIQUE: { label: "Critique", tone: "danger" },
};

export const OPINION_LABELS: Record<string, { label: string; tone: Tone }> = {
  CONFORME: { label: "Conforme", tone: "success" },
  CONFORME_AVEC_RESERVES: { label: "Conforme avec réserves", tone: "warning" },
  NON_CONFORME: { label: "Non conforme", tone: "danger" },
};

export const CONTESTATION_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  OPEN: { label: "Ouverte", tone: "warning" },
  ACCEPTED: { label: "Acceptée", tone: "success" },
  REJECTED: { label: "Rejetée", tone: "muted" },
};

export const CAMPAIGN_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: "Brouillon", tone: "muted" },
  OPEN: { label: "Ouverte", tone: "success" },
  CLOSED: { label: "Close", tone: "primary" },
};

export const ENTITY_KIND_LABELS: Record<string, string> = {
  SME: "MPME / sous-traitant",
  PRINCIPAL: "Donneur d'ordre",
};

/** Grilles qu'une entite renseigne elle-meme (services.SELF_DECLARED_GRIDS). */
export const SELF_DECLARED_GRIDS: Record<EntityKind, GridCode[]> = {
  SME: ["IVP", "SIC"],
  PRINCIPAL: ["PCL", "SIC"],
};

// --- Formatage -------------------------------------------------------------------------

export function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function formatScore(value: string | number | null | undefined, digits = 2): string {
  const n = toNumber(value);
  if (n === null) return "–";
  return n.toLocaleString("fr-FR", { maximumFractionDigits: digits });
}

export function formatAmount(value: string | number | null | undefined): string {
  const n = toNumber(value);
  if (n === null) return "–";
  return n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
}

export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "–";
  const d = new Date(value);
  return withTime
    ? d.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })
    : d.toLocaleDateString("fr-FR", { dateStyle: "medium" });
}

/** Classe A/B/C/D d'un score selon les seuils actifs (affichage seulement). */
export function classify(score: number | null, t?: Pick<ThresholdSet, "classAMin" | "classBMin" | "classCMin">): LsoClass | null {
  if (score === null) return null;
  const a = toNumber(t?.classAMin) ?? 85;
  const b = toNumber(t?.classBMin) ?? 60;
  const c = toNumber(t?.classCMin) ?? 35;
  if (score >= a) return "A";
  if (score >= b) return "B";
  if (score >= c) return "C";
  return "D";
}

/** Date a partir de laquelle une decision peut entrer dans l'index public (delai de contradiction de 30 jours). */
export const CONTRADICTION_DAYS = 30;

export function publishableFrom(decidedAt: string): Date {
  return new Date(new Date(decidedAt).getTime() + CONTRADICTION_DAYS * 24 * 3600 * 1000);
}

/** Derniere evaluation (hors remplacees) d'une grille donnee, la plus recente d'abord. */
export function latestEvaluation(evaluations: Evaluation[], code: GridCode, status?: EvaluationStatus): Evaluation | undefined {
  return evaluations
    .filter((e) => e.gridCode === code && e.status !== "SUPERSEDED" && (!status || e.status === status))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
}

export function currentPeriod(): string {
  return String(new Date().getFullYear());
}

// --- Signalements du Barometre citoyen, anciennes doleances (MoU tableau 13, critere IAC AC5.1) ---------------------------

export type GrievanceStatus = "RECEIVED" | "ACKNOWLEDGED" | "IN_PROGRESS" | "RESOLVED" | "REJECTED";

export interface Grievance {
  id: string;
  trackingCode: string;
  entityId: string | null;
  entityName: string;
  otherEntity: string;
  chefferie: string;
  category: string;
  description: string;
  channel: "WEB" | "APP" | string;
  status: GrievanceStatus;
  response: string;
  acknowledgedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  hasContact: boolean;
  hasPhoto: boolean;
}

export interface GrievanceTracking {
  trackingCode: string;
  entityName: string;
  category: string;
  status: GrievanceStatus;
  response: string;
  createdAt: string;
  acknowledgedAt: string | null;
  closedAt: string | null;
}

export interface GrievanceStatistics {
  total: number;
  open: number;
  resolved: number;
  resolutionRate: number | null;
  overdueAcknowledgements: number;
  medianAcknowledgementHours: number | null;
  medianClosingDays: number | null;
  byCategory: Record<string, number>;
}

/** Les dix catégories du Baromètre citoyen (note GCL-SITE-2026-11-BAR, section 2), dans l'ordre de la note. */
export const GRIEVANCE_CATEGORY_LABELS: Record<string, string> = {
  EMPLOI: "Emploi local",
  SALAIRES: "Salaires et conditions de travail",
  SOUS_TRAITANCE: "Sous-traitance et achats locaux",
  PRETE_NOM: "Prête-nom",
  ENGAGEMENTS: "Engagements envers la communauté",
  ENVIRONNEMENT: "Environnement et santé",
  TERRES: "Terres et ressources",
  SECURITE: "Sécurité et respect des personnes",
  BONNE_PRATIQUE: "Bonne pratique à saluer",
  AUTRE: "Autre",
};

/** Statuts vus par l'entreprise concernée et par le Programme (tableaux de bord). */
export const GRIEVANCE_STATUS_LABELS: Record<string, { label: string; tone: Tone }> = {
  RECEIVED: { label: "Reçu", tone: "warning" },
  ACKNOWLEDGED: { label: "Pris en compte", tone: "primary" },
  IN_PROGRESS: { label: "En traitement", tone: "accent" },
  RESOLVED: { label: "Clôturé : résolu", tone: "success" },
  REJECTED: { label: "Clôturé : non recevable", tone: "muted" },
};

// --- Listes transverses (files de travail) ---------------------------------------------

export interface EvaluationSummary extends Evaluation {
  entityName: string;
}

export interface ContestationSummary extends Contestation {
  evaluationId: string;
  entityId: string;
  entityName: string;
  gridCode: GridCode;
  period: string;
}
