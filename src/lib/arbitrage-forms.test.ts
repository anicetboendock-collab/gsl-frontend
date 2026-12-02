import { describe, expect, it } from "vitest";
import {
  canSubmitScores,
  countFilled,
  isLsoPublicationOpen,
  lsoTotal,
  sumScores,
  validateAuditReport,
  validateBeneficialOwner,
  validateEntityName,
  validateGrievanceResponse,
  validateInvitation,
  validatePillarNote,
  validateReason,
  validateRseDeclaration,
  validateScoreInput,
  validateScores,
} from "./arbitrage-forms";

const CRITERIA = [
  { ref: "PCL1.1", maxPoints: "10" },
  { ref: "PCL1.2", maxPoints: "5.5" },
];

describe("motif", () => {
  it("exige 10 caractères hors espaces de bord", () => {
    expect(validateReason("court")).toBeDefined();
    expect(validateReason("   123456789   ")).toBeDefined();
    expect(validateReason("1234567890")).toBeUndefined();
    expect(validateReason("abcde", 5)).toBeUndefined();
  });
});

describe("notes d'une grille", () => {
  it("accepte un champ vide (brouillon) et refuse hors barème", () => {
    expect(validateScoreInput("", "10")).toBeUndefined();
    expect(validateScoreInput("0", "10")).toBeUndefined();
    expect(validateScoreInput("10", "10")).toBeUndefined();
    expect(validateScoreInput("10.01", "10")).toBeDefined();
    expect(validateScoreInput("-1", "10")).toBeDefined();
    expect(validateScoreInput("abc", "10")).toBeDefined();
  });

  it("calcule remplissage, total et soumissibilité", () => {
    const partial = { "PCL1.1": { score: "8" }, "PCL1.2": { score: "" } };
    expect(countFilled(CRITERIA, partial)).toBe(1);
    expect(canSubmitScores(CRITERIA, partial)).toBe(false);
    const full = { "PCL1.1": { score: "8" }, "PCL1.2": { score: "5.5" } };
    expect(sumScores(CRITERIA, full)).toBe(13.5);
    expect(canSubmitScores(CRITERIA, full)).toBe(true);
    const over = { "PCL1.1": { score: "11" }, "PCL1.2": { score: "1" } };
    expect(Object.keys(validateScores(CRITERIA, over))).toEqual(["PCL1.1"]);
    expect(canSubmitScores(CRITERIA, over)).toBe(false);
  });
});

describe("entité, bénéficiaires, dotation RSE", () => {
  it("valide la raison sociale", () => {
    expect(validateEntityName(" ")).toBeDefined();
    expect(validateEntityName("Mine Alpha")).toBeUndefined();
  });

  it("valide un bénéficiaire effectif", () => {
    expect(validateBeneficialOwner({ fullName: "A B", nationality: "Congolaise", sharePercent: "25" })).toEqual({});
    const errors = validateBeneficialOwner({ fullName: "", nationality: "", sharePercent: "101" });
    expect(Object.keys(errors).sort()).toEqual(["fullName", "nationality", "sharePercent"]);
  });

  it("valide une dotation RSE", () => {
    const ok = { period: "2026", amountDue: "1000", dueDate: "2026-12-31", amountPaid: "0", paidAt: "" };
    expect(validateRseDeclaration(ok)).toEqual({});
    expect(validateRseDeclaration({ ...ok, amountPaid: "500" })).toEqual({});
    expect(validateRseDeclaration({ ...ok, amountPaid: "-5" }).amountPaid).toBeDefined();
    expect(Object.keys(validateRseDeclaration({ ...ok, period: "26", amountDue: "", dueDate: "" })).sort()).toEqual([
      "amountDue",
      "dueDate",
      "period",
    ]);
  });
});

describe("invitation d'auditeur", () => {
  const ok = { auditorId: "a", entityId: "e", mission: "Audit forensic 2026", days: "30" };
  it("accepte une invitation complète", () => {
    expect(validateInvitation(ok)).toEqual({});
  });
  it("refuse les champs manquants et la durée hors bornes", () => {
    expect(Object.keys(validateInvitation({ auditorId: "", entityId: "", mission: "x", days: "0" })).sort()).toEqual([
      "auditorId",
      "days",
      "entityId",
      "mission",
    ]);
    expect(validateInvitation({ ...ok, days: "181" }).days).toBeDefined();
    expect(validateInvitation({ ...ok, days: "1.5" }).days).toBeDefined();
  });
});

describe("doléances, audit, dossier LSO", () => {
  it("exige une réponse motivée pour clore un signalement", () => {
    expect(validateGrievanceResponse("RESOLVED", "ok")).toBeDefined();
    expect(validateGrievanceResponse("REJECTED", "Hors périmètre de la concession.")).toBeUndefined();
    expect(validateGrievanceResponse("IN_PROGRESS", "")).toBeUndefined();
  });

  it("exige 20 caractères pour le rapport d'audit", () => {
    expect(validateAuditReport("trop court")).toBeDefined();
    expect(validateAuditReport("Pièces examinées : conformes.")).toBeUndefined();
  });

  it("calcule la note totale LSO seulement si les cinq piliers sont valides", () => {
    expect(validatePillarNote("")).toBeUndefined();
    expect(validatePillarNote("21")).toBeDefined();
    expect(validatePillarNote("3.5")).toBeDefined();
    expect(lsoTotal(["18", "17", "16", "15", "19"])).toBe(85);
    expect(lsoTotal(["18", "17", "16", "15", ""])).toBeNull();
    expect(lsoTotal(["18", "17", "16", "15", "25"])).toBeNull();
  });
});

describe("publication de l'index LSO", () => {
  it("n'est pas ouverte avant le 30 juin 2028 à Kinshasa", () => {
    expect(isLsoPublicationOpen(new Date("2026-12-02T10:00:00Z"))).toBe(false);
    expect(isLsoPublicationOpen(new Date("2028-06-29T22:59:59Z"))).toBe(false);
    expect(isLsoPublicationOpen(new Date("2028-06-29T23:00:00Z"))).toBe(true);
  });
});
