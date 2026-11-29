"use client";

import type { CSSProperties, ReactNode } from "react";
import { RDC_CITIES, RDC_COUNTRY, RDC_VIEWBOX } from "@/components/public/visuels/carte-rdc-data";

/**
 * Illustrations animées des bandeaux de page (demande du 24 novembre 2026 : « à la place de ces losanges, des
 * illustrations animées par rapport à l'objet de la page, à mettre quand elles sont chargées, avec un chargement
 * squelette »). Chargées à part (`next/dynamic`, voir hero-visual.tsx) : le squelette s'affiche jusqu'à leur arrivée.
 *
 * Règles de la charte (dossier v1.8, correction n° 6) : panneau bleu logo, accents jaune, rouge et blanc du logo, aucun
 * texte, aucun chiffre, aucun logo, aucune personne identifiable (silhouettes abstraites seulement). Décoratives
 * (`aria-hidden`). Animations en CSS (classes `hs-*` de globals.css), coupées si l'utilisateur réduit les animations :
 * l'image finale s'affiche alors directement.
 *
 * Attention : une classe d'animation qui agit sur `transform` ne se pose jamais sur un élément qui porte un attribut
 * `transform` (le CSS l'écraserait) : on l'enveloppe dans un <g>.
 */

export type HeroSceneName =
  | "recherche"
  | "industrie"
  | "mpme"
  | "technologie"
  | "documents"
  | "agenda"
  | "transparence"
  | "ecoute"
  | "finance"
  | "gouvernance"
  | "communaute"
  | "appels"
  | "territoire"
  | "fournisseuses"
  | "ingenieurs";

const W = 480;
const H = 560;

/** Délai d'une animation, en secondes. */
const d = (s: number) => ({ "--d": `${s}s` }) as CSSProperties;

const LINE = { fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const, strokeWidth: 3.5 };

/** Trait qui se dessine (pathLength normalisé à 1). */
function Draw({ d: path, delay = 0, className = "stroke-white", width }: { d: string; delay?: number; className?: string; width?: number }) {
  return <path d={path} pathLength={1} className={`hs-draw ${className}`} style={d(delay)} strokeWidth={width} />;
}

/** Groupe qui apparaît en grossissant. */
function Pop({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <g className="hs-pop" style={d(delay)}>
      {children}
    </g>
  );
}

