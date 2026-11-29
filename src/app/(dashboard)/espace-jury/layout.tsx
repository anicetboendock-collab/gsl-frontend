"use client";

import type { ReactNode } from "react";
import { Gavel } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";

const NAV_ITEMS: DashboardNavItem[] = [{ href: "/espace-jury", label: "Mes sessions", icon: Gavel }];

/** Espace des membres d'un jury du Programme : accès par appartenance à la session. */
export default function EspaceJuryLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Membre de jury" navItems={NAV_ITEMS}>
      {children}
    </DashboardShell>
  );
}
