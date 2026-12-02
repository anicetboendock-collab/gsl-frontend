"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, Check } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/cn";

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const res = await apiClient.get<NotificationItem[]>("/notifications?pageSize=10");
      return res as unknown as { data: NotificationItem[]; unreadCount: number };
    },
    refetchInterval: 30_000,
  });

  const items = data?.data ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  async function markAsRead(id: string) {
    await apiClient.post(`/notifications/${id}/read`);
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="focus-ring relative rounded-lg p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.15 }}
              className="absolute right-0 z-50 mt-2 w-80 rounded-xl border border-border bg-surface shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <span className="font-sans text-sm font-semibold">Notifications</span>
                <Link
                  href="/notifications"
                  onClick={() => setOpen(false)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Tout voir
                </Link>
              </div>
              <div className="max-h-96 overflow-y-auto">
                {items.length === 0 && (
                  <p className="px-4 py-8 text-center text-sm text-muted-foreground">Aucune notification.</p>
                )}
                {items.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      "flex items-start gap-2 border-b border-border/60 px-4 py-3 text-sm last:border-b-0",
                      !item.isRead && "bg-primary-50/50",
                    )}
                  >
                    <div className="flex-1">
                      <p className="font-medium text-foreground">{item.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{item.body}</p>
                    </div>
                    {!item.isRead && (
                      <button
                        onClick={() => markAsRead(item.id)}
                        className="focus-ring shrink-0 rounded p-1 text-primary hover:bg-primary-50"
                        aria-label="Marquer comme lu"
                        title="Marquer comme lu"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
