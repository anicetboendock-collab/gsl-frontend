/**
 * Candidatures en ligne Elle Fournit 2027 : formulaire en huit étapes de la note GCL-SITE-2026-11-EF (chapitre 2).
 * API : backend/elle_fournit (routes /elle-fournit/<campagne> et /comite/elle-fournit/<campagne>/candidatures).
 */

/** Adresse stable du formulaire, dans l'espace connecte (un visiteur non connecte passe par /connexion?next=...). */
export const ELLE_FOURNIT_FORM_PATH = "/candidatures/elle-fournit-2027";
export const ELLE_FOURNIT_CAMPAIGN = "2027";
export const ELLE_FOURNIT_API = `/elle-fournit/${ELLE_FOURNIT_CAMPAIGN}`;
export const ELLE_FOURNIT_COMMITTEE_API = `/comite/elle-fournit/${ELLE_FOURNIT_CAMPAIGN}/candidatures`;

export type Phase = "BEFORE" | "OPEN" | "CLOSED";
export type Category = "A" | "B";
export type Edition = "KOLWEZI" | "KINSHASA" | "LES_DEUX";
/** Statuts de l'annexe C.4. */
export type Status =
  | "DRAFT"
  | "SUBMITTED"
  | "INCOMPLETE"
  | "ELIGIBLE"
  | "DIAGNOSED"
  | "SELECTED"
  | "WAITLIST"
  | "NOT_RETAINED"
  | "EXCLUDED";

export const STATUS_LABELS: Record<Status, string> = {
  DRAFT: "Brouillon",
  SUBMITTED: "Soumise",
  INCOMPLETE: "Incomplète",
  ELIGIBLE: "Éligible",
  DIAGNOSED: "Diagnostiquée",
  SELECTED: "Sélectionnée",
  WAITLIST: "Liste d’attente",
  NOT_RETAINED: "Non retenue",
  EXCLUDED: "Exclue",
};

/** Politique de confidentialité, accessible depuis le formulaire (note, chapitre 9). */
export const PRIVACY_POLICY_PATH = "/confidentialite";

export interface Window {
  phase: Phase;
  isOpen: boolean;
  forced: boolean;
  opensAt: string;
  closesAt: string;
  opensLabel: string;
  closesLabel: string;
  resultsLabel: string;
}

export interface Piece {
  id: string;
  slot: string;
  slotLabel: string;
  sensitive: boolean;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: string;
  createdAt: string;
}

export interface Issue {
  field: string;
  /** Étape du formulaire (1 à 8). */
  step: number;
  message: string;
}

/** Réponses des étapes 2 à 8 : clés du formulaire, jamais converties par l'API. */
export type Answers = Record<string, unknown>;

export interface Application {
  id: string;
  campaign: string;
  status: Status;
  statusLabel: string;
  /** La candidate peut encore modifier son dossier (jusqu'à la clôture). */
  editable: boolean;
  reference: string | null;
  category: Category | null;
  edition: Edition | null;
  answers: Answers;
  pieces: Piece[];
  issues: Issue[];
  submittedAt: string | null;
  updatedAt: string;
}

export interface SlotInfo {
  code: string;
  label: string;
  sensitive: boolean;
  requiredAlways: boolean;
  requiredCategoryA: boolean;
  requiredCategoryAIfStaff: boolean;
  /** Absent, le document peut être couvert par l'engagement (clinique de conformité ou dépôt avant la clôture). */
  engageable: boolean;
  engagementText: string;
}

export interface Overview {
  campaign: string;
  title: string;
  window: Window;
  account: { fullName: string; email: string; phone: string };
  catalog: {
    categories: { value: Category; label: string; description: string }[];
    editions: { value: Edition; label: string }[];
    sectors: { value: string; label: string; examples: string }[];
    slots: SlotInfo[];
    maxFilesPerSlot: number;
    maxPieceBytes: number;
    allowedMimeTypes: string[];
    ageReferenceDate: string;
    ageReferenceLabel: string;
    declarationProprieteHref: string;
    statuses: { value: Status; label: string }[];
  };
  application: Application | null;
}

export interface CommitteeItem {
  id: string;
  reference: string;
  status: Status;
  statusLabel: string;
  category: Category;
  edition: Edition;
  leaderName: string;
  companyName: string;
  province: string;
  sector: string;
  sectorLabel: string;
  inclusion: string[];
  engagements: string[];
  submittedAt: string;
  piecesCount: number;
  possibleDuplicate: boolean;
}

