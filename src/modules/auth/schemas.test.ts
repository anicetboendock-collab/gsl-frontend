import { describe, expect, it } from "vitest";
import type { ZodTypeAny } from "zod";
import {
  changePasswordSchema,
  confirmPasswordResetSchema,
  loginSchema,
  mfaVerifySchema,
  registerSchema,
  requestPasswordResetSchema,
  verifyEmailSchema,
} from "./schemas";

/** Messages par defaut de zod (en anglais) : aucun ne doit atteindre l'ecran. */
const ENGLISH = /\b(invalid|required|expected|must contain|string)\b/i;

function messages(schema: ZodTypeAny, input: unknown): string[] {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.message);
}

const long = "x".repeat(300);

describe("messages des schemas d'authentification", () => {
  const cases: [string, ZodTypeAny, unknown][] = [
    ["connexion vide", loginSchema, { email: "", password: "", mfaCode: "" }],
    ["connexion sans champs", loginSchema, {}],
    ["connexion trop longue", loginSchema, { email: `${long}@a.cd`, password: long, mfaCode: "12" }],
    ["inscription sans champs", registerSchema, {}],
    [
      "inscription invalide",
      registerSchema,
      {
        email: "x",
        password: long,
        fullName: long,
        phone: "abc",
        role: "ADMIN",
        organization: long,
        organizationAcronym: long,
        holderType: "AUTRE",
        country: long,
        acceptTerms: false,
        acceptPolicies: false,
      },
    ],
    ["mot de passe oublie", requestPasswordResetSchema, { email: "" }],
    ["reinitialisation", confirmPasswordResetSchema, { token: "court" }],
    ["verification", verifyEmailSchema, {}],
    ["code TOTP", mfaVerifySchema, { code: "abc" }],
    ["changement de mot de passe", changePasswordSchema, { currentPassword: "", newPassword: "a" }],
  ];

  it.each(cases)("sont en francais : %s", (_nom, schema, input) => {
    const found = messages(schema, input);
    expect(found.length).toBeGreaterThan(0);
    for (const message of found) expect(message).not.toMatch(ENGLISH);
  });
});

describe("regles inchangees", () => {
  it("accepte les saisies valides, e-mail mis en minuscules et telephone vide ignore", () => {
    expect(loginSchema.parse({ email: "Jean@Exemple.cd", password: "a" })).toEqual({ email: "jean@exemple.cd", password: "a" });
    const values = registerSchema.parse({
      email: "jean@exemple.cd",
      password: "Ch4ng3-M0i-Svp!",
      fullName: " Jo ",
      phone: "",
      role: "COMPANY",
      holderType: "",
      acceptTerms: true,
      acceptPolicies: true,
    });
    expect(values.fullName).toBe("Jo");
    expect(values.phone).toBeUndefined();
    expect(values.holderType).toBe("");
  });

  it("garde le code TOTP facultatif a la connexion mais refuse une chaine vide", () => {
    expect(loginSchema.safeParse({ email: "a@b.cd", password: "a", mfaCode: undefined }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "a@b.cd", password: "a", mfaCode: "" }).success).toBe(false);
  });
});
