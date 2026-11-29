"use client";

import type { ReactNode } from "react";
import { BarChart3, Building2, FolderOpen, KeyRound, LayoutDashboard, Link2, ScrollText, Settings, Scale } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { RegistryInternalGate, useRegistryContext } from "@/components/ownership-registry/internal";

const ALL: (DashboardNavItem & { perm?: string })[] = [
  { href: "/registre", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
  { href: "/registre/dossiers", label: "Dossiers", icon: FolderOpen },
  { href: "/registre/recours", label: "Recours", icon: Scale, perm: "registry:appeal" },
  { href: "/registre/entreprises", label: "Mesures et transmissions", icon: Building2, perm: "registry:manage" },
  { href: "/registre/parametres", label: "Seuils et paramètres", icon: Settings, perm: "registry:manage" },
  { href: "/registre/statistiques", label: "Statistiques agrégées", icon: BarChart3, perm: "registry:manage" },
  { href: "/registre/journal", label: "Journal d'audit", icon: ScrollText, perm: "registry:manage" },
  { href: "/registre/habilitations", label: "Habilitations", icon: KeyRound, perm: "registry:manage" },
  { href: "/registre/mes-liens", label: "Mes liens déclarés", icon: Link2 },
];

/**
 * Espace interne du Registre GCL de la propriété réelle (outil du Programme) : Cellule de vérification, Responsable du
 * Registre, Comité de recours. Double authentification obligatoire ; l'administration technique n'y a aucun accès.
 */
export default function RegistreLayout({ children }: { children: ReactNode }) {
  const ctx = useRegistryContext();
  const perms = ctx.data?.permissions ?? [];
  const items = ALL.filter((i) => !i.perm || perms.includes(i.perm) || (i.perm === "registry:appeal" && perms.includes("registry:manage")));
  return (
    <DashboardShell roleLabel="Registre GCL de la propriété réelle" navItems={items} allowedRoles={["REGISTRY_AGENT", "REGISTRY_MANAGER", "APPEALS_COMMITTEE"]}>
      <RegistryInternalGate>{children}</RegistryInternalGate>
    </DashboardShell>
  );
}
