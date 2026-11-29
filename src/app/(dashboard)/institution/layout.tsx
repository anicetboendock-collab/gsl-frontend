"use client";

import { Mail, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import { BarChart3, ClipboardList, FolderOpen, IdCard, Landmark, LayoutDashboard, PlusCircle } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
// Lot 1 (Sujets) : rubriques ajoutees seulement si le module est ouvert (SUJETS_ENABLED).
import { useWithSujetsNav } from "@/components/sujets/use-sujets";

/**
 * Espace « Institutions » (dossier des contenus v3.1, Partie C) : ministeres, regulateurs,
 * organismes et entreprises publics. Depot et suivi de leurs propres verrous ; pour le reste,
 * uniquement des donnees agregees du Programme.
 */
const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/institution", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/institution/verrous", label: "Mes verrous", icon: ClipboardList },
  { href: "/institution/verrous/nouvelle", label: "Déposer un verrou", icon: PlusCircle },
  { href: "/institution/indicateurs", label: "Indicateurs nationaux", icon: BarChart3 },
  // Fiche d'enregistrement FE-GCL-DONNEUR-ORDRES-2026 : brouillon, soumission, decision.
  { href: "/institution/fiche-enregistrement", label: "Ma fiche d'enregistrement", icon: IdCard },
  { href: "/institution/documents", label: "Mes documents", icon: FolderOpen },
  // Guichet Brevets (23 novembre 2026) : lettres d'accompagnement du Pack Bienvenue (GCL-GBC-2026-03).
  { href: "/institution/guichet-brevets", label: "Guichet Brevets : lettres", icon: Mail },
  // Dossier v7.5 : rubrique « Vos outils » (sigles, ce que mesure chaque outil, qui voit quoi).
  { href: "/institution/outils", label: "Vos outils", icon: Wrench },
  { href: "/institution/profil", label: "Mon profil", icon: Landmark },
];

export default function InstitutionLayout({ children }: { children: ReactNode }) {
  const navItems = useWithSujetsNav(NAV_ITEMS, "institution"); // Lot 1
  return (
    <DashboardShell roleLabel="Espace institution" navItems={navItems}>
      {children}
    </DashboardShell>
  );
}
