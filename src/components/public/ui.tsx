import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { LatticeCorner, PatternStrip } from "@/components/public/illustrations";
import { HeroVisual } from "@/components/public/hero-visual";
import type { HeroSceneName } from "@/components/public/hero-scenes";

/**
 * Briques de mise en page des pages publiques (Partie B du dossier des contenus v1.8).
 *
 * Conventions de la fiche : un seul H1 par page, sections en H2 (ordre conserve),
 * sous-sections en H3, textes gris en italique publies en petit et toujours visibles
 * (`Note`), libelles entre crochets rendus comme boutons (`CtaLink`).
 *
 * Charte : uniquement les couleurs du logo (bleu #0050B8, rouge #E80000, jaune #F0C000, blanc),
 * texte en quasi-noir neutre ; bandeaux sombres en bleu logo. Les sections ne sont plus numerotees :
 * seules les vraies suites d'etapes (`Steps`) portent un numero. Les bandeaux `tone="ink"` redefinissent
 * localement les jetons de couleur : leur contenu s'adapte sans classe specifique.
 */

export function PageHero({
  title,
  lead,
  intro,
  eyebrow,
  children,
  lang,
  art,
  scene,
}: {
  /** Sujet de l'illustration animée du panneau (sinon déduit de l'adresse de la page). */
  scene?: HeroSceneName;
  /** Visuel affiché à la place du panneau graphique (affiche d'un événement, par exemple) ; visible aussi sur téléphone. */
  art?: ReactNode;
  title: ReactNode;
  /** Accroche placee sous le H1. */
  lead?: ReactNode;
  /** Paragraphe(s) d'introduction de la fiche, avant la premiere section. */
  intro?: ReactNode;
  /** Mention courte au-dessus du H1, en casse normale ; a n'utiliser que si elle apprend quelque chose (lieu, date, rubrique). */
  eyebrow?: ReactNode;
  children?: ReactNode;
  lang?: string;
}) {
  return (
    <section className="relative overflow-hidden bg-background" lang={lang}>
      <div className="container relative grid gap-10 pb-14 pt-12 sm:pb-20 sm:pt-16 lg:grid-cols-12 lg:gap-14 lg:pb-24 lg:pt-20">
        <div className="min-w-0 lg:col-span-8 xl:col-span-7">
          {eyebrow && <p className="mb-4 text-sm font-semibold text-kicker">{eyebrow}</p>}
          <h1 className="font-display text-display-lg font-bold text-heading">{title}</h1>
          {lead && (
            <p className="mt-7 max-w-2xl font-display text-xl font-semibold leading-snug text-foreground sm:text-2xl">
              {lead}
            </p>
          )}
          {intro && <div className="mt-7 max-w-[65ch] space-y-4 text-[1.0625rem] leading-[1.75] text-foreground/80">{intro}</div>}
          {children && <div className="mt-9">{children}</div>}
        </div>
        {art ? (
          <div className="relative lg:col-span-4 xl:col-span-5">{art}</div>
        ) : (
          <div aria-hidden className="relative hidden min-h-[20rem] lg:col-span-4 lg:block xl:col-span-5">
            <HeroVisual scene={scene} />
          </div>
        )}
      </div>
      <PatternStrip />
    </section>
  );
}

export type SectionTone = "paper" | "sand" | "white" | "ink" | "malachite";

const TONE_CLASSES: Record<SectionTone, string> = {
  paper: "bg-background",
  sand: "bg-surface-muted",
  white: "bg-surface",
  ink: "tone-ink",
  malachite: "bg-malachite-tint",
};

/**
 * @deprecated Les sections ne sont plus numerotees (un numero n'a de sens que pour une suite d'etapes ; voir `Steps`).
 * Le composant reste exporte pour ne pas casser les imports existants ; `Section` ne l'utilise plus.
 */
export function Kicker({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("mb-4 block h-[3px] w-10 rounded-full bg-line", className)}
    />
  );
}

