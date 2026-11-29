"use client";

import type { ReactNode } from "react";
import { Inbox, ShieldCheck, BarChart3, Ban, Users, KeyRound } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { KyuAgentGate } from "@/components/kyu/review/agent-gate";
import { useSession } from "@/hooks/use-session";

/**
 * Espace des agents KYU (verificateurs et superviseurs, spec §8). Tout le contenu
 * passe par `KyuAgentGate` : role approuve et cle de securite presentee (KYU-SEC-05).
 */
export default function KyuReviewLayout({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const supervisor = !!user?.kyu?.approvedAgentRoles.includes("KYU_SUPERVISOR");
  const nav: DashboardNavItem[] = [
    { href: "/kyu-revue", label: "File de revue", icon: Inbox, exact: true },
    ...(supervisor
      ? [
          { href: "/kyu-revue/supervision", label: "Supervision", icon: ShieldCheck },
          { href: "/kyu-revue/tableau-de-bord", label: "Délai de 72 h", icon: BarChart3 },
          { href: "/kyu-revue/exclusions", label: "Liste d'exclusion", icon: Ban },
          { href: "/kyu-revue/agents", label: "Agents", icon: Users },
        ]
      : []),
    { href: "/kyu-revue/cles", label: "Mes clés de sécurité", icon: KeyRound },
  ];
  return (
    <DashboardShell roleLabel={supervisor ? "Superviseur KYU" : "Vérificateur KYU"} navItems={nav}>
      <KyuAgentGate>{children}</KyuAgentGate>
    </DashboardShell>
  );
}
