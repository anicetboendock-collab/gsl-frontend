"use client";

import type { ReactNode } from "react";
import { ClipboardList, LayoutDashboard, ShieldCheck } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { ENGINEER_DATA_PATH, ENGINEER_FORM_PATH, ENGINEER_SPACE_PATH } from "@/lib/reserve-ingenieurs";

/** Espace de l'ingénieur de la Réserve (note GCL-SITE-2026-11-RIT, chapitre 6) ; « Parler à quelqu'un » : lib/ecoute.ts. */
const NAV: DashboardNavItem[] = [
  { href: ENGINEER_SPACE_PATH, label: "Mon tableau de bord", icon: LayoutDashboard, exact: true },
  { href: ENGINEER_FORM_PATH, label: "Ma fiche FE-GCL-INGENIEUR-2026", icon: ClipboardList },
  { href: ENGINEER_DATA_PATH, label: "Mes données", icon: ShieldCheck },
];

export default function IngenieurLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Réserve des ingénieurs" navItems={NAV} allowedRoles={["RESERVE_ENGINEER"]}>
      {children}
    </DashboardShell>
  );
}