export function Section({
  id,
  title,
  children,
  muted,
  tone,
  layout = "split",
  className,
  bleed,
  illustration,
  watermark,
}: {
  id?: string;
  title?: ReactNode;
  children: ReactNode;
  /** Alternance de fond (bleu pale) ; equivaut a `tone="sand"`. */
  muted?: boolean;
  tone?: SectionTone;
  /** `split` : titre a gauche, contenu a droite sur grand ecran ; `stack` : titre au-dessus, pleine largeur. */
  layout?: "split" | "stack";
  className?: string;
  /** Contenu pleine largeur place apres la grille (bandeau defilant...). */
  bleed?: ReactNode;
  /**
   * Illustration decorative placee sous le titre, dans la colonne de gauche des sections `split` (grand ecran
   * seulement) : `<SideIllustration name=… />`. A reserver aux sections dont le contenu est plus haut que le titre
   * et l'illustration reunis (aucun decalage de mise en page).
   */
  illustration?: ReactNode;
  /** Filigrane hors flux en fond de section : `<Watermark name=… />`. */
  watermark?: ReactNode;
}) {
  const resolvedTone: SectionTone = tone ?? (muted ? "sand" : "paper");
  const split = title && layout === "split";
  const titleId = id && title ? `${id}-titre` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={cn("relative scroll-mt-24 overflow-clip py-16 sm:py-20 lg:py-24", TONE_CLASSES[resolvedTone], className)}
    >
      {resolvedTone === "ink" && <LatticeCorner className="text-ink-foreground/[0.06]" />}
      {watermark}
      <div className={cn("container relative", split && "grid gap-8 lg:grid-cols-12 lg:gap-12")}>
        {title && (
          <header className={cn(split ? "lg:col-span-4" : "max-w-4xl")}>
            <div className={cn(split && "lg:sticky lg:top-28")}>
              <H2 id={titleId} className={cn(split && "text-display-sm")}>
                {title}
              </H2>
              {split && illustration}
            </div>
          </header>
        )}
        <div className={cn("min-w-0", split ? "lg:col-span-8" : title && "mt-10")}>{children}</div>
      </div>
      {bleed && <div className="relative mt-12">{bleed}</div>}
    </section>
  );
}

export function H2({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <h2 id={id} className={cn("max-w-3xl font-display text-display-md font-bold text-foreground", className)}>
      {children}
    </h2>
  );
}

export function H3({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <h3 id={id} className={cn("scroll-mt-24 font-display text-lg font-semibold leading-snug text-heading", className)}>
      {children}
    </h3>
  );
}

/** Bloc de texte courant de largeur de lecture. */
export function Prose({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("max-w-[65ch] space-y-5 text-[1.0625rem] leading-[1.75] text-foreground/90", className)}>{children}</div>;
}

/** Phrase-cle mise en exergue (texte existant uniquement). */
export function PullQuote({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("max-w-3xl font-display text-display-sm font-semibold text-heading", className)}>{children}</p>;
}

/** Texte gris en italique de la fiche : publie, en petit, toujours visible. */
export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("max-w-[70ch] text-sm italic leading-relaxed text-muted-foreground", className)}>{children}</p>;
}

