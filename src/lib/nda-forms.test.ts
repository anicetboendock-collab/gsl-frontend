import { describe, expect, it } from "vitest";
import { ndaTextSchema } from "@/lib/nda-forms";

describe("ndaTextSchema", () => {
  const body = "x".repeat(50);

  it("accepte un titre de 5 caractères et un texte de 50 caractères au moins", () => {
    expect(ndaTextSchema.safeParse({ title: "Titre", body }).success).toBe(true);
  });

  it("refuse un titre ou un texte trop courts, espaces de bord non comptés", () => {
    expect(ndaTextSchema.safeParse({ title: "  abc  ", body }).success).toBe(false);
    expect(ndaTextSchema.safeParse({ title: "Titre", body: ` ${"x".repeat(49)} ` }).success).toBe(false);
  });

  it("ne transforme pas le texte saisi", () => {
    expect(ndaTextSchema.parse({ title: " Titre ", body }).title).toBe(" Titre ");
  });
});
