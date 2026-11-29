import { cn } from "@/lib/cn";

/**
 * Langage graphique du site public, dessine pour le Programme : une famille de motifs
 * geometriques inspiree des textiles d'Afrique centrale (losanges entrelaces, zigzags,
 * chevrons, gradins), abstraite, sans figure, sans personne ni logo (dossier des contenus
 * v1.8, Partie A, correction bloquante n° 6). Tout est decoratif (`aria-hidden`) et prend
 * ses couleurs dans les jetons de la charte.
 */

/** Bande fine en zigzag : separateur de sections, haut du pied de page, bas des bandeaux. */
export function PatternStrip({ className }: { className?: string }) {
  return <div aria-hidden className={cn("motif-zigzag pattern-strip w-full text-mark", className)} />;
}

/**
 * Trame de losanges entrelaces, estompee vers un coin : coins des bandeaux sombres et des encarts.
 * `corner` indique le coin d'ou part la trame.
 */
export function LatticeCorner({
  className,
  corner = "top-right",
}: {
  className?: string;
  corner?: "top-right" | "bottom-right" | "top-left" | "bottom-left";
}) {
  const position = {
    "top-right": "right-0 top-0 [mask-image:radial-gradient(circle_at_top_right,#000_0%,transparent_70%)]",
    "bottom-right": "bottom-0 right-0 [mask-image:radial-gradient(circle_at_bottom_right,#000_0%,transparent_70%)]",
    "top-left": "left-0 top-0 [mask-image:radial-gradient(circle_at_top_left,#000_0%,transparent_70%)]",
    "bottom-left": "bottom-0 left-0 [mask-image:radial-gradient(circle_at_bottom_left,#000_0%,transparent_70%)]",
  }[corner];
  return (
    <div aria-hidden className={cn("pointer-events-none absolute h-72 w-72", position, className)}>
      <div className="motif-lattice h-full w-full" />
    </div>
  );
}

/** Losange plein : puce des listes et petits reperes. */
export function Diamond({ className }: { className?: string }) {
  return <span aria-hidden className={cn("inline-block h-2 w-2 rotate-45 rounded-[1px] bg-dot", className)} />;
}

// Teintes du logo officiel (dossier v3.1) sur le panneau bleu logo : jaune, rouge, blanc et bleu clair
// (teintes 200/300 du bleu logo, seules lisibles sur le bleu).
const ART_PALETTES = [
  { main: "stroke-sun", mainFill: "fill-flame", band: "stroke-primary-200", soft: "fill-sun" },
  { main: "stroke-white", mainFill: "fill-sun", band: "stroke-primary-200", soft: "fill-sun" },
  { main: "stroke-flame", mainFill: "fill-sun", band: "stroke-primary-200", soft: "fill-white" },
  { main: "stroke-sun", mainFill: "fill-white", band: "stroke-flame", soft: "fill-sun" },
] as const;

/**
 * Panneau graphique des bandeaux de page : treillis de losanges, gradins concentriques,
 * bande en zigzag et triangles. Quatre variantes de couleurs et de composition, choisies
 * par page, pour que chaque fiche ait sa propre « etoffe ».
 */
