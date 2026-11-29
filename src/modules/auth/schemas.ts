import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

/**
 * GEN-02 : validation stricte cote serveur, independante de toute validation
 * cote client. Chaque champ porte une contrainte explicite (type, longueur,
 * format) ; toute donnee hors schema est rejetee avant d'atteindre la
 * logique metier.
 */

// OWASP ASVS : 12 caracteres minimum, au moins une minuscule/majuscule/chiffre.
export const passwordSchema = z
  .string()
  .min(12, "Le mot de passe doit contenir au moins 12 caracteres.")
  .max(128)
  .regex(/[a-z]/, "Le mot de passe doit contenir une minuscule.")
  .regex(/[A-Z]/, "Le mot de passe doit contenir une majuscule.")
  .regex(/[0-9]/, "Le mot de passe doit contenir un chiffre.")
  .regex(/[^a-zA-Z0-9]/, "Le mot de passe doit contenir un caractere special.")
  .openapi({
    description:
      "Au moins 12 caracteres, avec une minuscule, une majuscule, un chiffre et un caractere special.",
    example: "Ch4ng3-M0i-Svp!",
  });

export const registerSchema = z.object({
  email: z.string().email().max(255).toLowerCase().openapi({
    description: "Adresse email, utilisee comme identifiant de connexion.",
    example: "utilisateur@example.cd",
  }),
  password: passwordSchema,
  fullName: z.string().trim().min(2).max(200).openapi({ example: "Jean Mokili" }),
  // .optional() a lui seul ne tolere que `undefined`, pas la chaine vide
  // qu'un champ HTML non rempli soumet reellement via react-hook-form -
  // sans le .or(z.literal("")), un formulaire d'inscription avec le champ
  // telephone laisse vide echoue silencieusement cote client.
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{8,20}$/)
    .optional()
    .or(z.literal(""))
    .transform((v) => (v === "" ? undefined : v))
    .openapi({ description: "Numero de telephone, optionnel.", example: "+243812345678" }),
  role: z
    .enum([
      "STUDENT",
      "RESEARCHER",
      "COMPANY",
      "INVESTOR",
      "PARTNER",
      "PROFESSOR",
      "EXPERT",
      "SME",
      "PRINCIPAL",
      "TECH_HOLDER",
      "RESEARCH_CENTER",
      // Dossier v7.5 : Particuliers (fiche FE-GCL-PARTICULIER-2026 remplie ensuite dans l'espace).
      "PARTICULIER",
      // Reserve des ingenieurs (note GCL-SITE-2026-11-RIT) : fiche FE-GCL-INGENIEUR-2026 remplie ensuite dans l'espace.
      "RESERVE_ENGINEER",
      // INSTITUTION : jamais en inscription libre, comptes ouverts par l'administration sur invitation.
    ])
    .openapi({
      description:
        "Profil du compte, determine les permissions accordees (voir permissions-matrix.ts). Non modifiable ensuite via cet endpoint.",
      example: "STUDENT",
    }),
  // Detenteur de technologie : organisation (facultative) ; laboratoire : nom (obligatoire, verifie au formulaire) ;
  // invitation d'une institution : nom pre-rempli d'apres l'invitation.
  organization: z.string().trim().max(200).optional().or(z.literal("")),
  organizationAcronym: z.string().trim().max(40).optional().or(z.literal("")),
  holderType: z.enum(["INDUSTRIAL_COMPANY", "INVENTOR", "FOREIGN_RESEARCH", "TRANSFER_AGENCY"]).optional().or(z.literal("")),
  country: z.string().trim().max(100).optional().or(z.literal("")),
  // Case non pre-cochee « J'accepte les Conditions d'utilisation et la Politique de confidentialite » (verifiee aussi par l'API).
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: "Vous devez accepter les Conditions d'utilisation et la Politique de confidentialité." }),
  }),
  // Dossier v7.5 : Politique anticorruption et Politique de tolerance zero, acceptees en ligne (horodatees par l'API).
  acceptPolicies: z.literal(true, {
    errorMap: () => ({ message: "Vous devez accepter la Politique anticorruption et la Politique de tolérance zéro." }),
  }),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().email().max(255).toLowerCase(),
  password: z.string().min(1).max(128),
  mfaCode: z
    .string()
    .regex(/^[0-9]{6}$/)
    .optional()
    .openapi({
      description:
        "Code TOTP a 6 chiffres, requis uniquement si la MFA est activee sur le compte (sinon reponse 401 MFA_REQUIRED).",
      example: "123456",
    }),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const requestPasswordResetSchema = z.object({
  email: z.string().email().max(255).toLowerCase(),
});

export const confirmPasswordResetSchema = z.object({
  token: z.string().min(32).max(128).openapi({
    description: "Jeton opaque recu par email (lien de reinitialisation), a usage unique, valide 15 minutes.",
  }),
  newPassword: passwordSchema,
});

export const verifyEmailSchema = z.object({
  token: z.string().min(32).max(128).openapi({
    description: "Jeton opaque recu par email lors de l'inscription, a usage unique, valide 24 heures.",
  }),
});

export const mfaVerifySchema = z.object({
  code: z.string().regex(/^[0-9]{6}$/).openapi({
    description: "Code TOTP a 6 chiffres, genere a partir du secret fourni par POST /auth/mfa/setup.",
    example: "123456",
  }),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128).openapi({
    description: "Mot de passe actuel, requis pour confirmer l'identite avant changement.",
  }),
  newPassword: passwordSchema,
});
