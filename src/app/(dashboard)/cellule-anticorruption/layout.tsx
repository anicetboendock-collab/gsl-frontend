"use client";

import type { ReactNode } from "react";
import { Flag } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";

const NAV_ITEMS: DashboardNavItem[] = [{ href: "/cellule-anticorruption", label: "Signalements reçus", icon: Flag, exact: true }];

/** Cellule anticorruption : signalements de corruption, de prête-nom ou de fraude, visibles d'elle seule. */
export default function CelluleAnticorruptionLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Cellule anticorruption" navItems={NAV_ITEMS} allowedRoles={["ANTICORRUPTION_CELL"]}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
