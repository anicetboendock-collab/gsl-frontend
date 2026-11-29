"use client";

import type { ReactNode } from "react";
import { MapPinned } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";

const NAV_ITEMS: DashboardNavItem[] = [{ href: "/tableau-de-bord/brigade", label: "Mes campagnes", icon: MapPinned, exact: true }];

export default function BrigadeLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Brigade de collecte" navItems={NAV_ITEMS}>
      {children}
    </DashboardShell>
  );
}
