import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import {
  Attestation,
  CarteRdc,
  Chaine,
  Communaute,
  Engrenages,
  Femmes,
  Sante,
  Triade,
} from "@/components/public/visuels/dessins";

/**
 * Illustrations décoratives des espaces vides du site public (colonne de titre des sections en deux colonnes,
 * marges des pages étroites). Composants serveur : aucun JavaScript envoyé au navigateur.
 *
 * Toujours décoratives : `aria-hidden`, aucun texte lu, `pointer-events: none`, masquées à l'impression et sous
 * 1024 px (sur téléphone, la colonne vide n'existe pas : rien n'est ajouté au fil de lecture). Elles ne prennent pas
 * de place dans une colonne qui en manque : à placer seulement là où la colonne voisine est plus haute.
 */

export type IllustrationName =
  | "carte-rdc"
  | "carte-rdc-villes"
  | "chaine"
  | "triade"
  | "engrenages"
  | "attestation"
  | "sante"
  | "communaute"
  | "femmes";

function Drawing({ name, villes }: { name: IllustrationName; villes?: readonly string[] }) {
  switch (name) {
    case "carte-rdc":
      return <CarteRdc />;
    case "carte-rdc-villes":
      return <CarteRdc villes seulement={villes} />;
    case "chaine":
      return <Chaine />;
    case "triade":
      return <Triade />;
    case "engrenages":
      return <Engrenages />;
    case "attestation":
      return <Attestation />;
    case "sante":
      return <Sante />;
    case "communaute":
      return <Communaute />;
    case "femmes":
      return <Femmes />;
  }
}

/**
 * Illustration de colonne : sous le titre d'une `Section` en deux colonnes (prop `illustration`), ou en marge d'une
 * page étroite. Trait en bleu logo (bleu clair en mode sombre, blanc dans un bandeau bleu), opacité réglable.
 */
export function SideIllustration({
  name,
  opacity = 0.7,
  className,
  villes,
}: {
  name: IllustrationName;
  /** Opacité de l'ensemble (0 à 1) : 0.5 à 0.8 selon la densité du dessin. */
  opacity?: number;
  className?: string;
  /** `carte-rdc-villes` : villes à afficher (par défaut Kinshasa, Kolwezi et Lubumbashi). */
  villes?: readonly string[];
}) {
  return (
    <div
      aria-hidden
      data-illustration={name}
      className={cn(
        "pointer-events-none mt-12 hidden w-full max-w-[16rem] select-none text-heading lg:block print:hidden [&_svg]:block [&_svg]:h-auto [&_svg]:w-full",
        className,
      )}
      style={{ opacity } as CSSProperties}
    >
      <Drawing name={name} villes={villes} />
    </div>
  );
}

/**
 * Filigrane : grand dessin très pâle en fond de section (prop `watermark` de `Section`), découpé par la section,
 * hors du flux (aucun décalage). Opacité par défaut 0.06 : le contraste du texte posé dessus reste celui de la charte
 * (WCAG AA vérifié au pire point, trait plein sous le texte).
 */
export function Watermark({
  name,
  opacity = 0.06,
  className,
}: {
  name: IllustrationName;
  opacity?: number;
  /** Position et taille du dessin dans la section (par défaut : à droite, centré verticalement). */
  className?: string;
}) {
  return (
    <div
      aria-hidden
      data-illustration={name}
      className="pointer-events-none absolute inset-0 hidden select-none overflow-hidden text-heading lg:block print:hidden"
    >
      <div
        className={cn(
          "absolute -right-12 top-1/2 w-[34rem] -translate-y-1/2 [&_svg]:block [&_svg]:h-auto [&_svg]:w-full",
          className,
        )}
        style={{ opacity } as CSSProperties}
      >
        <Drawing name={name} />
      </div>
    </div>
  );
}
