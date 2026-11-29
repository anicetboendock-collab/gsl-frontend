/**
 * Module « Foi et Prospérité » (Dimanche, Vendredi et Sabbat du Contenu Local) : types des réponses de
 * `/api/v1/dcl/*` (clés camelCase), libellés selon la tradition (spécification §0.1) et formatage.
 *
 * GCL ne détient jamais les fonds : aucun écran du module ne propose de paiement à GCL ; les dons sont
 * enregistrés par le trésorier de la communauté.
 */

export type Tradition = "CHRETIEN_DIMANCHE" | "MUSULMAN_VENDREDI" | "ADVENTISTE_SABBAT";

export const TRADITIONS: Tradition[] = ["CHRETIEN_DIMANCHE", "MUSULMAN_VENDREDI", "ADVENTISTE_SABBAT"];

export interface TraditionMeta {
  tradition: Tradition;
  slug: string;
  sousEntree: string;
  numero: number;
  jour: string;
  eglise: string;
  pasteur: string;
  culte: string;
  kit: string;
  contribution: string;
  /** Formules de phrase (spécification §0.1) : « votre Église » / « votre mosquée » / « votre Église adventiste ». */
  votreEglise: string;
  /** « votre pasteur ou votre prêtre » / « votre imam » / « votre pasteur ou votre ancien ». */
  votreResponsable: string;
}

export const TRADITION_META: Record<Tradition, TraditionMeta> = {
  CHRETIEN_DIMANCHE: {
    tradition: "CHRETIEN_DIMANCHE",
    slug: "dimanche-du-contenu-local",
    sousEntree: "Dimanche du Contenu Local",
    numero: 1,
    jour: "dimanche",
    eglise: "Église",
    pasteur: "Pasteur / prêtre",
    culte: "Culte",
    kit: "Kit Pasteur",
    contribution: "Don",
    votreEglise: "votre Église",
    votreResponsable: "votre pasteur ou votre prêtre",
  },
  MUSULMAN_VENDREDI: {
    tradition: "MUSULMAN_VENDREDI",
    slug: "vendredi-du-contenu-local",
    sousEntree: "Vendredi du Contenu Local",
    numero: 2,
    jour: "vendredi",
    eglise: "Mosquée / communauté",
    pasteur: "Imam",
    culte: "Prière du vendredi",
    kit: "Kit de l'Imam",
    contribution: "Aumône volontaire (sadaqa)",
    votreEglise: "votre mosquée",
    votreResponsable: "votre imam",
  },
  ADVENTISTE_SABBAT: {
    tradition: "ADVENTISTE_SABBAT",
    slug: "sabbat-du-contenu-local",
    sousEntree: "Sabbat du Contenu Local",
    numero: 3,
    jour: "samedi",
    eglise: "Église adventiste",
    pasteur: "Pasteur / ancien",
    culte: "Culte du sabbat",
    kit: "Kit Pasteur adventiste",
    contribution: "Don",
    votreEglise: "votre Église adventiste",
    votreResponsable: "votre pasteur ou votre ancien",
  },
};

/** « Inscription libre et gratuite. Le code de votre mosquée ne vous sera demandé qu'au dépôt de votre projet. » */
export function codeNotice(t: Tradition): string {
  return `Inscription libre et gratuite. Le code de ${TRADITION_META[t].votreEglise} ne vous sera demandé qu'au dépôt de votre projet.`;
}

export const DCL_BASE = "/foi-et-prosperite";
export const subEntryHref = (t: Tradition) => `${DCL_BASE}/${TRADITION_META[t].slug}`;
export const PLAN_AFFAIRES_HREF = `${DCL_BASE}/espace/plan-affaires`;
export const DCL_PHONE = "+243 82 999 0005";
export const DCL_DATA_EMAIL = "protection.donnees@generationcontenulocal.cd";
export const PORTAGE = "Génération Contenu Local est une initiative portée par l'Incubateur Génération Contenu Local.";
export const GRATUITE =
  "L'étude de votre projet par GCL est gratuite. Personne ne peut vous demander d'argent pour la soumettre.";
export const GCL_NE_RECOIT_PAS =
  "GCL ne reçoit pas cet argent. Il est versé sur le compte \"Fonds des Bâtisseurs\" de l'Église et décaissé par tranches après vérification des jalons par GCL.";

