import Link from "next/link";
import { ArrowRight, HeartHandshake } from "lucide-react";
import { CELLULE_ECOUTE, ECOUTE_PAGE_PATH } from "@/lib/ecoute";
import { elleFournitWindow } from "@/lib/agenda-programme";

/**
 * « À la une » de la page d'accueil (demande du client du 19 novembre 2026 : Elle Fournit et la santé mentale
 * doivent être mis en avant). Textes repris de la note GCL-SITE-2026-11-EF (annexe A, blocs 1, 2 et 5) et de la
 * page /ecoute (note GCL-SITE-2026-11-SM). Lien WhatsApp simple, sans suivi (note EF, chapitre 10.2).
 */
export function HomeALaUne({ now = new Date() }: { now?: Date }) {
  // Hors de la période de candidature (date contrôlée par le serveur), le dépôt n'est pas proposé.
  const periode = elleFournitWindow(now);
  return (
    

<section
  aria-labelledby="actualites-titre"
  className="border-b border-border bg-surface md:px-4"
>
  <div className="container py-14 lg:py-20">

    {/* Section introduction */}
    <header className="mb-9 flex flex-col gap-3 sm:mb-11">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
        Actualités & initiatives
      </p>

      <div className="max-w-2xl">
        <h2
          id="actualites-titre"
          className="font-display text-3xl font-bold tracking-tight text-heading sm:text-4xl"
        >
          À la une
        </h2>

        <p className="mt-3 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base">
          Découvrez les initiatives et les actualités qui
          accompagnent l&apos;engagement des femmes et leur
          participation à l&apos;économie.
        </p>
      </div>
    </header>

    {/* Main editorial layout */}
    <div className="grid items-start gap-6 lg:grid-cols-[1.55fr_0.85fr]">

      {/* Featured announcement */}
      <article
        className="relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-background"
        data-testid="a-la-une-elle-fournit"
      >
        {/* Announcement header */}
        <div className="border-b border-border px-6 py-5 sm:px-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="inline-flex items-center rounded-md bg-flame/10 px-3 py-1.5 text-xs font-bold text-flame-700">
              {periode === "ouvert" ? "Appel à candidatures" : periode === "clos" ? "Candidatures closes" : "Candidatures à venir"}
            </span>

            <span className="text-xs text-muted-foreground">
              Génération Contenu Local
            </span>
          </div>
        </div>

        {/* Main content */}
        <div className="flex flex-1 flex-col p-6 sm:p-8">

          <div className="max-w-2xl">
            <h3 className="font-display text-3xl font-bold tracking-tight text-heading sm:text-4xl">
              Elle Fournit{" "}
              <span className="text-flame">2027</span>
            </h3>

            <p className="mt-5 text-lg font-medium leading-relaxed text-foreground sm:text-xl">
              Et si les femmes prenaient pleinement leur place
              dans les chaînes d&apos;approvisionnement ?
            </p>

            <p className="mt-4 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base">
              Une initiative qui valorise le rôle des femmes
              en tant que fournisseurs et encourage leur
              participation à des chaînes de valeur plus
              inclusives, équitables et responsables.
            </p>
          </div>

          {/* Important dates */}
          <div className="mt-8 grid gap-5 border-y border-border py-6 sm:grid-cols-2">

            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                Période de candidature
              </p>

              <p className="mt-2 text-base font-bold leading-snug text-heading">
                20 nov. 2026 – 5 fév. 2027
              </p>

              <p className="mt-2 text-xs text-muted-foreground">
                Candidatures exclusivement en ligne
              </p>
            </div>

            <div className="sm:border-l sm:border-border sm:pl-6">
              <p className="text-xs font-semibold text-muted-foreground">
                Bootcamps
              </p>

              <p className="mt-2 text-base font-bold text-heading">
                Kolwezi et Kinshasa
              </p>

              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                8–12 mars et 29–31 mars 2027
              </p>
            </div>

          </div>

          {/* Actions */}
          <div className="mt-7 flex flex-col items-start gap-3 sm:flex-row sm:items-center">

            {periode === "ouvert" && (
              <Link
                href="/elle-fournit/candidature"
                className="focus-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 sm:w-auto"
              >
                Déposer ma candidature
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            )}

            <Link
              href="/elle-fournit"
              className="focus-ring inline-flex min-h-11 items-center justify-center px-2 py-2 text-sm font-semibold text-heading underline-offset-4 transition-colors hover:text-primary hover:underline"
            >
              Découvrir l&apos;initiative
            </Link>

          </div>
        </div>
      </article>

      {/* Listening service */}
      <article
        className="flex min-w-0 flex-col rounded-xl border border-border bg-background"
        data-testid="a-la-une-ecoute"
      >

        {/* Service header */}
        <div className="flex items-center gap-3 border-b border-border px-6 py-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HeartHandshake aria-hidden className="h-5 w-5" />
          </div>

          <div>
            <p className="text-sm font-bold text-heading">
              Cellule d&apos;écoute
            </p>

            <p className="mt-0.5 text-xs text-muted-foreground">
              Un service d&apos;accompagnement
            </p>
          </div>
        </div>

        {/* Service content */}
        <div className="flex flex-1 flex-col p-6">

          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Votre bien-être compte
          </p>

          <h3 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-heading">
            Vous n&apos;avez pas à traverser les difficultés seule.
          </h3>

          <p className="mt-4 text-sm leading-7 text-foreground/85">
            Les défis personnels peuvent parfois peser sur
            votre parcours. Un espace d&apos;écoute est disponible
            pour vous permettre d&apos;en parler.
          </p>

          <p className="mt-3 text-sm leading-7 text-muted-foreground">
            La cellule d&apos;écoute du Programme vous propose
            un accompagnement gratuit et confidentiel pour
            échanger sur vos difficultés et trouver du soutien.
          </p>

          {/* Availability */}
          <div className="mt-7 border-l-2 border-primary bg-surface-muted px-4 py-4">
            <p className="text-xs font-semibold text-muted-foreground">
              Disponibilité
            </p>

            <p className="mt-1 text-base font-bold text-heading">
              24 h/24, sur WhatsApp
            </p>

            <p className="mt-1 text-sm text-muted-foreground">
              {CELLULE_ECOUTE.phone}
            </p>
          </div>

          {/* Service actions */}
          <div className="mt-6 flex flex-col items-start gap-3">

            <a
              href={CELLULE_ECOUTE.whatsappHref}
              className="focus-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Nous écrire sur WhatsApp
            </a>

            <Link
              href={ECOUTE_PAGE_PATH}
              className="focus-ring inline-flex min-h-11 items-center justify-center px-2 py-2 text-sm font-semibold text-heading underline-offset-4 transition-colors hover:text-primary hover:underline"
            >
              Découvrir le service
            </Link>

          </div>
        </div>
      </article>

    </div>
  </div>
</section>


  );
}
