import { describe, expect, it } from "vitest";
import { classify, latestEvaluation, publishableFrom, toNumber, type Evaluation } from "./arbitrage";

describe("arbitrage : calculs d'affichage", () => {
  it("lit les nombres de l'API", () => {
    expect(toNumber("12.5")).toBe(12.5);
    expect(toNumber(0)).toBe(0);
    for (const v of ["", null, undefined, "abc"]) expect(toNumber(v)).toBeNull();
  });

  it("classe un score selon les seuils par défaut, bornes incluses", () => {
    expect([85, 84.9, 60, 59, 35, 34.9].map((s) => classify(s))).toEqual(["A", "B", "B", "C", "C", "D"]);
    expect(classify(null)).toBeNull();
  });

  it("suit les seuils actifs", () => {
    expect(classify(85, { classAMin: "90", classBMin: "70", classCMin: "50" })).toBe("B");
  });

  it("publication possible 30 jours après la décision", () => {
    expect(publishableFrom("2026-01-01T00:00:00Z").toISOString()).toBe("2026-01-31T00:00:00.000Z");
  });

  it("retient la dernière évaluation non remplacée de la grille", () => {
    const ev = (id: string, status: Evaluation["status"], createdAt: string, gridCode: Evaluation["gridCode"] = "PCL") =>
      ({ id, status, createdAt, gridCode }) as Evaluation;
    const list = [
      ev("ancienne", "VALIDATED", "2026-01-01"),
      ev("brouillon", "DRAFT", "2026-02-01"),
      ev("remplacee", "SUPERSEDED", "2026-03-01"),
      ev("autre", "VALIDATED", "2026-04-01", "IAC"),
    ];
    expect(latestEvaluation(list, "PCL")?.id).toBe("brouillon");
    expect(latestEvaluation(list, "PCL", "VALIDATED")?.id).toBe("ancienne");
    expect(latestEvaluation(list, "SIC")).toBeUndefined();
  });
});
