/**
 * Types du contrat d'API KYU (docs/kyu/contrat-api.md, OpenAPI `/api/docs/openapi.json`, tags « KYU - … »).
 * Cles en camelCase : le serveur convertit dans les deux sens.
 */

export type PieceKind =
  | "ID_FRONT"
  | "ID_BACK"
  | "STUDENT_CARD_FRONT"
  | "STUDENT_CARD_BACK"
  | "ATTESTATION"
  | "TRANSCRIPT"
  | "VIDEO";

/** Vocabulaire montre au demandeur (KYU-NOT-04) : jamais les etats internes. */
export type ApplicantStatusCode = "BROUILLON" | "SOUMIS" | "COMPLEMENT_DEMANDE" | "VALIDE" | "REJETE" | "CLOS" | "DESACTIVE";

export type DossierStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "IN_REVIEW"
  | "COMPLEMENT_REQUESTED"
  | "PENDING_COUNTER_VALIDATION"
  | "VALIDATED"
  | "REJECTED"
  | "CLOSED"
  | "REVOKED";

export interface KyuIdType {
  code: string;
  label: string;
  numberPattern: string;
  expiryRequired: boolean;
}

export interface KyuTerminalLevel {
  code: string;
  label: string;
  cycle: string;
  transcripts: number;
  studyLevel: string;
}

export interface KyuPieceKindConfig {
  label: string;
  mimeTypes: string[];
  step: number;
  maxSlots: number;
  cameraOnly: boolean;
}

export interface KyuConfiguration {
  idTypes: KyuIdType[];
  terminalLevels: KyuTerminalLevel[];
  pieceKinds: Record<PieceKind, KyuPieceKindConfig>;
  maxFileSizeBytes: number;
  minPieceResolutionPx: number;
  videoDurationSeconds: number;
  ageMin: number;
  expiryMarginDays: number;
  chunkSizeBytes: number;
  declarationVersion: string;
  declarationText: string;
}

export interface KyuCountry {
  code: string;
  alpha3: string;
  numeric: string;
  nom: string;
}

export interface KyuDivision {
  id: string;
  level: "PROVINCE" | "VILLE" | "TERRITOIRE" | "COMMUNE" | "SECTEUR" | "CHEFFERIE";
  name: string;
  code: string | null;
  parentId: string | null;
  isActive: boolean;
  toValidate: boolean;
  childrenCount?: number;
}

export interface KyuIssue {
  field: string;
  message: string;
}

export interface KyuApplicantStatus {
  dossierId: string;
  reference: string;
  status: ApplicantStatusCode;
  label: string;
  updatedAt: string;
  complement: { pieces: { kind: PieceKind; label: string }[]; deadline: string } | null;
  newDossierAllowed: boolean;
  newDossierAllowedAt: string | null;
  appeal: { possible: boolean; deadline: string | null; filedAt: string | null; state: "EN_COURS" | "EXAMINE" | null };
}

export interface KyuStep {
  step: number;
  code: "COMPTE" | "IDENTITE" | "PIECE_IDENTITE" | "PRESENCE" | "UNIVERSITE" | "LEGITIMITE" | "RECAPITULATIF";
  label: string;
  complete: boolean;
  locked: boolean;
  issues: KyuIssue[];
  items: { emailVerified: boolean; phoneVerified: boolean; totpEnrolled: boolean; dataPolicyAccepted: boolean } | null;
}

export interface KyuApplicantPiece {
  id: string;
  kind: PieceKind;
  slot: number;
  academicYear: string | null;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
  pageCount: number | null;
  gestureLabel: string | null;
}

export interface KyuUniversity {
  id: string;
  name: string;
  acronym: string | null;
  city: string;
  province: string;
  commune: string | null;
  status: "VERIFIED" | "PENDING" | "REJECTED";
  officialCode: string | null;
  foundedYear: number | null;
  address: string | null;
  officialEmail: string | null;
  website: string | null;
  phone: string | null;
}

export interface KyuIdentity {
  lastName: string;
  postName: string;
  firstNames: string;
  sex: "M" | "F" | null;
  birthDate: string | null;
  birthPlace: string;
  nationality: string | null;
  provinceId: string | null;
  cityId: string | null;
  communeId: string | null;
  communeText: string;
  address: string;
  idType: string | null;
  idNumber: string;
  idIssueDate: string | null;
  idExpiryDate: string | null;
  idIssuingAuthority: string;
  idIssuePlace: string;
}

