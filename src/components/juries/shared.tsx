"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { CalendarDays, MapPin, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime, sessionPlace, STATUS, type SessionItem, type SessionStatus } from "@/lib/juries";

export function StatusBadge({ status }: { status: SessionStatus }) {
  const s = STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function Kpi({
  icon: Icon,
  label,
  value,
  tone = "primary",
}: {
  icon: LucideIcon;
  label: string;
  value?: number | string;
  tone?: "primary" | "danger" | "accent" | "warning" | "success";
}) {
  const toneCls = {
    primary: "bg-primary-50 text-primary-700",
    danger: "bg-danger/10 text-danger",
    accent: "bg-accent-100 text-accent-foreground",
    warning: "bg-warning/10 text-warning",
    success: "bg-success/10 text-success",
  }[tone];
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-5">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${toneCls}`}>
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0">
          <p className="text-2xl font-bold tabular-nums text-foreground">{value ?? "–"}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

/** Calendrier des sessions regroupées par mois (liste accessible, lisible à 375 px). */
export function SessionCalendar({ sessions, hrefBase }: { sessions: SessionItem[]; hrefBase: string }) {
  const groups = new Map<string, SessionItem[]>();
  for (const s of [...sessions].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))) {
    const key = new Date(s.scheduledAt).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  if (groups.size === 0) return <p className="text-sm text-muted-foreground">Aucune session.</p>;
  return (
    <div className="space-y-6" data-testid="sessions-calendar">
      {[...groups.entries()].map(([month, rows]) => (
        <section key={month} aria-label={month}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground first-letter:uppercase">
            {month}
          </h3>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {rows.map((s) => (
              <li key={s.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link
                    href={`${hrefBase}/${s.id}`}
                    className="font-medium text-foreground [overflow-wrap:anywhere] hover:text-primary-700 hover:underline"
                  >
                    {s.title}
                  </Link>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>{s.reference}</span>
                    <span>{s.kindLabel}</span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden /> {formatDateTime(s.scheduledAt)}
                    </span>
                    <span className="inline-flex min-w-0 items-center gap-1 [overflow-wrap:anywhere]">
                      {s.mode === "VISIO" ? (
                        <Video className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      ) : (
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      )}
                      {sessionPlace(s)}
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {s.compositionComplete === false && s.status !== "ANNULEE" && (
                    <Badge tone="warning">Composition incomplète</Badge>
                  )}
                  <StatusBadge status={s.status} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function HashText({ value }: { value: string }) {
  return (
    <code className="block break-all rounded-md bg-surface-muted px-2 py-1 font-mono text-xs text-foreground">{value}</code>
  );
}
