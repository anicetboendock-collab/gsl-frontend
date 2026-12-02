import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

/**
 * GEN-02 : validation stricte cote serveur, independante de toute validation
 * cote client. Chaque champ porte une contrainte explicite (type, longueur,
 * format) ; toute donnee hors schema est rejetee avant d'atteindre la
 * logique metier.
 */

// Messages en francais : les regles (types, longueurs, formats) restent celles ci-dessus.
const texte = (requis: string) => ({ required_error: requis, invalid_type_error: requis });
const tropLong = (max: number) => `${max} caractères au plus.`;

const EMAIL_INVALIDE = "Saisissez une adresse e-mail valide (par exemple nom@domaine.cd).";
const emailSchema = z.string(texte("Saisissez votre adresse e-mail.")).email(EMAIL_INVALIDE).max(255, tropLong(255)).toLowerCase();
const CODE_INVALIDE = "Saisissez le code à 6 chiffres de votre application d'authentification.";
const totpSchema = z.string(texte(CODE_INVALIDE)).regex(/^[0-9]{6}$/, CODE_INVALIDE);
const LIEN_INVALIDE = "Ce lien est incomplet ou invalide.";
const tokenSchema = z.string(texte(LIEN_INVALIDE)).min(32, LIEN_INVALIDE).max(128, LIEN_INVALIDE);

/** Champ facultatif : texte borne, ou chaine vide laissee par un champ non rempli. */
const texteFacultatif = (max: number) =>
  z.string(texte("Valeur invalide.")).trim().max(max, tropLong(max)).optional().or(z.literal(""));

// OWASP ASVS : 12 caracteres minimum, au moins une minuscule/majuscule/chiffre.
export const passwordSchema = z
  .string(texte("Saisissez un mot de passe."))
  .min(12, "Le mot de passe doit contenir au moins 12 caractères.")
  .max(128, tropLong(128))
  .regex(/[a-z]/, "Le mot de passe doit contenir une minuscule.")
  .regex(/[A-Z]/, "Le mot de passe doit contenir une majuscule.")
  .regex(/[0-9]/, "Le mot de passe doit contenir un chiffre.")
  .regex(/[^a-zA-Z0-9]/, "Le mot de passe doit contenir un caractère spécial.")
  .openapi({
    description:
      "Au moins 12 caracteres, avec une minuscule, une majuscule, un chiffre et un caractere special.",
    example: "Ch4ng3-M0i-Svp!",
  });

export const registerSchema = z.object({
  email: emailSchema.openapi({
    description: "Adresse email, utilisee comme identifiant de connexion.",
    example: "utilisateur@example.cd",
  }),
  password: passwordSchema,
  fullName: z
    .string(texte("Saisissez votre nom complet."))
    .trim()
    .min(2, "Saisissez votre nom complet (2 caractères au moins).")
    .max(200, tropLong(200))
    .openapi({ example: "Jean Mokili" }),
  // .optional() a lui seul ne tolere que `undefined`, pas la chaine vide
  // qu'un champ HTML non rempli soumet reellement via react-hook-form -
  // sans le .or(z.literal("")), un formulaire d'inscription avec le champ
  // telephone laisse vide echoue silencieusement cote client.
  phone: z
    .string(texte("Numéro de téléphone invalide."))
    .trim()
    .regex(/^\+?[0-9\s-]{8,20}$/, "Numéro de téléphone invalide : 8 à 20 chiffres, espaces ou tirets, avec un + facultatif au début.")
    .optional()
    .or(z.literal(""))
    .transform((v) => (v === "" ? undefined : v))
    .openapi({ description: "Numero de telephone, optionnel.", example: "+243812345678" }),
  role: z
    .enum(
      [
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
      ],
      { errorMap: () => ({ message: "Choisissez votre profil." }) },
    )
    .openapi({
      description:
        "Profil du compte, determine les permissions accordees (voir permissions-matrix.ts). Non modifiable ensuite via cet endpoint.",
      example: "STUDENT",
    }),
  // Detenteur de technologie : organisation (facultative) ; laboratoire : nom (obligatoire, verifie au formulaire) ;
  // invitation d'une institution : nom pre-rempli d'apres l'invitation.
  organization: texteFacultatif(200),
  organizationAcronym: texteFacultatif(40),
  holderType: z.union(
    [z.enum(["INDUSTRIAL_COMPANY", "INVENTOR", "FOREIGN_RESEARCH", "TRANSFER_AGENCY"]).optional(), z.literal("")],
    { errorMap: () => ({ message: "Choisissez un type d'organisation dans la liste." }) },
  ),
  country: texteFacultatif(100),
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
  email: emailSchema,
  password: z.string(texte("Saisissez votre mot de passe.")).min(1, "Saisissez votre mot de passe.").max(128, tropLong(128)),
  mfaCode: totpSchema
    .optional()
    .openapi({
      description:
        "Code TOTP a 6 chiffres, requis uniquement si la MFA est activee sur le compte (sinon reponse 401 MFA_REQUIRED).",
      example: "123456",
    }),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const requestPasswordResetSchema = z.object({
  email: emailSchema,
});

export const confirmPasswordResetSchema = z.object({
  token: tokenSchema.openapi({
    description: "Jeton opaque recu par email (lien de reinitialisation), a usage unique, valide 15 minutes.",
  }),
  newPassword: passwordSchema,
});

export const verifyEmailSchema = z.object({
  token: tokenSchema.openapi({
    description: "Jeton opaque recu par email lors de l'inscription, a usage unique, valide 24 heures.",
  }),
});

export const mfaVerifySchema = z.object({
  code: totpSchema.openapi({
    description: "Code TOTP a 6 chiffres, genere a partir du secret fourni par POST /auth/mfa/setup.",
    example: "123456",
  }),
});

export const changePasswordSchema = z.object({
  currentPassword: z
    .string(texte("Saisissez votre mot de passe actuel."))
    .min(1, "Saisissez votre mot de passe actuel.")
    .max(128, tropLong(128))
    .openapi({
      description: "Mot de passe actuel, requis pour confirmer l'identite avant changement.",
    }),
  newPassword: passwordSchema,
});
