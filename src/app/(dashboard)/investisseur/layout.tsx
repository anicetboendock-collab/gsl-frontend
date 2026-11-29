"use client";

import type { ReactNode } from "react";
import { LayoutDashboard, Lightbulb, UserCog } from "lucide-react";
import { FolderOpen } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/investisseur", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/investisseur/opportunites", label: "Problématiques publiées", icon: Lightbulb },
  // Investisseurs et bailleurs : modele de simulation economique (annexe de la Note technique GCL-NT-2026-01).
  { href: "/investisseur/documents-programme", label: "Documents du Programme", icon: FolderOpen },
  { href: "/investisseur/profil", label: "Mon profil", icon: UserCog },
];

export default function InvestisseurLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Espace investisseur" navItems={NAV_ITEMS}>
      {children}
    </DashboardShell>
  );
}
