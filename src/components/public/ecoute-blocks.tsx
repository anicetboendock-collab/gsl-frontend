import type { ReactNode } from "react";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { cn } from "@/lib/cn";
import { CELLULE_ECOUTE, ECOUTE_PAGE_PATH } from "@/lib/ecoute";
import { CtaLink, CtaRow, Prose, Section } from "@/components/public/ui";

/**
 * Cellule d'écoute (note GCL-SITE-2026-11-SM) : coordonnées et rubrique courte « Vous n'êtes pas seul » des pages
 * Étudiants-chercheurs, Parcours MPME, Foi et Prospérité et Bootcamps. Lien vers la page « Santé mentale et
 * bien-être » (/ecoute), numéro et courriel de la cellule.
 */

const LINK = "font-semibold text-primary underline underline-offset-4";

/** « WhatsApp, 24 heures sur 24 : 0999 900 057 (+243 999 900 057) · Courriel : ecoute@… ». */
export function CelluleEcouteCoordonnees({ className }: { className?: string }) {
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", className)}>
      <span>
        WhatsApp, 24 heures sur 24 :{" "}
        <a href={CELLULE_ECOUTE.whatsappHref} target="_blank" rel="noopener noreferrer" className={cn(LINK, "whitespace-nowrap")}>
          {CELLULE_ECOUTE.phone}
        </a>{" "}
        (
        <a href={CELLULE_ECOUTE.telHref} className={cn(LINK, "whitespace-nowrap")}>
          {CELLULE_ECOUTE.phoneIntl}
        </a>
        )
      </span>
      <span aria-hidden>·</span>
      <span>
        Courriel :{" "}
        <a href={CELLULE_ECOUTE.mailtoHref} className={cn(LINK, "break-all")}>
          {CELLULE_ECOUTE.email}
        </a>
      </span>
    </p>
  );
}

/** Les trois boutons de la note (section 1, « Comment nous joindre »). */
export function CelluleEcouteBoutons({ className }: { className?: string }) {
  return (
    <CtaRow className={className}>
      <CtaLink href={CELLULE_ECOUTE.whatsappHref} external>
        <MessageCircle aria-hidden className="h-4 w-4 shrink-0" />
        Écrire sur WhatsApp
      </CtaLink>
      <CtaLink href={CELLULE_ECOUTE.telHref} variant="outline">
        <Phone aria-hidden className="h-4 w-4 shrink-0" />
        Appeler la cellule d&apos;écoute
      </CtaLink>
      <CtaLink href={CELLULE_ECOUTE.mailtoHref} variant="outline">
        <Mail aria-hidden className="h-4 w-4 shrink-0" />
        Écrire à la cellule d&apos;écoute
      </CtaLink>
    </CtaRow>
  );
}

/** Rubrique courte « Vous n'êtes pas seul » (note, section 2). `children` : boutons propres à la page, à la suite. */
export function VousNetesPasSeul({ muted = true, children }: { muted?: boolean; children?: ReactNode }) {
  return (
    <Section id="vous-n-etes-pas-seul" title="Vous n'êtes pas seul" muted={muted}>
      <div data-testid="vous-n-etes-pas-seul">
        <Prose>
          <p>
            Le Programme accompagne la personne entière. Une cellule d&apos;écoute gratuite et confidentielle est à votre
            disposition.
          </p>
          <CelluleEcouteCoordonnees />
        </Prose>
        <CtaRow className="mt-8">
          <CtaLink href={ECOUTE_PAGE_PATH} variant="outline" arrow>
            Santé mentale et bien-être
          </CtaLink>
          {children}
        </CtaRow>
      </div>
    </Section>
  );
}
