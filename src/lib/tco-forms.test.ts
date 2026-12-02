import { describe, expect, it } from "vitest";
import {
  cleanFingerprint,
  isReadableNumber,
  validateComment,
  validateDecision,
  validateDossierTitle,
  validateExchangeRate,
  validateFingerprint,
  validateParamsNote,
  validateRanges,
  validateReferenceValues,
} from "@/lib/tco-forms";

describe("saisies des dossiers TCO", () => {
  it("exige un intitulé de 2 à 200 caractères", () => {
    expect(validateDossierTitle(" a ")).toBeDefined();
    expect(validateDossierTitle("ab")).toBeUndefined();
    expect(validateDossierTitle("a".repeat(201))).toBeDefined();
  });

  it("refuse un commentaire vide", () => {
    expect(validateComment("  x ")).toBeDefined();
    expect(validateComment("ok")).toBeUndefined();
  });
});

describe("décision du Jury Spécial", () => {
  it("demande un motif d'au moins 10 caractères utiles pour une correction", () => {
    expect(validateDecision("REQUEST_CHANGES", "   Incomplet   ")).toBeDefined();
    expect(validateDecision("REQUEST_CHANGES", "Incomplets")).toBeUndefined();
  });

  it("laisse les observations facultatives à l'acceptation", () => {
    expect(validateDecision("ACCEPT", "")).toBeUndefined();
    expect(validateDecision("ACCEPT", "a".repeat(4001))).toBeDefined();
  });
});

describe("empreinte à vérifier", () => {
  it("tolère espaces et majuscules au collage", () => {
    const pasted = ` ${"AB".repeat(16)} ${"cd".repeat(16)}\n`;
    expect(cleanFingerprint(pasted)).toBe(`${"ab".repeat(16)}${"cd".repeat(16)}`);
    expect(validateFingerprint(pasted)).toBeUndefined();
  });

  it("refuse une empreinte trop courte ou non hexadécimale", () => {
    expect(validateFingerprint("abc")).toBeDefined();
    expect(validateFingerprint("g".repeat(64))).toBeDefined();
  });
});

describe("paramètres de référence et taux de change", () => {
  const range = { key: "f1", label: "Fret", lo: 2, hi: 5, source: "Livre Blanc", note: "" };

  it("lit les décimales à virgule et rejette le texte", () => {
    expect(isReadableNumber("2,5")).toBe(true);
    expect(isReadableNumber(0)).toBe(true);
    expect(isReadableNumber("12abc")).toBe(false);
    expect(isReadableNumber("1 000")).toBe(false);
    expect(isReadableNumber("")).toBe(false);
  });

  it("contrôle les fourchettes", () => {
    expect(validateRanges([range])).toEqual([]);
    expect(validateRanges([{ ...range, lo: 6 }])).toHaveLength(1);
    expect(validateRanges([{ ...range, label: " ", hi: Number.NaN }])).toHaveLength(2);
  });

  it("contrôle les valeurs de référence et le motif", () => {
    expect(validateReferenceValues([{ label: "Seuil", value: "0,65" }], { lo: 3, hi: 8 })).toEqual([]);
    expect(validateReferenceValues([{ label: "Seuil", value: "" }], { lo: 9, hi: 8 })).toHaveLength(2);
    expect(validateParamsNote("abcd")).toBeDefined();
    expect(validateParamsNote("abcde")).toBeUndefined();
  });

  it("contrôle le taux saisi", () => {
    expect(validateExchangeRate({ date: "2026-12-01", rate: "2 845,50" }, "2026-12-02")).toEqual({});
    expect(validateExchangeRate({ date: "2026-12-03", rate: "0,5" }, "2026-12-02")).toMatchObject({
      date: expect.any(String),
      rate: expect.any(String),
    });
    expect(validateExchangeRate({ date: "", rate: "abc" }, "2026-12-02")).toHaveProperty("date");
  });
});
