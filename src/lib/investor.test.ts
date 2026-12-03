import { describe, expect, it } from "vitest";
import { INTEREST_MESSAGE_MAX, interestInitialValues, interestMessage } from "@/lib/investor";

const problem = { title: "Compteurs d'eau", guichet: { code: "GCL-MIN", name: "Mines" }, company: { name: "Nzuri" } };

describe("interestMessage", () => {
  it("cite la problématique, le guichet et l'entreprise", () => {
    expect(interestMessage(problem)).toBe("Intérêt pour la problématique « Compteurs d'eau » (GCL-MIN · Mines), publiée par Nzuri.");
  });
  it("respecte la borne du champ message", () => {
    expect(interestMessage({ ...problem, title: "x".repeat(3000) })).toHaveLength(INTEREST_MESSAGE_MAX);
  });
});

describe("interestInitialValues", () => {
  it("préremplit nom et courriel du compte, sans message hors problématique", () => {
    expect(interestInitialValues({ fullName: "Ada K.", email: "ada@exemple.cd" })).toEqual({ fullName: "Ada K.", email: "ada@exemple.cd" });
  });
  it("ajoute le message pour une problématique", () => {
    expect(interestInitialValues(null, problem)).toEqual({ message: interestMessage(problem) });
  });
});
