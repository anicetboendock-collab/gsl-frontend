import { describe, expect, it } from "vitest";
import { buildCenterPayload, validateCenterForm, type CenterFormValues } from "./center-profile-logic";

const base: CenterFormValues = {
  name: " Centre de géologie ",
  acronym: "",
  city: " Lubumbashi ",
  province: "",
  contactEmail: "",
  description: "  ",
};

describe("profil du centre de recherche", () => {
  it("exige un nom tant que le centre n'est pas vérifié", () => {
    expect(validateCenterForm({ ...base, name: " a " }, false).name).toBeDefined();
    expect(validateCenterForm({ ...base, name: "" }, true).name).toBeUndefined();
  });
  it("contrôle l'e-mail de contact seulement s'il est renseigné", () => {
    expect(validateCenterForm(base, false)).toEqual({});
    expect(validateCenterForm({ ...base, contactEmail: "pas-un-mail" }, false).contactEmail).toBeDefined();
    expect(validateCenterForm({ ...base, contactEmail: "contact@centre.cd" }, false)).toEqual({});
  });
  it("n'envoie le nom que pour un centre non vérifié", () => {
    expect(buildCenterPayload(base, false).name).toBe("Centre de géologie");
    expect("name" in buildCenterPayload(base, true)).toBe(false);
  });
  it("remplace les champs vides par null", () => {
    expect(buildCenterPayload(base, true)).toEqual({
      acronym: null,
      city: "Lubumbashi",
      province: null,
      contactEmail: null,
      description: null,
    });
  });
});
