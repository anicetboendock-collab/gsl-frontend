import Link from "next/link";
import { EF_PATHS, elleFournitWindow } from "@/lib/elle-fournit-public";

/**
 * Bandeau discret de la page d'accueil pendant la période de candidature Elle Fournit (note GCL-SITE-2026-11-EF,
 * chapitre 1) : du vendredi 20 novembre 2026 à 00 h 00 au vendredi 5 février 2027 à 23 h 59, heure de Kinshasa. La date
 * est contrôlée côté serveur à chaque requête (page rendue dynamiquement) : hors période, rien n'est rendu.
 */
export function ElleFournitHomeBanner({ now = new Date() }: { now?: Date }) {
  if (elleFournitWindow(now) !== "ouvert") return null;
  return (
    <aside
      aria-label="Elle Fournit 2027"
      className="banner-ticker border-b border-border bg-accent-50 dark:bg-accent-950/40"
      data-testid="ef-home-banner"
    >
      <div className="banner-ticker-track container flex flex-wrap items-center justify-center gap-x-3 gap-y-1 py-2.5 text-center text-sm text-foreground">
        <p>
          <strong className="font-semibold">Elle Fournit 2027</strong> :
          candidatures ouvertes jusqu&apos;au{" "}
          <time dateTime="2027-02-05T23:59:00+01:00">
            vendredi 5 février 2027 à 23 h 59
          </time>{" "}
          (heure de Kinshasa).
        </p>
        <Link
          href={EF_PATHS.fr.accueil}
          className="focus-ring rounded font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
        >
          Voir le programme
        </Link>
      </div>
    </aside>
  );
}