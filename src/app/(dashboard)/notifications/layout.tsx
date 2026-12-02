"use client";

import type { ReactNode } from "react";
import { Bell, LayoutDashboard } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { useSession } from "@/hooks/use-session";
import { NOTIFICATIONS_PATH } from "@/lib/notifications";
import { dashboardPathForRole } from "@/lib/role-routes";

/** Centre de notifications, commun à tous les profils : le menu ramène vers l'espace du rôle principal. */
export default function NotificationsLayout({ children }: { children: ReactNode }) {
  const { primaryRole } = useSession();
  const nav: DashboardNavItem[] = [
    { href: dashboardPathForRole(primaryRole), label: "Mon espace", icon: LayoutDashboard, exact: true },
    { href: NOTIFICATIONS_PATH, label: "Notifications", icon: Bell },
  ];
  return (
    <DashboardShell roleLabel="Notifications" navItems={nav}>
      {children}
    </DashboardShell>
  );
}
