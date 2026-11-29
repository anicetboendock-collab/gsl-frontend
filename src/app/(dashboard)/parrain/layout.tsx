"use client";

import type { ReactNode } from "react";
import { BookOpen, ClipboardList, FolderOpen, LayoutDashboard, Receipt, Scale, Wrench } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/parrain", label: "Le Programme en chiffres", icon: LayoutDashboard, exact: true },
  { href: "/parrain/college", label: "Le Collège et l'agenda", icon: BookOpen },
  { href: "/parrain/engagement", label: "Mon engagement", icon: ClipboardList },
  { href: "/parrain/declarations", label: "Mes déclarations", icon: Scale },
  { href: "/parrain/frais", label: "Mes frais", icon: Receipt },
  { href: "/parrain/documents", label: "Mes documents", icon: FolderOpen },
  { href: "/parrain/outils", label: "Vos outils", icon: Wrench },
];

/**
 * Tableau de bord Parrains (Collège des Parrains institutionnels) : données agrégées, documents du Collège et
 * son propre dossier ; aucun accès aux dossiers individuels, verrous confidentiels, évaluations ni décisions.
 */
export default function ParrainLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Collège des Parrains" navItems={NAV_ITEMS} allowedRoles={["PARRAIN"]}>
      {children}
    </DashboardShell>
  );
}
