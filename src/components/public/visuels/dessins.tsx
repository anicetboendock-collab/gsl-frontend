import type { ReactNode } from "react";
import { RDC_CITIES, RDC_COUNTRY, RDC_HEIGHT, RDC_LAKES, RDC_RIVERS, RDC_VIEWBOX, RDC_WIDTH } from "@/components/public/visuels/carte-rdc-data";

/**
 * Dessins au trait des illustrations du site public (demande du client du 19 novembre 2026 : « des illustrations
 * de mon contexte dans les espaces vides, comme des filigranes, sans saturer le visuel »).
 *
 * Règles : SVG en ligne rendus côté serveur (aucun JavaScript client), décoratifs (`aria-hidden` posé par
 * `Illustration`), trait en `currentColor` (le conteneur choisit le jeton : bleu logo sur fond clair, bleu clair en
 * mode sombre, blanc dans les bandeaux bleus), accents en jaune et rouge du logo (`fill-sun`, `fill-flame`), aucune
 * donnée chiffrée, aucun texte sauf les noms de villes réelles de la carte, aucun logo, aucune personne
 * identifiable (silhouettes abstraites seulement, dossier v1.8, correction n° 6).
 */

const LINE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** Cercle d'étape : disque très clair et contour. */
function Node({ x, y, r = 28, children, scale = 1 }: { x: number; y: number; r?: number; children: ReactNode; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} className="fill-current" fillOpacity={0.05} />
      <circle r={r} />
      <g transform={scale === 1 ? undefined : `scale(${scale})`} strokeWidth={1.75 / scale}>
        {children}
      </g>
    </g>
  );
}

// --- Carte de la RDC ------------------------------------------------------------------------------------------

/**
 * Libellés des villes (unités du cadre de la carte) : Kinshasa à droite du point, Kolwezi à gauche (ancré à la fin,
 * marge de 18), Lubumbashi à droite, hors du pays (la frontière passe vers x = 504 à cette latitude). Le cadre de la
 * variante avec villes est élargi de `LABEL_MARGIN` à droite pour contenir ce dernier nom en entier. Chaque nom porte un
 * liseré couleur du fond (`paint-order: stroke`) qui le détache du contour et des cours d'eau.
 */
const CITY_LABELS: Record<string, { dx: number; dy: number; anchor: "start" | "end" }> = {
  Kinshasa: { dx: 18, dy: 9, anchor: "start" },
  Kolwezi: { dx: -18, dy: 9, anchor: "end" },
  Lubumbashi: { dx: 52, dy: 9, anchor: "start" },
};
const LABEL_MARGIN = 100;

/**
 * Contour exact du pays (Natural Earth, domaine public), lacs et grands cours d'eau ; en option, repères des villes
 * où le Programme agit (agenda : Kinshasa, Kolwezi, Lubumbashi) avec leur nom. Pas de limites de provinces :
 * Natural Earth n'a pas le découpage actuel en 26 provinces (scripts/generer-carte-rdc.py).
 */
export function CarteRdc({
  villes = false,
  noms = true,
  seulement,
}: {
  villes?: boolean;
  noms?: boolean;
  /** Restreint les repères à certaines villes (ex. sites du Bootcamp Elle Fournit : Kolwezi et Kinshasa). */
  seulement?: readonly string[];
}) {
  const cities = seulement ? RDC_CITIES.filter((c) => seulement.includes(c.name)) : RDC_CITIES;
  const wide = villes && noms && cities.some((c) => c.name === "Lubumbashi");
  const viewBox = wide ? `0 0 ${RDC_WIDTH + LABEL_MARGIN} ${RDC_HEIGHT}` : RDC_VIEWBOX;
  return (
    <svg viewBox={viewBox} {...LINE}>
      <path d={RDC_COUNTRY} className="fill-current" fillOpacity={0.05} stroke="none" />
      <path d={RDC_LAKES} className="fill-current" fillOpacity={0.18} stroke="none" />
      <path d={RDC_RIVERS} strokeOpacity={0.45} strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
      <path d={RDC_COUNTRY} strokeWidth={1.75} vectorEffect="non-scaling-stroke" />
      {villes &&
        cities.map((city) => (
          <g key={city.name}>
            <circle cx={city.x} cy={city.y} r={13} className="fill-sun" fillOpacity={0.45} stroke="none" />
            <circle cx={city.x} cy={city.y} r={6} className="fill-flame" stroke="none" />
          </g>
        ))}
      {villes &&
        noms &&
        cities.map((city) => {
          const label = CITY_LABELS[city.name] ?? { dx: 18, dy: 9, anchor: "start" as const };
          return (
            <text
              key={city.name}
              x={city.x + label.dx}
              y={city.y + label.dy}
              textAnchor={label.anchor}
              className="fill-current font-sans"
              stroke="hsl(var(--background))"
              strokeWidth={8}
              strokeLinejoin="round"
              paintOrder="stroke"
              fontSize={26}
              fontWeight={600}
              letterSpacing={0.5}
            >
              {city.name}
            </text>
          );
        })}
    </svg>
  );
}

