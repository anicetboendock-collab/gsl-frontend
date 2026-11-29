"use client";

import type { ReactNode } from "react";
import { BarChart3, CalendarDays, Inbox, MapPinned } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { InternalMfaGate } from "@/components/internal/mfa-gate";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/espace-ecoute", label: "Demandes de soutien", icon: Inbox, exact: true },
  { href: "/espace-ecoute/annuaire", label: "Orientation", icon: MapPinned },
  { href: "/espace-ecoute/ateliers", label: "Ateliers et groupes de parole", icon: CalendarDays },
  { href: "/espace-ecoute/statistiques", label: "Statistiques anonymes", icon: BarChart3 },
];

/**
 * Tableau de bord interne de l'équipe d'écoute et de soutien (dossier v7.5, p. 212-213) : réservé aux comptes
 * nominatifs de l'équipe (double authentification). Aucun autre rôle, administration comprise, n'y accède.
 */
export default function EcouteLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Équipe d'écoute et de soutien" navItems={NAV_ITEMS} allowedRoles={["LISTENING_TEAM"]}>
      <InternalMfaGate>{children}</InternalMfaGate>
    </DashboardShell>
  );
}
