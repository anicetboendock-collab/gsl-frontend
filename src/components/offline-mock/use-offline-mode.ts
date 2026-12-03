"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

/** Vrai quand le backend n'est pas lance (mode hors ligne actif). */
export function useOfflineMode(): boolean {
  const { data: health } = useQuery({
    queryKey: ["health-probe"],
    queryFn: async () => {
      try {
        const res = await apiClient.get<{ mode?: string; status?: string }>("/health");
        return res as unknown as { mode?: string; status?: string };
      } catch {
        return { mode: "offline_mock" };
      }
    },
    staleTime: 5_000,
  });

  return health?.mode === "offline_mock";
}
