"use client";

import type { ReactNode } from "react";
import { FileText, LayoutDashboard, Receipt, RefreshCw, Wallet } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { FinanceMfaGate } from "@/components/finance/common";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/finances", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/finances/depenses", label: "Dépenses", icon: Receipt },
  { href: "/finances/recettes", label: "Recettes", icon: Wallet },
  { href: "/finances/conventions", label: "Conventions et budgets", icon: FileText },
  { href: "/finances/synchronisation", label: "Logiciel comptable", icon: RefreshCw },
];

/** Tableau de bord du gestionnaire financier de l'Incubateur. Double authentification obligatoire (Partie E §6). */
export default function FinancesLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Gestion financière" navItems={NAV_ITEMS}>
      <FinanceMfaGate>{children}</FinanceMfaGate>
    </DashboardShell>
  );
}
