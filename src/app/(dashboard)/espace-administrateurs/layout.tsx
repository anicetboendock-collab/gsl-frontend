"use client";

import type { ReactNode } from "react";
import { FolderLock, Users } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";
import { useSession } from "@/hooks/use-session";
import { allowedRolesForPath } from "@/lib/role-routes";

const ROLES = allowedRolesForPath("/espace-administrateurs");

/** Espace des administrateurs (note GCL-SITE-2026-11-DOC, chapitre 2) : projets soumis au Conseil, dossiers de séance. */
export default function EspaceAdministrateursLayout({ children }: { children: ReactNode }) {
  const { roles } = useSession();
  const navItems: DashboardNavItem[] = [
    { href: "/espace-administrateurs", label: "Documents du Conseil", icon: Users },
    ...(roles.includes("SECRETARIAT_GENERAL") ? [{ href: "/documentaire", label: "Registre documentaire", icon: FolderLock, exact: true }] : []),
  ];
  return (
    <DashboardShell roleLabel="Espace des administrateurs" navItems={navItems} allowedRoles={ROLES}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