export interface KyuAcademic {
  university: KyuUniversity | null;
  faculty: string;
  department: string;
  level: string | null;
  transcriptsRequired: number | null;
  studentNumber: string;
  academicYear: string;
}

export interface KyuApplicantDossier {
  status: KyuApplicantStatus;
  steps: KyuStep[];
  editable: boolean;
  editablePieces: PieceKind[];
  canSubmit: boolean;
  declaration: { version: string; text: string; signedAt: string | null };
  account: { email: string; phone: string | null; phoneVerified: boolean; totpEnrolled: boolean; dataPolicyAcceptedAt: string | null };
  identity: KyuIdentity;
  academic: KyuAcademic;
  pieces: KyuApplicantPiece[];
}

export interface KyuOtpSent {
  phone: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  demoCode?: string;
}

export interface KyuVideoChallenge {
  challengeId: string;
  gesture: string;
  gestureLabel: string;
  issuedAt: string;
  expiresAt: string;
  durationSeconds: number;
}

export interface KyuUploadStatus {
  uploadId: string;
  kind: PieceKind;
  slot: number;
  chunkSize: number;
  totalChunks: number;
  receivedChunks: number[];
  complete: boolean;
  expiresInSeconds: number;
}

// --- Agents -------------------------------------------------------------------------------------------

export interface KyuPerson {
  id: string;
  fullName: string;
}

export interface KyuQueueOverview {
  waiting: number;
  escalated: number;
  supervisorQueue: number | null;
  currentDossierId: string | null;
  currentLockedUntil: string | null;
}

export interface KyuAlert {
  id: string;
  code: string;
  label: string;
  control: string;
  explanation: string;
  details: Record<string, unknown> | null;
  createdAt: string;
  review: { comment: string; dismissed: boolean | null; reviewer: KyuPerson | null; reviewedAt: string } | null;
}

export type GridPoint = "G1" | "G2" | "G3" | "G4" | "G5" | "G6" | "G7" | "G8";
export type GridVerdict = "CONFORME" | "NON_CONFORME";

export interface KyuGridRow {
  point: GridPoint;
  label: string;
  expected: string;
  verdict: GridVerdict | null;
  comment: string;
  reviewer: KyuPerson | null;
  updatedAt: string | null;
}

export interface KyuReviewerPiece {
  id: string;
  kind: PieceKind;
  label: string;
  slot: number;
  academicYear: string | null;
  mimeType: string;
  sizeBytes: number;
  sha256Received: string;
  sha256Stored: string;
  uploadedAt: string;
  scanStatus: "CLEAN" | "NOT_SCANNED" | "INFECTED" | "SCAN_ERROR";
  metadata: Record<string, unknown> | null;
  retouchFlags: { code: string; message: string }[] | null;
  width: number | null;
  height: number | null;
  pageCount: number | null;
  phash: string | null;
  gesture: string | null;
  gestureLabel: string | null;
  challengeIssuedAt: string | null;
  purged: boolean;
}

export interface KyuReviewerUniversity extends Record<string, unknown> {
  id: string;
  name: string;
  acronym: string | null;
  status: "VERIFIED" | "PENDING" | "REJECTED";
  applicantSupplied: boolean;
  warning: string | null;
  similar: { id: string; name: string; acronym: string | null; city: string; status: string; reasons: string[] }[];
  registrarContacts: { name: string; role?: string; email?: string; phone?: string }[] | null;
}