export function BulletList({ items, className }: { items: ReactNode[]; className?: string }) {
  return (
    <ul className={cn("max-w-[65ch] space-y-3.5 text-[1.0625rem] leading-[1.7] text-foreground/90", className)}>
      {items.map((item, index) => (
        <li key={index} className="flex gap-4">
          <span aria-hidden className="mt-[0.62em] h-[7px] w-[7px] shrink-0 rotate-45 bg-dot" />
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}/**
 * Numérotation des listes d'étapes (note GCL-SITE-2026-11-COR, section 8 : plus de « 1. 1. » ni de « 1. 01 »).
 * La liste reste un <ol> (rang porté par la liste elle-même) ; le grand numéro « 01 » est décoratif, tiré d'un compteur
 * CSS : il n'existe pas dans le texte de la page et n'est pas lu. `STEP_LIST` se place sur le <ol>, `STEP_ITEM` sur chaque
 * <li> et `StepNumber` à l'endroit du numéro.
 */
export const STEP_LIST = "[counter-reset:gcl-step]";
export const STEP_ITEM = "[counter-increment:gcl-step]";

export function StepNumber({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      data-step-number
      className={cn("before:content-[counter(gcl-step,decimal-leading-zero)]", className)}
    />
  );
}

/**
 * Etapes numerotees — refonte « éditorial magazine ».
 *
 * Chaque étape n'est plus une carte mais une bande éditoriale :
 *
 *     ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  ← filet supérieur, s'allume au survol
 *                                       ┌───┐
 *     Titre de l'étape                  │ 01│  ← numéro surdimensionné en filigrane,
 *     Texte descriptif qui explique…    └───┘    passe du gris au rouge au survol
 *
 * • Aucun cadre, aucune ombre, aucune pastille — la mise en page repose sur les filets.
 * • Le numéro "01" est un filigrane décoratif en 8rem, à peine visible (6 %),
 *   qui révèle la couleur kicker (rouge de marque) à l'interaction.
 * • Le texte reste sur une seule colonne de lecture propre.
 */
export function Steps({
  steps,
  columns = 2,
  start = 1,
}: {
  steps: { title: ReactNode; text: ReactNode }[];
  columns?: 2 | 3 | 4;
  /** Numero de la premiere etape (liste coupee par un visuel, fiche B22). */
  start?: number;
}) {
  const grid = {
    2: "md:grid-cols-2",
    3: "md:grid-cols-2 lg:grid-cols-3",
    4: "md:grid-cols-2 lg:grid-cols-4",
  }[columns];

  return (
    <ol
      start={start}
      className={cn("grid gap-x-8 gap-y-10", grid)}
      style={{ counterReset: `gcl-step ${start - 1}` }}
    >
      {steps.map((step, index) => (
        <li
          key={index}
          className={cn(
            "group relative min-w-0 overflow-hidden",
            "border-t-2 border-foreground/15 pt-6 pb-2",
            "transition-colors duration-300 hover:border-kicker/60",
            STEP_ITEM,
          )}
        >
          {/* Numéro-filigrane surdimensionné, purement décoratif */}
          <StepNumber
            className={cn(
              "pointer-events-none absolute -right-2 -top-3 select-none",
              "font-display text-[6rem] md:text-[8rem] font-black leading-none tabular-nums",
              "text-foreground/[0.06] transition-colors duration-300",
              "group-hover:text-kicker/20",
            )}
          />

          <div className="relative">
            <H3 className="text-xl font-bold leading-snug text-foreground">
              {step.title}
            </H3>
            <p className="mt-2.5 text-base leading-relaxed text-foreground/80">
              {step.text}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * Tableau de la fiche — refonte « rapport financier ».
 *
 * ────┬───────────────────┬───────────────────┬────────────
 *     │ PART              │ DÉTAIL            │ VALEUR      ← en-tête small-caps sur filet 2px,
 * ━━━━┿━━━━━━━━━━━━━━━━━━━┿━━━━━━━━━━━━━━━━━━━┿━━━━━━━━━━━    sans fond, à même la page
 *     │ Motorisation      │ Électrique 220 V  │ 36,3 %      ← ligne mince, pas de zébrure
 * ────┼───────────────────┼───────────────────┼────────────
 *     │ Maintenance       │ Contrat annuel    │ 12,4 %      ← survol très léger
 * ━━━━┷━━━━━━━━━━━━━━━━━━━┷━━━━━━━━━━━━━━━━━━━┷━━━━━━━━━━━    filet 2px de clôture
 *
 * • Plus de carte à bord arrondi, plus de remplissage ink : uniquement des règles.
 * • En-tête en petites capitales, espacement étendu, sur le filet d'ouverture.
 * • Sur mobile : chaque ligne devient une carte bordée indépendante, la première
 *   cellule sert de titre de carte, chaque valeur garde son libellé de colonne.
 *   Le libellé prend la couleur kicker de la marque pour la scannabilité.
 */
export function DataTable({
  headers,
  rows,
  caption,
}: {
  headers: string[];
  rows: ReactNode[][];
  caption?: string;
}) {
  return (
    <div className="max-w-4xl overflow-x-auto">
      <table className="w-full border-collapse text-left text-[0.9375rem] max-sm:block">
        {caption && <caption className="sr-only">{caption}</caption>}

        <thead className="border-y-2 border-foreground max-sm:hidden">
          <tr>
            {headers.map((header) => (
              <th
                key={header}
                scope="col"
                className="px-4 py-4 text-[0.6875rem] font-bold uppercase tracking-[0.15em] text-foreground"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="border-b-2 border-foreground max-sm:block max-sm:border-0 max-sm:space-y-4">
          {rows.map((row, rowIndex) => (
            <tr
              key={rowIndex}
              className={cn(
                "border-b border-foreground/15 align-top",
                "transition-colors duration-150 hover:bg-foreground/[0.03]",
                "max-sm:block max-sm:rounded-lg max-sm:border-2 max-sm:border-foreground/15 max-sm:p-4",
              )}
            >
              {row.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className={cn(
                    "px-4 py-5 leading-relaxed max-sm:block max-sm:px-0 max-sm:py-1.5",
                    cellIndex === 0
                      ? "font-bold text-foreground"
                      : "text-foreground/80",
                  )}
                >
                  {cellIndex > 0 && (
                    // Libellé de colonne affiché sur téléphone (tableau linéarisé). Le séparateur masqué évite que le libellé
                    // soit lu collé à la valeur (« Part36,3 % ») par un lecteur d'écran ou une extraction du texte.
                    <span className="block text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-kicker/80 sm:hidden">
                      {headers[cellIndex]}
                      <span className="sr-only"> : </span>
                    </span>
                  )}
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type CtaVariant = "primary" | "outline" | "accent" | "ghost";

const CTA_CLASSES: Record<CtaVariant, string> = {
  // Bleu (texte blanc) sur fond clair, jaune (texte quasi-noir) dans les bandeaux bleus (jeton --cta).
  primary: "bg-cta text-cta-foreground hover:bg-cta-hover",
  outline: "border border-foreground/25 bg-transparent text-foreground hover:border-foreground/60 hover:bg-foreground/[0.04]",
  accent: "bg-accent text-accent-foreground hover:bg-accent-300",
  ghost: "text-primary underline underline-offset-4 hover:bg-primary/10",
};

/** Libelle entre crochets de la fiche : un lien presente comme un bouton (jamais un <button> dans un <a>). */
export function CtaLink({
  href,
  children,
  variant = "primary",
  className,
  external,
}: {
  href: string;
  children: ReactNode;
  variant?: CtaVariant;
  className?: string;
  /**
   * @deprecated Ancienne fleche « → » ajoutee au libelle : retiree (le libelle dit deja ce qui se passe).
   * La propriete est acceptee pour ne pas casser les appels existants, mais n'a plus d'effet.
   */
  arrow?: boolean;
  /** Lien externe (WhatsApp...) : nouvel onglet, sans référent transmis, annoncé aux lecteurs d'écran. */
  external?: boolean;
}) {
  return (
    <Link
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={cn(
        "focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-5 py-2.5 text-center text-[0.9375rem] font-semibold transition-colors duration-200",
        CTA_CLASSES[variant],
        className,
      )}
    >
      {children}
      {external && <span className="sr-only"> (s&apos;ouvre dans un nouvel onglet)</span>}
    </Link>
  );
}

export function CtaRow({ children, className, center }: { children: ReactNode; className?: string; center?: boolean }) {
  return <div className={cn("flex flex-col gap-3 sm:flex-row", center && "justify-center", className)}>{children}</div>;
}

/** Questions frequentes : chaque question en H3, la reponse dessous (toujours visible). */
export function Faq({ items }: { items: { q: string; a: ReactNode }[] }) {
  return (
    <dl className="max-w-4xl border-t border-foreground/15">
      {items.map((item) => (
        <div
          key={item.q}
          className="grid gap-2 border-b border-foreground/15 py-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-8"
        >
          <dt>
            <H3 className="text-lg text-foreground">{item.q}</H3>
          </dt>
          <dd className="text-base leading-relaxed text-foreground/80">{item.a}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Encadre de mise en avant (gratuite, avertissement...). Sans decor : le fond teinte suffit a le distinguer. */
export function Callout({
  title,
  children,
  tone = "malachite",
}: {
  title?: ReactNode;
  children: ReactNode;
  tone?: "primary" | "accent" | "malachite";
}) {
  const tones = {
    malachite: "bg-malachite-tint text-malachite",
    primary: "bg-primary/[0.06] text-primary",
    accent: "bg-accent-50 text-foreground dark:bg-accent-950/40",
  }[tone];
  return (
    <div className={cn("max-w-3xl rounded-lg p-6 sm:p-8", tones)}>
      {title && <H3 className="text-xl text-current">{title}</H3>}
      <div className={cn("space-y-3 text-base leading-relaxed text-foreground/90", title && "mt-3")}>{children}</div>
    </div>
  );
}

/**
 * Chiffres des blocs de projections : grands chiffres en police d'affichage, jamais animes.
 * A placer de preference dans un bandeau `tone="ink"` ; la note « projections » reste dessous.
 */
export function FigureTable({ rows, caption }: { rows: { figure: string; label: ReactNode }[]; caption: string }) {
  return (
    <ul
      aria-label={caption}
      className={cn(
        "grid max-w-5xl gap-px overflow-hidden rounded-lg border border-border bg-border",
        rows.length === 3 ? "md:grid-cols-3" : "sm:grid-cols-2",
      )}
    >
      {rows.map((row) => (
        <li key={row.figure} className="min-w-0 bg-background p-6 sm:p-8">
          <p className="font-display text-[clamp(1.75rem,2.4vw,2.3rem)] font-bold leading-tight text-kicker [font-variant-numeric:lining-nums]">
            {row.figure}
          </p>
          <p className="mt-3 max-w-xs text-base leading-relaxed text-foreground/90">{row.label}</p>
        </li>
      ))}
    </ul>
  );
}