export type StatutProjet =
  | "BROUILLON"
  | "ATTENTE_COMMUNAUTE"
  | "SOUMIS"
  | "EN_ETUDE"
  | "EN_STRUCTURATION"
  | "VALIDE"
  | "A_RETRAVAILLER"
  | "ENVOYE_EGLISE"
  | "EN_COLLECTE"
  | "FINANCE"
  | "PARTIELLEMENT_FINANCE"
  | "EN_ACCOMPAGNEMENT"
  | "MATURE"
  | "ABANDONNE";

export const STATUT_PROJET_LABELS: Record<StatutProjet, string> = {
  BROUILLON: "Brouillon",
  ATTENTE_COMMUNAUTE: "En attente de votre communauté",
  SOUMIS: "Soumis",
  EN_ETUDE: "En étude",
  EN_STRUCTURATION: "En structuration",
  VALIDE: "Validé",
  A_RETRAVAILLER: "À retravailler",
  ENVOYE_EGLISE: "Envoyé à la communauté",
  EN_COLLECTE: "Présenté à la levée de fonds",
  FINANCE: "Financé",
  PARTIELLEMENT_FINANCE: "Partiellement financé",
  EN_ACCOMPAGNEMENT: "En accompagnement",
  MATURE: "Mature",
  ABANDONNE: "Abandonné",
};

export type Tone = "default" | "primary" | "accent" | "success" | "warning" | "danger" | "muted";

export const STATUT_PROJET_TONES: Record<StatutProjet, Tone> = {
  BROUILLON: "muted",
  ATTENTE_COMMUNAUTE: "warning",
  SOUMIS: "primary",
  EN_ETUDE: "primary",
  EN_STRUCTURATION: "primary",
  VALIDE: "success",
  A_RETRAVAILLER: "warning",
  ENVOYE_EGLISE: "accent",
  EN_COLLECTE: "accent",
  FINANCE: "success",
  PARTIELLEMENT_FINANCE: "warning",
  EN_ACCOMPAGNEMENT: "primary",
  MATURE: "success",
  ABANDONNE: "danger",
};

/** Frise des statuts affichée au fidèle (04 §1.3). */
export const FRISE: { label: string; statuts: StatutProjet[] }[] = [
  { label: "Soumis", statuts: ["ATTENTE_COMMUNAUTE", "SOUMIS"] },
  { label: "Étude", statuts: ["EN_ETUDE"] },
  { label: "Structuration", statuts: ["EN_STRUCTURATION", "A_RETRAVAILLER"] },
  { label: "Validé", statuts: ["VALIDE"] },
  { label: "Présenté", statuts: ["ENVOYE_EGLISE", "EN_COLLECTE"] },
  { label: "Financé", statuts: ["FINANCE", "PARTIELLEMENT_FINANCE"] },
  { label: "Accompagnement", statuts: ["EN_ACCOMPAGNEMENT"] },
  { label: "Mature", statuts: ["MATURE"] },
];

export const RESPONSABILITES: { value: string; label: string }[] = [
  { value: "MEMBRE_SIMPLE", label: "Membre simple" },
  { value: "RESPONSABLE_DEPARTEMENT", label: "Responsable de département" },
  { value: "COMITE_CONSEIL", label: "Membre d'un comité ou du conseil" },
  { value: "SERVITEUR_OUVRIER", label: "Serviteur ou ouvrier" },
  { value: "RESPONSABLE_RELIGIEUX_ADJOINT", label: "Responsable religieux adjoint" },
  { value: "AUTRE", label: "Autre (à préciser)" },
];

export const ROLE_EGLISE_LABELS: Record<string, string> = {
  PASTEUR: "Responsable religieux",
  AMBASSADEUR: "Ambassadeur GCL",
  REFERENT: "Référent local",
  TRESORIER: "Trésorier",
  COMPTEUR_EXTERNE: "Membre extérieur du comité de comptage",
};

export const DEMANDE_LABELS: Record<string, string> = {
  EN_ATTENTE: "En attente",
  RECOMMANDE: "Membre validé",
  REFUSE: "Refusée",
  ESCALADE: "Hors délai, signalée",
  CLOS: "Close",
};

export const EGLISE_STATUT_LABELS: Record<string, string> = {
  EN_ATTENTE: "En attente de vérification",
  ACTIVE: "Active",
  SUSPENDUE: "Suspendue",
  RETIREE: "Retirée",
};

