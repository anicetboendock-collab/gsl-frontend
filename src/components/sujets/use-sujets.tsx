"use client";

import { useQuery } from "@tanstack/react-query";
import { BookOpenCheck, ClipboardCheck, FileSearch, Inbox, Lightbulb, ListChecks, Scale } from "lucide-react";
import type { DashboardNavItem } from "@/components/layout/dashboard-shell";
import { ApiClientError, apiClient } from "@/lib/api-client";
import type { Referentiels } from "@/lib/sujets";

/**
 * Drapeau `SUJETS_ENABLED` vu du navigateur : toute route du module répond 404 `SUJETS_DISABLED` quand il est faux.
 * Tant que la réponse n'est pas connue, le module est considéré comme fermé (rien n'apparaît puis disparaît).
 */
export function useSujetsReferentiels() {
  return useQuery({
    queryKey: ["sujets", "referentiels"],
    queryFn: async () => {
      try {
        return (await apiClient.get<Referentiels>("/sujets/referentiels")).data ?? null;
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 404) return null;
        throw error;
      }
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useSujetsEnabled(): boolean {
  const { data } = useSujetsReferentiels();
  return Boolean(data);
}

type Espace = "entreprise" | "donneur-ordre" | "institution" | "admin";

const NAV: Record<Espace, DashboardNavItem[]> = {
  entreprise: [
    { href: "/entreprise/sujets", label: "Sujets à valider", icon: ListChecks },
    { href: "/entreprise/sujets/mes-validations", label: "Mes validations et mes sujets", icon: BookOpenCheck },
    { href: "/entreprise/sujets/proposer", label: "Proposer un sujet", icon: Lightbulb },
  ],
  "donneur-ordre": [
    { href: "/tableau-de-bord/donneur-ordre/sujets", label: "Sujets à valider", icon: ListChecks },
    { href: "/tableau-de-bord/donneur-ordre/sujets/mes-validations", label: "Mes validations et mes sujets", icon: BookOpenCheck },
    { href: "/tableau-de-bord/donneur-ordre/sujets/proposer", label: "Proposer un sujet", icon: Lightbulb },
  ],
  institution: [
    { href: "/institution/sujets", label: "Validations institutionnelles", icon: Scale },
    { href: "/institution/sujets/a-valider", label: "Sujets à valider", icon: ListChecks },
    { href: "/institution/sujets/mes-validations", label: "Mes validations et mes sujets", icon: BookOpenCheck },
    { href: "/institution/sujets/proposer", label: "Proposer un sujet", icon: Lightbulb },
  ],
  admin: [
    { href: "/admin/sujets", label: "Sujets (catalogue)", icon: FileSearch },
    { href: "/admin/sujets/verification", label: "Vérification des validations", icon: ClipboardCheck },
    { href: "/admin/sujets/verification?onglet=propositions", label: "Revue des sujets proposés", icon: Inbox },
  ],
};

/** Entrées de navigation du Lot 1, ajoutées seulement si le module est ouvert (sinon : liste inchangée). */
export function useWithSujetsNav(items: DashboardNavItem[], espace: Espace): DashboardNavItem[] {
  const enabled = useSujetsEnabled();
  if (!enabled) return items;
  const extra = NAV[espace];
  // Insertion après la vue d'ensemble (première entrée), pour la visibilité de la rubrique.
  return [items[0], ...extra, ...items.slice(1)].filter(Boolean) as DashboardNavItem[];
}

/** Lien public « Catalogue des sujets », ajouté au groupe donné du menu public si le module est ouvert. */
export function useWithSujetsPublicNav<G extends { label: string; links: { href: string; label: string }[] }>(groups: G[], groupIndex = 1): G[] {
  const enabled = useSujetsEnabled();
  if (!enabled || !groups[groupIndex]) return groups;
  return groups.map((g, i) => (i === groupIndex ? { ...g, links: [...g.links, { href: "/sujets", label: "Catalogue des sujets" }] } : g));
}

/** Lot 2a : retire les entrées « …/sujets » du menu tant que le module est fermé (SUJETS_ENABLED faux). */
export function useWithoutClosedSujets(items: DashboardNavItem[]): DashboardNavItem[] {
  const enabled = useSujetsEnabled();
  return enabled ? items : items.filter((item) => !/\/sujets(\/|$)/.test(item.href));
}
