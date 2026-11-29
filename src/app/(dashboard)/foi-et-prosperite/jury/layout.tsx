"use client";

import type { ReactNode } from "react";
import { Award, MessageSquareQuote } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/foi-et-prosperite/jury", label: "Classement du Prix", icon: Award, exact: true },
  // Temoignages des fideles : Comite du Prix seul (`dcl:prix-temoignages`, role DCL_JURY).
  { href: "/foi-et-prosperite/jury/temoignages", label: "Témoignages des fidèles", icon: MessageSquareQuote },
];

/** Jury indépendant de la conférence : lecture seule du classement du Prix du Bon Berger (04 §5), double authentification obligatoire. */
export default function JuryDclLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Foi et Prospérité · Jury du Prix" navItems={NAV_ITEMS} allowedRoles={["DCL_JURY", "DCL_OFFICER", "ADMIN"]}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
