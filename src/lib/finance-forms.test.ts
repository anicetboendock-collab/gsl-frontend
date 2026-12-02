import { describe, expect, it } from "vitest";
import {
  auditWindowSchema,
  circuitSteps,
  commitBeneficiarySchema,
  commitExpenseSchema,
  describeIntegrity,
  isPastOrToday,
  isPositiveAmount,
  isRefusedAction,
  normalizeAmount,
  paymentSchema,
  reallocationSchema,
  reversalSchema,
  shortHash,
  validateDecision,
  validateImportFile,
  validatePieceFile,
  zodErrors,
} from "./finance-forms";

const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });

describe("montants", () => {
  it("normalise virgule, espaces et décimales", () => {
    expect(normalizeAmount("1 234,5")).toBe("1234.50");
    expect(normalizeAmount("1234.567")).toBe("");
    expect(normalizeAmount("007")).toBe("7.00");
    expect(normalizeAmount("abc")).toBe("");
  });
  it("refuse zéro et négatif", () => {
    expect(isPositiveAmount("0")).toBe(false);
    expect(isPositiveAmount("-5")).toBe(false);
    expect(isPositiveAmount("0,01")).toBe(true);
  });
});

describe("engagement", () => {
  it("exige objet et montant valides", () => {
    expect(zodErrors(commitExpenseSchema, { label: "ab", amount: "0" })).toMatchObject({ label: expect.any(String), amount: expect.any(String) });
    expect(zodErrors(commitExpenseSchema, { label: "Achat de papier", amount: "120,50" })).toEqual({});
  });
  it("offres : entier seulement", () => {
    expect(zodErrors(commitBeneficiarySchema, { beneficiary: "", offers: "x" }).offers).toBeDefined();
    expect(zodErrors(commitBeneficiarySchema, { beneficiary: "", offers: "3" })).toEqual({});
  });
});

describe("validation et rejet motivé", () => {
  it("exige la déclaration de conflit d'intérêts", () => {
    expect(validateDecision({ decision: "APPROVE", declared: "", statement: "", comment: "" }).declared).toBeDefined();
  });
  it("un rejet exige un motif", () => {
    expect(validateDecision({ decision: "REJECT", declared: "none", statement: "", comment: "non" }).comment).toBeDefined();
    expect(validateDecision({ decision: "REJECT", declared: "none", statement: "", comment: "Pièce illisible, à refaire." })).toEqual({});
  });
  it("une approbation ne demande pas de motif", () => {
    expect(validateDecision({ decision: "APPROVE", declared: "none", statement: "", comment: "" })).toEqual({});
  });
  it("un intérêt déclaré doit être décrit", () => {
    expect(validateDecision({ decision: "APPROVE", declared: "interest", statement: "", comment: "" }).statement).toBeDefined();
  });
});

describe("paiement et contre-passation", () => {
  it("refuse une date future", () => {
    expect(isPastOrToday("2999-01-01")).toBe(false);
    expect(isPastOrToday("2020-02-30")).toBe(false);
    expect(isPastOrToday("2024-05-06", new Date("2024-05-06T08:00:00"))).toBe(true);
  });
  it("exige un compte", () => {
    expect(zodErrors(paymentSchema, { paidOn: "2024-01-01", accountId: "", reference: "" }).accountId).toBeDefined();
  });
  it("la contre-passation exige un motif", () => {
    expect(zodErrors(reversalSchema, { reason: "erreur" }).reason).toBeDefined();
    expect(zodErrors(reversalSchema, { reason: "Montant saisi en double" })).toEqual({});
  });
});

describe("pièces et imports", () => {
  it("pièce : type accepté", () => {
    expect(validatePieceFile(null)).toBeDefined();
    expect(validatePieceFile(file("a.exe", "application/x-msdownload"))).toBeDefined();
    expect(validatePieceFile(file("a.pdf", "application/pdf"))).toBeUndefined();
  });
  it("import : extension et taille", () => {
    expect(validateImportFile(file("a.txt", "text/plain"))).toBeDefined();
    expect(validateImportFile(file("a.csv", "text/csv", 6 * 1024 * 1024))).toBeDefined();
    expect(validateImportFile(file("a.CSV", "text/csv"))).toBeUndefined();
  });
});

describe("réaffectation et fenêtre d'audit", () => {
  it("deux lignes distinctes", () => {
    const e = zodErrors(reallocationSchema, { fromLineId: "a", toLineId: "a", amount: "10", reason: "Réajustement du budget" });
    expect(e.toLineId).toBeDefined();
  });
  it("la fin suit le début", () => {
    expect(zodErrors(auditWindowSchema, { userId: "u", validFrom: "2024-02-01", validUntil: "2024-01-01" }).validUntil).toBeDefined();
    expect(zodErrors(auditWindowSchema, { userId: "u", validFrom: "2024-01-01", validUntil: "2024-02-01" })).toEqual({});
  });
});

describe("journal d'audit", () => {
  it("repère les refus et raccourcit l'empreinte", () => {
    expect(isRefusedAction("refused.expense.validate")).toBe(true);
    expect(isRefusedAction("expense.commit")).toBe(false);
    expect(shortHash("abcdef0123456789", 8)).toBe("abcdef01…");
  });
  it("décrit l'intégrité", () => {
    expect(describeIntegrity({ intact: true, brokenAtSequence: null, entriesCount: 42 })).toContain("42");
    expect(describeIntegrity({ intact: false, brokenAtSequence: 7, entriesCount: 42 })).toContain("n° 7");
  });
});

describe("frise du circuit", () => {
  it("dépense engagée : validation en cours, pas de seconde signature", () => {
    const s = circuitSteps("ENGAGEE", false);
    expect(s.map((x) => x.key)).toEqual(["engagement", "validation", "paiement"]);
    expect(s[1]!.state).toBe("current");
  });
  it("seconde signature requise puis paiement", () => {
    const s = circuitSteps("A_CONTRESIGNER", true);
    expect(s.find((x) => x.key === "validation")!.state).toBe("done");
    expect(s.find((x) => x.key === "second")!.state).toBe("current");
    expect(circuitSteps("VALIDEE", true).find((x) => x.key === "paiement")!.state).toBe("current");
  });
  it("rejet : validation rejetée, paiement jamais atteint", () => {
    const s = circuitSteps("REJETEE", false);
    expect(s[1]!.state).toBe("rejected");
    expect(s[2]!.state).toBe("todo");
  });
});
