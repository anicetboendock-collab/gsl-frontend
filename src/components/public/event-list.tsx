import Link from "next/link";
import { CalendarDays, MapPin, Users } from "lucide-react";
import type { PublicEvent } from "@/lib/server-api";
import { EVENT_TYPE_LABELS, formatEventDate } from "@/lib/events";
import type { ProgrammedEvent } from "@/lib/agenda-programme";

/** Ligne de l'agenda : evenement saisi dans l'administration ou grand rendez-vous programme (lib/agenda-programme). */
interface AgendaRow {
  key: string;
  href: string;
  dateLabel: string;
  typeLabel: string;
  name: string;
  detail?: string;
  place: string;
  audienceLabel: string;
  sortTime: number;
}

function fromEvent(event: PublicEvent): AgendaRow {
  return {
    key: event.id,
    href: `/agenda/${event.id}`,
    dateLabel: formatEventDate(event),
    typeLabel: EVENT_TYPE_LABELS[event.type] ?? EVENT_TYPE_LABELS.AUTRE ?? "",
    name: event.name,
    place: [event.location, event.city].filter(Boolean).join(", "),
    audienceLabel: event.audienceLabel,
    sortTime: new Date(event.startDate).getTime(),
  };
}

function fromProgrammed(event: ProgrammedEvent): AgendaRow {
  return {
    key: event.key,
    href: event.href,
    dateLabel: event.dateLabel,
    typeLabel: event.typeLabel,
    name: event.name,
    detail: event.detail,
    place: event.place,
    audienceLabel: event.audienceLabel,
    sortTime: event.sortDate.getTime(),
  };
}

/**
 * Liste d'evenements de l'agenda (colonnes de la fiche B10 : Date, Evenement, Lieu, Public).
 * Chaque evenement ouvre sa fiche detaillee. Aucun chiffre de participation n'est affiche.
 * `programmed` : grands rendez-vous a adresse stable (note GCL-SITE-2026-11-TRA, section 6), melanges par date.
 */
export function EventList({
  events,
  programmed = [],
  emptyText,
  order = "asc",
}: {
  events: PublicEvent[];
  programmed?: ProgrammedEvent[];
  emptyText: string;
  order?: "asc" | "desc";
}) {
  const rows = [...events.map(fromEvent), ...programmed.map(fromProgrammed)];
  if (programmed.length > 0) rows.sort((a, b) => (order === "asc" ? a.sortTime - b.sortTime : b.sortTime - a.sortTime));
  if (rows.length === 0) {
    return <p className="max-w-3xl text-base leading-relaxed text-foreground/90">{emptyText}</p>;
  }
  return (
    <ul className="grid max-w-4xl gap-4">
      {rows.map((row) => (
        <li key={row.key} data-agenda-event={row.key}>
          <Link
            href={row.href}
            className="focus-ring group grid gap-3 rounded-lg border border-border bg-surface p-5 transition-colors hover:border-primary-300 sm:grid-cols-[11rem_1fr]"
          >
            <p className="flex items-start gap-2 text-sm font-semibold text-primary-800 dark:text-primary-200">
              <CalendarDays aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{row.dateLabel}</span>
            </p>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-kicker">{row.typeLabel}</p>
              <h3 className="mt-1 font-display text-lg font-semibold text-foreground group-hover:text-primary">{row.name}</h3>
              {row.detail && <p className="mt-1 text-sm text-foreground/85">{row.detail}</p>}
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                {row.place && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin aria-hidden className="h-4 w-4 shrink-0" />
                    <span className="sr-only">Lieu : </span>
                    {row.place}
                  </span>
                )}
                {row.audienceLabel && (
                  <span className="inline-flex items-center gap-1.5">
                    <Users aria-hidden className="h-4 w-4 shrink-0" />
                    <span className="sr-only">Public : </span>
                    {row.audienceLabel}
                  </span>
                )}
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