export function HeroArt({ className, variant = 0 }: { className?: string; variant?: number }) {
  const v = Math.abs(variant) % ART_PALETTES.length;
  const p = ART_PALETTES[v]!;
  // Centre du motif principal, decale selon la variante.
  const cx = [300, 250, 320, 230][v]!;
  const cy = [240, 260, 220, 250][v]!;
  const radii = [190, 150, 110, 70];
  const diamond = (r: number, x = cx, y = cy) => `M${x} ${y - r} L${x + r} ${y} L${x} ${y + r} L${x - r} ${y} Z`;
  const zigzag = Array.from({ length: 11 }, (_, i) => `${i * 56 - 20} ${i % 2 === 0 ? 470 : 430}`).join(" L");

  return (
    <svg aria-hidden className={className} viewBox="0 0 480 560" preserveAspectRatio="xMidYMid slice" fill="none">
      <rect width="480" height="560" className="fill-ink" />
      {/* Treillis diagonal : losanges continus de 60 px */}
      <g className="stroke-ink-foreground" strokeOpacity="0.07" strokeWidth="1.5">
        {Array.from({ length: 18 }, (_, i) => (
          <path key={`a${i}`} d={`M${i * 60 - 560} 0 L${i * 60} 560`} />
        ))}
        {Array.from({ length: 18 }, (_, i) => (
          <path key={`b${i}`} d={`M${i * 60} 0 L${i * 60 - 560} 560`} />
        ))}
      </g>
      {/* Gradins concentriques (losanges emboites) */}
      {radii.map((r, i) => (
        <path
          key={r}
          d={diamond(r)}
          className={i % 2 === 0 ? p.main : "stroke-ink-foreground"}
          strokeOpacity={i % 2 === 0 ? 1 : 0.35}
          strokeWidth={i === 0 ? 10 : i % 2 === 0 ? 7 : 3}
          strokeLinejoin="miter"
        />
      ))}
      <path d={diamond(34)} className={p.mainFill} />
      <path d={diamond(12)} className="fill-ink" />
      {/* Losange entrelace, decale : un liseré couleur encre « tisse » le croisement */}
      <path d={diamond(78, cx - 150, cy + 150)} className="stroke-ink" strokeWidth="18" />
      <path d={diamond(78, cx - 150, cy + 150)} className={p.main} strokeWidth="6" />
      {/* Bande en zigzag */}
      <path d={`M${zigzag}`} className={p.band} strokeWidth="14" strokeLinejoin="miter" />
      <path d={`M${zigzag}`} transform="translate(0 34)" className="stroke-ink-foreground" strokeOpacity="0.35" strokeWidth="3" />
      {/* Rangee de triangles */}
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={`t${i}`}
          d={`M${i * 28 + 24} 64 l12 -20 l12 20 Z`}
          className={i % 3 === 0 ? p.soft : "fill-ink-foreground"}
          fillOpacity={i % 3 === 0 ? 0.95 : 0.3}
        />
      ))}
      {/* Points */}
      {Array.from({ length: 5 }, (_, i) => (
        <circle key={`d${i}`} cx={420} cy={360 + i * 22} r="3" className="fill-ink-foreground" fillOpacity="0.45" />
      ))}
    </svg>
  );
}

/**
 * Pictogrammes « industriels » des etapes Comment ca marche, construits sur la meme geometrie :
 * besoin (cible en losange), solution (losanges entrelaces), validation (losange et chevron),
 * marche (gradins).
 */
export function StepPictogram({ kind, className }: { kind: 0 | 1 | 2 | 3; className?: string }) {
  return (
    <svg
      aria-hidden
      className={className}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinejoin="miter"
    >
      {kind === 0 && (
        <>
          <path d="M24 4 44 24 24 44 4 24Z" />
          <path d="M24 13 35 24 24 35 13 24Z" strokeOpacity="0.55" />
          <path d="M24 19.5 28.5 24 24 28.5 19.5 24Z" fill="currentColor" />
        </>
      )}
      {kind === 1 && (
        <>
          <path d="M17 9 32 24 17 39 2 24Z" />
          <path d="M31 9 46 24 31 39 16 24Z" />
          <path d="M24 17 31 24 24 31 17 24Z" fill="currentColor" stroke="none" />
        </>
      )}
      {kind === 2 && (
        <>
          <path d="M24 4 44 24 24 44 4 24Z" />
          <path d="M15 24.5 21.5 31 33.5 19" strokeWidth="3" strokeLinecap="square" />
        </>
      )}
      {kind === 3 && (
        <>
          <path d="M4 42h40" />
          <path d="M8 42V33h8v-8h16v8h8v9" />
          <path d="M16 25v-7h16v7" strokeOpacity="0.55" />
          <path d="M24 5 28.5 9.5 24 14 19.5 9.5Z" fill="currentColor" />
        </>
      )}
    </svg>
  );
}
