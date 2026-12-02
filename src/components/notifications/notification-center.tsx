"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/misc";
import { NotificationRow, useMarkAsRead } from "@/components/notifications/notification-row";
import { useSession } from "@/hooks/use-session";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { dashboardPathForRole } from "@/lib/role-routes";
import {
  NOTIFICATIONS_PAGE_SIZE,
  filterNotifications,
  groupNotificationsByDay,
  partialListNotice,
  unreadTotal,
  type NotificationFilter,
  type NotificationItem,
} from "@/lib/notifications";

const FILTERS: { value: NotificationFilter; label: string }[] = [
  { value: "all", label: "Toutes" },
  { value: "unread", label: "Non lues" },
];

/**
 * Centre de notifications : liste regroupée par jour, filtre toutes / non lues et marquage une à une (l'API n'offre
 * ni « tout marquer comme lu » ni préférences : rien de tel n'est proposé).
 */
export function NotificationCenter() {
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const { primaryRole } = useSession();
  const { pendingId, markError, markAsRead } = useMarkAsRead();
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    // Préfixe « notifications » : un marquage rafraîchit aussi la cloche.
    queryKey: ["notifications", "center"],
    queryFn: async () => {
      const res = await apiClient.get<NotificationItem[]>(`/notifications?pageSize=${NOTIFICATIONS_PAGE_SIZE}`);
      return res as unknown as { data: NotificationItem[]; unreadCount: number };
    },
    refetchInterval: 30_000,
  });

  const items = data?.data ?? [];
  const unread = unreadTotal(items, data?.unreadCount);
  const visible = filterNotifications(items, filter);
  const groups = groupNotificationsByDay(visible);
  const notice = data ? partialListNotice(items, unread) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        {primaryRole && (
          <Link href={dashboardPathForRole(primaryRole)} className="focus-ring inline-flex items-center gap-1.5 rounded text-sm font-medium text-primary hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Retour à mon espace
          </Link>
        )}
        <h1 className="mt-3 font-display text-2xl font-bold text-foreground">Notifications</h1>
        <p className="mt-1 text-sm text-muted-foreground" role="status">
          {!data ? "" : unread === 0 ? "Aucune notification non lue." : `${unread} notification${unread > 1 ? "s" : ""} non lue${unread > 1 ? "s" : ""}.`}
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer les notifications">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={cn(
              "focus-ring min-h-10 rounded-full border px-4 text-sm font-medium",
              filter === f.value ? "border-primary bg-primary-50 text-primary-700" : "border-border bg-surface text-muted-foreground hover:text-foreground",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {markError && (
        <p className="text-sm text-danger" role="alert">
          {markError}
        </p>
      )}

      {isError && (
        <div className="rounded-lg border border-border bg-surface p-5 text-sm" role="alert">
          <p className="text-danger">
            {data ? "La liste n'a pas pu être actualisée : elle peut ne plus être à jour." : "Les notifications n'ont pas pu être chargées."}
          </p>
          <Button type="button" variant="outline" className="mt-3" loading={isFetching} onClick={() => void refetch()}>
            Réessayer
          </Button>
        </div>
      )}

      {isLoading && (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground" role="status">
          <Spinner /> Chargement…
        </div>
      )}

      {data && visible.length === 0 && (
        <p className="rounded-lg border border-dashed border-border bg-surface px-4 py-10 text-center text-sm text-muted-foreground">
          {filter === "unread" ? "Aucune notification non lue à afficher." : "Aucune notification."}
        </p>
      )}

      {groups.map((group) => (
        <section key={group.key} aria-label={group.label} className="overflow-hidden rounded-lg border border-border bg-surface">
          <h2 className="border-b border-border/60 bg-surface-muted px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {group.label}
          </h2>
          <ul>
            {group.items.map((item) => (
              <NotificationRow key={item.id} item={item} pending={pendingId === item.id} onMarkRead={markAsRead} full />
            ))}
          </ul>
        </section>
      ))}

      {notice && <p className="text-center text-xs text-muted-foreground">{notice}</p>}
    </div>
  );
}
