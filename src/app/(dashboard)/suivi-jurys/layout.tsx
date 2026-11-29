"use client";

import type { ReactNode } from "react";
import { BarChart3, CalendarDays, HandCoins, LayoutDashboard } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/suivi-jurys", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/suivi-jurys/sessions", label: "Sessions de jury", icon: CalendarDays },
  { href: "/suivi-jurys/suivi-evaluation", label: "Suivi-évaluation", icon: BarChart3 },
  // Comite de selection du Bootcamp Elle Fournit 2027 (elle_fournit, permission elle-fournit:review).
  { href: "/suivi-jurys/elle-fournit", label: "Elle Fournit 2027", icon: HandCoins },
];

/** Responsable du suivi-évaluation et de l'organisation des jurys (dossier v3.1, Partie C, section 3). */
export default function SuiviJurysLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Suivi-évaluation et jurys" navItems={NAV_ITEMS}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
