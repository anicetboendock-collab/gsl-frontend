"use client";

import { apiClient } from "@/lib/api-client";

/**
 * Controle des classeurs du Programme (specification GCL-CLS-2026-01-DEV) : formes renvoyees par /api/v1/classeurs/*.
 * Seuls les resultats recalcules par la plateforme font foi ; un classeur dont le numero ou les empreintes ne
 * correspondent pas au registre n'a aucune valeur pour le Programme.
 */

export type TypeExemplaire = "MODELE" | "TRAVAIL" | "RESULTAT";
export type StatutExemplaire = "DELIVRE" | "DEPOSE" | "CONFORME" | "NON_CONFORME" | "REVOQUE";
export type IssueDepot = "NOUVELLE_VERSION" | "SANS_MODIFICATION" | "REFUSE_STRUCTURE" | "CONFORME" | "NON_CONFORME";

export interface ClasseurOutil {
  code: string;
  reference: string;
  libelle: string;
  version: string | null;
  disponible: boolean;
}

export interface ClasseurEcart {
  nature: "STRUCTURE" | "DONNEE";
  feuille: string;
  cellule: string;
  libelleLigne: string | null;
  libelleColonne: string | null;
  avant: string | null;
  apres: string | null;
}

export interface ClasseurRecalcul {
  statut: "TERMINE" | "INDISPONIBLE" | "ECHEC";
  statutLibelle: string;
  moteur: string;
  message: string | null;
  creeLe: string;
  ecarts: { feuille: string; cellule: string; message: string; affiche: string | null; recalcule: string | null }[];
}

export interface ClasseurExemplaire {
  identifiant: string;
  outil: string;
  outilLibelle: string;
  version: string;
  type: TypeExemplaire;
  typeLibelle: string;
  statut: StatutExemplaire;
  statutLibelle: string;
  delivreLe: string;
  derniereVersion: number;
  dernierDepotLe: string | null;
  empreinteStructure: string;
  empreinteDonnees: string;
  urlVerification: string;
  titulaireNom: string;
  estTitulaire: boolean;
  revoqueLe: string | null;
  motifRevocation: string | null;
}

export interface ClasseurDepot {
  id: string;
  identifiant: string;
  creeLe: string;
  deposantNom: string | null;
  nomFichier: string;
  issue: IssueDepot;
  issueLibelle: string;
  accepte: boolean;
  structureConforme: boolean;
  donneesIdentiques: boolean;
  versionComparee: number;
  nouvelleVersion: number | null;
  analyseAntivirale: string;
  ecarts: ClasseurEcart[];
  recalcul: ClasseurRecalcul | null;
}

export interface ClasseurVersion {
  numero: number;
  origine: "DELIVRANCE" | "DEPOT";
  creeLe: string;
  auteurNom: string | null;
  empreinteStructure: string;
  empreinteDonnees: string;
  nombreEcarts: number;
  recalcul: ClasseurRecalcul | null;
}

export interface ClasseurDetail {
  exemplaire: ClasseurExemplaire;
  versions: ClasseurVersion[];
  depots: ClasseurDepot[];
}

export interface ClasseurVerification {
  authentique: boolean;
  identifiant: string;
  outil: string;
  version: string;
  type: TypeExemplaire;
  typeLibelle: string;
  delivreLe: string;
  statut: string;
  statutLibelle: string;
  revoqueLe: string | null;
  titulaireInitiales: string | null;
}

export const STATUT_TONE: Record<string, "success" | "warning" | "danger" | "primary" | "muted"> = {
  DELIVRE: "primary",
  DEPOSE: "primary",
  CONFORME: "success",
  NON_CONFORME: "danger",
  REVOQUE: "danger",
  EN_VIGUEUR: "success",
  REMPLACEE: "warning",
  RETIREE: "danger",
};

export const NATURE_LIBELLE: Record<string, string> = { STRUCTURE: "Structure", DONNEE: "Donnée", RESULTAT: "Résultat" };

/** Identifiant GCL-CLS-[outil]-[NNNNNN] (ou suffixe MODELE). */
export function isClasseurId(value: string): boolean {
  return /^GCL-CLS-[A-Z0-9][A-Z0-9-]{1,40}-(\d{6}|MODELE)$/.test(value);
}

/** Telecharge un fichier de l'API (jamais d'URL directe dans le DOM) sous le nom donne par le serveur. */
export async function downloadFromApi(path: string, fallbackName: string): Promise<void> {
  const { blob, headers } = await apiClient.getBlob(path);
  const match = /filename="([^"]+)"/.exec(headers.get("content-disposition") ?? "");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = match?.[1] ?? fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  return new Date(value).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Kinshasa" });
}
