import { describe, expect, it } from "vitest";
import {
  gridCommentMissing,
  parseKyuParameter,
  isFraudReason,
  resolveCurrentStep,
  stepBlockMessage,
  validateAppeal,
  validateComplementRequest,
  validateDecisionReason,
  validateRejectProposal,
  validateSubmission,
  validateUniversitySource,
} from "@/lib/kyu/forms";

const step = (complete: boolean, locked: boolean, message?: string) => ({
  complete,
  locked,
  issues: message ? [{ field: "x", message }] : [],
});

describe("validateDecisionReason", () => {
  it("exige un motif de 10 caractères utiles", () => {
    expect(validateDecisionReason("")).toMatch(/Indiquez/);
    expect(validateDecisionReason("   court   ")).toMatch(/au moins 10/);
    expect(validateDecisionReason("Pièce illisible")).toBeUndefined();
  });
});

describe("validateAppeal", () => {
  it("exige 20 caractères", () => {
    expect(validateAppeal("trop court")).toMatch(/au moins 20/);
    expect(validateAppeal("Je demande le réexamen de mon dossier.")).toBeUndefined();
  });
});

describe("resolveCurrentStep", () => {
  const steps = [step(true, false), step(false, false), step(false, true), step(false, true), step(false, true), step(false, true), step(false, true)];
  it("garde l'étape demandée si elle est ouverte", () => {
    expect(resolveCurrentStep(1, steps)).toBe(1);
    expect(resolveCurrentStep(2, steps)).toBe(2);
  });
  it("retombe sur la première étape à faire si l'étape est verrouillée ou invalide", () => {
    expect(resolveCurrentStep(4, steps)).toBe(2);
    expect(resolveCurrentStep(NaN, steps)).toBe(2);
    expect(resolveCurrentStep(9, steps)).toBe(2);
  });
  it("va au récapitulatif quand tout est fait", () => {
    expect(resolveCurrentStep(0, Array.from({ length: 7 }, () => step(true, false)))).toBe(7);
  });
});

describe("stepBlockMessage", () => {
  it("laisse passer une étape terminée et le récapitulatif", () => {
    expect(stepBlockMessage(2, [step(true, false), step(true, false)])).toBeNull();
    expect(stepBlockMessage(7, Array.from({ length: 7 }, () => step(false, false)))).toBeNull();
  });
  it("bloque une étape incomplète avec une aide, et le premier point du serveur", () => {
    const steps = Array.from({ length: 7 }, () => step(false, false));
    expect(stepBlockMessage(3, steps)).toMatch(/recto et le verso/);
    steps[1] = step(false, false, "Nom : champ obligatoire.");
    expect(stepBlockMessage(2, steps)).toMatch(/Nom : champ obligatoire/);
  });
});

describe("validateSubmission", () => {
  it("exige la déclaration puis un code à 6 chiffres", () => {
    expect(validateSubmission({ accepted: false, code: "123456" })).toMatch(/déclaration/);
    expect(validateSubmission({ accepted: true, code: "12345" })).toMatch(/6 chiffres/);
    expect(validateSubmission({ accepted: true, code: "123456" })).toBeUndefined();
  });
});

describe("décisions de revue", () => {
  it("rejet : motif codé et commentaire de 10 caractères", () => {
    expect(validateRejectProposal({ reason: "", comment: "" })).toEqual({
      reason: expect.any(String),
      comment: expect.any(String),
    });
    expect(validateRejectProposal({ reason: "DUPLICATE", comment: "Doublon avéré." })).toEqual({});
  });
  it("complément : au moins une pièce", () => {
    expect(validateComplementRequest([])).toBeDefined();
    expect(validateComplementRequest(["ID_FRONT"])).toBeUndefined();
  });
  it("université : source de 10 caractères", () => {
    expect(validateUniversitySource("liste")).toBeDefined();
    expect(validateUniversitySource("Liste officielle ESU 2026")).toBeUndefined();
  });
  it("reconnaît les motifs de fraude", () => {
    expect(isFraudReason("DOCUMENT_FRAUD")).toBe(true);
    expect(isFraudReason("EXCLUSION")).toBe(true);
    expect(isFraudReason("DUPLICATE")).toBe(false);
  });
});

describe("gridCommentMissing", () => {
  it("exige 5 caractères pour un point non conforme seulement", () => {
    expect(gridCommentMissing("NON_CONFORME", "  abc ")).toBe(true);
    expect(gridCommentMissing("NON_CONFORME", "Illisible")).toBe(false);
    expect(gridCommentMissing("CONFORME", "")).toBe(false);
    expect(gridCommentMissing(null, "")).toBe(false);
  });
});

describe("parseKyuParameter", () => {
  const int = { kind: "int" as const, minimum: 1, maximum: 10 };
  const list = { kind: "list" as const, minimum: null, maximum: null };

  it("envoie null pour une valeur « à définir »", () => {
    expect(parseKyuParameter(int, "abc", true)).toEqual({ ok: true, value: null });
  });

  it("contrôle l'entier et ses bornes", () => {
    expect(parseKyuParameter(int, "5", false)).toEqual({ ok: true, value: 5 });
    for (const raw of ["0", "11", "2,5", "2.5", "abc", ""]) expect(parseKyuParameter(int, raw, false).ok).toBe(false);
    expect(parseKyuParameter({ kind: "int", minimum: null, maximum: null }, " ", false).ok).toBe(false);
  });

  it("lit une liste en JSON", () => {
    expect(parseKyuParameter(list, '[{"code":"A","label":"a"}]', false)).toEqual({ ok: true, value: [{ code: "A", label: "a" }] });
    expect(parseKyuParameter(list, "[", false)).toMatchObject({ ok: false, title: "Liste invalide" });
  });
});
