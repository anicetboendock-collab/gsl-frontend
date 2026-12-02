/**
 * Motif obligatoire pour les décisions refusantes ou irréversibles de l'administration (clôture, refus, rejet).
 * Logique pure : les composants l'appellent, les tests la couvrent.
 */

export const MOTIF_MIN_LENGTH = 10;
export const MOTIF_MAX_LENGTH = 1000;

/** Message d'erreur en clair, ou `null` si le motif est acceptable. */
export function motifError(value: string, min: number = MOTIF_MIN_LENGTH): string | null {
  const text = value.trim();
  if (text.length === 0) return "Indiquez le motif de cette décision.";
  if (text.length < min) return `Le motif doit comporter au moins ${min} caractères (${text.length} saisis).`;
  if (text.length > MOTIF_MAX_LENGTH) return `Le motif ne peut pas dépasser ${MOTIF_MAX_LENGTH} caractères.`;
  return null;
}

/**
 * Ajoute le motif à la fin des notes internes, avec la date et le libellé de l'action. Les notes existantes sont
 * conservées telles quelles : on ne fait que compléter un champ existant, le contrat de l'API ne change pas.
 */
export function appendMotifToNotes(notes: string, action: string, motif: string, date: Date = new Date()): string {
  const day = date.toISOString().slice(0, 10);
  const line = `[${day}] ${action} : ${motif.trim()}`;
  const base = notes.trimEnd();
  return base ? `${base}\n${line}` : line;
}
