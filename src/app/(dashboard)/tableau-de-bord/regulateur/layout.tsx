"use client";

import type { ReactNode } from "react";
import { LayoutDashboard, Building2, Scale, UserCheck } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { useSession } from "@/hooks/use-session";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/tableau-de-bord/regulateur", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
  { href: "/tableau-de-bord/regulateur/entites", label: "Entités évaluées", icon: Building2 },
  { href: "/tableau-de-bord/regulateur/contestations", label: "Validations et contestations", icon: Scale },
  { href: "/tableau-de-bord/regulateur/auditeurs", label: "Auditeurs invités", icon: UserCheck },
];

export default function RegulateurLayout({ children }: { children: ReactNode }) {
  // Le Comite d'evaluation LSO du Programme partage cet espace : jamais presente comme une autorite de l'Etat.
  const { user } = useSession();
  const committee = user?.roles.some((r) => r.role === "LSO_COMMITTEE");
  return (
    <DashboardShell
      roleLabel={committee ? "Comité d'évaluation LSO" : "Régulateur (ARSP / Mines)"}
      navItems={committee ? [...NAV_ITEMS.slice(0, 3), { href: "/comite-lso", label: "Dossiers LSO", icon: Scale }] : NAV_ITEMS}
    >
      {children}
    </DashboardShell>
  );
}
