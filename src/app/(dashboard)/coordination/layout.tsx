"use client";

import type { ReactNode } from "react";
import { HeartHandshake } from "lucide-react";
import { FileText, LayoutDashboard, ListChecks, Receipt, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { FinanceMfaGate } from "@/components/finance/common";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/coordination", label: "Vue consolidée", icon: LayoutDashboard, exact: true },
  { href: "/coordination/a-valider", label: "À valider", icon: ListChecks },
  { href: "/coordination/depenses", label: "Dépenses", icon: Receipt },
  { href: "/coordination/conventions", label: "Conventions", icon: FileText },
  { href: "/coordination/acces", label: "Accès", icon: Users },
  { href: "/coordination/synchronisation", label: "Logiciel comptable", icon: RefreshCw },
  { href: "/coordination/journal", label: "Journal d'audit", icon: ShieldCheck },
  // Dossier v7.5 : statistiques anonymes du dispositif d'ecoute (seules donnees partagees avec le coordonnateur).
  { href: "/coordination/ecoute", label: "Écoute : statistiques anonymes", icon: HeartHandshake },
];

/** Tableau de bord consolidé du coordonnateur. Double authentification obligatoire (Partie E §6). */
export default function CoordinationLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Coordination Générale" navItems={NAV_ITEMS}>
      <FinanceMfaGate>{children}</FinanceMfaGate>
    </DashboardShell>
  );
}