/** Contour d'engrenage centré en (cx, cy). */
function gear(cx: number, cy: number, r: number, teeth: number): string {
  const steps = teeth * 4;
  const inner = r * 0.8;
  const pts: string[] = [];
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const rad = i % 4 < 2 ? r : inner;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join(" L")} Z`;
}

function Gear({ cx, cy, r, teeth, reverse = false, delay = 0, className = "stroke-sun" }: { cx: number; cy: number; r: number; teeth: number; reverse?: boolean; delay?: number; className?: string }) {
  return (
    <g className={reverse ? "hs-spin hs-spin-rev" : "hs-spin"}>
      <Draw d={gear(cx, cy, r, teeth)} delay={delay} className={className} />
      <circle cx={cx} cy={cy} r={r * 0.3} className={`hs-fade ${className}`} style={d(delay + 0.8)} />
    </g>
  );
}

/** Silhouette abstraite : tête ronde et buste en arc, sans visage. */
function Figure({ x, y, s = 1, className = "stroke-white", fill }: { x: number; y: number; s?: number; className?: string; fill?: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={14 * s} className={`${className} ${fill ?? ""}`} />
      <path d={`M${x - 26 * s} ${y + 62 * s} Q${x - 26 * s} ${y + 22 * s} ${x} ${y + 22 * s} Q${x + 26 * s} ${y + 22 * s} ${x + 26 * s} ${y + 62 * s}`} className={className} />
    </g>
  );
}

/**
 * Panneau : fond bleu logo, grille de points et halo qui couvrent tout le cadre ; la scène est entière et centrée
 * (`meet`), quelle que soit la hauteur du bandeau.
 */
function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="hs relative h-full w-full bg-ink">
      <svg aria-hidden className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
        <defs>
          <pattern id="hs-dots" width="28" height="28" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.6" className="fill-white" fillOpacity="0.12" />
          </pattern>
          <radialGradient id="hs-halo" cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="white" stopOpacity="0.16" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="100%" height="100%" fill="url(#hs-dots)" />
        <rect width="100%" height="100%" fill="url(#hs-halo)" className="hs-glow" />
      </svg>
      <svg aria-hidden viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full p-4" {...LINE}>
        <g className="hs-fade">{children}</g>
      </svg>
    </div>
  );
}

// --- Scènes ---------------------------------------------------------------------------------------------------

function Recherche() {
  return (
    <>
      {/* Molécule qui tourne */}
      <g className="hs-spin">
        <Draw d="M370 110 L415 165 M370 110 L335 172 M415 165 L335 172" className="stroke-primary-200" delay={0.6} width={2.5} />
        <Pop delay={0.9}>
          <circle cx={370} cy={110} r={13} className="fill-sun" stroke="none" />
          <circle cx={415} cy={165} r={10} className="fill-flame" stroke="none" />
          <circle cx={335} cy={172} r={9} className="fill-white" stroke="none" />
        </Pop>
      </g>
      {/* Erlenmeyer */}
      <g className="hs-rise" style={d(1.2)}>
        <path d="M168 345 L312 345 L350 400 Q358 420 335 420 L145 420 Q122 420 130 400 Z" className="fill-sun" fillOpacity={0.85} stroke="none" />
      </g>
      <Draw d="M205 165 L205 250 L130 400 Q122 420 145 420 L335 420 Q358 420 350 400 L275 250 L275 165 M190 165 L290 165" />
      {[
        [200, 395, 0],
        [245, 385, 1],
        [285, 398, 2],
        [230, 400, 1.6],
      ].map(([x, y, t]) => (
        <g key={`${x}-${t}`} className="hs-bubble" style={d(1.8 + t!)}>
          <circle cx={x} cy={y} r={7} className="stroke-white" strokeWidth={2.5} />
        </g>
      ))}
      {/* Livre ouvert */}
      <Draw d="M130 480 Q185 458 240 480 L240 520 Q185 498 130 520 Z M240 480 Q295 458 350 480 L350 520 Q295 498 240 520" className="stroke-primary-200" delay={0.4} />
      <g className="hs-float" style={d(0.5)}>
        <Pop delay={2}>
          <path d="M95 160 l8 -18 l8 18 l18 8 l-18 8 l-8 18 l-8 -18 l-18 -8 Z" className="fill-sun" stroke="none" />
        </Pop>
      </g>
    </>
  );
}

function Industrie() {
  const boxes = [0, 1.5, 3, 4.5];
  return (
    <>
      <Draw d="M50 380 L50 250 L120 290 L120 250 L190 290 L190 250 L260 290 L260 380 Z M210 270 L210 180 L240 180 L240 287" />
      {[0, 1, 2].map((i) => (
        <Pop key={i} delay={1.2 + i * 0.2}>
          <rect x={72 + i * 70} y={320} width={28} height={28} rx={3} className="fill-sun" stroke="none" />
        </Pop>
      ))}
      {[0, 1.3, 2.6].map((t) => (
        <g key={t} className="hs-bubble" style={d(1.5 + t)}>
          <circle cx={225} cy={160} r={14} className="fill-white" fillOpacity={0.35} stroke="none" />
        </g>
      ))}
      <Gear cx={360} cy={230} r={62} teeth={10} delay={0.5} />
      <Gear cx={428} cy={318} r={40} teeth={8} reverse delay={0.8} className="stroke-flame" />
      {/* Convoyeur */}
      <Draw d="M40 450 L440 450 M40 486 L440 486" className="stroke-primary-200" delay={0.3} />
      {[70, 150, 230, 310, 390].map((x) => (
        <circle key={x} cx={x} cy={468} r={10} className="stroke-primary-200 hs-fade" strokeWidth={2.5} style={d(0.9)} />
      ))}
      <clipPath id="hs-conv">
        <rect x={40} y={380} width={400} height={70} />
      </clipPath>
      <g clipPath="url(#hs-conv)">
        {boxes.map((t, i) => (
          <g key={t} className="hs-slide" style={d(t)}>
            <rect x={0} y={414} width={34} height={34} rx={4} className={i % 2 ? "fill-flame" : "fill-sun"} stroke="none" />
          </g>
        ))}
      </g>
    </>
  );
}

function Mpme() {
  return (
    <>
      <Draw d="M90 260 L90 430 L300 430 L300 260 M160 430 L160 340 L215 340 L215 430 M235 340 L285 340 L285 385 L235 385 Z" />
      {/* Auvent rayé */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Pop key={i} delay={0.9 + i * 0.12}>
          <path d={`M${75 + i * 40} 220 L${115 + i * 40} 220 L${115 + i * 40} 255 Q${95 + i * 40} 272 ${75 + i * 40} 255 Z`} className={i % 2 ? "fill-white" : "fill-flame"} stroke="none" />
        </Pop>
      ))}
      {/* Cartons empilés */}
      {[
        [330, 394, 1.8],
        [372, 394, 2],
        [351, 354, 2.2],
      ].map(([x, y, t]) => (
        <Pop key={`${x}-${y}`} delay={t}>
          <rect x={x} y={y} width={36} height={36} rx={3} className="fill-sun" stroke="none" />
          <path d={`M${x! + 18} ${y} L${x! + 18} ${y! + 12}`} className="stroke-ink" strokeWidth={2.5} />
        </Pop>
      ))}
      {/* Courbe de croissance */}
      <Draw d="M110 170 L180 130 L230 150 L330 80" className="stroke-sun" delay={1.4} width={4.5} />
      <Pop delay={2.4}>
        <path d="M330 80 L306 82 M330 80 L326 104" className="stroke-sun" strokeWidth={4.5} />
      </Pop>
      <Draw d="M60 470 L420 470" className="stroke-primary-200" delay={0.2} />
    </>
  );
}

function Technologie() {
  return (
    <>
      <circle cx={240} cy={230} r={120} className="fill-sun hs-glow" fillOpacity={0.35} stroke="none" />
      <Draw d="M240 110 C170 110 130 165 140 225 C147 265 185 285 195 320 L285 320 C295 285 333 265 340 225 C350 165 310 110 240 110 Z M200 345 L280 345 M210 370 L270 370" />
      <Gear cx={240} cy={220} r={40} teeth={8} delay={0.9} />
      {/* Circuit */}
      {[
        ["M140 225 L80 225 L80 150", 80, 150],
        ["M340 225 L400 225 L400 140", 400, 140],
        ["M195 320 L120 400 L70 400", 70, 400],
        ["M285 320 L360 400 L410 400", 410, 400],
      ].map(([p, x, y], i) => (
        <g key={p as string}>
          <Draw d={p as string} className="stroke-primary-200" delay={1.3 + i * 0.15} width={2.5} />
          <Pop delay={1.9 + i * 0.15}>
            <circle cx={x as number} cy={y as number} r={9} className={i % 2 ? "fill-flame" : "fill-white"} stroke="none" />
          </Pop>
        </g>
      ))}
      {/* Sceau du brevet */}
      <g className="hs-float" style={d(0.3)}>
        <Pop delay={2.4}>
          <circle cx={240} cy={470} r={30} className="fill-flame" stroke="none" />
          <path d="M226 470 L236 480 L256 458" className="stroke-white" strokeWidth={4} />
        </Pop>
      </g>
    </>
  );
}

function Documents() {
  const sheet = (x: number, y: number) => `M${x} ${y} L${x + 150} ${y} L${x + 190} ${y + 40} L${x + 190} ${y + 230} L${x} ${y + 230} Z M${x + 150} ${y} L${x + 150} ${y + 40} L${x + 190} ${y + 40}`;
  return (
    <>
      <g className="hs-float" style={d(0.2)}>
        <Draw d={sheet(90, 120)} className="stroke-primary-200" delay={0} />
      </g>
      <g className="hs-float" style={d(1.1)}>
        <path d={sheet(150, 90)} className="fill-ink hs-fade" stroke="none" style={d(0.4)} />
        <Draw d={sheet(150, 90)} delay={0.4} />
        {[0, 1, 2, 3, 4].map((i) => (
          <Draw key={i} d={`M175 ${165 + i * 28} L${i === 4 ? 260 : 315} ${165 + i * 28}`} className="stroke-sun" delay={1.2 + i * 0.15} width={4} />
        ))}
      </g>
      {/* Coche de vérification */}
      <Pop delay={2.2}>
        <circle cx={340} cy={330} r={34} className="fill-flame" stroke="none" />
        <path d="M324 330 L336 342 L358 318" className="stroke-white" strokeWidth={5} />
      </Pop>
      {/* Téléchargement */}
      <g className="hs-bounce">
        <Draw d="M240 380 L240 450 M215 425 L240 450 L265 425" className="stroke-sun" delay={1.6} width={5} />
      </g>
      <Draw d="M170 470 L170 495 L310 495 L310 470" delay={1.8} />
    </>
  );
}

function Agenda() {
  const cells: [number, number][] = [];
  for (let r = 0; r < 4; r += 1) for (let c = 0; c < 5; c += 1) cells.push([110 + c * 54, 230 + r * 50]);
  return (
    <>
      <Draw d="M90 150 L390 150 L390 440 L90 440 Z M90 205 L390 205 M150 125 L150 170 M330 125 L330 170" />
      {cells.map(([x, y], i) => (
        <Pop key={`${x}-${y}`} delay={0.8 + i * 0.05}>
          <rect x={x} y={y} width={36} height={30} rx={4} className={i === 12 ? "fill-flame" : "fill-white"} fillOpacity={i === 12 ? 1 : 0.18} stroke="none" />
        </Pop>
      ))}
      <g className="hs-pulse" style={d(2)}>
        <rect x={218} y={330} width={36} height={30} rx={4} className="stroke-sun" strokeWidth={3} />
      </g>
      {/* Repère de lieu */}
      <g className="hs-bounce" style={d(0.4)}>
        <Pop delay={1.9}>
          <path d="M395 90 C375 90 362 105 362 122 C362 145 395 175 395 175 C395 175 428 145 428 122 C428 105 415 90 395 90 Z" className="fill-sun" stroke="none" />
          <circle cx={395} cy={122} r={11} className="fill-ink" stroke="none" />
        </Pop>
      </g>
      <Draw d="M60 500 Q240 470 420 500" className="stroke-primary-200" delay={0.4} />
    </>
  );
}

function Transparence() {
  const bars = [
    [100, 150, "fill-white"],
    [160, 210, "fill-sun"],
    [220, 120, "fill-white"],
    [280, 250, "fill-sun"],
    [340, 190, "fill-flame"],
  ] as const;
  return (
    <>
      <Draw d="M70 110 L70 440 L420 440" className="stroke-primary-200" />
      {bars.map(([x, h, c], i) => (
        <g key={x} className="hs-rise" style={d(0.5 + i * 0.15)}>
          <rect x={x} y={440 - h} width={40} height={h} rx={4} className={c} fillOpacity={c === "fill-white" ? 0.5 : 1} stroke="none" />
        </g>
      ))}
      <Draw d="M120 300 L180 240 L240 280 L300 170 L360 210" className="stroke-white" delay={1.4} width={4} />
      {/* Loupe */}
      <g className="hs-float" style={d(0.6)}>
        <Pop delay={2}>
          <circle cx={370} cy={120} r={42} className="fill-white" fillOpacity={0.15} />
          <circle cx={370} cy={120} r={42} className="stroke-sun" strokeWidth={6} />
          <path d="M400 150 L440 190" className="stroke-sun" strokeWidth={10} />
        </Pop>
      </g>
    </>
  );
}

function Ecoute() {
  return (
    <>
      <g className="hs-float" style={d(0.2)}>
        <Draw d="M80 140 L300 140 Q320 140 320 160 L320 270 Q320 290 300 290 L160 290 L115 330 L120 290 L80 290 Q60 290 60 270 L60 160 Q60 140 80 140 Z" />
        {[0, 1, 2].map((i) => (
          <Pop key={i} delay={1 + i * 0.2}>
            <circle cx={145 + i * 45} cy={215} r={9} className="fill-white" stroke="none" />
          </Pop>
        ))}
      </g>
      <g className="hs-float" style={d(1.4)}>
        <Pop delay={1.6}>
          <path d="M200 330 L400 330 Q420 330 420 350 L420 440 Q420 460 400 460 L380 460 L385 500 L340 460 L200 460 Q180 460 180 440 L180 350 Q180 330 200 330 Z" className="fill-sun" stroke="none" />
        </Pop>
        <g className="hs-heart" style={d(2.4)}>
          <path d="M300 420 C270 400 262 382 272 370 C282 358 296 362 300 374 C304 362 318 358 328 370 C338 382 330 400 300 420 Z" className="fill-flame" stroke="none" />
        </g>
      </g>
      {[0, 1, 2].map((i) => (
        <g key={i} className="hs-pulse" style={d(i * 0.8)}>
          <circle cx={400} cy={120} r={24} className="stroke-primary-200" strokeWidth={2.5} />
        </g>
      ))}
    </>
  );
}

function Finance() {
  const coins = [0, 1, 2, 3, 4];
  return (
    <>
      {coins.map((i) => (
        <Pop key={i} delay={0.5 + i * 0.18}>
          <ellipse cx={140} cy={440 - i * 22} rx={54} ry={16} className="fill-sun" stroke="none" />
          <ellipse cx={140} cy={440 - i * 22} rx={54} ry={16} className="stroke-ink" strokeWidth={2} />
        </Pop>
      ))}
      {[0, 1, 2].map((i) => (
        <Pop key={`b${i}`} delay={1.3 + i * 0.18}>
          <ellipse cx={260} cy={440 - i * 22} rx={44} ry={13} className="fill-white" fillOpacity={0.8} stroke="none" />
        </Pop>
      ))}
      {/* Pousse */}
      <Draw d="M360 450 L360 330" className="stroke-white" delay={1.2} />
      <Pop delay={2}>
        <path d="M360 360 C320 360 305 330 310 305 C340 305 360 325 360 360 Z" className="fill-sun" stroke="none" />
        <path d="M360 335 C400 335 415 305 410 280 C380 280 360 300 360 335 Z" className="fill-flame" stroke="none" />
      </Pop>
      <Draw d="M320 455 L400 455" className="stroke-primary-200" delay={1} />
      {/* Courbe */}
      <Draw d="M70 300 L150 240 L210 260 L300 160 L400 110" className="stroke-sun" delay={1.6} width={4.5} />
      <Pop delay={2.6}>
        <path d="M400 110 L376 108 M400 110 L392 133" className="stroke-sun" strokeWidth={4.5} />
      </Pop>
    </>
  );
}

function Gouvernance() {
  const nodes: [number, number][] = [
    [240, 400],
    [140, 460],
    [340, 460],
    [90, 395],
    [390, 395],
  ];
  return (
    <>
      <Draw d="M110 200 L240 120 L370 200 Z M100 200 L380 200 M100 330 L380 330 M90 350 L390 350" />
      {[140, 200, 260, 320].map((x, i) => (
        <g key={x} className="hs-rise" style={d(0.8 + i * 0.15)}>
          <rect x={x} y={215} width={22} height={110} rx={3} className={i % 3 === 0 ? "fill-sun" : "fill-white"} fillOpacity={i % 3 === 0 ? 1 : 0.6} stroke="none" />
        </g>
      ))}
      <Pop delay={1.6}>
        <circle cx={240} cy={170} r={12} className="fill-flame" stroke="none" />
      </Pop>
      {/* Réseau de personnes abstraites */}
      <Draw d="M240 400 L140 460 M240 400 L340 460 M240 400 L90 395 M240 400 L390 395 M140 460 L340 460" className="stroke-primary-200" delay={1.8} width={2.5} />
      {nodes.map(([x, y], i) => (
        <Pop key={`${x}-${y}`} delay={2 + i * 0.12}>
          <circle cx={x} cy={y} r={i === 0 ? 16 : 12} className={i === 0 ? "fill-sun" : "fill-white"} stroke="none" />
        </Pop>
      ))}
    </>
  );
}

function Communaute() {
  return (
    <>
      <circle cx={240} cy={170} r={60} className="fill-sun hs-glow" fillOpacity={0.6} stroke="none" />
      <Pop delay={0.4}>
        <circle cx={240} cy={170} r={38} className="fill-sun" stroke="none" />
      </Pop>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => {
        const rad = (a * Math.PI) / 180;
        return (
          <Draw
            key={a}
            d={`M${240 + 52 * Math.cos(rad)} ${170 + 52 * Math.sin(rad)} L${240 + 72 * Math.cos(rad)} ${170 + 72 * Math.sin(rad)}`}
            className="stroke-sun"
            delay={0.8 + i * 0.06}
          />
        );
      })}
      {/* Cercle de personnes abstraites */}
      {[
        [110, 330, 0],
        [175, 300, 1],
        [240, 290, 2],
        [305, 300, 3],
        [370, 330, 4],
      ].map(([x, y, i]) => (
        <g key={x} className="hs-pop" style={d(1.2 + i! * 0.15)}>
          <g className="hs-float" style={d(i! * 0.4)}>
            <Figure x={x!} y={y!} className={i === 2 ? "stroke-sun" : "stroke-white"} fill={i === 2 ? "fill-sun" : "fill-white"} />
          </g>
        </g>
      ))}
      <Draw d="M70 450 Q240 400 410 450" className="stroke-primary-200" delay={0.6} />
      <g className="hs-heart" style={d(2.4)}>
        <path d="M240 500 C215 484 208 469 216 459 C224 449 236 452 240 462 C244 452 256 449 264 459 C272 469 265 484 240 500 Z" className="fill-flame" stroke="none" />
      </g>
    </>
  );
}

function Appels() {
  return (
    <>
      <Draw d="M90 260 L150 260 L270 190 L270 400 L150 330 L90 330 Z M120 330 L140 410 L175 410 L160 340" />
      {[0, 1, 2].map((i) => (
        <g key={i} className="hs-pulse" style={d(1 + i * 0.7)}>
          <path d="M300 230 Q340 295 300 360" className="stroke-sun" strokeWidth={4} />
        </g>
      ))}
      <Draw d="M300 230 Q340 295 300 360 M330 200 Q390 295 330 390" className="stroke-sun" delay={1} width={4} />
      {/* Enveloppes */}
      {[
        [350, 110, 0],
        [140, 120, 1],
        [370, 440, 2],
      ].map(([x, y, i]) => (
        <g key={`${x}-${y}`} className="hs-float" style={d(i! * 0.7)}>
          <Pop delay={1.8 + i! * 0.2}>
            <rect x={x} y={y} width={70} height={48} rx={4} className={i === 1 ? "fill-flame" : "fill-white"} stroke="none" />
            <path d={`M${x} ${y} L${x! + 35} ${y! + 26} L${x! + 70} ${y}`} className="stroke-ink" strokeWidth={2.5} />
          </Pop>
        </g>
      ))}
    </>
  );
}

function Territoire() {
  // Carte de la RDC (Natural Earth) ramenée dans le panneau.
  const [, , vw, vh] = RDC_VIEWBOX.split(" ").map(Number);
  const scale = Math.min(380 / vw!, 420 / vh!);
  const ox = (W - vw! * scale) / 2;
  const oy = (H - vh! * scale) / 2;
  const cities = RDC_CITIES.map((c) => ({ ...c, x: ox + c.x * scale, y: oy + c.y * scale }));
  return (
    <>
      <g transform={`translate(${ox} ${oy}) scale(${scale})`}>
        <path d={RDC_COUNTRY} className="fill-white hs-fade" fillOpacity={0.08} stroke="none" style={d(1)} />
        <path d={RDC_COUNTRY} pathLength={1} className="hs-draw stroke-white" strokeWidth={3 / scale} style={{ ...d(0), animationDuration: "2.4s" }} />
      </g>
      {cities.length > 1 && (
        <path
          d={cities.map((c, i) => `${i ? "L" : "M"}${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ")}
          className="stroke-sun hs-dash hs-fade"
          strokeWidth={3}
          style={d(1.8)}
        />
      )}
      {cities.map((c, i) => (
        <g key={c.name}>
          <g className="hs-pulse" style={d(2 + i * 0.4)}>
            <circle cx={c.x} cy={c.y} r={14} className="stroke-sun" strokeWidth={3} />
          </g>
          <Pop delay={1.6 + i * 0.2}>
            <circle cx={c.x} cy={c.y} r={8} className="fill-flame" stroke="none" />
          </Pop>
        </g>
      ))}
    </>
  );
}

