/** Logique pure du profil d'un centre de recherche (PATCH /centres-recherche/{id}). */

export interface CenterFormValues {
  name: string;
  acronym: string;
  city: string;
  province: string;
  contactEmail: string;
  description: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Erreurs par champ ; le nom n'est contrôlé que tant que le centre n'est pas vérifié (il est alors figé). */
export function validateCenterForm(values: CenterFormValues, verified: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!verified && values.name.trim().length < 2) errors.name = "Le nom du centre est obligatoire (2 caractères au moins).";
  const email = values.contactEmail.trim();
  if (email && !EMAIL_RE.test(email)) errors.contactEmail = "Adresse e-mail invalide.";
  return errors;
}

/** Charge utile identique à celle d'avant la mise en modale : le nom n'est envoyé que pour un centre non vérifié. */
export function buildCenterPayload(values: CenterFormValues, verified: boolean) {
  return {
    ...(verified ? {} : { name: values.name.trim() }),
    acronym: values.acronym.trim() || null,
    city: values.city.trim() || null,
    province: values.province.trim() || null,
    contactEmail: values.contactEmail.trim() || null,
    description: values.description.trim() || null,
  };
}
