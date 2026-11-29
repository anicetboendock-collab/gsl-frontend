"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { ParrainDashboard } from "@/lib/parrains";

export function useParrainDashboard() {
  return useQuery({
    queryKey: ["parrain-dashboard"],
    queryFn: async () => (await apiClient.get<ParrainDashboard>("/parrain/tableau-de-bord")).data,
  });
}
