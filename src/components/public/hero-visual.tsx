"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { HeroSceneName } from "@/components/public/hero-scenes";

/**
 * Panneau illustré des bandeaux de page : squelette animé pendant le chargement de l'illustration (module à part,
 * chargé dans le navigateur), puis l'illustration animée du sujet de la page. Le sujet est déduit de l'adresse
 * (`sceneForPath`) ; une page peut l'imposer par la prop `scene` de `PageHero`.
 */

function HeroSkeleton() {
  return (
    <div data-testid="hero-skeleton" className="hero-skeleton relative h-full w-full overflow-hidden rounded-lg bg-surface-muted">
      <div className="absolute left-[18%] top-[16%] h-24 w-24 rounded-full bg-foreground/10" />
      <div className="absolute left-[18%] top-[42%] h-4 w-[62%] rounded bg-foreground/10" />
      <div className="absolute left-[18%] top-[49%] h-4 w-[48%] rounded bg-foreground/10" />
      <div className="absolute bottom-[14%] left-[18%] flex h-[24%] w-[64%] items-end gap-3">
        {[55, 80, 40, 95, 65].map((h) => (
          <div key={h} className="flex-1 rounded-t bg-foreground/10" style={{ height: `${h}%` }} />
        ))}
      </div>
    </div>
  );
}

const Scene = dynamic(() => import("@/components/public/hero-scenes"), { ssr: false, loading: HeroSkeleton });

/** Sujet de l'illustration selon l'adresse (préfixe de langue /en ignoré). Premier préfixe trouvé. */
const ROUTES: [string, HeroSceneName][] = [
  ["/elle-fournit", "fournisseuses"],
  ["/agenda/elle-fournit-2027", "fournisseuses"],
  ["/agenda", "agenda"],
  ["/actualites", "documents"],
  ["/ressources", "documents"],
  ["/manifeste", "documents"],
  ["/etudiants-chercheurs", "recherche"],
  ["/universites-laboratoires", "recherche"],
  ["/sujets", "recherche"],
  ["/verrous", "recherche"],
  ["/campus-tour", "recherche"],
  ["/bootcamps", "recherche"],
  ["/entreprises", "industrie"],
  ["/commande-ferme", "industrie"],
  ["/methode-contenu-local", "industrie"],
  ["/guichets", "industrie"],
  ["/pme", "mpme"],
  ["/cash-flow-direct", "mpme"],
  ["/guichet-brevets", "technologie"],
  ["/guichet-international", "technologie"],
  ["/international-desk", "technologie"],
  ["/reserve-ingenieurs", "ingenieurs"],
  ["/transparence", "transparence"],
  ["/resultats", "transparence"],
  ["/barometre", "transparence"],
  ["/index-lso", "transparence"],
  ["/ecoute", "ecoute"],
  ["/is-sante", "ecoute"],
  ["/contact", "ecoute"],
  ["/investisseurs", "finance"],
  ["/gouvernance", "gouvernance"],
  ["/carrieres", "gouvernance"],
  ["/piliers", "gouvernance"],
  ["/foi-et-prosperite", "communaute"],
  ["/appels-d-offres", "appels"],
  ["/a-propos", "territoire"],
];

export function sceneForPath(pathname: string): HeroSceneName {
  const path = pathname.replace(/^\/en(?=\/|$)/, "") || "/";
  const match = ROUTES.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
  return match ? match[1] : "territoire";
}

export function HeroVisual({ scene }: { scene?: HeroSceneName }) {
  const pathname = usePathname() ?? "/";
  const name = scene ?? sceneForPath(pathname);
  return (
    <div aria-hidden data-hero-scene={name} className="absolute inset-0 overflow-hidden rounded-lg">
      <Scene name={name} />
    </div>
  );
}
