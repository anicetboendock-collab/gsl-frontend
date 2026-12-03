import { describe, expect, it } from "vitest";
import { createGuichetSchema, updateGuichetSchema } from "./schemas";

const valid = {
  code: "GCL-AGRI",
  name: "Agriculture",
  slug: "agri-tech",
  description: "Présentation du guichet.",
  sector: "Agriculture",
};

describe("guichet", () => {
  it("n'est pas sensible par défaut", () => {
    expect(createGuichetSchema.parse(valid)).toMatchObject({ order: 0, isSensitive: false });
  });

  it("impose le format du code et du slug", () => {
    for (const code of ["AGRI", "GCL-agri", "GCL-A", "GCL-ABCDEFGHIJK"]) {
      expect(createGuichetSchema.safeParse({ ...valid, code }).success, code).toBe(false);
    }
    for (const slug of ["Agri", "agri--tech", "-agri", "agri tech"]) {
      expect(createGuichetSchema.safeParse({ ...valid, slug }).success, slug).toBe(false);
    }
  });

  it("la mise à jour est partielle mais reste contrôlée", () => {
    expect(updateGuichetSchema.safeParse({ status: "ARCHIVED" }).success).toBe(true);
    expect(updateGuichetSchema.safeParse({ status: "DELETED" }).success).toBe(false);
    expect(updateGuichetSchema.safeParse({ code: "xx" }).success).toBe(false);
  });
});
