import { describe, expect, it } from "vitest";
import {
  holderOrganizationSchema,
  holderProfilePayload,
  holderSignerSchema,
  holderStepErrors,
  toHolderValues,
} from "@/lib/holder-forms";

const profile = {
  id: "h1",
  userId: "u1",
  organization: " Procédés Andins ",
  holderType: null,
  country: null,
  website: null,
  function: null,
  description: null,
  fullName: "  Ada K.  ",
  email: "ada@exemple.cd",
  phone: null,
};

describe("holderProfilePayload", () => {
  it("garde les valeurs telles quelles, type vide à null, nom rogné comme avant", () => {
    expect(holderProfilePayload(toHolderValues(profile))).toEqual({
      organization: " Procédés Andins ",
      holderType: null,
      country: "",
      website: "",
      function: "",
      description: "",
      phone: "",
      fullName: "Ada K.",
    });
  });
  it("n'envoie pas un nom vide", () => {
    expect(holderProfilePayload({ ...toHolderValues(profile), fullName: " " })).not.toHaveProperty("fullName");
  });
});

describe("contrôle par étape", () => {
  it("exige le nom de l'organisation", () => {
    expect(holderStepErrors(holderOrganizationSchema, { ...toHolderValues(profile), organization: "  " })).toHaveProperty("organization");
    expect(holderStepErrors(holderOrganizationSchema, toHolderValues(profile))).toEqual({});
  });
  it("signale un nom d'un seul caractère mais accepte un nom vide", () => {
    expect(holderStepErrors(holderSignerSchema, { ...toHolderValues(profile), fullName: "A" })).toHaveProperty("fullName");
    expect(holderStepErrors(holderSignerSchema, { ...toHolderValues(profile), fullName: "" })).toEqual({});
  });
});
