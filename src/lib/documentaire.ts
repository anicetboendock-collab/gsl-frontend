/**
 * Module « Documents » (note GCL-SITE-2026-11-DOC) : types des réponses de /api/v1/documentaire/* et libellés.
 * Les droits sont décidés par l'API à chaque appel ; l'interface n'affiche que ce que la réponse contient.
 */

export type Niveau = "PUBLIC" | "INTERNE" | "CONFIDENTIEL" | "STRICT";
export type StatutVersion = "BROUILLON" | "PROJET" | "ADOPTE" | "REMPLACE" | "ABROGE";
export type Espace = "SITE_PUBLIC" | "BENEFICIAIRES" | "PARTENAIRES" | "INTRANET" | "RESERVE" | "ADMINISTRATEURS";
export type EffetNominatif = "LECTEUR" | "RELECTEUR" | "EXCLU";

export interface VersionDoc {
  id?: string;
  numero: string;
  statut: StatutVersion;
  statutLabel: string;
  dateAdoption: string | null;
  deliberation: string | null;
  dateEntreeVigueur: string | null;
  pages: number;
  taille: number;
  empreinte: string;
  codeVerification: string;
  notesDeVersion: string | null;
  aUneSource: boolean;
  deposeeLe: string | null;
  remplaceePar: string | null;
  analyseAntivirale?: string;
}

export interface FicheReservee {
  reference: string;
  reserve: true;
  motif: string;
  message: string;
  titre?: string;
  resumePublic?: string;
}

export interface FicheDoc {
  reference: string;
  reserve: false;
  titre: string;
  famille: string;
  familleLabel: string;
  rubrique: string;
  rubriqueLabel: string;
  niveau: Niveau;
  niveauLabel: string;
  proprietaire: string;
  instanceAdoption: string;
  resumePublic: string | null;
  motsCles: string[];
  abrogee: boolean;
  version: VersionDoc;
  versionEnVigueur: string | null;
  plusRecente: string | null;
  versions: VersionDoc[];
  actions: { telecharger: boolean; lectureEcran: boolean; source: boolean; filigraneProjet: boolean; filigraneNominatif: boolean };
  accuseLecture: { requis: boolean; fait: boolean; le: string | null } | null;
}

export interface LigneDocument {
  reference: string;
  titre: string;
  rubrique: string;
  rubriqueLabel: string;
  famille: string;
  familleLabel: string;
  niveau: Niveau;
  niveauLabel: string;
  resumePublic: string | null;
  version: string;
  statut: StatutVersion;
  statutLabel: string;
  dateAdoption: string | null;
  extrait?: string | null;
}

export interface LigneRegistre {
  id: string;
  reference: string;
  titre: string;
  rubrique: string;
  famille: string;
  niveau: Niveau;
  espaces: Espace[];
  proprietaire: string;
  versionPrevue: string;
  fichierAttendu: boolean;
  statutCourant: StatutVersion | null;
  derniereVersion: string | null;
  prochaineRevision: string | null;
}

export interface Compte {
  id: string;
  nom: string;
  email: string;
  roles?: string[];
}

export interface FicheGestion {
  id: string;
  reference: string;
  titre: string;
  famille: string;
  rubrique: string;
  niveau: Niveau;
  espaces: Espace[];
  profilsAutorises: string[];
  profilsExclus: string[];
  proprietaire: string;
  titulaires: Compte[];
  nominatifs: { userId: string; nom: string; email: string; effet: EffetNominatif }[];
  instanceAdoption: string;
  resumePublic: string;
  motsCles: string[];
  prochaineRevision: string | null;
  lectureObligatoire: boolean;
  lectureProfils: string[];
  tailleMaxMo: number;
  decisionTaille: string;
  versionPrevue: string;
  fichierAttendu: boolean;
  statutCourant: StatutVersion | null;
  versions: (VersionDoc & { id: string })[];
  creeLe: string | null;
}

export interface Option {
  value: string;
  label: string;
}

export interface Referentiel {
  familles: Option[];
  rubriques: Option[];
  niveaux: Option[];
  espaces: Option[];
  instances: Option[];
  profils: Option[];
  statuts: Option[];
  effets: Option[];
  formatsReference: string[];
}

export const NIVEAU_TONE: Record<Niveau, "success" | "default" | "warning" | "danger"> = {
  PUBLIC: "success",
  INTERNE: "default",
  CONFIDENTIEL: "warning",
  STRICT: "danger",
};

export const STATUT_TONE: Record<StatutVersion, "muted" | "warning" | "success" | "default" | "danger"> = {
  BROUILLON: "muted",
  PROJET: "warning",
  ADOPTE: "success",
  REMPLACE: "default",
  ABROGE: "danger",
};

export const STATUT_LABELS: Record<StatutVersion, string> = {
  BROUILLON: "Brouillon",
  PROJET: "Projet",
  ADOPTE: "Adopté",
  REMPLACE: "Remplacé",
  ABROGE: "Abrogé",
};

export const NIVEAU_LABELS: Record<Niveau, string> = {
  PUBLIC: "Public",
  INTERNE: "Interne",
  CONFIDENTIEL: "Confidentiel",
  STRICT: "Strictement confidentiel",
};

/** Segment d'adresse d'une référence (GCL/CA/PV/2026/04 garde ses barres obliques, chaque morceau est encodé). */
export function referencePath(reference: string): string {
  return reference.split("/").map(encodeURIComponent).join("/");
}

/** Référence et version lues dans les segments d'une adresse /documents/{reference}[/v/{version}]. */
export function parseDocumentSegments(segments: string[]): { reference: string; version: string | null } {
  const parts = segments.map((s) => decodeURIComponent(s));
  if (parts.length >= 3 && parts[parts.length - 2] === "v") {
    return { reference: parts.slice(0, -2).join("/"), version: parts[parts.length - 1] ?? null };
  }
  return { reference: parts.join("/"), version: null };
}

export function ficheApiPath(reference: string, version?: string | null): string {
  const base = `/documentaire/fiches/${referencePath(reference)}`;
  return version ? `${base}/v/${encodeURIComponent(version)}` : base;
}

export function formatTaille(octets: number): string {
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`;
  return `${(octets / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}
