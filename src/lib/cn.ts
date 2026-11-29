import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * Fusion de classes Tailwind utilisee dans tous les composants UI : clsx gere
 * les classes conditionnelles/tableaux, twMerge resout les conflits de
 * variantes (ex: `p-2` puis `p-4` passe en props) en ne gardant que la
 * derniere, contrairement a une simple concatenation de chaines.
 *
 * Les tailles d'affichage de la charte (`text-display-*`, tailwind.config.ts) sont
 * declarees comme tailles de police : sans cela, twMerge les prendrait pour des
 * couleurs de texte et les supprimerait au profit de `text-foreground`.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["display-xl", "display-lg", "display-md", "display-sm"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
