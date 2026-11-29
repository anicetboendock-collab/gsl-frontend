"use client";

import type { ReactNode } from "react";
import { Building2, Scale } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";
import { allowedRolesForPath } from "@/lib/role-routes";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/comite-lso", label: "Dossiers LSO", icon: Scale, exact: true },
  // Decisions du moteur (entites, evaluations validees) : espace partage, avant la saisie du dossier LSO.
  { href: "/tableau-de-bord/regulateur/entites", label: "Entités évaluées", icon: Building2 },
];

/** Comité d'évaluation LSO du Programme ; double authentification obligatoire (rôle interne). */
const COMMITTEE_ROLES = allowedRolesForPath("/comite-lso");

export default function ComiteLsoLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Comité d'évaluation LSO" navItems={NAV_ITEMS} allowedRoles={COMMITTEE_ROLES}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
