import { describe, expect, it } from "vitest";
import { formatDay, formatDeadline, isoToKinshasaLocal, kinshasaLocalToIso } from "@/lib/appels-offres";

describe("dates de la page Appels d'offres (heure de Kinshasa)", () => {
  it("affiche la clôture des Pionniers comme la note GCL-SITE-2026-11-AO", () => {
    expect(formatDeadline("2026-12-18T22:59:00.000Z")).toBe("Vendredi 18 décembre 2026, 23 h 59 (heure de Kinshasa)");
  });
  it("affiche une date de publication sans décalage", () => {
    expect(formatDay("2026-11-20")).toBe("20 novembre 2026");
  });
  it("convertit la saisie de l'administration aller-retour", () => {
    const iso = kinshasaLocalToIso("2026-12-18T23:59");
    expect(iso).toBe("2026-12-18T23:59:00+01:00");
    expect(isoToKinshasaLocal("2026-12-18T22:59:00.000Z")).toBe("2026-12-18T23:59");
    expect(kinshasaLocalToIso("")).toBeNull();
  });
});
