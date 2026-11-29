"use client";

import { Flag } from "lucide-react";
import type { ReactNode } from "react";
// Module Sujets, Lot 2a.
import { Library } from "lucide-react";
import { BarChart3, BookUser, LayoutDashboard } from "lucide-react";
import { useWithoutClosedSujets } from "@/components/sujets/use-sujets";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/suivi-memoire", label: "Projets", icon: LayoutDashboard, exact: true },
  { href: "/suivi-memoire/indicateurs", label: "Indicateurs", icon: BarChart3 },
  { href: "/suivi-memoire/annuaire", label: "Annuaire", icon: BookUser },
  // Module Sujets, Lot 2a : sujets routes vers cet espace (GCL-SPEC-DASH-2026-01 §4).
  { href: "/suivi-memoire/sujets", label: "Sujets du guichet", icon: Library },
  // Messagerie d'encadrement : seuls les messages signales par un participant sont lisibles ici.
  { href: "/suivi-memoire/messages-signales", label: "Messages signalés", icon: Flag },
  // Analyse du 9 novembre 2026 (§7) : signalements des fiches de son guichet.
  { href: "/suivi-memoire/signalements-fiches", label: "Signalements de fiches", icon: Flag },
];

/** Responsable du suivi du Mémoire-projet d'entreprise (dossier v3.1, Partie C, section 1). */
export default function SuiviMemoireLayout({ children }: { children: ReactNode }) {
  const navItems = useWithoutClosedSujets(NAV_ITEMS); // Lot 2a : masque si le module est ferme
  return (
    <DashboardShell roleLabel="Suivi du Mémoire-projet" navItems={navItems}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