export const TRANCHE_LABELS: Record<string, string> = {
  PREVUE: "Prévue",
  DEBLOCABLE: "Déblocable",
  VERSEE: "Versée",
  ANNULEE: "Annulée",
};

export const RESSOURCE_STATUT_LABELS: Record<string, string> = {
  BROUILLON: "Brouillon",
  A_VALIDER: "À valider",
  VALIDE: "Validé",
  ARCHIVE: "Archivé",
};

export const CATEGORIE_LABELS: Record<string, string> = {
  KIT_COMMUN: "Kit commun",
  MODELE: "Modèle",
  GUIDE_MENSUEL: "Guide mensuel",
};

export const NATURE_SIGNALEMENT: { value: string; label: string }[] = [
  { value: "PRESSION", label: "Pression sur les fidèles" },
  { value: "FAUX_AGENT", label: "Faux agent GCL" },
  { value: "DETOURNEMENT", label: "Détournement" },
  { value: "AUTRE", label: "Autre" },
];

export const JALONS = ["M3", "M6", "M12", "M18", "M24"] as const;

// --- Réponses ---------------------------------------------------------------------------------------

export interface EgliseResume {
  id: string;
  tradition: Tradition;
  sousEntree: string;
  nom: string;
  denomination: string;
  ville: string;
  commune: string;
  statut: string;
}

export interface Libelles {
  tradition: Tradition;
  sousEntree: string;
  eglise: string;
  pasteur: string;
  dimanche: string;
  jour: string;
  culte: string;
  kit: string;
  contribution: string;
  slug: string;
}

export interface Dimanche {
  id: string | null;
  date: string;
  tradition: Tradition;
  type: "MENSUEL" | "LEVEE_FONDS";
  egliseHote: EgliseResume | null;
  theme: string;
  moisCycle: number | null;
  trimestre: string;
  clotureSoumissions: string | null;
  reportDimanche: boolean;
  horaire: string;
  communautes?: EgliseResume[];
}

export interface Montants {
  usd: string;
  cdf: string;
  equivalentUsd: string;
  tauxCdfParUsd: string | null;
  publieLe: string | null;
}

export interface ProjetResume {
  id: string;
  titre: string;
  secteur: string;
  statut: StatutProjet;
  eglise: EgliseResume | null;
  porteur?: string;
  besoinEstimeUsd?: string | null;
  montantCibleUsd: string | null;
  montantReuniPublie: Montants | null;
  referenceCollecte: string | null;
  trimestreCollecte: string;
  soumisLe?: string | null;
  creeLe?: string;
  prochainJalon?: { code: string; echeance: string | null; pieces: string[] } | null;
}

export interface TrancheItem {
  id: string;
  rang: number;
  montantUsd: string;
  jalonRequis: string | null;
  beneficiairePaiement: string;
  statut: string;
  signePasteurLe: string | null;
  signeTresorierLe: string | null;
  verseeLe: string | null;
  projet?: string;
  /** Tableau de bord de la communauté : l'appelant a déjà signé cette tranche. */
  signeParMoi?: boolean;
}

export interface JalonItem {
  id: string;
  code: string;
  libelle: string;
  echeance: string | null;
  attesteLe: string | null;
  piecesAttendues: string[];
  commentaire: string;
}

export interface ProjetDetail extends ProjetResume {
  marcheVise?: string;
  description?: string;
  besoinDetail?: string;
  motifRetour?: string;
  businessPlanId?: string | null;
  lienPlanAffaires?: string;
  mentor?: string | null;
  demandeValidation?: { statut: string; eglise: EgliseResume; echeanceLe: string; motifRefus: string } | null;
  pieces?: { id: string; documentId: string; libelle: string; ajouteLe: string }[];
  historique?: { de: string; vers: StatutProjet; motif: string; le: string; par: string }[];
  avis?: { decision: string; viabilite: string; marche: string; conformiteLoi: string; absencePreteNom: boolean; commentaire: string; le: string }[];
  postesBudget?: { libelle: string; montantUsd: string }[];
  tranches?: TrancheItem[];
  jalons?: JalonItem[];
  maturite?: { code: string; libelle: string; remplie: boolean; commentaire: string }[];
  montantReuniTotal?: Montants | null;
  porteurFiche?: { userId: string; email: string; identiteVerifiee: boolean; sexe: string | null; anneeNaissance: number | null; ville: string | null };
}

