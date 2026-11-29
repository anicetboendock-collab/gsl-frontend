"use client";

import type { ReactNode } from "react";
import { LayoutDashboard, ListChecks, Receipt } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { FinanceMfaGate } from "@/components/finance/common";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/validation-depenses", label: "À valider", icon: ListChecks, exact: true },
  { href: "/validation-depenses/depenses", label: "Toutes les dépenses", icon: Receipt },
  { href: "/validation-depenses/tableau-de-bord", label: "Exécution budgétaire", icon: LayoutDashboard },
];

/** Espace du validateur des dépenses. Double authentification obligatoire (Partie E §6). */
export default function ValidationDepensesLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Validation des dépenses" navItems={NAV_ITEMS}>
      <FinanceMfaGate>{children}</FinanceMfaGate>
    </DashboardShell>
  );
}
