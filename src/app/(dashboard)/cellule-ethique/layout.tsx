"use client";

import type { ReactNode } from "react";
import { Flag } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";

const NAV_ITEMS: DashboardNavItem[] = [{ href: "/cellule-ethique", label: "Signalements reçus", icon: Flag, exact: true }];

/** Cellule Éthique et Équité : signalements de harcèlement (tolérance zéro), visibles d'elle seule. */
export default function CelluleEthiqueLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Cellule Éthique et Équité" navItems={NAV_ITEMS} allowedRoles={["ETHICS_CELL"]}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
