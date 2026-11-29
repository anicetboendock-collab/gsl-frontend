/**
 * Regles de format du dictionnaire des donnees (spec KYU §5), copie conforme des
 * controles du serveur (`backend/kyu/validation.py`, `api_applicant.KyuIdentityInput`)
 * pour afficher des messages en francais avant l'envoi. Le serveur reste juge.
 */

const E164 = /^\+[1-9][0-9]{7,14}$/;

/** E.164, +243 par defaut : « 081 234 5678 » -> « +243812345678 » ; null si invalide. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.trim().replace(/[\s\-.()]/g, "");
  if (digits.startsWith("00")) digits = "+" + digits.slice(2);
  if (!digits.startsWith("+")) {
    if (digits.startsWith("243")) digits = "+" + digits;
    else if (digits.startsWith("0") && digits.length === 10) digits = "+243" + digits.slice(1);
    else if (digits.length === 9) digits = "+243" + digits;
    else return null;
  }
  if (!E164.test(digits)) return null;
  if (digits.startsWith("+243") && digits.length !== 13) return null;
  return digits;
}

/** Lettres (accents compris), espaces, tirets, apostrophes ; au moins deux lettres. */
export function isValidName(value: string, min: number, max: number): boolean {
  const v = value.trim();
  if (v.length < min || v.length > max) return false;
  if (!/^[\p{L} \-'’]+$/u.test(v)) return false;
  return (v.match(/\p{L}/gu) ?? []).length >= 2;
}

/** Numero de piece normalise : majuscules, sans accents, sans espaces ni separateurs (- . /). */
export function normalizeIdNumber(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s\-./]/g, "")
    .toUpperCase();
}

export function ageOn(birth: Date, on: Date): number {
  return (
    on.getFullYear() -
    birth.getFullYear() -
    (on.getMonth() < birth.getMonth() || (on.getMonth() === birth.getMonth() && on.getDate() < birth.getDate()) ? 1 : 0)
  );
}

/** « Annee en cours » : AAAA-(AAAA+1) admise du 1er septembre AAAA au 31 decembre AAAA+1 (interpretation serveur). */
export function isCurrentAcademicYear(value: string, today = new Date()): boolean {
  const m = /^(\d{4})-(\d{4})$/.exec(value);
  if (!m) return false;
  const start = Number(m[1]);
  const end = Number(m[2]);
  if (end !== start + 1) return false;
  return today >= new Date(start, 8, 1) && today <= new Date(end, 11, 31, 23, 59, 59);
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
