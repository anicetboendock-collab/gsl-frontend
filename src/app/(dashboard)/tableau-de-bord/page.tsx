"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/hooks/use-session";
import { dashboardPathForRole } from "@/lib/role-routes";
import { Spinner } from "@/components/ui/misc";

/** `/tableau-de-bord` seul : redirige vers l'espace du role principal (MoU tableau 13). */
export default function TableauDeBordIndexPage() {
  const router = useRouter();
  const { primaryRole, isLoading } = useSession();

  useEffect(() => {
    if (!isLoading) router.replace(dashboardPathForRole(primaryRole));
  }, [isLoading, primaryRole, router]);

  return (
    <div className="flex min-h-screen items-center justify-center">
      <Spinner />
    </div>
  );
}
