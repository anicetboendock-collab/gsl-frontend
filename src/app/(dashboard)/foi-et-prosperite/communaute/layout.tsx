"use client";

import type { ReactNode } from "react";
import { useParams } from "next/navigation";
import { BookOpen, Building2, HandCoins, LayoutDashboard, Settings, Sprout, Users } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { communityHref } from "@/components/dcl/communaute";

/** Compte « Foi et Prospérité » d'une communauté de foi (04 §2) : un rôle par communauté, relu par l'API. */
export default function CommunauteLayout({ children }: { children: ReactNode }) {
  const params = useParams<{ egliseId?: string }>();
  const id = params?.egliseId;
  const nav: DashboardNavItem[] = [{ href: "/foi-et-prosperite/communaute", label: "Mes communautés", icon: Building2, exact: true }];
  if (id) {
    nav.push(
      { href: communityHref(id), label: "Tableau de bord", icon: LayoutDashboard, exact: true },
      { href: communityHref(id, "membres"), label: "Membres", icon: Users },
      { href: communityHref(id, "projets"), label: "Projets de mes fidèles", icon: Sprout },
      { href: communityHref(id, "collectes"), label: "Collectes", icon: HandCoins },
      { href: communityHref(id, "ressources"), label: "Ressources", icon: BookOpen },
      { href: communityHref(id, "compte"), label: "Compte", icon: Settings },
    );
  }
  return (
    <DashboardShell roleLabel="Foi et Prospérité · Communauté" navItems={nav}>
      {children}
    </DashboardShell>
  );
}
