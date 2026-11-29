"use client";

import { useUnreadMessages } from "@/lib/messagerie";

/** Pastille du nombre de messages non lus, a cote de l'entree « Messages » du menu. */
export function UnreadMessagesBadge() {
  const { data } = useUnreadMessages();
  const total = data?.total ?? 0;
  if (total <= 0) return null;
  return (
    <span
      className="ml-auto inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold leading-5 text-accent-foreground"
      aria-label={`${total} message${total > 1 ? "s" : ""} non lu${total > 1 ? "s" : ""}`}
    >
      {total > 99 ? "99+" : total}
    </span>
  );
}
