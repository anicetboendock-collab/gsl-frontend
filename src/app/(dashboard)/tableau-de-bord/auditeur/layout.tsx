"use client";

import type { ReactNode } from "react";
import { Briefcase } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";

const NAV_ITEMS: DashboardNavItem[] = [{ href: "/tableau-de-bord/auditeur", label: "Mes missions", icon: Briefcase }];

export default function AuditeurLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Auditeur invité" navItems={NAV_ITEMS}>
      {children}
    </DashboardShell>
  );
}
