"use client";

import type { ReactNode } from "react";
import { Calculator } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";
import { allowedRolesForPath } from "@/lib/role-routes";

const NAV_ITEMS: DashboardNavItem[] = [{ href: "/economiste-en-chef", label: "Modèle économique interne", icon: Calculator, exact: true }];

/** Économiste en chef du projet et administration seulement ; double authentification obligatoire (rôle interne). */
const ECONOMIST_ROLES = allowedRolesForPath("/economiste-en-chef");

export default function EconomisteEnChefLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Économiste en chef du projet" navItems={NAV_ITEMS} allowedRoles={ECONOMIST_ROLES}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
