"use client";

import type { ReactNode } from "react";
import { Award, FilePlus2, FileText, LayoutDashboard, UserRound } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { PLAN_AFFAIRES_HREF } from "@/lib/dcl";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/foi-et-prosperite/espace", label: "Mon tableau de bord", icon: LayoutDashboard, exact: true },
  { href: "/foi-et-prosperite/espace/projet/nouveau", label: "Soumettre mon projet", icon: FilePlus2 },
  // « Assistant plan d'affaires » : route montee par l'application `dcl_assistant`.
  { href: PLAN_AFFAIRES_HREF, label: "Préparer mon plan d'affaires", icon: FileText },
  { href: "/foi-et-prosperite/espace/profil", label: "Ma communauté", icon: UserRound },
  // Prix du Bon Berger : designation du responsable religieux (note GCL-SITE-2026-11-COR 4.3).
  { href: "/foi-et-prosperite/espace/designation", label: "Désigner mon responsable religieux", icon: Award },
];

/** Tableau de bord du fidèle « Foi et Prospérité » (04 §1.1 bis). */
export default function EspaceFideleLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Foi et Prospérité · Fidèle" navItems={NAV_ITEMS}>
      {children}
    </DashboardShell>
  );
}
