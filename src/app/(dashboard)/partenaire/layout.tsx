"use client";

import { Wrench } from "lucide-react";
import { FolderOpen } from "lucide-react";
import type { ReactNode } from "react";
// Module Sujets, Lot 2a.
import { Library } from "lucide-react";
import { Landmark, LayoutDashboard, Lightbulb, UserCog } from "lucide-react";
import { useWithoutClosedSujets } from "@/components/sujets/use-sujets";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { allowedRolesForPath } from "@/lib/role-routes";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/partenaire", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
  // Dossier v3.1, Partie E : suivi des fonds confies (E6), double authentification obligatoire.
  { href: "/partenaire/transparence", label: "Réseau de transparence", icon: Landmark },
  { href: "/partenaire/opportunites", label: "Problématiques publiées", icon: Lightbulb },
  // Module Sujets, Lot 2a : sujets routes vers cet espace (GCL-SPEC-DASH-2026-01 §4).
  { href: "/partenaire/sujets", label: "Sujets associés", icon: Library },
  // Dossier v7.5 : rubrique « Vos outils » (sigles, ce que mesure chaque outil, qui voit quoi).
  { href: "/partenaire/outils", label: "Vos outils", icon: Wrench },
  // Documents reserves aux bailleurs : modele de simulation economique (annexe de la Note technique GCL-NT-2026-01).
  { href: "/partenaire/documents-programme", label: "Documents du Programme", icon: FolderOpen },
  { href: "/partenaire/profil", label: "Mon profil", icon: UserCog },
];

/** Espace reserve aux partenaires (et a l'administration) : tout autre compte retourne a son espace. */
const PARTNER_ROLES = allowedRolesForPath("/partenaire");

export default function PartenaireLayout({ children }: { children: ReactNode }) {
  const navItems = useWithoutClosedSujets(NAV_ITEMS); // Lot 2a : masque si le module est ferme
  return (
    <DashboardShell roleLabel="Espace partenaire" navItems={navItems} allowedRoles={PARTNER_ROLES}>
      {children}
    </DashboardShell>
  );
}
