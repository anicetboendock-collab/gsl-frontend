"use client";

import type { ReactNode } from "react";
import { ClipboardCheck, BadgeInfo } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";

/**
 * Espace du demandeur KYU (KYU-INS-11) : tant que son dossier n'est pas valide,
 * l'etudiant n'accede qu'au parcours d'inscription et a la page de statut.
 */
const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/kyu", label: "Mon dossier", icon: ClipboardCheck, exact: true },
  { href: "/kyu/statut", label: "Statut du dossier", icon: BadgeInfo },
];

export default function KyuApplicantLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Vérification étudiant" navItems={NAV_ITEMS}>
      {children}
    </DashboardShell>
  );
}
