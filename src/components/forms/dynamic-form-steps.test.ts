import { describe, expect, it } from "vitest";
import type { FormSchema } from "@/modules/forms/dynamic-form";
import { groupFieldsIntoSteps, validateStepFields } from "./dynamic-form-steps";

const text = (name: string, required = true) => ({ name, label: name, type: "text" as const, required, maxLength: 5 });

describe("groupFieldsIntoSteps", () => {
  it("sépare les champs de saisie et les documents", () => {
    const schema: FormSchema = [text("a"), { name: "cv", label: "CV", type: "file", required: true }];
    expect(groupFieldsIntoSteps(schema).map((g) => g.label)).toEqual(["Informations", "Documents"]);
  });

  it("respecte les sections déclarées", () => {
    const schema: FormSchema = [
      { ...text("a"), section: "Parcours" },
      { ...text("b"), section: "Projet" },
      { ...text("c"), section: "Parcours" },
    ];
    const groups = groupFieldsIntoSteps(schema);
    expect(groups.map((g) => g.label)).toEqual(["Parcours", "Projet"]);
    expect(groups[0]!.fields.map((f) => f.name)).toEqual(["a", "c"]);
  });

  it("coupe un groupe trop long", () => {
    const schema: FormSchema = Array.from({ length: 8 }, (_, i) => text(`f${i}`));
    expect(groupFieldsIntoSteps(schema)).toHaveLength(2);
  });

  it("ne renvoie aucune étape pour un schéma vide", () => {
    expect(groupFieldsIntoSteps([])).toEqual([]);
  });
});

describe("validateStepFields", () => {
  it("signale les champs obligatoires vides", () => {
    expect(validateStepFields([text("a")], {})).toEqual({ a: "Champ obligatoire." });
    expect(validateStepFields([text("a")], { a: "   " })).toEqual({ a: "Champ obligatoire." });
  });

  it("accepte un champ facultatif vide", () => {
    expect(validateStepFields([text("a", false)], {})).toEqual({});
  });

  it("applique la longueur maximale", () => {
    expect(validateStepFields([text("a")], { a: "trop long" }).a).toContain("Maximum 5");
  });

  it("vérifie les options d'une liste", () => {
    const field = { name: "l", label: "l", type: "select" as const, required: true, options: ["A", "B"] };
    expect(validateStepFields([field], { l: "C" }).l).toBe("Valeur non autorisée.");
    expect(validateStepFields([field], { l: "A" })).toEqual({});
  });
});
