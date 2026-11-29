"use client";

import type { ReactNode } from "react";
import { LayoutDashboard, Receipt } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { FinanceMfaGate } from "@/components/finance/common";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/chef-projet", label: "Mon projet", icon: LayoutDashboard, exact: true },
  { href: "/chef-projet/depenses", label: "Mes dépenses", icon: Receipt },
];

/** Tableau de bord financier du chef de projet (son seul projet). Double authentification obligatoire (Partie E §6). */
export default function ChefProjetLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Chef de projet" navItems={NAV_ITEMS}>
      <FinanceMfaGate>{children}</FinanceMfaGate>
    </DashboardShell>
  );
}
