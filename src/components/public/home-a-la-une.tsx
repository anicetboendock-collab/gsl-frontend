import Link from "next/link";
import { ArrowRight, HeartHandshake } from "lucide-react";
import { CELLULE_ECOUTE, ECOUTE_PAGE_PATH } from "@/lib/ecoute";
import { SideIllustration } from "@/components/public/visuels";

/**
 * « À la une » de la page d'accueil (demande du client du 19 novembre 2026 : Elle Fournit et la santé mentale
 * doivent être mis en avant). Textes repris de la note GCL-SITE-2026-11-EF (annexe A, blocs 1, 2 et 5) et de la
 * page /ecoute (note GCL-SITE-2026-11-SM). Lien WhatsApp simple, sans suivi (note EF, chapitre 10.2).
 */
export function HomeALaUne() {
  return (
    <section aria-labelledby="a-la-une-titre" className="border-b border-border bg-surface">
      <div className="container py-12 lg:py-16">
        <h2 id="a-la-une-titre" className="font-display text-2xl font-bold text-heading sm:text-3xl">
          À la une
        </h2>
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <article
            className="relative flex flex-col overflow-hidden rounded-xl border border-border bg-background p-6 shadow-sm sm:p-8"
            data-testid="a-la-une-elle-fournit"
          >
            <div className="pointer-events-none absolute -bottom-4 -right-4 hidden w-40 opacity-50 lg:block" aria-hidden>
              <SideIllustration name="femmes" opacity={1} />
            </div>
            <p className="text-xs font-semibold uppercase tracking-wide text-flame">Un projet de Génération Contenu Local</p>
            <h3 className="mt-2 font-display text-2xl font-bold text-heading">Elle Fournit 2027</h3>
            <p className="mt-3 max-w-prose text-base leading-relaxed text-foreground/90">
              Femmes au cœur des chaînes d&apos;approvisionnement, pour une participation inclusive, équitable et
              responsable. La femme n&apos;est pas seulement bénéficiaire de l&apos;économie : elle en est fournisseur.
            </p>
            <p className="mt-3 max-w-prose text-sm text-muted-foreground">
              Candidatures : du 20 novembre 2026 au 5 février 2027, uniquement en ligne. Bootcamp à Kolwezi (8 au 12 mars
              2027) et à Kinshasa (29 au 31 mars 2027).
            </p>
            <div className="mt-6 flex flex-wrap gap-3 lg:max-w-[70%]">
              <Link
                href="/elle-fournit/candidature"
                className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Je dépose ma candidature <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
              <Link
                href="/elle-fournit"
                className="focus-ring inline-flex min-h-11 items-center rounded-lg border border-border px-4 py-2 text-sm font-semibold text-heading hover:bg-surface-muted"
              >
                Découvrir Elle Fournit
              </Link>
            </div>
          </article>

          <article
            className="relative flex flex-col overflow-hidden rounded-xl border border-border bg-background p-6 shadow-sm sm:p-8"
            data-testid="a-la-une-ecoute"
          >
            <div className="pointer-events-none absolute -bottom-4 -right-4 hidden w-40 opacity-50 lg:block" aria-hidden>
              <SideIllustration name="sante" opacity={1} />
            </div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-heading">
              <HeartHandshake aria-hidden className="h-4 w-4" /> Gratuit et confidentiel
            </p>
            <h3 className="mt-2 font-display text-2xl font-bold text-heading">Santé mentale et bien-être</h3>
            <p className="mt-3 max-w-prose text-base leading-relaxed text-foreground/90">
              Votre réussite est notre réussite. Et il n&apos;y a pas de réussite durable sans un esprit en bonne santé.
              La cellule d&apos;écoute du Programme vous accompagne dans les moments difficiles.
            </p>
            <p className="mt-3 max-w-prose text-sm text-muted-foreground">
              {CELLULE_ECOUTE.phone}, sur WhatsApp, 24 h sur 24.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 lg:max-w-[70%]">
              <a
                href={CELLULE_ECOUTE.whatsappHref}
                className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Écrire sur WhatsApp
              </a>
              <Link
                href={ECOUTE_PAGE_PATH}
                className="focus-ring inline-flex min-h-11 items-center rounded-lg border border-border px-4 py-2 text-sm font-semibold text-heading hover:bg-surface-muted"
              >
                En savoir plus
              </Link>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