// --- Chaîne d'approvisionnement : mine, usine, MPME, acheteur ---------------------------------------------------

export function Chaine() {
  return (
    <svg viewBox="0 0 240 260" {...LINE}>
      {/* Flux pointillé entre les étapes, avec flèches */}
      <g strokeDasharray="0.5 6" strokeWidth={2.25} strokeOpacity={0.7}>
        <path d="M87 57 C112 62 132 70 153 82" />
        <path d="M156 106 C132 118 108 132 84 146" />
        <path d="M86 171 C110 180 132 190 154 201" />
      </g>
      <g strokeOpacity={0.7}>
        <path d="M145.7 83.8 L153.7 82.4 L148.5 76.2" />
        <path d="M88.5 139.2 L84.4 146.2 L92.5 146.2" />
        <path d="M146 202 L154 201 L149.2 194.5" />
      </g>
      <circle cx="120" cy="66" r="3.5" className="fill-sun" stroke="none" />
      <circle cx="120" cy="126" r="3.5" className="fill-sun" stroke="none" />
      <circle cx="120" cy="186" r="3.5" className="fill-flame" stroke="none" />

      {/* Mine : chevalement */}
      <Node x={60} y={48}>
        <path d="M-12 13 L-5 -8 M12 13 L5 -8 M-5 -8 H5 M-8.5 3 H8.5" />
        <circle cx="0" cy="-12" r="3.5" />
        <path d="M0 -8.5 V8" strokeOpacity={0.6} />
        <path d="M-16 13 H16" />
      </Node>
      {/* Usine : toits en sheds et cheminée */}
      <Node x={180} y={92}>
        <path d="M-14 13 V-1 L-7 -6 V-1 L0 -6 V-1 L7 -6 V13" />
        <path d="M7 13 H13 V-14 H9 V-4" />
        <rect x="-10" y="3" width="4" height="4" />
        <rect x="-2" y="3" width="4" height="4" />
        <path d="M11 -17 C13 -19 15 -18 17 -21" strokeOpacity={0.5} />
        <path d="M-16 13 H16" />
      </Node>
      {/* MPME : atelier ou boutique avec auvent */}
      <Node x={60} y={160}>
        <path d="M-12 13 V-2 M12 13 V-2" />
        <path d="M-15 -2 L-12 -11 H12 L15 -2 Z" />
        <path d="M-15 -2 q2.5 4 5 0 q2.5 4 5 0 q2.5 4 5 0 q2.5 4 5 0 q2.5 4 5 0 q2.5 4 5 0" />
        <rect x="-4" y="4" width="8" height="9" />
        <path d="M-16 13 H16" />
      </Node>
      {/* Acheteur : grand donneur d'ordre, commande validée */}
      <Node x={180} y={212}>
        <rect x="-11" y="-13" width="14" height="26" />
        <path d="M3 -3 H12 V13" />
        <path d="M-7 -8 H-1 M-7 -3 H-1 M-7 2 H-1 M-7 7 H-1" strokeOpacity={0.55} />
        <path d="M-16 13 H16" />
        <circle cx="10" cy="-12" r="6" className="fill-sun" stroke="none" />
        <path d="M7 -12 L9.2 -9.8 L13 -14" className="stroke-accent-foreground" strokeWidth={1.6} />
      </Node>
    </svg>
  );
}