function Fournisseuses() {
  return (
    <>
      {/* Silhouette abstraite, robe à rayures comme l'affiche du Bootcamp */}
      <g className="hs-pop" style={d(0.3)}>
        <circle cx={130} cy={210} r={26} className="fill-sun" stroke="none" />
        <path d="M130 245 L180 420 L80 420 Z" className="fill-primary-200" stroke="none" />
        {[300, 340, 380].map((y) => (
          <path key={y} d={`M${130 - (y - 245) * 0.28} ${y} L${130 + (y - 245) * 0.28} ${y}`} className="stroke-sun" strokeWidth={4} />
        ))}
      </g>
      <Pop delay={0.9}>
        <rect x={150} y={270} width={48} height={40} rx={4} className="fill-flame" stroke="none" />
      </Pop>
      {/* Chemin vers l'acheteur */}
      <path d="M200 400 Q280 330 350 380" className="stroke-white hs-dash hs-fade" strokeWidth={3} style={d(1.2)} />
      <Draw d="M330 440 L330 300 L420 270 L420 440 Z M350 330 L370 330 M380 330 L400 330 M350 370 L370 370 M380 370 L400 370 M360 440 L360 405 L390 405 L390 440" delay={0.6} />
      <g className="hs-bounce" style={d(0.8)}>
        <Pop delay={1.8}>
          <rect x={255} y={300} width={30} height={30} rx={3} className="fill-sun" stroke="none" />
        </Pop>
      </g>
      <Draw d="M50 460 L430 460" className="stroke-primary-200" delay={0.2} />
      {[0, 1].map((i) => (
        <g key={i} className="hs-float" style={d(i)}>
          <Pop delay={2.2 + i * 0.2}>
            <path d={`M${300 + i * 90} ${130 + i * 40} l7 -16 l7 16 l16 7 l-16 7 l-7 16 l-7 -16 l-16 -7 Z`} className={i ? "fill-flame" : "fill-sun"} stroke="none" />
          </Pop>
        </g>
      ))}
    </>
  );
}

