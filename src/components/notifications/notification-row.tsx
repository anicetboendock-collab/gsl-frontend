"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { notificationKindLabel, type NotificationItem } from "@/lib/notifications";

/** Marquage « lue », commun à la cloche et au centre de notifications (les deux listes sont rafraîchies). */
export function useMarkAsRead() {
  const queryClient = useQueryClient();
  const [markError, setMarkError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function markAsRead(id: string) {
    setMarkError(null);
    setPendingId(id);
    try {
      await apiClient.post(`/notifications/${id}/read`);
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (e) {
      setMarkError(errorMessage(e, "Impossible de marquer cette notification comme lue."));
    } finally {
      setPendingId(null);
    }
  }

  return { pendingId, markError, markAsRead };
}

/** Une notification ; `full` affiche le texte entier (page dédiée), sinon deux lignes (cloche). */
export function NotificationRow({
  item,
  pending,
  onMarkRead,
  full = false,
}: {
  item: NotificationItem;
  pending: boolean;
  onMarkRead: (id: string) => void;
  full?: boolean;
}) {
  const kind = notificationKindLabel(item.title);
  return (
    <li
      className={cn(
        "flex items-start gap-2 border-b border-border/60 px-4 py-3 text-sm last:border-b-0",
        !item.isRead && "bg-[var(--dash-soft)]/55",
      )}
    >
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {kind && <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">{kind}</p>}
        <p className={cn("text-foreground", item.isRead ? "font-normal" : "font-medium")}>
          {!item.isRead && <span className="sr-only">Non lue : </span>}
          {item.title}
        </p>
        <p className={cn("mt-0.5 text-xs text-muted-foreground", full ? "whitespace-pre-line sm:text-sm" : "line-clamp-2")}>{item.body}</p>
        <time dateTime={item.createdAt} className="mt-0.5 block text-[11px] text-muted-foreground">
          {new Date(item.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
        </time>
      </div>
      {!item.isRead && (
        <button
          type="button"
          onClick={() => onMarkRead(item.id)}
          disabled={pending}
          className="focus-ring shrink-0 rounded p-1 text-primary hover:bg-[var(--dash-soft)] disabled:opacity-50"
          aria-label={`Marquer comme lue : ${item.title}`}
          title="Marquer comme lu"
        >
          <Check className="h-4 w-4" />
        </button>
      )}
    </li>
  );
}
