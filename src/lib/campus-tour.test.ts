import { describe, expect, it } from "vitest";
import type { PublicEvent } from "@/lib/server-api";
import { campusStats, campusTotals } from "./campus-tour";

const event = (id: string, startDate: string, location: string | null, city: string, type = "CAMPUS_TOUR") =>
  ({ id, startDate, location, city, type, name: id }) as PublicEvent;

describe("statistiques par campus", () => {
  const upcoming = [
    event("b", "2027-03-02T09:00:00Z", "UNIKIN", "Kinshasa"),
    event("a", "2027-02-01T09:00:00Z", " unikin ", "kinshasa"),
    event("autre-type", "2027-02-01T09:00:00Z", "UNIKIN", "Kinshasa", "ATELIER"),
    event("c", "2027-04-01T09:00:00Z", null, "Lubumbashi"),
  ];
  const past = [event("d", "2026-05-01T09:00:00Z", "UNIKIN", "Kinshasa"), event("a", "2027-02-01T09:00:00Z", "UNIKIN", "Kinshasa")];

  it("regroupe les étapes du Campus Tour par lieu et ville, sans doublon", () => {
    const stats = campusStats(upcoming, past);
    expect(stats.map((s) => [s.city.toLowerCase(), s.upcoming, s.past])).toEqual([
      ["kinshasa", 2, 1],
      ["lubumbashi", 1, 0],
    ]);
    expect(stats[0]!.next?.id).toBe("a");
    expect(stats[0]!.last?.id).toBe("d");
    expect(stats[1]!.campus).toBe("Lubumbashi");
  });

  it("totalise, et reste vide sans étape publiée", () => {
    expect(campusTotals(campusStats(upcoming, past))).toEqual({ campuses: 2, cities: 2, upcoming: 3, past: 1 });
    expect(campusStats([], [])).toEqual([]);
    expect(campusStats([event("x", "2027-01-01T00:00:00Z", null, "")], [])[0]!.campus).toBe("Lieu à préciser");
  });
});
