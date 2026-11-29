"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type {
  KyuApplicantDossier,
  KyuApplicantStatus,
  KyuConfiguration,
  KyuCountry,
  KyuDivision,
} from "@/lib/kyu/types";

/** Requetes react-query du parcours KYU du demandeur. */

export function useKyuConfig() {
  return useQuery({
    queryKey: ["kyu", "config"],
    queryFn: async () => (await apiClient.get<KyuConfiguration>("/kyu/referentiels/configuration")).data!,
    staleTime: 5 * 60_000,
  });
}

export function useKyuDossier(enabled = true) {
  return useQuery({
    queryKey: ["kyu", "dossier"],
    queryFn: async () => (await apiClient.get<KyuApplicantDossier>("/kyu/demandeur/dossier")).data!,
    enabled,
    retry: false,
  });
}

export function useKyuStatus() {
  return useQuery({
    queryKey: ["kyu", "status"],
    queryFn: async () => (await apiClient.get<KyuApplicantStatus>("/kyu/demandeur/statut")).data!,
    retry: false,
  });
}

export function useNationalities() {
  return useQuery({
    queryKey: ["kyu", "nationalities"],
    queryFn: async () => (await apiClient.get<KyuCountry[]>("/kyu/referentiels/nationalites")).data ?? [],
    staleTime: Infinity,
  });
}

export function useDivisions(parentId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ["kyu", "divisions", parentId ?? "root"],
    queryFn: async () =>
      (await apiClient.get<KyuDivision[]>(`/kyu/referentiels/divisions${parentId ? `?parentId=${parentId}` : ""}`)).data ?? [],
    enabled: enabled && parentId !== undefined,
    staleTime: 10 * 60_000,
  });
}

/** Remplace le dossier en cache par la reponse d'un PATCH (le serveur renvoie le dossier complet). */
export function useSetDossier() {
  const queryClient = useQueryClient();
  return (dossier: KyuApplicantDossier | undefined) => {
    if (dossier) queryClient.setQueryData(["kyu", "dossier"], dossier);
    else void queryClient.invalidateQueries({ queryKey: ["kyu", "dossier"] });
    void queryClient.invalidateQueries({ queryKey: ["kyu", "status"] });
  };
}

export function useRefreshKyu() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["kyu", "dossier"] });
    void queryClient.invalidateQueries({ queryKey: ["kyu", "status"] });
    // Session (/auth/me) marquee perimee seulement : rechargee a sa prochaine utilisation (moins de requetes, API-03).
    void queryClient.invalidateQueries({ queryKey: ["session"], refetchType: "none" });
  };
}
