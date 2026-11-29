/**
 * Module « Sujets » (livrable du 7 novembre 2026), Lot 1 : types des réponses de l'API, libellés et chemins.
 *
 * Isomorphe (aucun hook) : utilisé par les pages publiques rendues côté serveur et par les composants clients
 * de `src/components/sujets/`. Les clés JSON sont en camelCase (conversion faite par l'API) ; les clés du
 * questionnaire renvoyées comme valeurs (`q12_autre`) sont converties par `fieldKey`.
 */

export type SujetStatut =
  | "A_VALIDER"
  | "PROPOSE_ENTREPRISE"
  | "VALIDATION_RECUE"
  | "A_MODIFIER"
  | "VALIDE"
  | "VALIDE_PROGRAMME"
  | "NON_CONFIRME"
  | "OUVERT"
  | "OUVERTURE_PROGRAMMEE"
  | "ATTRIBUE"
  | "EN_COURS"
  | "TERMINE";

export interface SujetSummary {
  id: string;
  code: string;
  titre: string;
  recueil: "R189" | "R275" | "PROPOSITION";
  recueilLibelle: string;
  filiere: string | null;
  filiereLabel: string | null;
  guichetCode: string;
  guichet: { id: string; code: string; name: string; isSensitive: boolean } | null;
  province: string | null;
  nature: "ETUDE" | "PROTOTYPE_PILOTE";
  niveau: "LEGER" | "MOYEN" | "LOURD";
  apportUsd: number;
  porteursCode: string;
  domaines: string[];
  niveauxAdmis: string[];
  institutionRequise: boolean;
  horsLigne: boolean;
  lot5Detaille: boolean;
  statut: SujetStatut;
  statutLabel: string;
  phase: string;
  phaseLabel: string;
  publie: boolean;
}

export interface Cahier {
  id: string;
  numero: string;
  empreinte: string;
  source: "IMPORT" | "INCUBATEUR" | "AUTEUR";
  changements: string;
  creeLe: string;
  titre: string;
  verrou: string;
  specifications: string;
  criteresTrl: string;
  nomenclatureBom: string;
  protocoleEssai: string;
  problematique: string;
  livrable: string;
  methodeTerrain: string;
  profilCandidats: string;
  porteursAdmis: string;
}

export interface SujetDetail extends SujetSummary {
  recueilPage: number | null;
  disciplines: string[];
  institutionLabel: string | null;
  acheteurs: string;
  publieLe: string | null;
  cahier: Cahier | null;
  versions: { numero: string; empreinte: string; source: string; creeLe: string }[];
  responsable: { id: string; fullName: string } | null;
  actions: Record<"valider" | "validerInstitution" | "candidater" | "porter" | "suivre" | "administrer", boolean>;
  guichetSource?: string;
  institutionSource?: string;
}

