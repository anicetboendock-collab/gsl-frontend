"use client";

import { Megaphone, Table2 } from "lucide-react";
import type { DashboardNavItem } from "@/components/layout/dashboard-shell";
import { useSujetsEnabled } from "@/components/sujets/use-sujets";

const SUIVI_NAV: DashboardNavItem[] = [
  { href: "/admin/sujets/suivi", label: "Sujets : tableau de suivi", icon: Table2, exact: true },
  { href: "/admin/sujets/suivi/campagnes", label: "Sujets : campagnes d'invitation", icon: Megaphone },
];

/**
 * Lot 3b : entrées du tableau de suivi et des campagnes, ajoutées seulement si le module est ouvert (SUJETS_ENABLED).
 * Ajoute les entrées à la liste reçue (copie déjà produite par `useWithSujetsNav`) ; liste d'origine jamais modifiée.
 */
export function useWithSujetsSuiviNav(items: DashboardNavItem[], original: DashboardNavItem[]): void {
  const enabled = useSujetsEnabled();
  if (!enabled || items === original || items.some((i) => i.href === "/admin/sujets/suivi")) return;
  const at = Math.min(items.length, 4);
  items.splice(at, 0, ...SUIVI_NAV);
}