// --- Triade de la recherche : étudiant, encadreur, laboratoire ---------------------------------------------------

export function Triade() {
  return (
    <svg viewBox="0 0 240 240" {...LINE}>
      <g strokeOpacity={0.45}>
        <path d="M105.5 72.3 L60.5 153.7" />
        <path d="M134.5 72.3 L179.5 153.7" />
        <path d="M76 180 H164" />
      </g>
      {/* Cœur de la triade : losanges emboîtés du langage graphique du site */}
      <path d="M120 113 L142 135 L120 157 L98 135 Z" strokeOpacity={0.6} />
      <path d="M120 126 L129 135 L120 144 L111 135 Z" className="fill-sun" stroke="none" />
      <circle cx="83" cy="113" r="3.5" className="fill-flame" stroke="none" />
      <circle cx="157" cy="113" r="3.5" className="fill-flame" stroke="none" />
      <circle cx="120" cy="180" r="3.5" className="fill-flame" stroke="none" />

      {/* Étudiant : toque */}
      <Node x={120} y={46} r={30} scale={1.1}>
        <path d="M-15 -4 L0 -11 L15 -4 L0 3 Z" />
        <path d="M-9 -0.5 V7 C-9 11 9 11 9 7 V-0.5" />
        <path d="M15 -4 V6" />
        <circle cx="15" cy="8" r="1.8" className="fill-current" stroke="none" />
      </Node>
      {/* Encadreur : livre ouvert */}
      <Node x={46} y={180} r={30} scale={1.1}>
        <path d="M0 -7 C-4 -10 -10 -10 -15 -8 V10 C-10 8 -4 8 0 11 C4 8 10 8 15 10 V-8 C10 -10 4 -10 0 -7 Z" />
        <path d="M0 -7 V11" />
        <path d="M-11 -3 C-8 -4 -5 -4 -3 -3 M-11 2 C-8 1 -5 1 -3 2 M3 -3 C5 -4 8 -4 11 -3 M3 2 C5 1 8 1 11 2" strokeOpacity={0.55} />
      </Node>
      {/* Laboratoire : fiole */}
      <Node x={194} y={180} r={30} scale={1.1}>
        <path d="M-8.5 5 H8.5 L11 10 Q12 12 9.5 12 H-9.5 Q-12 12 -11 10 Z" className="fill-sun" fillOpacity={0.6} stroke="none" />
        <path d="M-5 -14 H5 M-3 -14 V-4 L-12 10 Q-13.5 13 -10 13 H10 Q13.5 13 12 10 L3 -4 V-14" />
        <circle cx="1" cy="0" r="1.3" />
        <circle cx="-2.5" cy="-4" r="1" />
      </Node>
    </svg>
  );
}

// --- Engrenages : l'industrie ------------------------------------------------------------------------------------

/** Contour d'engrenage : `teeth` dents trapézoïdales entre les rayons `r - depth` et `r`. */
function gearPath(cx: number, cy: number, r: number, teeth: number, depth: number, phase = 0): string {
  const inner = r - depth;
  const step = (Math.PI * 2) / teeth;
  const pts: string[] = [];
  for (let i = 0; i < teeth; i += 1) {
    const a = phase + i * step;
    const angles: [number, number][] = [
      [a, inner],
      [a + step * 0.12, r],
      [a + step * 0.42, r],
      [a + step * 0.54, inner],
    ];
    for (const [ang, rad] of angles) {
      pts.push(`${(cx + rad * Math.cos(ang)).toFixed(1)} ${(cy + rad * Math.sin(ang)).toFixed(1)}`);
    }
  }
  return `M${pts.join(" L")}Z`;
}

