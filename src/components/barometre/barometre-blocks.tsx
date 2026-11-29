import Link from "next/link";
import { cn } from "@/lib/cn";
import { Callout } from "@/components/public/ui";
import { ALERTE_ETHIQUE_HREF, BAROMETRE, BAROMETRE_PHONE, BAROMETRE_TITLE } from "@/lib/barometre";

/**
 * Blocs partagés de la rubrique « Baromètre citoyen de l'acceptabilité » (note GCL-SITE-2026-11-BAR du 14 novembre 2026).
 * Textes mot pour mot ; les encadrés gris « Instructions pour le développeur » et « Note pour l'intégration » ne sont pas
 * publiés. Les encadrés au public (« Corruption ou peur de représailles ? », « Ce que le Programme est, et ce qu'il
 * n'est pas », « Gratuit, toujours ») le sont.
 */

/** Les trois entrées de la rubrique (tableau « Trois façons d'agir »). */
export const BAROMETRE_ENTRIES = [
  {
    href: BAROMETRE.voix,
    title: "Faire entendre votre voix",
    text: "Signalez une mauvaise pratique, une promesse non tenue ou un problème vécu près d'un site, ou saluez une bonne pratique. Vous recevez un code de suivi.",
  },
  {
    href: BAROMETRE.avis,
    title: "Donner votre avis",
    text: "Répondez en quelques minutes à l'enquête du Baromètre sur les entreprises installées dans votre territoire.",
  },
  {
    href: BAROMETRE.resultats,
    title: "Les résultats",
    text: "Consultez les indicateurs publiés par entreprise et par province, puis l'Index des Licences Sociales d'Opérer.",
  },
] as const;

/** Navigation entre l'accueil de la rubrique et ses trois entrées. */
export function BarometreNav({ current }: { current?: string }) {
  const links = [{ href: BAROMETRE.home, title: BAROMETRE_TITLE }, ...BAROMETRE_ENTRIES];
  return (
    <nav aria-label={BAROMETRE_TITLE} className="border-b border-border bg-surface">
      <ul className="container flex flex-wrap gap-x-6 gap-y-1 py-3 text-sm">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={current === link.href ? "page" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center text-foreground/80 underline-offset-4 hover:text-foreground hover:underline",
                current === link.href && "font-semibold text-heading",
              )}
            >
              {link.title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function EthicsLink({ children = "canal d'alerte éthique sécurisé" }: { children?: React.ReactNode }) {
  return (
    <Link href={ALERTE_ETHIQUE_HREF} className="font-medium text-primary underline underline-offset-4" data-testid="alerte-ethique">
      {children}
    </Link>
  );
}

export function CorruptionCallout() {
  return (
    <Callout title="Corruption ou peur de représailles ?" tone="accent">
      <p>
        Pour signaler un fait de corruption, ou si vous craignez des représailles, utilisez le <EthicsLink /> plutôt que ce
        formulaire. Votre identité y est encore mieux protégée.
      </p>
    </Callout>
  );
}

export function ProgrammeRoleCallout() {
  return (
    <Callout title="Ce que le Programme est, et ce qu'il n'est pas" tone="primary">
      <p>
        Le Programme Génération Contenu Local est une initiative privée d&apos;intérêt public. Il n&apos;est ni un tribunal, ni une
        administration, ni un régulateur : il ne sanctionne pas les entreprises. Son rôle est de faire entendre votre voix, de
        demander des réponses, de suivre les dossiers et de publier des résultats qui pèsent sur la réputation des entreprises et
        sur leur licence sociale d&apos;opérer.
      </p>
    </Callout>
  );
}

export function FreeCallout() {
  return (
    <Callout title="Gratuit, toujours">
      <p>
        Déposer un signalement, suivre son dossier et répondre à l&apos;enquête sont gratuits. Personne n&apos;est autorisé à demander
        de l&apos;argent au nom du Programme. Si quelqu&apos;un vous le propose, refusez et signalez-le au{" "}
        <a href={BAROMETRE_PHONE.href} className="font-semibold whitespace-nowrap underline underline-offset-4">
          {BAROMETRE_PHONE.display}
        </a>
        .
      </p>
    </Callout>
  );
}
