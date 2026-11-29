"use client";

import type { ReactNode } from "react";
import { FolderCheck, Inbox, LayoutDashboard } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/jury", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/jury/dossiers", label: "Dossiers à examiner", icon: Inbox },
  { href: "/jury/examines", label: "Dossiers examinés", icon: FolderCheck },
];

export default function JuryLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardShell roleLabel="Jury Spécial" navItems={NAV_ITEMS}>
      {children}
    </DashboardShell>
  );
}
