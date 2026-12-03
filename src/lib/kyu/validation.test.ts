import { afterEach, describe, expect, it, vi } from "vitest";
import { addDaysIso, ageOn, isCurrentAcademicYear, isValidName, normalizeIdNumber, normalizePhone, todayIso } from "./validation";

describe("normalizePhone", () => {
  it("ramène les écritures courantes au format E.164 (+243 par défaut)", () => {
    for (const raw of ["081 234 5678", "812345678", "243812345678", "00243 812345678", "+243 (81) 234-56.78"]) {
      expect(normalizePhone(raw), raw).toBe("+243812345678");
    }
  });

  it("garde un numéro étranger valide", () => {
    expect(normalizePhone("+33 6 12 34 56 78")).toBe("+33612345678");
  });

  it("refuse les numéros vides, courts ou mal formés", () => {
    for (const raw of ["", null, undefined, "12345", "+24381234567", "+0123456789", "08123abc78"]) {
      expect(normalizePhone(raw), String(raw)).toBeNull();
    }
  });
});

describe("identité", () => {
  it("noms : lettres, tirets et apostrophes, deux lettres au moins", () => {
    expect(isValidName("Élodie N'Sele-Mbu", 2, 50)).toBe(true);
    expect(isValidName("A-", 2, 50)).toBe(false);
    expect(isValidName("Jean2", 2, 50)).toBe(false);
    expect(isValidName("  a  ", 2, 50)).toBe(false);
    expect(isValidName("Abcdef", 2, 5)).toBe(false);
  });

  it("numéro de pièce sans accents ni séparateurs, en majuscules", () => {
    expect(normalizeIdNumber(" op-12.34/é ")).toBe("OP1234E");
  });

  it("l'âge change le jour de l'anniversaire", () => {
    const birth = new Date(2000, 5, 15);
    expect(ageOn(birth, new Date(2026, 5, 14))).toBe(25);
    expect(ageOn(birth, new Date(2026, 5, 15))).toBe(26);
  });
});

describe("année académique en cours", () => {
  it("admise du 1er septembre au 31 décembre de l'année suivante", () => {
    expect(isCurrentAcademicYear("2026-2027", new Date(2026, 7, 31))).toBe(false);
    expect(isCurrentAcademicYear("2026-2027", new Date(2026, 8, 1))).toBe(true);
    expect(isCurrentAcademicYear("2026-2027", new Date(2027, 11, 31, 12))).toBe(true);
    expect(isCurrentAcademicYear("2026-2027", new Date(2028, 0, 1))).toBe(false);
  });

  it("refuse un format ou un intervalle incorrect", () => {
    const today = new Date(2026, 9, 1);
    expect(isCurrentAcademicYear("2026-2028", today)).toBe(false);
    expect(isCurrentAcademicYear("2026/2027", today)).toBe(false);
  });
});

describe("dates du jour", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("au format AAAA-MM-JJ, avec passage au mois ou à l'année voisine", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 5, 12));
    expect(todayIso()).toBe("2026-01-05");
    expect(addDaysIso(27)).toBe("2026-02-01");
    expect(addDaysIso(-5)).toBe("2025-12-31");
  });
});
