"use client";

/**
 * Module Sujets, lot 2a : routage des sujets vers les tableaux de bord (GCL-SPEC-DASH-2026-01 §4, §6, §7).
 * Types des réponses de `/api/v1/sujets-routage/*` (clés camelCase) et appels. Un sujet est toujours le même objet,
 * projeté dans chaque espace dont il satisfait la règle : jamais de copie.
 *
 * Fichier propre au lot 2a (les types du catalogue et de la fiche sont ceux du lot 1b, dans `src/lib/sujets.ts`).
 */

import { useQuery } from "@tanstack/react-query";
import { ApiClientError, apiClient } from "@/lib/api-client";

export type Espace = "etudiant" | "chercheur" | "professeur" | "centre-recherche" | "guichet" | "partenaire";
export type NatureAppui = "ENCADRER" | "PORTER" | "CO_PORTER" | "ACCUEILLIR_ESSAIS" | "CONTRIBUER";
export type Contribution = "PLATEAU" | "DONNEES" | "DEBOUCHE" | "COFINANCEMENT" | "ACCUEIL";

export interface Choice {
  value: string;
  label: string;
}

export interface Raison {
  code: string;
  label: string;
  points: number;
}

export interface SujetCard {
  id: string;
  sujetId: string;
  code: string;
  titre: string;
  recueil: string;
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
  statut: string;
  statutLabel: string;
  phase: string;
  phaseLabel: string;
  publie: boolean;
  score: number | null;
  raisons: Raison[];
  eligible: boolean;
  motif: string | null;
  horsLigneMessage: string | null;
  trl: string | null;
  actions: Record<"candidater" | "suivre" | NatureAppui, boolean>;
  etat: {
    suivi: boolean;
    appuis: NatureAppui[];
    candidature: { id: string; status: string; sujetId: string } | null;
  };
}

export interface RoutageProfil {
  domaines: Choice[];
  niveaux: Choice[];
  source: string;
  manquants: string[];
  ficheHref: string;
}

export interface RoutageList {
  espace: Espace;
  elargi: boolean;
  regle: string;
  profil: RoutageProfil | null;
  items: SujetCard[];
  total: number;
  page: number;
  pageSize: number;
  autresNiveaux: SujetCard[];
  guichets: Choice[];
}

export interface Portefeuille {
  responsable: { id: string; fullName: string } | null;
  guichets: string[];
  total: number;
  parPhase: { phase: string; label: string; nombre: number }[];
  sujets: {
    sujetId: string;
    code: string;
    titre: string;
    guichetCode: string;
    guichet: string | null;
    niveau: string;
    statut: string;
    statutLabel: string;
    phase: string;
    phaseLabel: string;
    publie: boolean;
  }[];
}

export const NIVEAU_LABELS: Record<SujetCard["niveau"], string> = { LEGER: "Léger", MOYEN: "Moyen", LOURD: "Lourd" };
export const NATURE_LABELS: Record<SujetCard["nature"], string> = { ETUDE: "Étude", PROTOTYPE_PILOTE: "Prototype ou pilote" };
export const NIVEAU_ETUDES_LABELS: Record<string, string> = {
  LICENCE: "Licence",
  M1: "Master 1",
  M2: "Master 2",
  ING5: "Ingénieur (bac + 5)",
  DOCTORANT: "Doctorant",
  POSTDOC: "Post-doctorant",
  CHERCHEUR: "Chercheur",
};
export const APPUI_LABELS: Record<NatureAppui, { action: string; done: string }> = {
  ENCADRER: { action: "Se proposer comme encadreur", done: "Encadrement proposé" },
  PORTER: { action: "Porter ce sujet", done: "Portage proposé" },
  CO_PORTER: { action: "Co-porter", done: "Co-portage proposé" },
  ACCUEILLIR_ESSAIS: { action: "Accueillir les essais", done: "Accueil des essais proposé" },
  CONTRIBUER: { action: "Contribuer", done: "Contribution proposée" },
};
export const CONTRIBUTION_LABELS: Record<Contribution, string> = {
  PLATEAU: "Plateau technique",
  DONNEES: "Données",
  DEBOUCHE: "Débouché commercial",
  COFINANCEMENT: "Cofinancement",
  ACCUEIL: "Accueil",
};
/** Actions d'appui proposées dans chaque espace (doc 1 §4.2, §4.3, §4.8). */
export const APPUIS_PAR_ESPACE: Record<Espace, NatureAppui[]> = {
  etudiant: [],
  chercheur: [],
  professeur: ["ENCADRER"],
  "centre-recherche": ["PORTER", "CO_PORTER", "ACCUEILLIR_ESSAIS", "ENCADRER"],
  guichet: [],
  partenaire: ["CONTRIBUER"],
};

export const MODULE_CLOSED = "Le module des sujets n'est pas encore ouvert.";

export function isModuleClosed(error: unknown): boolean {
  return error instanceof ApiClientError && error.code === "SUJETS_DISABLED";
}

export interface RoutageParams {
  elargir?: boolean;
  q?: string;
  guichet?: string;
  page?: number;
  pageSize?: number;
}

export function routageKey(espace: Espace, params: RoutageParams = {}) {
  return ["sujets-routage", espace, params] as const;
}

export function useRoutage(espace: Espace, params: RoutageParams) {
  return useQuery({
    queryKey: routageKey(espace, params),
    queryFn: async () => {
      const search = new URLSearchParams();
      if (params.elargir) search.set("elargir", "true");
      if (params.q) search.set("q", params.q);
      if (params.guichet) search.set("guichet", params.guichet);
      search.set("page", String(params.page ?? 1));
      search.set("pageSize", String(params.pageSize ?? 24));
      return (await apiClient.get<RoutageList>(`/sujets-routage/${espace}?${search}`)).data ?? null;
    },
    retry: (count, error) => !isModuleClosed(error) && count < 2,
  });
}

export function usePortefeuilles(enabled: boolean, guichet?: string) {
  return useQuery({
    queryKey: ["sujets-routage", "portefeuilles", guichet ?? ""],
    queryFn: async () =>
      (await apiClient.get<Portefeuille[]>(`/sujets-routage/admin/portefeuilles${guichet ? `?guichet=${encodeURIComponent(guichet)}` : ""}`)).data ?? [],
    enabled,
    retry: (count, error) => !isModuleClosed(error) && count < 2,
  });
}

/** Candidature (étudiant, chercheur) : brouillon dans « Mes candidatures », circuit existant. */
export async function candidater(code: string) {
  return (await apiClient.post<{ applicationId: string; sujetId: string; href: string }>(`/sujets-routage/${encodeURIComponent(code)}/candidature`, {})).data;
}

/** Liste d'attente du lot 2b (« Suivre ce sujet »). */
export async function suivre(code: string, on: boolean) {
  const path = `/sujets/${encodeURIComponent(code)}/suivi`;
  return on ? apiClient.post(path) : apiClient.delete(path);
}

export async function proposerAppui(code: string, nature: NatureAppui, data: { message?: string; contributions?: Contribution[] } = {}) {
  return apiClient.put(`/sujets-routage/${encodeURIComponent(code)}/appui/${nature}`, data);
}

export async function retirerAppui(code: string, nature: NatureAppui) {
  return apiClient.delete(`/sujets-routage/${encodeURIComponent(code)}/appui/${nature}`);
}
