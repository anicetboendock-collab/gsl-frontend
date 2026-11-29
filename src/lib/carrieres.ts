/**
 * Page « Carrières et engagement » (note GCL-SITE-2026-11-CAR du 18 novembre 2026) : adresse, référentiels du
 * formulaire de candidature (mêmes codes que `backend/carrieres/models.py`) et formes de l'espace de recrutement.
 * Les offres en cours sont les publications CARRIERES de la page « Appels d'offres » (`@/lib/appels-offres`).
 */

export const CARRIERES_PATH = "/carrieres";
export const ANCHOR_OFFRES = "offres-en-cours";
export const ANCHOR_FORMULAIRE = "formulaire-de-candidature";
/** Parcours étudiant de la plateforme (candidatures au Mémoire-projet d'entreprise). */
export const PARCOURS_ETUDIANT_PATH = "/etudiants-chercheurs";
export const SIGNALER_PATH = "/transparence/signaler";
export const TRANSPARENCE_PATH = "/transparence";
export const FRAUD_PHONE = {
  display: "+243 82 999 0005",
  href: "tel:+243829990005",
};

/** Pièces PDF : 10 Mo au plus chacune (contrôle repris par l'API, seule juge). */
export const PIECE_MAX_BYTES = 10 * 1024 * 1024;

export type Voie = "EMPLOI_OFFRE" | "EMPLOI_SPONTANEE" | "STAGE" | "PIONNIERS";

/** Libellés du formulaire de la note (« Choisissez votre voie »). */
export const VOIES: { value: Voie; label: string }[] = [
  { value: "EMPLOI_OFFRE", label: "Emploi — candidature à une offre publiée" },
  { value: "EMPLOI_SPONTANEE", label: "Emploi — candidature spontanée" },
  { value: "STAGE", label: "Stage académique ou professionnel" },
  { value: "PIONNIERS", label: "Corps des Pionniers GCL (volontariat)" },
];

/** Type de publication des offres proposées pour chaque voie (obligatoire pour EMPLOI_OFFRE, facultative sinon). */
export const TYPE_OFFRE_PAR_VOIE: Partial<Record<Voie, string>> = {
  EMPLOI_OFFRE: "EMPLOI",
  STAGE: "STAGE",
  PIONNIERS: "VOLONTARIAT",
};

export const ZONES = [
  { value: "ZONE_ORIENTALE", label: "Zone Orientale" },
  { value: "ESPACE_KATANGA", label: "Espace Katanga" },
  { value: "KIVU", label: "Kivu" },
  { value: "ESPACE_GRAND_KASAI", label: "Espace Grand Kasaï" },
  { value: "ESPACE_CONGO_OUEST", label: "Espace Congo Ouest" },
];

export const DOMAINES = [
  { value: "GENIE_INDUSTRIEL", label: "Génie industriel" },
  { value: "METALLURGIE", label: "Métallurgie" },
  { value: "CHIMIE", label: "Chimie" },
  { value: "INFORMATIQUE", label: "Informatique" },
  { value: "DROIT_AFFAIRES", label: "Droit des affaires" },
  { value: "FINANCES_COMPTABILITE", label: "Finances et comptabilité" },
  { value: "QHSE", label: "QHSE" },
  { value: "LOGISTIQUE", label: "Logistique" },
  { value: "COMMUNICATION", label: "Communication" },
  { value: "AUTRE", label: "Autre" },
];

export const DISPONIBILITES = [
  { value: "PLEIN_TEMPS", label: "Plein temps" },
  { value: "TEMPS_PARTIEL", label: "Temps partiel" },
  { value: "FIN_ETUDES", label: "En fin d'études" },
  { value: "QUELQUES_HEURES", label: "Quelques heures par semaine" },
];

export const STATUTS_CANDIDATURE: Record<string, string> = {
  RECUE: "Reçue",
  EN_EXAMEN: "En cours d'examen",
  RETENUE: "Retenue",
  NON_RETENUE: "Non retenue",
};

/** Offre proposée dans le formulaire (extrait d'une publication CARRIERES en cours). */
export interface OffreOuverte {
  id: string;
  reference: string;
  objet: string;
  typePublication: string;
}

export type PieceSlot = "cv" | "lettre" | "resume";

export interface CandidatureSummary {
  id: string;
  reference: string;
  voie: Voie;
  voieLabel: string;
  offreId: string | null;
  offreReference: string;
  offreIntitule: string;
  nomComplet: string;
  province: string;
  zone: string;
  zoneLabel: string;
  domaine: string;
  domaineLabel: string;
  disponibilite: string;
  disponibiliteLabel: string;
  statut: string;
  statutLabel: string;
  pieces: PieceSlot[];
  conservationJusquAu: string;
  anonymiseLe: string | null;
  createdAt: string;
}

export interface CandidaturePiece {
  nom: string;
  tailleOctets: number;
  scanStatus: string;
  disponible: boolean;
}

export interface CandidatureDetail extends CandidatureSummary {
  nom: string;
  postNom: string;
  prenom: string;
  telephone: string;
  whatsapp: string;
  email: string;
  ville: string;
  domainePrecision: string;
  notesInternes: string;
  consentementLe: string;
  accordRenouveleLe: string | null;
  routedTo: string;
  fichiers: Record<PieceSlot, CandidaturePiece | null>;
  updatedAt: string;
}

export interface CandidatureList {
  items: CandidatureSummary[];
  total: number;
  offres: { id: string; reference: string; intitule: string }[];
  referentiels: Record<string, unknown>;
}

export const PIECE_LABELS: Record<PieceSlot, string> = {
  cv: "CV",
  lettre: "Lettre de motivation",
  resume: "Résumé du sujet de recherche",
};
