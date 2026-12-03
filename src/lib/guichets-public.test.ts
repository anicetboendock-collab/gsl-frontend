import { describe, expect, it } from "vitest";
import type { GuichetPublishedProblem, GuichetSummary } from "@/lib/server-api";
import {
  filterVerrous,
  isDeadlinePassed,
  isSensitiveGuichet,
  publicResources,
  publicVerrous,
  readVerrouFilters,
} from "./guichets-public";

const verrou = (over: Partial<GuichetPublishedProblem> = {}): GuichetPublishedProblem => ({
  id: "p1",
  title: "Valorisation des résidus",
  description: "Procédé local",
  requiredSkills: ["Métallurgie"],
  deadline: null,
  budgetIndicative: null,
  company: { name: "Entreprise confidentielle" },
  ...over,
});

const guichet = (id: string, code: string, isSensitive = false) => ({ id, code, isSensitive }) as GuichetSummary;

describe("guichet sensible", () => {
  it("reconnaît le drapeau de l'API et le code DSEC", () => {
    expect(isSensitiveGuichet({ code: "GCL-MVCS", isSensitive: true })).toBe(true);
    expect(isSensitiveGuichet({ code: "GCL-DSEC" })).toBe(true);
    expect(isSensitiveGuichet({ code: "GCL-MVCS", isSensitive: false })).toBe(false);
  });

  it("ne publie aucun verrou d'un guichet sensible", () => {
    const list = publicVerrous(
      [
        verrou({ id: "a", guichet: { id: "g1", code: "GCL-MVCS", slug: "gcl-mvcs", name: "M" } }),
        verrou({ id: "b", guichet: { id: "g2", code: "GCL-X", slug: "gcl-x", name: "X" } }),
        verrou({ id: "c", guichet: { id: "g3", code: "GCL-DSEC", slug: "gcl-dsec", name: "D" } }),
        verrou({ id: "d" }),
      ],
      [guichet("g1", "GCL-MVCS"), guichet("g2", "GCL-X", true)],
    );
    expect(list.map((p) => p.id)).toEqual(["a", "d"]);
  });

  it("limite les ressources d'un guichet sensible aux termes de référence", () => {
    const resources = [
      { id: "1", title: "TDR", kind: "TDR" as const, downloadUrl: "/t", document: null },
      { id: "2", title: "Autre", kind: "OTHER" as const, downloadUrl: "/o", document: null },
      { id: "3", title: "Sans lien", kind: "TDR" as const, downloadUrl: null, document: null },
    ];
    expect(publicResources({ code: "GCL-MVCS", isSensitive: false, resources }).map((r) => r.id)).toEqual(["1", "2"]);
    expect(publicResources({ code: "GCL-DSEC", isSensitive: true, resources }).map((r) => r.id)).toEqual(["1"]);
  });
});

describe("filtres des verrous", () => {
  const now = new Date("2026-12-03T10:00:00Z");

  it("ignore les valeurs inconnues et borne la recherche", () => {
    expect(readVerrouFilters({ q: "  cobalt ", echeance: "zzz" })).toEqual({ q: "cobalt", echeance: "" });
    expect(readVerrouFilters({ q: ["a", "b"], echeance: "ouvertes" })).toEqual({ q: "a", echeance: "ouvertes" });
    expect(readVerrouFilters({ q: "x".repeat(300) }).q).toHaveLength(100);
  });

  it("garde l'échéance ouverte jusqu'à la fin de son jour", () => {
    expect(isDeadlinePassed("2026-12-03", now)).toBe(false);
    expect(isDeadlinePassed("2026-12-02", now)).toBe(true);
    expect(isDeadlinePassed(null, now)).toBe(false);
    expect(isDeadlinePassed("pas une date", now)).toBe(false);
  });

  it("cherche sans accents dans le titre, le texte, l'entreprise et les compétences", () => {
    const list = [verrou({ id: "a" }), verrou({ id: "b", title: "Maïs", requiredSkills: null, deadline: "2026-01-01" })];
    expect(filterVerrous(list, { q: "metallurgie residus", echeance: "" }, now).map((p) => p.id)).toEqual(["a"]);
    expect(filterVerrous(list, { q: "mais", echeance: "" }, now).map((p) => p.id)).toEqual(["b"]);
    expect(filterVerrous(list, { q: "", echeance: "depassees" }, now).map((p) => p.id)).toEqual(["b"]);
    expect(filterVerrous(list, { q: "", echeance: "ouvertes" }, now).map((p) => p.id)).toEqual(["a"]);
  });
});