export interface Ressource {
  id: string;
  code: string;
  version: number;
  categorie: "KIT_COMMUN" | "MODELE" | "GUIDE_MENSUEL";
  tradition: Tradition | null;
  moisCycle: number | null;
  titre: string;
  referencesTxt: string;
  ideeCentrale: string;
  themeSession: string;
  statut: string;
  validationReligieuse: boolean;
  visibleFidele: boolean;
  contenuMd?: string;
  sections?: { titre: string; contenu: string }[];
  apresSabbatHoraire?: string;
  rendezVous?: string;
  valideLe?: string | null;
  validePar?: string | null;
  validationReligieuseLe?: string | null;
  validationReligieusePar?: string | null;
  commentaire?: string;
}

export interface PvItem {
  id: string;
  dimanche: Dimanche;
  egliseId: string;
  saisiLe: string;
  verrouilleLe: string | null;
  rectifiePvId: string | null;
  motifRectification: string;
  remplaceLe: string | null;
  lignes: { projetId: string; titre: string; referenceCollecte: string | null; devise: string; montant: string }[];
  signatures: { nom: string; role: string; externe: boolean; signeLe: string }[];
  signeParMoi: boolean;
  signaturesRequises: number;
}

export interface Transparence {
  id: string;
  titre: string;
  secteur: string;
  description: string;
  eglise: EgliseResume;
  statut: StatutProjet;
  montantCibleUsd: string | null;
  montantReuniPublie: Montants;
  progressionPourcent: number;
  referenceCollecte: string | null;
  trimestreCollecte: string;
  fondsMobileRef: string;
  tranches: { rang: number; montantUsd: string; statut: string; verseeLe: string | null }[];
  jalons: { code: string; attesteLe: string | null }[];
  donateursAffiches: string[];
  mention: string;
  regleExcedent: string;
}

export interface MaCommunaute {
  id: string;
  tradition: Tradition;
  nom: string;
  ville: string;
  statut: string;
  libelles: Libelles;
  roles: string[];
  charteAcceptee?: boolean;
}

// --- Formatage ---------------------------------------------------------------------------------------

export function fmtDate(value: string | null | undefined): string {
  if (!value) return "-";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

/** Date et heure (Africa/Kinshasa) : « 1 novembre 2026 à 15:52 ». */
export function fmtDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Kinshasa" });
  const time = date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kinshasa" });
  return `${day} à ${time}`;
}

/** Critères de départage du Prix du Bon Berger (spécification §8), dans l'ordre de l'API. */
export const DEPARTAGE_LABELS: Record<string, string> = {
  projetsValides: "Projets validés",
  projetsFinances: "Projets financés",
  dateAtteinteTotal: "Total atteint le",
  emploisDeclares: "Emplois déclarés",
  entreprisesAttestees: "Entreprises attestées",
  partFemmes: "Part de femmes",
};

/** « Projets validés : 1 · Total atteint le : 1 novembre 2026 à 15:52 » (libellés français, dates et parts formatées). */
export function fmtDepartage(departage: Record<string, unknown>): string {
  return Object.entries(departage)
    .map(([key, value]) => {
      const label = DEPARTAGE_LABELS[key] ?? key;
      let text: string;
      if (value === null || value === undefined || value === "") text = "-";
      else if (key.startsWith("date")) text = fmtDateTime(String(value));
      else if (key === "partFemmes") text = `${Math.round(Number(value) * 100)} %`;
      else text = String(value);
      return `${label} : ${text}`;
    })
    .join(" · ");
}

/** Date du jour (AAAA-MM-JJ) au fuseau de référence du module, Africa/Kinshasa (spécification §9). */
export function todayKinshasa(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kinshasa", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function fmtAmount(value: string | number | null | undefined, currency = "USD"): string {
  if (value === null || value === undefined || value === "") return "-";
  const n = typeof value === "number" ? value : Number(value);
  if (Number.isNaN(n)) return String(value);
  return `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ${currency}`;
}

export function apiFileHref(path: string): string {
  return `/api/v1${path}`;
}

export function traditionFromSlug(slug: string): Tradition | undefined {
  return TRADITIONS.find((t) => TRADITION_META[t].slug === slug);
}
