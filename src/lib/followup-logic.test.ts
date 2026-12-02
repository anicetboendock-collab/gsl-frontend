import { describe, expect, it } from "vitest";
import {
  type JourneyPhase,
  canShowAmounts,
  projectJourney,
  validateDecision,
  validateDepositFile,
  validateOpinionScores,
  validateOpinionVerdict,
} from "./followup-logic";

const criteria = [
  { code: "a", label: "Conformité", max: 5 },
  { code: "b", label: "Qualité", max: 5 },
];

describe("validateDepositFile", () => {
  it("exige un fichier", () =>
    expect(validateDepositFile(null)).toMatch(/Choisissez/));
  it("refuse vide, trop gros et format inconnu", () => {
    expect(validateDepositFile({ name: "a.pdf", size: 0 })).toMatch(/vide/);
    expect(
      validateDepositFile({ name: "a.pdf", size: 51 * 1024 * 1024 }),
    ).toMatch(/50 Mo/);
    expect(validateDepositFile({ name: "a.exe", size: 10 })).toMatch(/Format/);
  });
  it("accepte un PDF, quelle que soit la casse", () =>
    expect(validateDepositFile({ name: "Plan.PDF", size: 1000 })).toBeNull());
});

describe("validateOpinionScores", () => {
  it("signale une note manquante", () =>
    expect(validateOpinionScores(criteria, { a: "3" })).toMatch(/Qualité/));
  it("refuse une note hors grille", () => {
    expect(validateOpinionScores(criteria, { a: "6", b: "1" })).toMatch(
      /entre 0 et 5/,
    );
    expect(validateOpinionScores(criteria, { a: "2.5", b: "1" })).toMatch(
      /entre 0 et 5/,
    );
  });
  it("accepte 0 et le maximum", () =>
    expect(validateOpinionScores(criteria, { a: "0", b: "5" })).toBeNull());
});

describe("validateOpinionVerdict", () => {
  it("exige commentaire et recommandation", () => {
    expect(validateOpinionVerdict("ok", "VALIDER")).toMatch(/commentaire/);
    expect(validateOpinionVerdict("Très bon travail", "")).toMatch(
      /recommandation/,
    );
    expect(validateOpinionVerdict("Très bon travail", "CORRIGER")).toBeNull();
  });
});

describe("validateDecision", () => {
  const base = {
    outcome: "VALIDE" as const,
    motivation: "Conforme au plan.",
    corrections: "",
    canValidateTranche: true,
  };
  it("valide une tranche payable", () =>
    expect(validateDecision(base)).toBeNull());
  it("bloque la validation d'une tranche non payable", () =>
    expect(validateDecision({ ...base, canValidateTranche: false })).toMatch(
      /pas encore validable/,
    ));
  it("exige la motivation", () =>
    expect(validateDecision({ ...base, motivation: " " })).toMatch(
      /motivation/,
    ));
  it("exige les corrections pour un refus à corriger, pas pour un rejet", () => {
    expect(validateDecision({ ...base, outcome: "A_CORRIGER" })).toMatch(
      /corrections/,
    );
    expect(validateDecision({ ...base, outcome: "REJETE" })).toBeNull();
  });
});

describe("canShowAmounts", () => {
  const viewer = (amountsVisible: boolean) =>
    ({
      viewer: {
        role: "SUPERVISOR",
        roles: ["SUPERVISOR"],
        opinionRole: null,
        amountsVisible,
        canMessage: true,
      },
    }) as never;
  it("suit uniquement l'autorisation de l'API", () => {
    expect(canShowAmounts(viewer(true))).toBe(true);
    expect(canShowAmounts(viewer(false))).toBe(false);
  });
});

describe("projectJourney", () => {
  const f = (status: string, outcome: unknown = null) =>
    ({ status, stepLabel: "Mi-parcours", outcome }) as never;
  const journey = (status: string, outcome: unknown = null) =>
    projectJourney(f(status, outcome)) as [
      JourneyPhase,
      JourneyPhase,
      JourneyPhase,
    ];
  it("projet en cours : sPME inconnue", () => {
    const [c, p, s] = journey("EN_COURS");
    expect([c.state, p.state, s.state]).toEqual(["done", "current", "unknown"]);
    expect(p.detail).toContain("Mi-parcours");
  });
  it("projet terminé : la suite est le module Suivi sPME", () => {
    const [, p, s] = journey("TERMINE", {
      code: "EMBAUCHE",
      label: "Embauche",
      decidedAt: null,
    });
    expect(p.state).toBe("done");
    expect(s.state).toBe("todo");
    expect(s.detail).toContain("Embauche");
  });
  it("projet abandonné : pas de sPME", () => {
    expect(journey("ABANDONNE")[2].detail).toMatch(/pas de passage/);
  });
});
