import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TRADITIONS, TRADITION_META, subEntryHref, type Tradition } from "@/lib/dcl";

/**
 * Choix du volet avant l'inscription (note GCL-SITE-2026-11-COR, 4.1). Le volet choisi ouvre le formulaire de la
 * sous-entrée, qui l'enregistre : dans la communauté déclarée du fidèle (`DeclarationCommunaute.tradition`) ou dans
 * la fiche de la communauté (`Eglise.tradition`).
 */
const POUR_QUI: Record<Tradition, string> = {
  CHRETIEN_DIMANCHE: "Églises qui célèbrent le dimanche",
  MUSULMAN_VENDREDI: "mosquées",
  ADVENTISTE_SABBAT: "communautés adventistes",
};

export type Parcours = "fidele" | "communaute";

const SUFFIX: Record<Parcours, string> = { fidele: "inscription", communaute: "inscrire-ma-communaute" };

export function voletHref(tradition: Tradition, parcours: Parcours): string {
  return `${subEntryHref(tradition)}/${SUFFIX[parcours]}`;
}

export function VoletChoice({ parcours }: { parcours: Parcours }) {
  return (
    <ul className="grid max-w-4xl gap-4 sm:grid-cols-3" aria-label="Choisissez votre volet">
      {TRADITIONS.map((t) => (
        <li key={t} className="min-w-0">
          <Link
            href={voletHref(t, parcours)}
            data-volet={t}
            className="focus-ring group flex h-full flex-col justify-between gap-4 rounded-lg border border-border bg-surface p-5 transition-colors hover:border-primary"
          >
            <span>
              <span className="block font-display text-lg font-semibold leading-snug text-heading">{TRADITION_META[t].sousEntree}</span>
              <span className="mt-1 block text-[0.9375rem] text-muted-foreground">({POUR_QUI[t]})</span>
            </span>
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
              Choisir ce volet
              <ArrowRight aria-hidden className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
