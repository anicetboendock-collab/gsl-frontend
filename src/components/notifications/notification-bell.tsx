"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { DASHBOARD_THEME_CLASS, resolveDashboardTheme } from "@/lib/dashboard-theme";
import { isProtectedPath } from "@/lib/role-routes";
import { pushModal } from "@/components/ui/modal-stack";
import { NotificationRow, useMarkAsRead } from "@/components/notifications/notification-row";
import {
  formatUnreadBadge,
  NOTIFICATIONS_PATH,
  groupNotificationsByDay,
  unreadAriaLabel,
  unreadTotal,
  type NotificationItem,
} from "@/lib/notifications";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();
  const { pendingId, markError, markAsRead } = useMarkAsRead();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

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

  // Modale centrée : bloque le fond (piège de focus, scroll verrouillé, Échap ferme et rend le focus à la cloche).
  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !mounted || !panel) return;
    const release = pushModal({
      panel,
      trigger: triggerRef.current,
      onEscape: () => setOpen(false),
    });
    panel.focus();
    return release;
  }, [open, mounted]);

  const themeClass =
    pathname && isProtectedPath(pathname) ? DASHBOARD_THEME_CLASS[resolveDashboardTheme(pathname)] : undefined;
  const fade = { duration: reduceMotion ? 0 : 0.16, ease: "easeOut" } as const;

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

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                key="notifications-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={fade}
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget) {
                    event.preventDefault();
                    event.stopPropagation();
                    close();
                  }
                }}
                className={cn(
                  "fixed inset-0 z-[70] flex items-center justify-center bg-overlay/45 p-4 backdrop-blur-[1px]",
                  themeClass,
                )}
              >
                <motion.div
                  ref={panelRef}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Centre de notifications"
                  tabIndex={-1}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
                  animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
                  transition={fade}
                  className="flex max-h-[min(85vh,36rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-surface text-foreground shadow-2xl focus:outline-none"
                >
                  <div className="dash-header-band flex items-center justify-between px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <Bell className="h-4 w-4 text-white/90" aria-hidden />
                      <span className="font-display text-sm font-bold text-white">Notifications</span>
                      {unreadCount > 0 && (
                        <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                          {unreadCount}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={close}
                      className="focus-ring inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-white/90 hover:bg-white/15 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden />
                      Fermer
                    </button>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto">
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
                          {group.items.map((item) => (
                            <NotificationRow key={item.id} item={item} pending={pendingId === item.id} onMarkRead={markAsRead} />
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>
                  <div className="border-t border-border bg-surface px-4 py-2.5 text-center">
                    <Link
                      href={NOTIFICATIONS_PATH}
                      onClick={() => setOpen(false)}
                      className="focus-ring inline-block rounded px-2 py-1 text-sm font-medium text-primary hover:underline"
                    >
                      Voir toutes les notifications
                    </Link>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
