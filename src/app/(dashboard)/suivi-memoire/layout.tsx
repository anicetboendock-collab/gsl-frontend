"use client";

import { Flag } from "lucide-react";
import type { ReactNode } from "react";
import { BarChart3, BookUser, LayoutDashboard } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";

// « Sujets et portefeuilles » est fermé (catégorie B) : aucune entrée de menu.
const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/suivi-memoire", label: "Projets", icon: LayoutDashboard, exact: true },
  { href: "/suivi-memoire/indicateurs", label: "Indicateurs", icon: BarChart3 },
  { href: "/suivi-memoire/annuaire", label: "Annuaire", icon: BookUser },
  // Messagerie d'encadrement : seuls les messages signales par un participant sont lisibles ici.
  { href: "/suivi-memoire/messages-signales", label: "Messages signalés", icon: Flag },
  // Analyse du 9 novembre 2026 (§7) : signalements des fiches de son guichet.
  { href: "/suivi-memoire/signalements-fiches", label: "Signalements de fiches", icon: Flag },
];

/** Responsable du suivi du Mémoire-projet d'entreprise (dossier v3.1, Partie C, section 1). */
export default function SuiviMemoireLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Suivi du Mémoire-projet" navItems={NAV_ITEMS}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
