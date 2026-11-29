"use client";

import type { ReactNode } from "react";
import { Award, BookOpen, Building2, CalendarDays, ClipboardList, Flag, LayoutDashboard, Settings, Sprout, Users } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/foi-et-prosperite/gcl", label: "Suivi-évaluation", icon: LayoutDashboard, exact: true },
  { href: "/foi-et-prosperite/gcl/eglises", label: "Communautés", icon: Building2 },
  { href: "/foi-et-prosperite/gcl/projets", label: "File d'étude", icon: ClipboardList },
  { href: "/foi-et-prosperite/gcl/accompagnement", label: "Accompagnement", icon: Sprout },
  { href: "/foi-et-prosperite/gcl/fideles", label: "Fidèles", icon: Users },
  { href: "/foi-et-prosperite/gcl/calendrier", label: "Planning annuel", icon: CalendarDays },
  { href: "/foi-et-prosperite/gcl/kit", label: "Kit Foi et Prospérité", icon: BookOpen },
  { href: "/foi-et-prosperite/gcl/signalements", label: "Signalements", icon: Flag },
  { href: "/foi-et-prosperite/gcl/prix", label: "Prix du Bon Berger", icon: Award },
  { href: "/foi-et-prosperite/gcl/parametres", label: "Paramètres", icon: Settings },
];

/** Back-office GCL du module « Foi et Prospérité » (04 §4) : double authentification obligatoire. */
export default function GclLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Foi et Prospérité · Équipe GCL" navItems={NAV_ITEMS} allowedRoles={["DCL_OFFICER", "DCL_RELIGIOUS_VALIDATOR", "ADMIN"]}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
