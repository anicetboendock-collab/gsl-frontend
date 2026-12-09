import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { RESERVE_PATH, reserveBannerVisible } from "@/lib/guichet-brevets";

/**
 * Bandeau de lancement de la page d'accueil (note GCL-SITE-2026-11-RIT, chapitre 1) : « Nouveau : Réserve des ingénieurs,
 * candidatez », du 30 novembre 2026 à 0 h au 31 janvier 2027 inclus, heure de Kinshasa. La date est contrôlée côté
 * serveur à chaque requête (page d'accueil rendue dynamiquement) : hors période, rien n'est rendu. Aucune bordure
 * colorée décorative (demande du client du 19 novembre 2026).
 */
export function ReserveHomeBanner({ now = new Date() }: { now?: Date }) {
  if (!reserveBannerVisible(now)) return null;
  return (
    <aside aria-label="Réserve des ingénieurs" className="banner-ticker border-b border-border bg-primary/[0.06]" data-testid="reserve-home-banner">
      <div className="banner-ticker-track container flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 py-2.5 text-center text-sm text-foreground">
        <span>
          <strong className="font-semibold">Nouveau</strong> : Réserve des ingénieurs,
        </span>
        <Link
          href={RESERVE_PATH}
          className="focus-ring inline-flex items-center gap-1 rounded font-semibold text-primary underline underline-offset-4"
        >
          candidatez <ArrowRight aria-hidden className="h-3.5 w-3.5" />
        </Link>
      </div>
    </aside>
  );
}
