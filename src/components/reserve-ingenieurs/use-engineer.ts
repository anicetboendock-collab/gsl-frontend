"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { RESERVE_API, type Overview } from "@/lib/reserve-ingenieurs";

export const ENGINEER_QUERY_KEY = ["reserve-ingenieurs", "mon-dossier"];

/** Dossier de l'ingénieur connecté (tableau de bord, formulaire, droits sur les données). */
export function useEngineerOverview() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ENGINEER_QUERY_KEY,
    queryFn: async () => (await apiClient.get<Overview>(RESERVE_API)).data as Overview,
  });
  const refresh = (data: Overview | undefined) => {
    if (data) queryClient.setQueryData(ENGINEER_QUERY_KEY, data);
  };
  return { ...query, refresh };
}

/** Télécharge un fichier servi par l'API (pièce déchiffrée, export JSON). */
export async function downloadFromApi(path: string, filename: string): Promise<void> {
  const { blob } = await apiClient.getBlob(path);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
