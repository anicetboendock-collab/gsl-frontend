import Image from "next/image";
import type { ReactNode } from "react";
import { CalendarDays, Clock, MapPin, Users } from "lucide-react";

/**
 * Briques des pages d'événements à adresse stable (/agenda/elle-fournit-2027, /agenda/cap-contenu-local-2027,
 * /agenda/local-content-share-award-2028, Conférence sur /is-sante) : faits clés et affiches.
 */
const ICONS = { date: CalendarDays, heure: Clock, lieu: MapPin, public: Users } as const;

export function EventFacts({
  facts,
  className,
}: {
  facts: { kind: keyof typeof ICONS; label: string; value: ReactNode }[];
  className?: string;
}) {
  return (
    <dl className={`grid max-w-3xl gap-4 sm:grid-cols-2 ${className ?? ""}`}>
      {facts.map((fact) => {
        const Icon = ICONS[fact.kind];
        return (
          <div key={fact.label} className="rounded-xl border border-border bg-surface p-4">
            <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Icon aria-hidden className="h-4 w-4 shrink-0" />
              {fact.label}
            </dt>
            <dd className="mt-1 font-medium">{fact.value}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export interface Poster {
  id: string;
  title: string;
  alt: string;
  png: string;
  pdf: string;
  width: number;
  height: number;
}

/** Affiches de l'événement (PNG web affiché, PNG et PDF A3 à télécharger). */
export function PosterGallery({ posters }: { posters: Poster[] }) {
  return (
    <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
      {posters.map((poster) => (
        <li key={poster.id} className="min-w-0" data-poster={poster.id}>
          <figure>
            <a href={poster.png} className="focus-ring block overflow-hidden rounded-lg border border-border bg-surface">
              {/* Affichage redimensionne et converti par next/image ; les liens servent le PNG d'origine. */}
              <Image
                src={poster.png}
                alt={poster.alt}
                width={poster.width}
                height={poster.height}
                sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
                quality={90}
                className="h-auto w-full"
              />
            </a>
            <figcaption className="mt-3 text-sm font-semibold text-foreground">{poster.title}</figcaption>
          </figure>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <a href={poster.png} download className="font-medium text-primary hover:underline">
              Image (PNG)
            </a>
            <a href={poster.pdf} download className="font-medium text-primary hover:underline">
              Affiche A3 à imprimer (PDF)
            </a>
          </p>
        </li>
      ))}
    </ul>
  );
}
