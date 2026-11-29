"use client";

import type { ReactNode } from "react";
import { HandCoins, LayoutDashboard } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { useSession } from "@/hooks/use-session";
import { dashboardPathForRole } from "@/lib/role-routes";
import { ELLE_FOURNIT_FORM_PATH } from "@/lib/elle-fournit";
// Canal d'arrivee (?canal=, QR code de l'affiche) rattache au compte de la candidate.
import { ElleFournitCanalSync } from "@/components/elle-fournit/canal-sync";

/**
 * Candidatures aux appels du Programme ouvertes a toute personne inscrite, quel que soit son profil (MPME, Particulier,
 * entreprise...) : l'espace renvoie vers le tableau de bord du role principal.
 */
export default function CandidaturesLayout({ children }: { children: ReactNode }) {
  const { primaryRole } = useSession();
  const nav: DashboardNavItem[] = [
    { href: dashboardPathForRole(primaryRole), label: "Mon espace", icon: LayoutDashboard, exact: true },
    { href: ELLE_FOURNIT_FORM_PATH, label: "Elle Fournit 2027", icon: HandCoins },
  ];
  return (
    <DashboardShell roleLabel="Mes candidatures" navItems={nav}>
      <ElleFournitCanalSync />
      {children}
    </DashboardShell>
  );
}