export interface KyuReviewerDossier {
  id: string;
  reference: string;
  status: DossierStatus;
  reviewRound: number;
  youHoldLock: boolean;
  lock: { lockedBy: KyuPerson | null; lockedUntil: string | null };
  instructor: KyuPerson | null;
  sla: {
    submittedAt: string | null;
    elapsedSeconds: number;
    deadline: string | null;
    paused: boolean;
    escalatedAt: string | null;
    breachedAt: string | null;
    assignedSupervisor: KyuPerson | null;
    supervisorQueue: boolean;
  };
  alerts: KyuAlert[];
  identity: {
    lastName: string;
    lastNameNorm: string;
    postName: string;
    postNameNorm: string;
    firstNames: string;
    firstNamesNorm: string;
    sex: string;
    birthDate: string | null;
    birthPlace: string;
    nationality: string;
    nationalityLabel: string;
  };
  location: {
    province: { id: string; name: string; level: string } | null;
    city: { id: string; name: string; level: string } | null;
    commune: { id: string; name: string; level: string } | null;
    communeText: string;
    address: string;
  };
  contact: { email: string; phone: string; phoneVerifiedAt: string | null };
  idDocument: {
    type: string;
    typeLabel: string | null;
    number: string;
    numberNorm: string;
    issueDate: string | null;
    expiryDate: string | null;
    issuingAuthority: string;
    issuePlace: string;
  };
  academic: {
    university: KyuReviewerUniversity | null;
    faculty: string;
    department: string;
    level: string;
    levelLabel: string | null;
    transcriptsRequired: number | null;
    studentNumber: string;
    academicYear: string;
  };
  pieces: KyuReviewerPiece[];
  grid: KyuGridRow[];
  proposal: { proposal: string; rejectReason: string | null; rejectComment: string; isFraud: boolean; proposedAt: string } | null;
  returnedComment: string | null;
  complements: unknown;
  complementCount: number;
  declaration: { version: string; signedAt: string | null; hash: string; ip: string | null };
  decision: { decidedAt: string | null; decidedBy: KyuPerson | null; revokedAt: string | null; revokeReason: string | null };
  appeal: {
    text: string;
    filedAt: string;
    status: string;
    decidedBy: KyuPerson | null;
    decidedAt: string | null;
    decisionComment: string;
  } | null;
  previousDossierId: string | null;
  history: { at: string; actor: KyuPerson | null; from: string | null; to: string | null; transition: string | null; reason: string | null }[];
}

export interface KyuDossierState {
  id: string;
  reference: string;
  status: DossierStatus;
  lockedUntil: string | null;
  proposal: string | null;
}

export interface KyuDossierBrief {
  id: string;
  reference: string;
  status: DossierStatus;
  submittedAt: string | null;
  slaDeadline: string | null;
  slaElapsedHours: number;
  escalated: boolean;
  slaBreached: boolean;
  supervisorQueue: boolean;
  lockedBy: KyuPerson | null;
  lockedUntil: string | null;
  assignedSupervisorId: string | null;
  alertCodes: string[];
  proposal: string | null;
  instructorId: string | null;
}

export interface KyuSupervisionOverview {
  counterValidation: KyuDossierBrief[];
  supervisorQueue: KyuDossierBrief[];
  escalated: KyuDossierBrief[];
  inReview: KyuDossierBrief[];
  appeals: { dossierId: string; reference: string; filedAt: string; canDecide: boolean }[];
}

export interface KyuDashboard {
  windowDays: number;
  queueSize: number;
  byStatus: Record<string, number>;
  complementPending: number;
  escalated: number;
  decided: number;
  medianDelayHours: number | null;
  withinSlaRatio: number | null;
  slaHours: number;
  overdue: KyuDossierBrief[];
}

export interface KyuExclusionEntry {
  id: string;
  kind: string;
  valueMasked: string;
  sourceDossier: { id?: string; reference?: string } | null;
  reason: string;
  addedBy: string;
  addedAt: string;
  removedAt: string | null;
  removedBy: string | null;
  removalReason: string;
}

export interface KyuAgent {
  assignmentId: string;
  userId: string;
  email: string;
  fullName: string;
  status: string;
  role: "KYU_VERIFIER" | "KYU_SUPERVISOR";
  assignedAt: string;
  approved: boolean;
  approvedAt: string | null;
  approvedBy: KyuPerson | null;
  bootstrap: boolean;
  securityKeys: number;
  lastLoginAt: string | null;
}

export interface KyuWebAuthnKey {
  id: string;
  name: string;
  attachment: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface KyuParameter {
  key: string;
  value: unknown;
  default: unknown;
  unit: string;
  label: string;
  usedBy: string;
  kind: "int" | "list";
  nullable: boolean;
  minimum: number | null;
  maximum: number | null;
  addition: boolean;
  notes: string;
}

export interface KyuAdminUniversity extends KyuUniversity {
  verificationSource: string | null;
  registrarContacts: { name: string; role?: string; email?: string; phone?: string }[] | null;
  proposedById: string | null;
  verifiedById: string | null;
  verifiedAt: string | null;
  responsable?: string | null;
  contactEmail?: string | null;
}