export interface CommitteeCounts {
  submitted: number;
  drafts: number;
  categoryA: number;
  categoryB: number;
  kolwezi: number;
  kinshasa: number;
  lesDeux: number;
  byStatus: Record<string, number>;
  byCategorySite: { category: Category; kolwezi: number; kinshasa: number; lesDeux: number; total: number }[];
  /** riveraine, cooperativeMiniere, zoneRurale ; handicap et autochtone pour les rôles autorisés seulement. */
  inclusion: Record<string, number>;
}

export interface CommitteeList {
  campaign: string;
  title: string;
  window: Window;
  canSeeSensitive: boolean;
  counts: CommitteeCounts;
  statuses: { value: Status; label: string }[];
  items: CommitteeItem[];
}

export interface StatusChange {
  fromStatus: Status;
  toStatus: Status;
  toStatusLabel: string;
  reason: string;
  changedBy: string;
  createdAt: string;
}

export interface CommitteeDetail extends Application {
  canSeeSensitive: boolean;
  statusReason: string;
  history: StatusChange[];
  accountEmail: string;
  accountName: string;
  leaderName: string;
  companyName: string;
}

export const EDITION_LABELS: Record<Edition, string> = {
  KOLWEZI: "Kolwezi (8 au 12 mars 2027)",
  KINSHASA: "Kinshasa (29 au 31 mars 2027)",
  LES_DEUX: "Les deux",
};

export const NATIONALITES = [
  { value: "CONGOLAISE", label: "Congolaise (RDC)" },
  { value: "AUTRE", label: "Autre nationalité" },
];

export const SEXES = [
  { value: "FEMININ", label: "Féminin" },
  { value: "MASCULIN", label: "Masculin" },
];

export const FORMES_JURIDIQUES = [
  { value: "ENTREPRISE_INDIVIDUELLE", label: "Entreprise individuelle ou établissement" },
  { value: "SARL", label: "SARL" },
  { value: "SAS", label: "SAS" },
  { value: "SA", label: "SA" },
  { value: "COOPERATIVE", label: "Coopérative" },
  { value: "NON_DECLAREE", label: "Activité non encore déclarée" },
  { value: "PROJET", label: "Projet d’entreprise (pas encore d’activité)" },
  { value: "AUTRE", label: "Autre forme (précisez)" },
];

export const CHIFFRES_AFFAIRES = [
  { value: "AUCUN", label: "Pas encore de chiffre d’affaires" },
  { value: "MOINS_10K", label: "Moins de 10 000 $" },
  { value: "DE_10K_A_50K", label: "10 000 à 50 000 $" },
  { value: "DE_50K_A_250K", label: "50 000 à 250 000 $" },
  { value: "PLUS_250K", label: "Plus de 250 000 $" },
];

/** Annexe C.1 : les onze catégories d'achats (champ « secteur »). */
export const SECTEURS = [
  { value: "ALIMENTATION_RESTAURATION", label: "Alimentation et restauration" },
  { value: "AGRICULTURE_ELEVAGE", label: "Agriculture et élevage" },
  { value: "TEXTILE_EPI", label: "Textile et équipements de protection" },
  { value: "NETTOYAGE_HYGIENE", label: "Nettoyage, entretien et hygiène" },
  { value: "TRANSPORT_LOGISTIQUE", label: "Transport et logistique" },
  { value: "BATIMENT_TRAVAUX", label: "Bâtiment et travaux" },
  { value: "FOURNITURES_EQUIPEMENTS", label: "Fournitures et équipements" },
  { value: "INDUSTRIE_TRANSFORMATION", label: "Industrie et transformation" },
  { value: "SANTE", label: "Santé" },
  { value: "SERVICES_ENTREPRISES", label: "Services aux entreprises" },
  { value: "ENERGIE_ENVIRONNEMENT", label: "Énergie et environnement" },
];

/** Profils d'inclusion (étape 6) ; handicap et autochtone sont des données sensibles (chiffrées, rôles autorisés). */
export const INCLUSION_PROFILES = [
  { value: "riveraine", counter: "riveraine", label: "Femme d’une communauté riveraine", sensitive: false },
  { value: "cooperative_miniere", counter: "cooperativeMiniere", label: "Coopérative minière artisanale", sensitive: false },
  { value: "zone_rurale", counter: "zoneRurale", label: "Zone rurale", sensitive: false },
  { value: "handicap", counter: "handicap", label: "Femme vivant avec un handicap", sensitive: true },
  { value: "autochtone", counter: "autochtone", label: "Peuple autochtone", sensitive: true },
];

