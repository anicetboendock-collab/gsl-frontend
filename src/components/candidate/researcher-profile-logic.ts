/** Logique pure du profil chercheur (PATCH /auth/profil-chercheur) : format ORCID, domaines, charge utile. */

export const ORCID_RE = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;
export const MAX_RESEARCH_DOMAINS = 15;

export interface ResearcherFormValues {
  institution: string;
  grade: string;
  highestDegree: string;
  domains: string;
  orcid: string;
  years: string;
  bio: string;
}

export function isOrcidInvalid(orcid: string): boolean {
  const value = orcid.trim();
  return value !== "" && !ORCID_RE.test(value);
}

export function parseDomains(raw: string): string[] {
  return raw
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean);
}

/** Années d'expérience : vide accepté, sinon entier entre 0 et 70. */
export function isYearsInvalid(years: string): boolean {
  if (years.trim() === "") return false;
  const n = Number(years);
  return !Number.isInteger(n) || n < 0 || n > 70;
}

/** Erreurs par étape (clé = champ), vide si l'étape est valide. */
export function validateResearcherStep(step: "affiliation" | "parcours" | "presentation", v: ResearcherFormValues) {
  const errors: Record<string, string> = {};
  if (step === "parcours") {
    if (isOrcidInvalid(v.orcid)) errors.orcid = "Format attendu : 0000-0000-0000-0000.";
    if (isYearsInvalid(v.years)) errors.years = "Indiquez un nombre entier d'années entre 0 et 70.";
  }
  if (step === "presentation") {
    if (parseDomains(v.domains).length > MAX_RESEARCH_DOMAINS) {
      errors.domains = `${MAX_RESEARCH_DOMAINS} domaines au plus.`;
    }
  }
  return errors;
}

/** Charge utile envoyée telle quelle à l'API (mêmes clés qu'avant la mise en modale). */
export function buildResearcherPayload(v: ResearcherFormValues, centerId: string | null) {
  const domains = parseDomains(v.domains);
  return {
    institution: v.institution.trim() || null,
    researchCenterId: centerId,
    grade: v.grade || null,
    highestDegree: v.highestDegree || null,
    researchDomains: domains.length ? domains : null,
    orcid: v.orcid.trim() || null,
    yearsOfExperience: v.years === "" ? null : Number(v.years),
    bio: v.bio.trim() || null,
  };
}
