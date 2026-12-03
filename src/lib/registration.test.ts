import { describe, expect, it } from "vitest";
import {
  contextOf,
  displayValue,
  fieldDomId,
  holds,
  isRequired,
  isSlotRequired,
  isVisible,
  type FicheCondition,
  type FicheFieldDef,
} from "./registration";

const when = (name: string, values: unknown[], negate = false): FicheCondition => ({ field: name, values, negate });

const field = (extra: Partial<FicheFieldDef> = {}): FicheFieldDef => ({
  name: "f",
  label: "Champ",
  type: "text",
  required: false,
  requiredIf: null,
  showIf: null,
  help: null,
  options: [],
  rows: [],
  columns: [],
  rowHeader: null,
  maxLength: null,
  minimum: null,
  maximum: null,
  sensitive: false,
  linked: false,
  placeholder: null,
  ...extra,
});

describe("conditions des fiches", () => {
  it("compare une valeur simple ou une sélection multiple, avec négation", () => {
    expect(holds(null, {})).toBe(true);
    expect(holds(when("a", ["x"]), { a: "x" })).toBe(true);
    expect(holds(when("a", ["x"]), { a: ["y", "x"] })).toBe(true);
    expect(holds(when("a", ["x"]), {})).toBe(false);
    expect(holds(when("a", ["x"], true), { a: "x" })).toBe(false);
    expect(holds(when("a", ["x"], true), {})).toBe(true);
  });

  it("un champ masqué n'est jamais obligatoire", () => {
    const hidden = field({ required: true, showIf: when("a", ["oui"]) });
    expect(isVisible(hidden, { a: "non" })).toBe(false);
    expect(isRequired(hidden, { a: "non" })).toBe(false);
    expect(isRequired(hidden, { a: "oui" })).toBe(true);
  });

  it("« Obligatoire si » pour un champ et pour une pièce", () => {
    const requiredIf = when("a", ["oui"]);
    expect(isRequired(field({ requiredIf }), { a: "oui" })).toBe(true);
    expect(isRequired(field({ requiredIf }), { a: "non" })).toBe(false);
    const slot = { code: "P", label: "Pièce", required: false, requiredIf };
    expect(isSlotRequired(slot, { a: "oui" })).toBe(true);
    expect(isSlotRequired(slot, {})).toBe(false);
    expect(isSlotRequired({ ...slot, required: true }, {})).toBe(true);
  });

  it("le contexte donne la priorité à la saisie en cours, jamais sur le statut du candidat", () => {
    const fiche = { answers: { a: 1, b: 1 }, linkedAnswers: { b: 2 }, candidateStatus: "ETUDIANT" as const };
    expect(contextOf(fiche)).toEqual({ a: 1, b: 2, candidate_status: "ETUDIANT" });
    expect(contextOf(fiche, { a: 3, candidate_status: "INDEPENDANT" })).toEqual({ a: 3, b: 2, candidate_status: "ETUDIANT" });
  });
});

describe("affichage d'une réponse", () => {
  const options = [
    { value: "A", label: "Alpha", precision: false },
    { value: "AUTRE", label: "Autre", precision: true },
  ];

  it("rend null pour une réponse vide ou une case non cochée", () => {
    for (const f of [undefined, null, "", []]) expect(displayValue(field(), { f })).toBeNull();
    expect(displayValue(field({ type: "checkbox" }), { f: false })).toBeNull();
  });

  it("traduit les choix et ajoute la précision", () => {
    expect(displayValue(field({ type: "choice", options }), { f: "A", f_precision: "ignorée" })).toBe("Alpha");
    expect(displayValue(field({ type: "multi", options }), { f: ["A", "AUTRE"], f_precision: "détail" })).toBe("Alpha ; Autre : détail");
    expect(displayValue(field({ type: "choice", options }), { f: "Z" })).toBe("Z");
  });

  it("présente un tableau ligne par ligne", () => {
    const table = field({
      type: "table",
      rows: [
        { name: "r1", label: "Ligne 1", input: "number" },
        { name: "r2", label: "Ligne 2", input: "number" },
      ],
    });
    expect(displayValue(table, { f: { r1: 0 } })).toEqual([
      ["Ligne 1", "0"],
      ["Ligne 2", "-"],
    ]);
  });

  it("fabrique un identifiant HTML sûr", () => {
    expect(fieldDomId("a.b c")).toBe("fiche-a-b-c");
  });
});
