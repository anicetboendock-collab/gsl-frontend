import Link from "next/link";
import { HeartHandshake, Phone } from "lucide-react";
import { CELLULE_ECOUTE } from "@/lib/ecoute";

/** Accès en un clic à la rubrique « Écoute et soutien » depuis la page d'accueil du tableau de bord (dossier v7.5, p. 212). */
export function EcouteHomeLink({ href }: { href: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary-50/60 px-4 py-3 text-sm">
      <p className="flex flex-wrap items-center gap-2 text-foreground">
        <HeartHandshake className="h-4 w-4 text-primary" />
        Cellule d&apos;écoute, gratuite et confidentielle, WhatsApp 24 h/24 :
        <a
          href={CELLULE_ECOUTE.whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-primary"
        >
          <Phone className="h-3.5 w-3.5" /> {CELLULE_ECOUTE.phone}
        </a>
      </p>
      <Link href={href} className="font-medium text-primary hover:underline">
        Ouvrir la rubrique « Écoute et soutien »
      </Link>
    </div>
  );
}
