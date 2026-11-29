"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDepotVerrouHref } from "@/components/public/deposer-verrou-link";
import { LatticeCorner } from "@/components/public/illustrations";

/**
 * « Vous etes… » (fiche B1) : cinq cartes cliquables en mosaique, la premiere mise en avant.
 * Chaque carte entiere mene a la destination de son bouton (un seul lien par carte, jamais
 * de lien dans un lien). Le numero est decoratif.
 */
export function HomeAudienceCards() {
  const depotHref = useDepotVerrouHref();
  const cards = [
    {
      profile: "Étudiant ou chercheur",
      offer: "Faites de votre mémoire un projet d'entreprise, financé et encadré.",
      cta: "Mon parcours",
      href: "/etudiants-chercheurs",
    },
    {
      profile: "MPME congolaise",
      offer: "Intégrez les circuits fournisseurs des grandes entreprises.",
      cta: "Parcours MPME",
      href: "/pme",
    },
    {
      profile: "Entreprise donneuse d'ordre",
      offer: "Transformez vos importations en fournisseurs locaux et démontrez votre conformité.",
      cta: "Déposer un verrou",
      href: depotHref,
    },
    {
      profile: "Détenteur de technologie",
      offer: "Faites produire votre technologie éprouvée en RDC, sous licence.",
      cta: "Guichet international",
      href: "/guichet-international",
    },
    {
      profile: "Investisseur",
      offer: "Financez les industries de demain, adossées à des marchés réels.",
      cta: "Investir",
      href: "/investisseurs",
    },
  ];

  return (
    <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:grid-rows-2 lg:gap-5">
      {cards.map((card, index) => {
        const featured = index === 0;
        return (
          <li key={card.profile} className={cn("min-w-0", featured && "md:col-span-2 lg:col-span-1 lg:row-span-2")}>
            <Link
              href={card.href}
              className={cn(
                "focus-ring group relative flex h-full flex-col overflow-hidden rounded-lg border p-6 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-1 sm:p-7",
                featured
                  ? "tone-ink border-transparent hover:shadow-[0_24px_48px_-20px_rgba(0,63,146,0.6)]"
                  : "border-border bg-surface hover:border-foreground/25 hover:shadow-[0_18px_40px_-22px_rgba(28,28,28,0.35)]",
              )}
            >
              {featured && <LatticeCorner corner="bottom-right" className="h-64 w-64 text-ink-foreground/[0.08]" />}
              <span aria-hidden className="relative font-sans text-sm font-semibold tabular-nums tracking-[0.12em] text-kicker">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3
                className={cn(
                  "relative mt-4 font-display font-bold leading-tight text-foreground",
                  featured ? "text-display-sm lg:mt-auto" : "text-xl",
                )}
              >
                {card.profile}
              </h3>
              <p
                className={cn(
                  "relative mt-3 flex-1 leading-relaxed",
                  featured ? "max-w-sm flex-none text-lg text-foreground/85" : "text-[0.9375rem] text-muted-foreground",
                )}
              >
                {card.offer}
              </p>
              <span
                className={cn(
                  "relative mt-6 inline-flex items-center gap-2 text-[0.9375rem] font-semibold",
                  featured ? "w-fit rounded-md bg-cta px-4 py-2.5 text-cta-foreground" : "text-heading",
                )}
              >
                {card.cta}
                <ArrowRight aria-hidden className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
