/**
 * Formulaire « profil du détenteur » en modale à étapes : état, contrôle Zod par étape et corps de
 * `PATCH /detenteur/profil`. Les schémas ne transforment rien ; le corps envoyé est inchangé.
 */
import { z } from "zod";
import type { HolderProfile } from "@/lib/technologies";

export type HolderProfileValues = {
  fullName: string;
  phone: string;
  organization: string;
  holderType: string;
  country: string;
  website: string;
  function: string;
  description: string;
};

export function toHolderValues(profile: HolderProfile): HolderProfileValues {
  return {
    fullName: profile.fullName ?? "",
    phone: profile.phone ?? "",
    organization: profile.organization ?? "",
    holderType: profile.holderType ?? "",
    country: profile.country ?? "",
    website: profile.website ?? "",
    function: profile.function ?? "",
    description: profile.description ?? "",
  };
}

export const holderOrganizationSchema = z.object({
  organization: z.string().refine((value) => value.trim().length > 0, "Indiquez le nom de l'organisation."),
});

export const holderSignerSchema = z.object({
  // Vide : le nom du compte n'est pas modifié. Un seul caractère serait ignoré sans le dire.
  fullName: z.string().refine((value) => value.trim().length !== 1, "Le nom complet doit comporter au moins 2 caractères."),
});

/** Erreurs par champ d'un schéma d'étape (objet vide si l'étape est valide). */
export function holderStepErrors(schema: z.ZodTypeAny, values: HolderProfileValues): Record<string, string> {
  const result = schema.safeParse(values);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]));
}

export function holderProfilePayload(values: HolderProfileValues): Record<string, string | null> {
  const payload: Record<string, string | null> = {
    organization: values.organization,
    holderType: values.holderType || null,
    country: values.country,
    website: values.website,
    function: values.function,
    description: values.description,
    phone: values.phone,
  };
  if (values.fullName.trim().length >= 2) payload.fullName = values.fullName.trim();
  return payload;
}