export function Engrenages() {
  return (
    <svg viewBox="0 0 240 240" {...LINE}>
      <path d={gearPath(100, 124, 62, 12, 9)} className="fill-current" fillOpacity={0.05} />
      <path d={gearPath(100, 124, 62, 12, 9)} />
      <circle cx="100" cy="124" r="40" strokeOpacity={0.4} />
      <circle cx="100" cy="124" r="16" />
      <path d="M100 116 L108 124 L100 132 L92 124 Z" className="fill-flame" stroke="none" />

      <path d={gearPath(170, 70, 34, 8, 7, 0.2)} />
      <circle cx="170" cy="70" r="10" />
      <circle cx="170" cy="70" r="4" className="fill-sun" stroke="none" />

      <path d={gearPath(174, 172, 24, 7, 6, 0.4)} strokeOpacity={0.75} />
      <circle cx="174" cy="172" r="7" strokeOpacity={0.75} />

      {/* Repères discrets */}
      <path d="M28 214 H212" strokeOpacity={0.35} />
      <circle cx="40" cy="44" r="3.5" className="fill-sun" stroke="none" />
      <circle cx="210" cy="124" r="3" className="fill-flame" stroke="none" />
    </svg>
  );
}

// --- Documents et attestation vérifiable ---------------------------------------------------------------------------

/** Modules d'un pseudo-QR décoratif (non décodable), grille de 4 unités. */
const QR_MODULES: [number, number][] = [
  [92, 146], [100, 150], [96, 158], [92, 166], [100, 170], [108, 162], [116, 166], [112, 174], [104, 182], [116, 186],
  [92, 182], [100, 186], [108, 178], [96, 174],
];

export function Attestation() {
  return (
    <svg viewBox="0 0 240 240" {...LINE}>
      <path d="M58 28 H150 L182 60 V212 H58 Z" className="fill-current" fillOpacity={0.05} stroke="none" />
      <path d="M58 28 H150 L182 60 V212 H58 Z" />
      <path d="M150 28 V60 H182" />
      <path d="M76 72 H128" strokeWidth={2.5} />
      <g strokeOpacity={0.5}>
        <path d="M76 90 H164" />
        <path d="M76 102 H156" />
        <path d="M76 114 H164" />
        <path d="M76 126 H138" />
      </g>
      {/* Pseudo-QR : trois repères et quelques modules */}
      <g className="fill-current" stroke="none" fillOpacity={0.75}>
        {(
          [
            [76, 146],
            [107, 146],
            [76, 177],
          ] as const
        ).map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <path d={`M${x} ${y} h13 v13 h-13 Z M${x + 2} ${y + 2} v9 h9 v-9 Z`} fillRule="evenodd" />
            <rect x={x + 4} y={y + 4} width="5" height="5" />
          </g>
        ))}
        {QR_MODULES.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="4" height="4" />
        ))}
      </g>
      {/* Sceau et rubans */}
      <path d="M141 190 L135 214 L143 209 L148 216 L152 194 Z" className="fill-flame" stroke="none" />
      <path d="M159 190 L165 214 L157 209 L152 216 L148 194 Z" className="fill-flame" fillOpacity={0.8} stroke="none" />
      <circle cx="150" cy="176" r="20" className="fill-sun" stroke="none" />
      <circle cx="150" cy="176" r="14" className="stroke-accent-foreground" strokeOpacity={0.5} strokeWidth={1.25} />
      <path d="M143.5 176.5 L148 181 L157 171" className="stroke-accent-foreground" strokeWidth={2.25} />
    </svg>
  );
}

// --- Santé (IS-Santé) -----------------------------------------------------------------------------------------------

export function Sante() {
  const heart = "M120 196 C60 156 34 124 40 88 C46 56 86 44 108 68 L120 82 L132 68 C154 44 194 56 200 88 C206 124 180 156 120 196 Z";
  return (
    <svg viewBox="0 0 240 240" {...LINE}>
      <path d={heart} className="fill-current" fillOpacity={0.05} stroke="none" />
      <path d={heart} />
      <path d="M120 176 C80 150 62 128 64 100" strokeOpacity={0.35} />
      <path d="M18 126 H80 L90 108 L104 148 L118 88 L132 138 L142 120 H222" className="stroke-flame" strokeWidth={2.25} />
      <circle cx="196" cy="44" r="4" className="fill-sun" stroke="none" />
      <circle cx="44" cy="200" r="3" className="fill-sun" stroke="none" />
      <path d="M196 196 L203 203 L196 210 L189 203 Z" className="fill-sun" stroke="none" />
    </svg>
  );
}

// --- Communauté (Foi et Prospérité, Baromètre citoyen) : silhouettes abstraites, aucun symbole religieux ------------

