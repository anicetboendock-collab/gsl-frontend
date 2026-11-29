"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { FolderLock, ScrollText, Users } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";
import { useSession } from "@/hooks/use-session";
import { allowedRolesForPath } from "@/lib/role-routes";

/**
 * Back-office documentaire (note GCL-SITE-2026-11-DOC) : registre, fiches, versions, statuts et droits (Secrétariat
 * Général ; F4 pour les droits) ; journal (F4, Référent protection des données, audit interne). Double authentification
 * obligatoire (rôles internes).
 */
export default function DocumentaireLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { roles } = useSession();
  const registre = roles.some((r) => r === "SECRETARIAT_GENERAL" || r === "IT_ADMIN");
  const journal = roles.some((r) => r === "IT_ADMIN" || r === "DATA_PROTECTION_OFFICER" || r === "INTERNAL_AUDITOR");
  const navItems: DashboardNavItem[] = [
    ...(registre ? [{ href: "/documentaire", label: "Registre documentaire", icon: FolderLock, exact: true }] : []),
    ...(roles.includes("SECRETARIAT_GENERAL") ? [{ href: "/espace-administrateurs", label: "Espace des administrateurs", icon: Users }] : []),
    ...(journal ? [{ href: "/documentaire/journal", label: "Journal", icon: ScrollText }] : []),
  ];
  return (
    <DashboardShell roleLabel="Module Documents" navItems={navItems} allowedRoles={allowedRolesForPath(pathname)}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
