/** Identifiant du contenu principal de chaque gabarit (`<main>`), cible du lien d'évitement. */
export const MAIN_ID = "contenu";

/** Lien d'évitement (WCAG 2.4.1) : invisible jusqu'au focus clavier, il saute les menus. */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_ID}`}
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-surface focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-primary focus:shadow-lg"
    >
      Aller au contenu
    </a>
  );
}
