import { describe, expect, it } from "vitest";
import { ValidationError } from "@/lib/http-errors";
import {
  DEFAULT_APPLICATION_FORM_SCHEMA,
  fieldsForProfile,
  formSchemaSchema,
  validateDynamicFormData,
  type FormFieldDef,
  type FormSchema,
} from "./dynamic-form";

const field = (type: FormFieldDef["type"], extra: Partial<FormFieldDef> = {}): FormFieldDef => ({
  name: "f",
  label: "Champ",
  type,
  required: false,
  ...extra,
});

/** Détail par champ de l'erreur levée ; échoue si la saisie est acceptée. */
function issuesOf(schema: FormSchema, data: Record<string, unknown>): Record<string, string> {
  try {
    validateDynamicFormData(schema, data);
  } catch (error) {
    expect(error).toBeInstanceOf(ValidationError);
    return (error as ValidationError).issues as Record<string, string>;
  }
  throw new Error("La saisie aurait dû être refusée.");
}

describe("définition d'un formulaire de guichet", () => {
  it("accepte le formulaire par défaut", () => {
    expect(formSchemaSchema.safeParse(DEFAULT_APPLICATION_FORM_SCHEMA).success).toBe(true);
  });

  it("refuse un nom de champ ou un type non autorisés", () => {
    expect(formSchemaSchema.safeParse([field("text", { name: "1abc" })]).success).toBe(false);
    expect(formSchemaSchema.safeParse([field("text", { name: "a-b" })]).success).toBe(false);
    expect(formSchemaSchema.safeParse([{ ...field("text"), type: "password" }]).success).toBe(false);
  });

  it("limite le nombre de champs à 50", () => {
    const many = Array.from({ length: 51 }, (_, i) => field("text", { name: `f${i}` }));
    expect(formSchemaSchema.safeParse(many).success).toBe(false);
    expect(formSchemaSchema.safeParse(many.slice(0, 50)).success).toBe(true);
  });
});

describe("champs par profil", () => {
  it("ne mélange pas étudiant et chercheur", () => {
    const student = fieldsForProfile(DEFAULT_APPLICATION_FORM_SCHEMA, "STUDENT").map((f) => f.name);
    const researcher = fieldsForProfile(DEFAULT_APPLICATION_FORM_SCHEMA, "RESEARCHER").map((f) => f.name);
    expect(student).toContain("university");
    expect(student).not.toContain("institution");
    expect(researcher).toContain("institution");
    expect(researcher).not.toContain("university");
    expect(researcher).toContain("cv");
  });

  it("sans profil, rend le schéma entier", () => {
    expect(fieldsForProfile(DEFAULT_APPLICATION_FORM_SCHEMA, null)).toBe(DEFAULT_APPLICATION_FORM_SCHEMA);
  });
});

describe("validateDynamicFormData", () => {
  it("exige les champs obligatoires et ignore les champs facultatifs vides", () => {
    for (const empty of [undefined, null, ""]) {
      expect(issuesOf([field("text", { required: true })], { f: empty }).f).toBeDefined();
      expect(validateDynamicFormData([field("text")], { f: empty })).toEqual({});
    }
  });

  it("nettoie les textes et écarte les clés non déclarées", () => {
    expect(validateDynamicFormData([field("text")], { f: "  abc ", intrus: "x" })).toEqual({ f: "abc" });
  });

  it("contrôle le type et la longueur d'un texte", () => {
    expect(issuesOf([field("text")], { f: 12 }).f).toBeDefined();
    expect(issuesOf([field("textarea", { maxLength: 3 })], { f: "abcd" }).f).toBeDefined();
  });

  it("convertit les nombres et les dates", () => {
    expect(validateDynamicFormData([field("number")], { f: "42" })).toEqual({ f: 42 });
    expect(issuesOf([field("number")], { f: "abc" }).f).toBeDefined();
    expect(validateDynamicFormData([field("date")], { f: "2026-03-05" })).toEqual({ f: "2026-03-05T00:00:00.000Z" });
    expect(issuesOf([field("date")], { f: "pas une date" }).f).toBeDefined();
  });

  it("n'accepte que les options déclarées", () => {
    const select = [field("select", { options: ["A", "B"] })];
    expect(validateDynamicFormData(select, { f: "B" })).toEqual({ f: "B" });
    expect(issuesOf(select, { f: "C" }).f).toBeDefined();
    const multi = [field("multiselect", { options: ["A", "B"] })];
    expect(validateDynamicFormData(multi, { f: ["A", "B"] })).toEqual({ f: ["A", "B"] });
    expect(issuesOf(multi, { f: ["A", "C"] }).f).toBeDefined();
    expect(issuesOf(multi, { f: "A" }).f).toBeDefined();
  });

  it("un fichier n'est désigné que par l'identifiant d'un document", () => {
    const id = "11111111-2222-4333-8444-555555555555";
    expect(validateDynamicFormData([field("file")], { f: id })).toEqual({ f: id });
    expect(issuesOf([field("file")], { f: "../../etc/passwd" }).f).toBeDefined();
  });

  it("signale toutes les erreurs en une fois", () => {
    const schema = [field("text", { name: "a", required: true }), field("number", { name: "b" })];
    expect(Object.keys(issuesOf(schema, { b: "x" }))).toEqual(["a", "b"]);
  });
});