export const TYPES_ACHETEURS = [
  { value: "MINES", label: "Mines" },
  { value: "INDUSTRIES", label: "Industries" },
  { value: "ADMINISTRATIONS", label: "Administrations" },
  { value: "ENTREPRISES_PUBLIQUES", label: "Entreprises publiques" },
  { value: "AUTRES", label: "Autres" },
];

export const NORME_STATUTS = [
  { value: "OBTENUE", label: "Obtenue" },
  { value: "EN_COURS", label: "En cours" },
  { value: "SOUHAITEE", label: "Souhaitée" },
];

/** Section 5 bis : nom de la norme et, separement, son objet (le modele les separe par un tiret long). */
export const NORMES: { key: string; name: string; description?: string; precision?: string }[] = [
  { key: "iso_9001", name: "ISO 9001", description: "management de la qualité" },
  { key: "iso_14001", name: "ISO 14001", description: "management environnemental" },
  { key: "iso_45001", name: "ISO 45001", description: "santé et sécurité au travail" },
  { key: "securite_alimentaire", name: "ISO 22000, HACCP ou autre norme de sécurité alimentaire" },
  { key: "occ", name: "Certificat de conformité ou contrôle de l’Office congolais de contrôle (OCC)" },
  {
    key: "norme_produit",
    name: "Norme propre à vos produits (équipements de protection, matériaux de construction, électricité…) : précisez",
    precision: "norme_produit_precision",
  },
  { key: "autre", name: "Autre certification ou agrément sectoriel : précisez", precision: "autre_precision" },
];

/** Étape 8 : cases obligatoires, non pré-cochées, horodatées par le serveur. */
export const DECLARATIONS: { key: string; text: string }[] = [
  {
    key: "decl_travail_enfants",
    text: "Je m’engage à ne jamais faire travailler d’enfants dans mon entreprise ni dans mon activité (engagement « zéro travail des enfants »).",
  },
  {
    key: "decl_exactitude",
    text: "Je déclare sur l’honneur que les informations fournies sont exactes et que je dirige réellement l’entreprise ou le projet présenté. Je sais qu’une fausse déclaration entraîne l’exclusion.",
  },
  {
    key: "decl_donnees",
    text: "J’accepte que mes données soient traitées pour la sélection, l’organisation du Bootcamp et le suivi du parcours Elle Fournit, conformément à la politique de confidentialité, et que ma fiche fournisseur soit communiquée aux acheteurs si je suis sélectionnée.",
  },
  { key: "decl_verification", text: "J’accepte que le Programme vérifie ces informations, y compris par un appel ou une visite." },
  {
    key: "decl_gratuite",
    text: "Je n’ai versé et ne verserai aucune somme pour cette candidature, et je signalerai toute demande d’argent.",
  },
];

export const DECL_CONTROLE =
  "Je déclare que l’entreprise est réellement détenue, dirigée et contrôlée par des femmes, et qu’elle est indépendante : aucune autre personne ou entreprise ne la contrôle par un prêt, un contrat de gestion, une procuration ou un pacte d’associés. Toute aide reçue est déclarée ci-dessus.";

export const AUTOCHTONE_CONSENT =
  "J’accepte de répondre à une question sur mon appartenance à un peuple autochtone. Cette réponse est facultative, chiffrée et réservée à l’équipe habilitée ; elle n’est jamais communiquée aux acheteurs ni aux partenaires et ne sert qu’aux statistiques anonymes et à l’attention particulière prévue par le projet.";

export const STEPS = [
  "Catégorie",
  "Candidate",
  "Entreprise ou projet",
  "Propriété et direction",
  "Documents",
  "Profil d’inclusion",
  "Bootcamp",
  "Engagements",
];

export function formatKinshasa(iso: string | null | undefined, withTime = true): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "long",
    ...(withTime ? { timeStyle: "short" } : {}),
    timeZone: "Africa/Kinshasa",
  }).format(new Date(iso));
}

export function formatBytes(size: number): string {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} Ko`;
  return `${(size / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}