export interface SujetList {
  items: (SujetSummary & { dateLimiteCandidature?: string | null })[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Choice {
  value: string;
  label: string;
}

export interface Referentiels {
  filieres: Choice[];
  guichets: (Choice & { isSensitive: boolean })[];
  domaines: Choice[];
  niveaux: Choice[];
  natures: Choice[];
  porteurs: Choice[];
  recueils: Choice[];
  statuts: Choice[];
  phases: Choice[];
  niveauxEtudes: Choice[];
  provinces: string[];
  /** Libellés des réponses de validation (clé q1, q2... et compléments), avec les libellés des choix. */
  questionnaire: QuestionLibelle[];
  /** Filtre « Échéance » du catalogue public (date limite des candidatures). */
  echeances: Choice[];
}

export interface QuestionLibelle {
  cle: string;
  bloc: string;
  libelle: string;
  choix: Choice[];
}

export interface Indicateurs {
  validations: number;
  entreprises: number;
  institutions: number;
  mentions: string[];
  enVerification: number;
  mpmeCapables: number | null;
  etudiantsInteresses: number | null;
  proposition: string | null;
  procedureHorsLigne: string | null;
}

export type TypeValidation = "DONNEUR_ORDRE" | "INSTITUTIONNELLE" | "AUTEUR";
export type StatutVerification = "EN_ATTENTE" | "CONFIRMEE" | "PRECISION_DEMANDEE" | "REJETEE" | "REMPLACEE";

export interface Invitation {
  id: string;
  sujetCode: string;
  validationNumero: string;
  version: string;
  versionPrecedente: string;
  changements: string;
  echeance: string;
  reponse: "ACCEPTEE" | "REFUSEE" | "TACITE" | null;
  reponduLe: string | null;
}

export interface Validation {
  id: string;
  numero: string;
  sujet: { code: string; titre: string };
  version: string;
  versionCourante: string | null;
  empreinte: string;
  afficheLe: string | null;
  type: TypeValidation;
  avis: string;
  avisLabel: string;
  origine: string;
  creeLe: string;
  statutVerification: StatutVerification;
  verifications: { decision: string; decisionLabel: string; motif: string; creeLe: string }[];
  nomAutorise: boolean;
  signataireNom: string;
  signataireFonction: string;
  absenceConflitDeclaree: boolean;
  engagementTexte: string;
  reponses: Record<string, unknown>;
  confidentiel: Record<string, unknown> | null;
  confidentielMasque: boolean;
  lettre: { numero: string; signeLe: string } | null;
  lettrePossible: boolean;
  invitations: Invitation[];
  valideur: {
    id: string;
    fullName: string;
    email: string;
    organisation: string;
    secteur: string;
    roles: string[];
    compteVerifieALEnvoi: boolean;
    compteVerifie: boolean;
  } | null;
}

export interface Question {
  cle: string;
  numero?: number;
  libelle: string;
  type: "choix" | "texte" | "choix_multiple" | "liste_mpme";
  choix?: Record<string, string>;
  obligatoire?: boolean;
  autre?: string;
  complement?: string;
}

export interface Questionnaire {
  blocs: { bloc: string; titre: string; confidentiel?: boolean; questions: Question[] }[];
  avisInstitution: Record<string, string>;
  conflitTexte: string;
  procedureHorsLigne: string;
  anonymat: { autorise: string; anonyme: string };
}

export interface Ouverture {
  sujet: SujetSummary;
  cahier: Cahier;
  affichage: { id: string; versionId: string; afficheLe: string };
  type: TypeValidation;
  brouillon: { reponses: Record<string, unknown>; modifieLe: string } | null;
  engagementTexte: string;
  questionnaire: Questionnaire;
  compteVerifie: boolean;
  mesValidations: Validation[];
}

export interface Accuse {
  numero: string;
  message: string;
  validation: Validation;
}

export interface EspaceItem extends SujetSummary {
  maValidation: { numero: string; avis: string; statutVerification: StatutVerification; type: TypeValidation } | null;
  validable: boolean;
}

export interface EspaceList {
  items: EspaceItem[];
  total: number;
  page: number;
  pageSize: number;
  routage: "routage" | "secteur" | "designation" | "catalogue";
}

export interface Proposition {
  code: string;
  codeProvisoire: string;
  statut: "EN_REVUE" | "AJUSTEMENTS_PROPOSES" | "RECEVABLE" | "NON_RECEVABLE";
  statutLabel: string;
  sujetStatut: SujetStatut;
  sujetStatutLabel: string;
  qualite: "ENTREPRISE" | "INSTITUTION";
  anonyme: boolean;
  produitActuel: string;
  engagements: string[];
  echeanceRevue: string;
  ajustements: { cahier?: Partial<Cahier>; niveau?: string; nature?: string; guichetCode?: string; province?: string } | null;
  ajustementsMessage: string;
  reponseAuteur: string;
  motif: string;
  creeLe: string;
  cahier: Cahier | null;
  sujet: SujetSummary;
  confidentiel: { volume?: string; prix?: string } | null;
  auteur: { id: string; fullName: string; email: string; organisation: string } | null;
}

export interface MesValidations {
  validations: Validation[];
  propositions: Proposition[];
  verrous: { sujet: SujetSummary; kind: "RAPPROCHE" | "TRANSFORME"; verrou: { id: string; title: string } }[];
  confirmations: Invitation[];
  lettres: { numero: string; validationId: string; sujetCode: string; signeLe: string }[];
}

export interface HistoryItem {
  id: string;
  evenement: string;
  deStatut: string | null;
  versStatut: string;
  dePhase: string | null;
  versPhase: string;
  publie: boolean;
  version: string | null;
  acteur: string | null;
  motif: string;
  details: Record<string, unknown>;
  creeLe: string;
}

export interface AdminRow extends SujetSummary {
  validations: number;
  enAttente: number;
  versionAConfirmer: boolean;
  responsable: string | null;
  version: string | null;
}

export interface AdminFiche {
  sujet: SujetDetail;
  versions: Cahier[];
  historique: HistoryItem[];
  validations: Validation[];
  proposition: Proposition | null;
  verrous: { problemId: string; title: string; kind: string; creeLe: string }[];
  relances: { creeLe: string; destinataires: number }[];
  indicateurs: Indicateurs;
  relanceCandidats: { userId: string; fullName: string; email: string; motifs: string[] }[];
}

export interface Verrou {
  id: string;
  title: string;
  challenge: string;
  status: string;
  company: string;
  isAnonymous: boolean;
  guichet: { code: string; name: string };
  createdAt: string;
  sujets: { code: string; kind: string }[];
  suggestions: string[];
}

// --- Libellés --------------------------------------------------------------------------------------------------------

export const NIVEAU_LABELS: Record<SujetSummary["niveau"], string> = { LEGER: "Léger", MOYEN: "Moyen", LOURD: "Lourd" };
export const NATURE_LABELS: Record<SujetSummary["nature"], string> = { ETUDE: "Étude", PROTOTYPE_PILOTE: "Prototype ou pilote" };

export const STATUT_TONES: Record<SujetStatut, "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted"> = {
  A_VALIDER: "primary",
  PROPOSE_ENTREPRISE: "muted",
  VALIDATION_RECUE: "accent",
  A_MODIFIER: "warning",
  VALIDE: "success",
  VALIDE_PROGRAMME: "success",
  NON_CONFIRME: "danger",
  OUVERT: "success",
  OUVERTURE_PROGRAMMEE: "success",
  ATTRIBUE: "primary",
  EN_COURS: "primary",
  TERMINE: "muted",
};

export const VERIFICATION_LABELS: Record<StatutVerification, string> = {
  EN_ATTENTE: "En vérification",
  CONFIRMEE: "Vérifiée et confirmée",
  PRECISION_DEMANDEE: "Précision demandée",
  REJETEE: "Non retenue",
  REMPLACEE: "Remplacée par un nouvel envoi",
};

export const VERIFICATION_TONES: Record<StatutVerification, "accent" | "success" | "warning" | "danger" | "muted"> = {
  EN_ATTENTE: "accent",
  CONFIRMEE: "success",
  PRECISION_DEMANDEE: "warning",
  REJETEE: "danger",
  REMPLACEE: "muted",
};

export const PROPOSITION_TONES: Record<Proposition["statut"], "accent" | "warning" | "success" | "danger"> = {
  EN_REVUE: "accent",
  AJUSTEMENTS_PROPOSES: "warning",
  RECEVABLE: "success",
  NON_RECEVABLE: "danger",
};

/** Rubriques d'un cahier, dans l'ordre d'affichage (recueil des 189 sujets, puis recueil complémentaire). */
export const CAHIER_RUBRIQUES: { key: keyof Cahier; label: string }[] = [
  { key: "verrou", label: "Verrou" },
  { key: "problematique", label: "Problématique" },
  { key: "specifications", label: "Spécifications" },
  { key: "criteresTrl", label: "Critères TRL 5/6" },
  { key: "nomenclatureBom", label: "Nomenclature (BOM)" },
  { key: "protocoleEssai", label: "Protocole d'essai" },
  { key: "livrable", label: "Livrable" },
  { key: "methodeTerrain", label: "Méthode de terrain" },
  { key: "profilCandidats", label: "Profil des candidats" },
  { key: "porteursAdmis", label: "Porteurs admis" },
];

export const ENGAGEMENTS_PROPOSES: Record<string, string> = {
  ESSAIS_SITE: "Accueillir des essais sur notre site",
  TUTEUR: "Désigner un tuteur industriel",
  LETTRE_INTERET: "Signer une lettre d'intérêt (sans engagement d'achat)",
  PARRAINAGE_COFINANCEMENT: "Parrainer ou cofinancer le sujet",
  CO_INCUBATION: "Entrer en co-incubation",
};

// --- Recueils PDF (copies publiques des fichiers 5 et 6 du livrable) ----------------------------------------------

export const RECUEIL_PDF: Record<"R189" | "R275", { href: string; label: string }> = {
  R189: { href: "/telechargements/Recueil_189_Cahiers_des_Charges_GCL.pdf", label: "Recueil des 189 cahiers des charges (PDF)" },
  R275: {
    href: "/telechargements/Recueil_Complementaire_275_Cahiers_des_Charges_GCL.pdf",
    label: "Recueil complémentaire des 275 cahiers des charges (PDF)",
  },
};

export function recueilLink(sujet: Pick<SujetDetail, "recueil" | "recueilPage">): { href: string; label: string } | null {
  if (sujet.recueil === "PROPOSITION") return null;
  const pdf = RECUEIL_PDF[sujet.recueil];
  return {
    href: sujet.recueilPage ? `${pdf.href}#page=${sujet.recueilPage}` : pdf.href,
    label: sujet.recueilPage ? `Voir dans le recueil, p. ${sujet.recueilPage}` : pdf.label,
  };
}

// --- Aides ---------------------------------------------------------------------------------------------------------

/** `q12_autre` -> `q12Autre` (les réponses circulent en camelCase). */
export function fieldKey(cle: string): string {
  return cle.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

export function formatUsd(value: number): string {
  return `${value.toLocaleString("fr-FR").replace(/ /g, " ")} USD`;
}

export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "";
  const d = new Date(value);
  return withTime
    ? d.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })
    : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

export function sujetQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** Espaces du donneur d'ordre et de l'institution : chemin de base de la rubrique « Sujets ». */
export type EspaceSujets = "/entreprise/sujets" | "/tableau-de-bord/donneur-ordre/sujets" | "/institution/sujets";

export const PROBLEM_PATHS: Record<EspaceSujets, string> = {
  "/entreprise/sujets": "/entreprise/problematiques/nouvelle",
  "/tableau-de-bord/donneur-ordre/sujets": "/tableau-de-bord/donneur-ordre/problematiques/nouvelle",
  "/institution/sujets": "/institution/verrous/nouvelle",
};

/** Texte d'accueil de doc 2 §9.1 (à l'identique). */
export const ACCUEIL_DONNEUR_ORDRE = {
  titre: "Validez les sujets de votre secteur",
  texte:
    "Nous avons transformé les produits et services que vous importez en sujets de recherche. Chaque sujet est financé et ouvert dès qu'une entreprise ou une institution confirme le besoin. En dix minutes, vous pouvez valider un sujet, corriger ses spécifications ou nous dire que ce besoin n'existe pas chez vous. C'est vous qui connaissez le mieux vos besoins : vous pouvez aussi proposer votre propre sujet. Vos volumes et vos prix restent confidentiels.",
};
