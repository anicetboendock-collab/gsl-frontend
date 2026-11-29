"use client";

import type { ReactNode } from "react";
import { LayoutDashboard, Receipt, RefreshCw, ShieldCheck } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { FinanceMfaGate } from "@/components/finance/common";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/audit-financier", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/audit-financier/depenses", label: "Dépenses", icon: Receipt },
  { href: "/audit-financier/journal", label: "Journal et intégrité", icon: ShieldCheck },
  { href: "/audit-financier/synchronisation", label: "Concordance", icon: RefreshCw },
];

/** Espace de l'auditeur : lecture complète pendant sa période d'accès. Double authentification obligatoire (Partie E §6). */
export default function AuditFinancierLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Audit financier" navItems={NAV_ITEMS}>
      <FinanceMfaGate>{children}</FinanceMfaGate>
    </DashboardShell>
  );
}
