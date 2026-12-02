"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, Check } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { apiClient, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import {
  formatUnreadBadge,
  groupNotificationsByDay,
  notificationKindLabel,
  unreadAriaLabel,
  unreadTotal,
  type NotificationItem,
} from "@/lib/notifications";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [markError, setMarkError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const res = await apiClient.get<NotificationItem[]>("/notifications?pageSize=10");
      return res as unknown as { data: NotificationItem[]; unreadCount: number };
    },
    refetchInterval: 30_000,
  });

  const items = data?.data ?? [];
  const unreadCount = unreadTotal(items, data?.unreadCount);
  const groups = groupNotificationsByDay(items);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  // Échap ferme le panneau et rend le focus à la cloche ; le focus entre dans le panneau à l'ouverture.
  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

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

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        onClick={() => setOpen((v) => !v)}
        className="focus-ring relative rounded-lg p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
        aria-label={unreadAriaLabel(unreadCount)}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span
            aria-hidden
            className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-0.5 text-[10px] font-bold text-accent-foreground"
          >
            {formatUnreadBadge(unreadCount)}
          </span>
        )}
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {unreadCount > 0 ? `${unreadCount} notification${unreadCount > 1 ? "s" : ""} non lue${unreadCount > 1 ? "s" : ""}` : ""}
      </span>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              ref={panelRef}
              role="dialog"
              aria-label="Centre de notifications"
              tabIndex={-1}
              initial={{ opacity: 0, y: -8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.15 }}
              className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface shadow-xl focus:outline-none"
            >
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <span className="font-sans text-sm font-semibold">Notifications</span>
                <button type="button" onClick={close} className="focus-ring rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:text-foreground">
                  Fermer
                </button>
              </div>
              <div className="max-h-96 overflow-y-auto">
                {isLoading && <p className="px-4 py-8 text-center text-sm text-muted-foreground">Chargement…</p>}
                {isError && !isLoading && (
                  <div className="px-4 py-8 text-center text-sm" role="alert">
                    <p className="text-danger">Les notifications n&apos;ont pas pu être chargées.</p>
                    <button type="button" onClick={() => void refetch()} className="focus-ring mt-2 rounded px-2 py-1 text-primary underline">
                      Réessayer
                    </button>
                  </div>
                )}
                {markError && (
                  <p className="border-b border-border px-4 py-2 text-xs text-danger" role="alert">
                    {markError}
                  </p>
                )}
                {!isLoading && !isError && items.length === 0 && (
                  <p className="px-4 py-8 text-center text-sm text-muted-foreground">Aucune notification.</p>
                )}
                {groups.map((group) => (
                  <section key={group.key} aria-label={group.label}>
                    <h3 className="sticky top-0 border-b border-border/60 bg-surface-muted px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {group.label}
                    </h3>
                    <ul>
                      {group.items.map((item) => {
                        const kind = notificationKindLabel(item.title);
                        return (
                          <li
                            key={item.id}
                            className={cn(
                              "flex items-start gap-2 border-b border-border/60 px-4 py-3 text-sm last:border-b-0",
                              !item.isRead && "bg-primary-50/50",
                            )}
                          >
                            <div className="flex-1">
                              {kind && <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">{kind}</p>}
                              <p className={cn("text-foreground", item.isRead ? "font-normal" : "font-medium")}>
                                {!item.isRead && <span className="sr-only">Non lue : </span>}
                                {item.title}
                              </p>
                              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{item.body}</p>
                              <time dateTime={item.createdAt} className="mt-0.5 block text-[11px] text-muted-foreground">
                                {new Date(item.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                              </time>
                            </div>
                            {!item.isRead && (
                              <button
                                onClick={() => markAsRead(item.id)}
                                disabled={pendingId === item.id}
                                className="focus-ring shrink-0 rounded p-1 text-primary hover:bg-primary-50 disabled:opacity-50"
                                aria-label={`Marquer comme lue : ${item.title}`}
                                title="Marquer comme lu"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
