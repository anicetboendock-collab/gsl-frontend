import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Infographies de la fiche B22 du dossier des contenus v3.1 : « L'offre Génération Contenu Local »,
 * « Le parcours de l'étudiant-chercheur » et « Le Parcours MPME », en français et en anglais.
 *
 * Règle d'affichage : version écran large à partir de 768 px, version mobile (verticale) en dessous,
 * basculée par le navigateur avec <picture> (sans JavaScript), en pleine largeur, jamais recadrée.
 *
 * Format : les SVG du pack composent leurs textes en « Inter » sans embarquer la police ; affichés en
 * <img>, ils ne peuvent pas utiliser les polices du site et retombent sur la police système, dont les
 * chasses diffèrent (textes qui touchent les bords). On affiche donc les exports PNG du pack, convertis
 * en WebP (2 400 px de large en écran, 1 200 px en mobile), le PNG d'origine servant de repli et de
 * fichier à télécharger (/telechargements/infographies/).
 */
export type InfographicName = "offre" | "etudiant" | "pme";
export type InfographicLang = "fr" | "en";

interface InfographicFile {
  base: string;
  /** Proportions des exports (largeur, hauteur) : écran large puis mobile. */
  desktop: [number, number];
  mobile: [number, number];
  alt: string;
  title: string;
}

export const INFOGRAPHICS: Record<InfographicName, Record<InfographicLang, InfographicFile>> = {
  offre: {
    fr: {
      base: "Infographie_Offre_GCL",
      desktop: [3400, 1600],
      mobile: [1600, 6826],
      title: "L'offre Génération Contenu Local",
      alt: "Infographie : l'offre Génération Contenu Local, des besoins des entreprises aux solutions congolaises adossées à des marchés réels",
    },
    en: {
      base: "Infographic_GCL_Offer_EN",
      desktop: [3400, 1600],
      mobile: [1600, 6826],
      title: "The Génération Contenu Local offer",
      alt: "Infographic: the Génération Contenu Local offer, from business needs to Congolese solutions backed by real markets",
    },
  },
  etudiant: {
    fr: {
      base: "Infographie_Parcours_Etudiant_GCL",
      desktop: [3400, 1860],
      mobile: [1600, 5610],
      title: "Le parcours de l'étudiant-chercheur",
      alt: "Infographie : le parcours de l'étudiant-chercheur, du Campus Tour au Jury Spécial et à ses trois issues",
    },
    en: {
      base: "Infographic_Student_Journey_GCL_EN",
      desktop: [3400, 1860],
      mobile: [1600, 5562],
      title: "The student-researcher journey",
      alt: "Infographic: the student-researcher journey, from the Campus Tour to the Special Jury and its three outcomes",
    },
  },
  // Dossier v7.5 : infographie « MPME » annoncée dans Annexes/Infographie, non reçue ; les fichiers
  // actuels (base « …_PME_… ») restent affichés jusqu'à réception.
  pme: {
    fr: {
      base: "Infographie_Parcours_PME_GCL",
      desktop: [3400, 1860],
      mobile: [1600, 5590],
      title: "Le Parcours MPME",
      alt: "Infographie : le Parcours MPME, de l'inscription au référencement auprès des grands donneurs d'ordre",
    },
    en: {
      base: "Infographic_SME_Pathway_GCL_EN",
      desktop: [3400, 1860],
      mobile: [1600, 5542],
      title: "The SME pathway",
      alt: "Infographic: the SME pathway, from registration to supplier listing with large buyers",
    },
  },
};

const DISPLAY_DIR = "/images/infographies";
export const INFOGRAPHIC_DOWNLOAD_DIR = "/telechargements/infographies";

export function infographicDownloads(name: InfographicName, lang: InfographicLang) {
  const file = INFOGRAPHICS[name][lang];
  return {
    screen: `${INFOGRAPHIC_DOWNLOAD_DIR}/${file.base}.png`,
    phone: `${INFOGRAPHIC_DOWNLOAD_DIR}/${file.base}_Mobile.png`,
  };
}

export function Infographic({
  name,
  lang = "fr",
  className,
  priority = false,
}: {
  name: InfographicName;
  lang?: InfographicLang;
  className?: string;
  /** Infographie placée en haut de page : chargement immédiat plutôt que différé. */
  priority?: boolean;
}) {
  const file = INFOGRAPHICS[name][lang];
  const mobile = `${DISPLAY_DIR}/${file.base}_Mobile.webp`;
  const screen = `${DISPLAY_DIR}/${file.base}.webp`;
  return (
    <figure className={cn("w-full", className)} lang={lang} data-infographic={`${name}-${lang}`}>
      <picture>
        <source
          media="(max-width: 767px)"
          srcSet={mobile}
          type="image/webp"
          width={file.mobile[0]}
          height={file.mobile[1]}
        />
        <source
          media="(max-width: 767px)"
          srcSet={`${INFOGRAPHIC_DOWNLOAD_DIR}/${file.base}_Mobile.png`}
          width={file.mobile[0]}
          height={file.mobile[1]}
        />
        <source srcSet={screen} type="image/webp" width={file.desktop[0]} height={file.desktop[1]} />
        <img
          src={`${INFOGRAPHIC_DOWNLOAD_DIR}/${file.base}.png`}
          alt={file.alt}
          width={file.desktop[0]}
          height={file.desktop[1]}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="block h-auto w-full rounded-lg border border-border bg-white"
        />
      </picture>
    </figure>
  );
}

/** Infographie en pleine largeur entre deux sections d'une fiche (emplacements de la fiche B22). */
export function InfographicSection({
  name,
  lang = "fr",
  priority,
  muted,
  children,
}: {
  name: InfographicName;
  lang?: InfographicLang;
  priority?: boolean;
  muted?: boolean;
  children?: ReactNode;
}) {
  return (
    <section
      aria-label={INFOGRAPHICS[name][lang].title}
      className={cn("py-10 sm:py-14", muted ? "bg-surface-muted" : "bg-background")}
    >
      <div className="container">
        <Infographic name={name} lang={lang} priority={priority} />
        {children}
      </div>
    </section>
  );
}