function Silhouette({ x, y, s = 1, fill = 0.07 }: { x: number; y: number; s?: number; fill?: number }) {
  const body = `M${x - 14 * s} ${y + 34 * s} C${x - 14 * s} ${y + 16 * s} ${x + 14 * s} ${y + 16 * s} ${x + 14 * s} ${y + 34 * s} Z`;
  return (
    <g>
      <circle cx={x} cy={y} r={7.5 * s} className="fill-current" fillOpacity={fill} />
      <path d={body} className="fill-current" fillOpacity={fill} />
    </g>
  );
}

export function Communaute() {
  return (
    <svg viewBox="0 0 240 240" {...LINE}>
      {/* Lumière qui se lève : demi-disque et arcs */}
      <path d="M100 96 A20 20 0 0 1 140 96 Z" className="fill-sun" fillOpacity={0.85} stroke="none" />
      <path d="M86 96 A34 34 0 0 1 154 96" strokeOpacity={0.45} />
      <path d="M72 96 A48 48 0 0 1 168 96" strokeOpacity={0.25} />
      <g strokeOpacity={0.45}>
        <path d="M120 38 V30" />
        <path d="M86 52 L81 46" />
        <path d="M154 52 L159 46" />
      </g>
      {/* Rassemblement : cinq silhouettes abstraites */}
      <Silhouette x={40} y={128} s={0.9} />
      <Silhouette x={200} y={128} s={0.9} />
      <Silhouette x={80} y={118} fill={0.1} />
      <Silhouette x={160} y={118} fill={0.1} />
      <Silhouette x={120} y={112} s={1.05} fill={0.14} />
      <path d="M22 166 H218" strokeOpacity={0.5} />
      {/* Bande en zigzag du langage graphique du site */}
      <path d="M40 192 L50 184 L60 192 L70 184 L80 192 L90 184 L100 192 L110 184 L120 192 L130 184 L140 192 L150 184 L160 192 L170 184 L180 192 L190 184 L200 192" className="stroke-sun" strokeWidth={2.5} />
      <circle cx="120" cy="212" r="3.5" className="fill-flame" stroke="none" />
    </svg>
  );
}

// --- Femmes fournisseurs (Elle Fournit) : silhouettes abstraites ----------------------------------------------------

function Fournisseuse({ x, y, s = 1, accent }: { x: number; y: number; s?: number; accent?: boolean }) {
  const dress = `M${x - 5 * s} ${y + 11 * s} L${x - 16 * s} ${y + 52 * s} H${x + 16 * s} L${x + 5 * s} ${y + 11 * s} Z`;
  return (
    <g>
      <circle cx={x} cy={y} r={8 * s} className="fill-current" fillOpacity={0.08} />
      <path d={dress} className={accent ? "fill-sun" : "fill-current"} fillOpacity={accent ? 0.55 : 0.08} />
    </g>
  );
}

export function Femmes() {
  return (
    <svg viewBox="0 0 240 240" {...LINE}>
      {/* Trajectoire de progression, en pointillé */}
      <path d="M26 196 C70 190 120 150 150 104 C164 82 182 62 210 50" strokeDasharray="0.5 6" strokeWidth={2.25} strokeOpacity={0.45} />
      <path d="M201 47 L210 50 L205 58" strokeOpacity={0.45} />
      <Fournisseuse x={64} y={128} s={0.92} />
      <Fournisseuse x={112} y={112} accent />
      <Fournisseuse x={160} y={128} s={0.92} />
      <path d="M30 180 H210" strokeOpacity={0.5} />
      {/* Colis livré */}
      <g transform="translate(190 152)">
        <path d="M-12 -10 H12 V28 H-12 Z" className="fill-current" fillOpacity={0.05} />
        <path d="M-12 0 H12 M0 -10 V0" strokeOpacity={0.6} />
        <circle cx="12" cy="-12" r="7" className="fill-flame" stroke="none" />
        <path d="M8.8 -12 L11.2 -9.6 L15.4 -14.4" stroke="#fff" strokeWidth={1.6} />
      </g>
      <circle cx="40" cy="60" r="3.5" className="fill-sun" stroke="none" />
    </svg>
  );
}
