import type { PublicEvent, PublicEventList } from "@/lib/server-api";
import { serverApi, ServerApiNotFound } from "@/lib/server-api";

export { EVENT_TYPE_LABELS, AUDIENCE_LABELS } from "@/lib/event-labels";

const TIME_ZONE = "Africa/Kinshasa";

export function formatEventDate(event: Pick<PublicEvent, "startDate" | "endDate">): string {
  const start = new Date(event.startDate);
  const day = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: TIME_ZONE });
  if (!event.endDate) return day.format(start);
  const end = new Date(event.endDate);
  const startDay = day.format(start);
  const endDay = day.format(end);
  return startDay === endDay ? startDay : `du ${startDay} au ${endDay}`;
}

export function formatEventTime(event: Pick<PublicEvent, "startDate" | "endDate">): string {
  const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE });
  const start = time.format(new Date(event.startDate)).replace(":", " h ");
  if (!event.endDate) return start;
  const end = time.format(new Date(event.endDate)).replace(":", " h ");
  const sameDay =
    new Date(event.startDate).toLocaleDateString("fr-FR", { timeZone: TIME_ZONE }) ===
    new Date(event.endDate).toLocaleDateString("fr-FR", { timeZone: TIME_ZONE });
  return sameDay ? `${start} – ${end}` : start;
}

/** `indisponible` : l'API n'a pas répondu ; la liste vide ne veut alors pas dire « aucun événement ». */
export async function loadEvents(params: { periode?: string; public?: string; ville?: string }): Promise<PublicEventList & { indisponible?: boolean }> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  try {
    return await serverApi<PublicEventList>(`/evenements${query.size ? `?${query.toString()}` : ""}`);
  } catch {
    return { events: [], cities: [], indisponible: true };
  }
}

export async function loadEvent(id: string): Promise<PublicEvent | null> {
  try {
    return await serverApi<PublicEvent>(`/evenements/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ServerApiNotFound) return null;
    throw error;
  }
}