function Ingenieurs() {
  return (
    <>
      {/* Plan quadrillé */}
      <g className="hs-fade" style={d(0.1)}>
        {Array.from({ length: 9 }, (_, i) => (
          <path key={`v${i}`} d={`M${80 + i * 40} 120 L${80 + i * 40} 440`} className="stroke-primary-200" strokeOpacity={0.3} strokeWidth={1.5} />
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <path key={`h${i}`} d={`M80 ${120 + i * 40} L400 ${120 + i * 40}`} className="stroke-primary-200" strokeOpacity={0.3} strokeWidth={1.5} />
        ))}
      </g>
      <Draw d="M120 400 L120 240 L240 160 L360 240 L360 400 Z M200 400 L200 320 L280 320 L280 400" delay={0.5} />
      {/* Compas */}
      <g className="hs-float" style={d(0.6)}>
        <Draw d="M240 80 L190 230 M240 80 L290 230 M210 170 L270 170" className="stroke-sun" delay={1.2} width={4.5} />
        <Pop delay={1.8}>
          <circle cx={240} cy={80} r={10} className="fill-flame" stroke="none" />
        </Pop>
      </g>
      <Gear cx={380} cy={440} r={46} teeth={9} delay={1.4} />
      <Gear cx={105} cy={460} r={30} teeth={7} reverse delay={1.6} className="stroke-white" />
    </>
  );
}

const SCENES: Record<HeroSceneName, () => ReactNode> = {
  recherche: Recherche,
  industrie: Industrie,
  mpme: Mpme,
  technologie: Technologie,
  documents: Documents,
  agenda: Agenda,
  transparence: Transparence,
  ecoute: Ecoute,
  finance: Finance,
  gouvernance: Gouvernance,
  communaute: Communaute,
  appels: Appels,
  territoire: Territoire,
  fournisseuses: Fournisseuses,
  ingenieurs: Ingenieurs,
};

export default function HeroScene({ name }: { name: HeroSceneName }) {
  const Scene = SCENES[name];
  return (
    <Panel>
      <Scene />
    </Panel>
  );
}
