/**
 * Convertit un texte libre (nom de guichet, titre d'article, ...) en slug URL.
 * `normalize("NFD")` decompose les caracteres accentues (ex: e + accent
 * combinant) pour que le regex suivant puisse les supprimer explicitement :
 * un simple `toLowerCase()` seul laisserait passer les accents.
 */
export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // supprime les diacritiques isoles par la decomposition NFD
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
