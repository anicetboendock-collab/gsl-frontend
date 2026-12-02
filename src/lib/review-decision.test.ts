import { describe, expect, it } from "vitest";
import {
  applicationReviewSchema,
  motifError,
  motifRequired,
  parseScore,
  problemReviewSchema,
  scoreError,
} from "./review-decision";

describe("motif de décision", () => {
  it("exige un motif pour valider, rejeter ou marquer incomplète", () => {
    for (const d of ["VALIDATED", "REJECTED", "INCOMPLETE"]) expect(motifRequired("application", d)).toBe(true);
    expect(motifRequired("application", "UNDER_REVIEW")).toBe(false);
    expect(motifRequired("problem", "PUBLISHED")).toBe(true);
  });
  it("refuse un motif de moins de 10 caractères (espaces ignorés)", () => {
    expect(motifError("application", "REJECTED", "  court  ")).not.toBeNull();
    expect(motifError("application", "REJECTED", "Dossier hors périmètre")).toBeNull();
    expect(motifError("application", "UNDER_REVIEW", "")).toBeNull();
  });
});

describe("score", () => {
  it("accepte vide ou 0-100, refuse le reste", () => {
    expect(parseScore("")).toBeUndefined();
    expect(parseScore("85")).toBe(85);
    expect(Number.isNaN(parseScore("101"))).toBe(true);
    expect(Number.isNaN(parseScore("12.5"))).toBe(true);
    expect(scoreError("abc")).not.toBeNull();
    expect(scoreError("")).toBeNull();
  });
});

describe("schémas de revue", () => {
  it("candidature : motif obligatoire pour valider", () => {
    expect(applicationReviewSchema.safeParse({ decision: "VALIDATED", decisionComment: "ok" }).success).toBe(false);
    expect(
      applicationReviewSchema.safeParse({ decision: "VALIDATED", decisionComment: "Dossier complet et solide", score: 80 }).success,
    ).toBe(true);
    expect(applicationReviewSchema.safeParse({ decision: "UNDER_REVIEW" }).success).toBe(true);
  });
  it("problématique : motif obligatoire pour rejeter", () => {
    expect(problemReviewSchema.safeParse({ decision: "REJECTED", comment: "" }).success).toBe(false);
    expect(problemReviewSchema.safeParse({ decision: "REJECTED", comment: "Hors périmètre du programme" }).success).toBe(true);
  });
});
