import Link from "next/link";
import type { GuichetSummary } from "@/lib/server-api";
import { guichetAnchor } from "@/components/guichets/guichet-presentation";

/**
 * Les 12 guichets de la page d'accueil (code et intitulé français, tels que publiés sur /guichets), sous la rubrique
 * « 12 guichets sectoriels ». Demande du client du 19 novembre 2026 : la liste n'apparaît qu'une fois. L'ancien
 * bandeau défilant en affichait une seconde copie (pour boucler le défilement), visible à l'écran : liste statique
 * unique, sur plusieurs lignes.
 */
export function GuichetsMarquee({ guichets }: { guichets: GuichetSummary[] }) {
  if (guichets.length === 0) return null;
  return (
    <div className="container py-1">
      <ul aria-label="Les 12 guichets sectoriels" className="flex flex-wrap gap-3" data-testid="accueil-guichets">
        {guichets.map((guichet) => (
          <li key={guichet.id} className="min-w-0">
            <Link
              href={`/guichets#${guichetAnchor(guichet.code)}`}
              className="focus-ring group flex min-h-11 items-center gap-3 rounded-md border border-border bg-background px-4 py-3 transition-[border-color,background-color] duration-200 hover:border-primary-500 hover:bg-surface"
            >
              <span aria-hidden className="h-1.5 w-1.5 shrink-0 rotate-45 bg-dot" />
              <span className="shrink-0 whitespace-nowrap font-sans text-sm font-bold tracking-wide text-kicker">{guichet.code}</span>
              <span className="text-[0.9375rem] text-foreground/85 group-hover:text-foreground">{guichet.sector || guichet.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
