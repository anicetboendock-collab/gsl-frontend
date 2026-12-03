/** Remonte en haut de page : défilement doux, sauf si la personne a demandé moins de mouvement. */
export function scrollToTop() {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
}
