import { describe, expect, it } from "vitest";
import {
  applyPreset,
  canonical,
  convertMonetary,
  flattenFields,
  getPath,
  isVisible,
  parseNumber,
  setValue,
  type Hypotheses,
  type TcoField,
  type TcoSchema,
} from "./tco";

const field = (key: string, monetary = false): TcoField => ({ key, label: key, type: "number", monetary });

const schema: TcoSchema = {
  tool: "ETU",
  tab: "etu",
  toolLabel: "Outil",
  tabLabel: "Onglet",
  title: "Titre",
  intro: "",
  sections: [
    { id: "s", title: "S", lead: "", kind: "fields", path: "settings", fields: [field("prix", true), field("qte")] },
    {
      id: "m",
      title: "M",
      lead: "",
      kind: "matrix",
      path: "costs",
      columns: ["A", "B"],
      groups: [{ title: "G", fields: [field("cout", true)] }],
    },
  ],
  presets: [],
  variants: [],
  financeFields: [field("r")],
};

describe("saisie TCO", () => {
  it("lit les nombres saisis, 0 si illisible", () => {
    expect(parseNumber("12,5")).toBe(12.5);
    expect(parseNumber("abc")).toBe(0);
    expect(parseNumber(null)).toBe(0);
    expect(parseNumber(Number.NaN)).toBe(0);
  });

  it("lit un chemin avec indice", () => {
    const root = { settings: { nat: "x" }, costs: [{ cout: 1 }, { cout: 2 }] };
    expect(getPath(root, "settings.nat")).toBe("x");
    expect(getPath(root, "costs[1].cout")).toBe(2);
    expect(getPath(root, "settings[0]")).toBeUndefined();
    expect(getPath(root, "absent.nat")).toBeUndefined();
  });

  it("affiche un champ selon la règle déclarée", () => {
    const rule = { field: "settings.nat", equals: "x" };
    expect(isVisible(undefined, {})).toBe(true);
    expect(isVisible(rule, { settings: { nat: "x" } })).toBe(true);
    expect(isVisible(rule, {})).toBe(false);
  });

  it("modifie une copie, jamais la saisie d'origine", () => {
    const hyp: Hypotheses = { settings: { prix: 1 }, costs: [{ cout: 1 }] };
    const next = setValue(setValue(hyp, "settings", null, "qte", 2), "costs", 1, "cout", 5);
    expect(next).toEqual({ settings: { prix: 1, qte: 2 }, costs: [{ cout: 1 }, { cout: 5 }] });
    expect(hyp).toEqual({ settings: { prix: 1 }, costs: [{ cout: 1 }] });
  });

  it("applique un préréglage sur une ligne de matrice", () => {
    const next = applyPreset({ costs: [{ cout: 1 }] }, { id: "p", label: "P", path: "costs[0]", values: { cout: 9 } });
    expect(next.costs).toEqual([{ cout: 9 }]);
  });

  it("convertit les seuls montants, au centime", () => {
    const next = convertMonetary(schema, { settings: { prix: "10,5", qte: 3 }, costs: [{ cout: 1 }, { cout: 2 }] }, 2.5);
    expect(next).toEqual({ settings: { prix: 26.25, qte: 3 }, costs: [{ cout: 2.5 }, { cout: 5 }] });
  });

  it("énumère les chemins des champs", () => {
    expect(flattenFields(schema).map((f) => f.path)).toEqual([
      "hypotheses.settings.prix",
      "hypotheses.settings.qte",
      "hypotheses.costs[0].cout",
      "hypotheses.costs[1].cout",
      "finances.r",
    ]);
  });

  it("compare deux saisies sans tenir compte de l'ordre ni de l'écriture des nombres", () => {
    expect(canonical({ b: "12,5", a: "1" })).toBe(canonical({ a: 1, b: 12.5 }));
    expect(canonical({ a: "1 x" })).not.toBe(canonical({ a: 1 }));
  });
});
