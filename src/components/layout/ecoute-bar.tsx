import Link from "next/link";
import { HeartHandshake } from "lucide-react";
import { CELLULE_ECOUTE, ECOUTE_PAGE_PATH } from "@/lib/ecoute";

/**
 * Bandeau de la cellule d'écoute, en tête de toutes les pages publiques (demande du client du 19 novembre 2026 :
 * la santé mentale doit être mise en avant). Note GCL-SITE-2026-11-EF, chapitre 10.2 : aucun suivi des clics vers
 * WhatsApp (lien simple, sans paramètre ni événement analytique).
 */
export function EcouteBar() {
  return (
    <div className="banner-ticker bg-primary text-primary-foreground print:hidden" data-testid="ecoute-bar">
      <div className="banner-ticker-track mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-center text-[0.8125rem] leading-snug sm:px-6 lg:px-8">
        <HeartHandshake aria-hidden className="h-4 w-4 shrink-0 text-accent" />
        <span>
          <strong className="font-semibold">Besoin de parler ?</strong> Cellule d&apos;écoute gratuite et confidentielle,
          24 h sur 24 :{" "}
          <a href={CELLULE_ECOUTE.whatsappHref} className="font-semibold underline underline-offset-2 hover:no-underline focus-visible:outline-accent-300">
            {CELLULE_ECOUTE.phone} sur WhatsApp
          </a>
        </span>
        <Link
          href={ECOUTE_PAGE_PATH}
          className="font-semibold text-accent-300 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-300"
        >
          Santé mentale et bien-être
        </Link>
      </div>
    </div>
  );
}
