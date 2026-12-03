import { describe, expect, it } from "vitest";
import { articleStatusSchema, createArticleSchema, updateArticleSchema } from "./schemas";

const valid = { title: "Un titre", content: "Un contenu assez long pour un article." };

describe("article", () => {
  it("exige un titre et un contenu suffisants", () => {
    expect(createArticleSchema.safeParse(valid).success).toBe(true);
    expect(createArticleSchema.safeParse({ ...valid, title: "abc" }).success).toBe(false);
    expect(createArticleSchema.safeParse({ ...valid, content: "court" }).success).toBe(false);
  });

  it("limite les mots-clés à 15", () => {
    const tags = Array.from({ length: 16 }, (_, i) => `t${i}`);
    expect(createArticleSchema.safeParse({ ...valid, tags }).success).toBe(false);
  });

  it("mise à jour partielle et statuts prévus", () => {
    expect(updateArticleSchema.safeParse({}).success).toBe(true);
    expect(articleStatusSchema.safeParse({ status: "PUBLISHED" }).success).toBe(true);
    expect(articleStatusSchema.safeParse({ status: "DELETED" }).success).toBe(false);
  });
});
