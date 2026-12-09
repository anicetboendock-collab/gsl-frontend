import type { Metadata } from "next";
import Link from "next/link";
import { PatternStrip } from "@/components/public/illustrations";
import HeroScene from "@/components/public/hero-scenes";
import { GclLogo } from "@/components/layout/gcl-logo";
import { SkipLink, MAIN_ID } from "@/components/layout/skip-link";

/**
 * Connexion, inscription et liens a jeton (reinitialisation, verification du courriel) : jamais indexes. Un robot qui suit
 * un lien vers un espace prive est renvoye par le middleware sur /connexion, donc sur une page elle aussi non indexee.
 */
export const metadata: Metadata = { robots: { index: false, follow: true } };

/** Pages d'authentification : formulaire sur papier, panneau bleu logo a motifs sur grand ecran. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col justify-center bg-background px-6 py-12 sm:px-12 lg:px-20">
        <SkipLink />
        <Link href="/" className="focus-ring mb-12 flex w-fit rounded-md">
          <GclLogo height={72} priority adaptive />
        </Link>
        {/* Neutralise `main { min-height: 100% }` de globals.css qui ferait déborder la colonne flex centrée vers le haut. */}
        <main id={MAIN_ID} tabIndex={-1} className="mx-auto w-full max-w-sm [min-height:auto] outline-none">
          {children}
        </main>
      </div>
      <div className="tone-ink relative hidden overflow-hidden lg:block">
        {/* Motif net en haut du panneau, fondu vers le bleu uni sous la citation (aucun voile sur les
            couleurs du motif : jaune ou rouge sous un voile bleu tourneraient au vert ou au violet). */}
        <div className="absolute inset-x-0 top-0 h-[60%] w-full">
          {/* Illustration rendue avec la page (pas de chargement à part) : le formulaire d'inscription reste prêt aussitôt. */}
          <HeroScene name="recherche" />
        </div>
        <div className="absolute inset-x-0 top-[44%] h-[16%] bg-gradient-to-t from-ink to-transparent" />
        <div className="absolute bottom-14 left-12 right-12">
          <GclLogo variant="blanc" height={112} large alt="" className="mb-8" />
          <p className="max-w-lg font-display text-display-sm font-semibold text-foreground">
            « Chaque mémoire est une opportunité de créer une entreprise congolaise. »
          </p>
          <p className="mt-4 text-sm font-medium uppercase tracking-[0.14em] text-kicker">
            Programme Génération Contenu Local
          </p>
        </div>
        <PatternStrip className="absolute inset-x-0 bottom-0 text-sun/90" />
      </div>
    </div>
  );
}
