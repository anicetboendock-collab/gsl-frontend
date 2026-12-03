/**
 * Étapes du Campus Tour regroupées par campus (sprint 8). Tout est calculé à partir des événements publiés
 * (GET /evenements) : l'API publique ne fournit ni référentiel des campus ni nombre d'inscrits.
 */
import type { PublicEvent } from "@/lib/server-api";

export const CAMPUS_TOUR_EVENT_TYPE = "CAMPUS_TOUR";

export const campusTourSteps = (events: PublicEvent[]): PublicEvent[] => events.filter((e) => e.type === CAMPUS_TOUR_EVENT_TYPE);

export interface CampusStat {
  key: string;
  /** Lieu de l'étape tel que publié (à défaut, la ville). */
  campus: string;
  city: string;
  upcoming: number;
  past: number;
  /** Prochaine étape à venir, la plus proche. */
  next: PublicEvent | null;
  /** Dernière étape passée. */
  last: PublicEvent | null;
}

const normalize = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const start = (event: PublicEvent): number => Date.parse(event.startDate) || 0;

export function campusStats(upcoming: PublicEvent[], past: PublicEvent[]): CampusStat[] {
  const stats = new Map<string, CampusStat>();
  const seen = new Set<string>();
  const add = (event: PublicEvent, isPast: boolean) => {
    if (seen.has(event.id)) return;
    seen.add(event.id);
    const city = (event.city ?? "").trim();
    const campus = (event.location ?? "").trim() || city || "Lieu à préciser";
    const key = `${normalize(campus)}|${normalize(city)}`;
    const stat = stats.get(key) ?? { key, campus, city, upcoming: 0, past: 0, next: null, last: null };
    if (isPast) {
      stat.past += 1;
      if (!stat.last || start(event) > start(stat.last)) stat.last = event;
    } else {
      stat.upcoming += 1;
      if (!stat.next || start(event) < start(stat.next)) stat.next = event;
    }
    stats.set(key, stat);
  };
  for (const event of campusTourSteps(upcoming)) add(event, false);
  for (const event of campusTourSteps(past)) add(event, true);
  return [...stats.values()].sort((a, b) => a.city.localeCompare(b.city, "fr") || a.campus.localeCompare(b.campus, "fr"));
}

export function campusTotals(stats: CampusStat[]): { campuses: number; cities: number; upcoming: number; past: number } {
  return {
    campuses: stats.length,
    cities: new Set(stats.map((s) => normalize(s.city)).filter(Boolean)).size,
    upcoming: stats.reduce((sum, s) => sum + s.upcoming, 0),
    past: stats.reduce((sum, s) => sum + s.past, 0),
  };
}
