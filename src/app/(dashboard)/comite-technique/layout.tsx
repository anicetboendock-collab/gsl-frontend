"use client";

import type { ReactNode } from "react";
import { FileText, Scale, Wallet } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";
import { allowedRolesForPath } from "@/lib/role-routes";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/comite-technique", label: "Sujets à examiner", icon: Scale, exact: true },
  { href: "/comite-technique/decisions", label: "Décisions et procès-verbaux", icon: FileText },
  { href: "/comite-technique/apport", label: "Apport de l'exercice", icon: Wallet },
];

/** Comité technique du module Sujets et administration ; double authentification obligatoire (rôle interne). */
const COMMITTEE_ROLES = allowedRolesForPath("/comite-technique");

export default function ComiteTechniqueLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Comité technique" navItems={NAV_ITEMS} allowedRoles={COMMITTEE_ROLES}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
