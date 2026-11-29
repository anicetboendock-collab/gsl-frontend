"use client";

import type { ReactNode } from "react";
import { Award, Building2, LayoutDashboard } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/suivi-pme", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/suivi-pme/pme", label: "MPME suivies", icon: Building2 },
  { href: "/suivi-pme/attestations", label: "Attestations GCL", icon: Award },
];

/** Tableau de bord interne du responsable du suivi-évaluation du Parcours MPME (double authentification obligatoire). */
export default function SuiviPmeLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Suivi-évaluation du Parcours MPME" navItems={NAV_ITEMS}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
