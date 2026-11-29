"use client";

import { usePathname } from "next/navigation";

/**
 * Espace du candidat : l'etudiant (`/etudiant`) et le chercheur (`/chercheur`) partagent les memes
 * pages (problematiques, candidatures) ; seuls les liens et quelques textes changent.
 */
export type CandidateBase = "/etudiant" | "/chercheur";

export function useCandidateBase(): CandidateBase {
  const pathname = usePathname();
  return pathname?.startsWith("/chercheur") ? "/chercheur" : "/etudiant";
}

export function useIsResearcherSpace(): boolean {
  return useCandidateBase() === "/chercheur";
}
