import { describe, expect, it } from "vitest";
import { DEFAULT_APPLICATION_FORM_SCHEMA, fieldsForProfile } from "@/modules/forms/dynamic-form";
import { checkApplicationCompleteness, decisionNotice, documentChecklist, reviewStages } from "./application-review";

const schema = fieldsForProfile(DEFAULT_APPLICATION_FORM_SCHEMA, "STUDENT");
const filled = { university: "UNIKIN", faculty: "Sciences", program: "Génie logiciel", level: "LICENCE" };

describe("documentChecklist", () => {
  it("distingue le CV obligatoire et le mémoire facultatif", () => {
    const list = documentChecklist(schema, { cv: "doc-1" });
    expect(list.map((d) => [d.name, d.required, d.attached])).toEqual([
      ["cv", true, true],
      ["memoire", false, false],
    ]);
  });
});

describe("checkApplicationCompleteness", () => {
  it("signale le CV manquant", () => {
    const report = checkApplicationCompleteness(schema, filled);
    expect(report.complete).toBe(false);
    expect(report.missing).toEqual([{ name: "cv", label: "CV (PDF)", message: "Pièce obligatoire manquante." }]);
  });
  it("accepte un dossier sans mémoire", () => {
    expect(checkApplicationCompleteness(schema, { ...filled, cv: "doc-1" })).toEqual({ complete: true, missing: [] });
  });
  it("liste les champs obligatoires vides", () => {
    const report = checkApplicationCompleteness(schema, { cv: "doc-1" });
    expect(report.missing.map((m) => m.name)).toEqual(["university", "faculty", "program", "level"]);
  });
});

describe("reviewStages", () => {
  const states = (status: string) => reviewStages(status).map((s) => s.state);
  it("brouillon : rien d'atteint", () => expect(states("DRAFT")).toEqual(["pending", "pending", "pending"]));
  it("soumise", () => expect(states("SUBMITTED")).toEqual(["current", "pending", "pending"]));
  it("en revue", () => expect(states("UNDER_REVIEW")).toEqual(["done", "current", "pending"]));
  it("incomplète reste à traiter", () => expect(states("INCOMPLETE")).toEqual(["done", "done", "current"]));
  it("validée", () => expect(states("VALIDATED")).toEqual(["done", "done", "done"]));
  it("rejetée", () => {
    expect(states("REJECTED")).toEqual(["done", "done", "failed"]);
    expect(reviewStages("REJECTED")[2]!.label).toBe("Rejetée");
  });
});

describe("decisionNotice", () => {
  it("rien pour un brouillon", () => expect(decisionNotice("DRAFT", null, null)).toBeNull());
  it("incomplète renvoie au commentaire", () => {
    expect(decisionNotice("INCOMPLETE", "Joindre le CV", null)?.body).toContain("commentaire ci-dessous");
    expect(decisionNotice("INCOMPLETE", null, null)?.body).toContain("aucun commentaire");
  });
  it("mentionne le score", () => expect(decisionNotice("VALIDATED", null, 82)?.body).toContain("82/100"));
});
