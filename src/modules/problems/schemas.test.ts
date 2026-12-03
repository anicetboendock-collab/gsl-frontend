import { describe, expect, it } from "vitest";
import { createProblemSchema, reviewProblemSchema } from "./schemas";

const ID = "11111111-2222-4333-8444-555555555555";
const valid = {
  guichetId: ID,
  title: "Titre du verrou",
  description: "Une description assez longue du besoin.",
  challenge: "Un défi technique assez long à résoudre.",
};

describe("dépôt d'une problématique", () => {
  it("applique des valeurs par défaut", () => {
    expect(createProblemSchema.parse(valid)).toMatchObject({
      confidentiality: "PUBLIC",
      isAnonymous: false,
      isPublicInstitution: false,
      documentIds: [],
    });
  });

  it("compte les longueurs hors espaces de bord", () => {
    expect(createProblemSchema.safeParse({ ...valid, title: "  abcd   " }).success).toBe(false);
    expect(createProblemSchema.safeParse({ ...valid, description: "trop court" }).success).toBe(false);
  });

  it("refuse un budget, une échéance ou des pièces invalides", () => {
    for (const bad of [
      { budgetIndicative: 0 },
      { budgetIndicative: 100_000_001 },
      { deadline: "2026-12-31" },
      { confidentiality: "SECRET" },
      { documentIds: ["abc"] },
      { documentIds: Array.from({ length: 11 }, () => ID) },
    ]) {
      expect(createProblemSchema.safeParse({ ...valid, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it("la décision d'examen est limitée aux statuts prévus", () => {
    expect(reviewProblemSchema.safeParse({ decision: "PUBLISHED" }).success).toBe(true);
    expect(reviewProblemSchema.safeParse({ decision: "DRAFT" }).success).toBe(false);
  });
});
