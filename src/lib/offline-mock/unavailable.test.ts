import { describe, expect, it } from "vitest";
import { hasNoOfflineData } from "./unavailable";

describe("mode hors ligne : lectures sans données", () => {
  it("répond « indisponible » sur les lectures listées", () => {
    for (const path of [
      "/admin/equipe",
      "/admin/carrieres/candidatures",
      "/reserve-ingenieurs",
      "/reserve-ingenieurs/mon-dossier",
      "/arbitrage/grilles/PCL",
      "/suivi-pme/indicateurs",
      "/kyu/tableau-de-bord",
      "/parrain/tableau-de-bord",
      "/suivi-jurys/suivi-evaluation",
      "/parrain/college",
      "/parrain/declarations",
      "/parrain/engagement",
      "/suivi-jurys/sessions/abc",
    ]) {
      expect(hasNoOfflineData(path), path).toBe(true);
    }
  });

  it("compare le chemin entier", () => {
    for (const path of ["/admin/equipe/1", "/admin/utilisateurs", "/equipe", "/arbitrage/grilles", "/x/kyu/tableau-de-bord", "/suivi-jurys/sessions", "/parrain/frais"]) {
      expect(hasNoOfflineData(path), path).toBe(false);
    }
  });
});
