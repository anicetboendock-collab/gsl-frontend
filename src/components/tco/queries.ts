"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type {
  ExchangeRate,
  TcoComment,
  TcoDossierDetail,
  TcoDossierSummary,
  TcoFormBundle,
  TcoHistoryEntry,
  TcoParameterSet,
  TcoTab,
  TcoTool,
  TcoToolAccess,
  TcoVersion,
  TcoVersionSummary,
} from "@/lib/tco";

/** Requetes react-query des calculateurs TCO ; toutes les cles commencent par "tco". */

export type DossierScope = "own" | "jury" | "supervised" | "shared";

export function useTcoTools() {
  return useQuery({
    queryKey: ["tco", "outils"],
    queryFn: async () => (await apiClient.get<TcoToolAccess[]>("/tco/outils")).data ?? [],
    staleTime: 10 * 60_000,
  });
}

/**
 * Schema du formulaire d'un onglet : lu une seule fois par session (`staleTime: Infinity`).
 * Il n'est relu que si un calcul revele une nouvelle version des parametres de reference
 * (voir `useLiveCalculation`, qui invalide alors cette cle).
 */
export function useTcoForm(tool: TcoTool | undefined, tab: TcoTab | undefined) {
  return useQuery({
    queryKey: ["tco", "formulaire", tool, tab],
    queryFn: async () => (await apiClient.get<TcoFormBundle>(`/tco/formulaires/${tool}/${tab}`)).data!,
    enabled: !!tool && !!tab,
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

export function useTcoDossiers(scope: DossierScope, status?: string) {
  return useQuery({
    queryKey: ["tco", "dossiers", scope, status ?? "tous"],
    queryFn: async () => {
      const params = new URLSearchParams({ scope });
      if (status) params.set("status", status);
      return (await apiClient.get<TcoDossierSummary[]>(`/tco/dossiers?${params}`)).data ?? [];
    },
  });
}

export function useTcoDossier(id: string | undefined) {
  return useQuery({
    queryKey: ["tco", "dossier", id],
    queryFn: async () => (await apiClient.get<TcoDossierDetail>(`/tco/dossiers/${id}`)).data!,
    enabled: !!id,
    retry: false,
  });
}

export function useTcoVersions(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["tco", "dossier", id, "versions"],
    queryFn: async () => (await apiClient.get<TcoVersionSummary[]>(`/tco/dossiers/${id}/versions`)).data ?? [],
    enabled: !!id && enabled,
  });
}

export function useTcoVersion(id: string | undefined, number: number | null) {
  return useQuery({
    queryKey: ["tco", "dossier", id, "version", number],
    queryFn: async () => (await apiClient.get<TcoVersion>(`/tco/dossiers/${id}/versions/${number}`)).data!,
    enabled: !!id && number !== null,
    // Une version enregistree ne change jamais.
    staleTime: Infinity,
  });
}

export function useTcoHistory(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["tco", "dossier", id, "historique"],
    queryFn: async () => (await apiClient.get<TcoHistoryEntry[]>(`/tco/dossiers/${id}/historique`)).data ?? [],
    enabled: !!id && enabled,
  });
}

export function useTcoComments(id: string | undefined) {
  return useQuery({
    queryKey: ["tco", "dossier", id, "commentaires"],
    queryFn: async () => (await apiClient.get<TcoComment[]>(`/tco/dossiers/${id}/commentaires`)).data ?? [],
    enabled: !!id,
  });
}

export function useExchangeRates() {
  return useQuery({
    queryKey: ["tco", "taux-change"],
    queryFn: async () =>
      (await apiClient.get<{ latest: ExchangeRate | null; items: ExchangeRate[] }>("/tco/taux-change")).data ?? {
        latest: null,
        items: [],
      },
    staleTime: 10 * 60_000,
  });
}

export function useParameterSets() {
  return useQuery({
    queryKey: ["tco", "parametres"],
    queryFn: async () => (await apiClient.get<TcoParameterSet[]>("/tco/parametres")).data ?? [],
  });
}
