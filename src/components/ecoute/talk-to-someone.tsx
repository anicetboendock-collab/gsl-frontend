"use client";

import { HeartHandshake, Mail, MessageCircle, Phone, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { CELLULE_ECOUTE } from "@/lib/ecoute";

/**
 * Bouton « Parler à quelqu'un » des tableaux de bord des bénéficiaires (note GCL-SITE-2026-11-SM, section 2).
 *
 * Règle du Programme, confidentialité technique : la plateforme n'enregistre RIEN du recours à la cellule. Ce
 * composant n'a qu'un état local d'affichage : aucun appel d'API, aucun journal, aucun stockage (ni cookie, ni
 * localStorage), aucune donnée du compte dans les liens (WhatsApp sans texte prérempli, sans référent transmis).
 * Discret : pas d'animation, pas de clignotement, pas de fenêtre surgissante (les coordonnées s'affichent dans un
 * bandeau sous la barre supérieure, seulement après un clic).
 */
export const TALK_PANEL_ID = "parler-a-quelqu-un";

export function TalkToSomeoneButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={TALK_PANEL_ID}
      className="focus-ring inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground"
    >
      <HeartHandshake aria-hidden className="h-4 w-4 shrink-0" />
      <span aria-hidden className="sm:hidden">
        Parler
      </span>
      <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">Parler à quelqu&apos;un</span>
    </button>
  );
}

const LINK = "inline-flex items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline";

export function TalkToSomeonePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <section
      id={TALK_PANEL_ID}
      aria-label="Cellule d'écoute"
      hidden={!open}
      className={cn("border-b border-border bg-[var(--dash-soft)]/70 px-4 py-4 text-sm lg:px-8", !open && "hidden")}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <p className="text-foreground">
            Cellule d&apos;écoute du Programme, gratuite et confidentielle. Personne d&apos;autre dans le Programme n&apos;en
            est informé.
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            <li>
              <a href={CELLULE_ECOUTE.whatsappHref} target="_blank" rel="noopener noreferrer" className={LINK}>
                <MessageCircle aria-hidden className="h-4 w-4 shrink-0" />
                WhatsApp, 24 h/24 : {CELLULE_ECOUTE.phone} ({CELLULE_ECOUTE.phoneIntl})
              </a>
            </li>
            <li>
              <a href={CELLULE_ECOUTE.telHref} className={LINK}>
                <Phone aria-hidden className="h-4 w-4 shrink-0" />
                Appeler : {CELLULE_ECOUTE.phoneIntl}
              </a>
            </li>
            <li>
              <a href={CELLULE_ECOUTE.mailtoHref} className={cn(LINK, "break-all")}>
                <Mail aria-hidden className="h-4 w-4 shrink-0" />
                {CELLULE_ECOUTE.email}
              </a>
            </li>
          </ul>
          <p className="text-muted-foreground">
            En cas de danger immédiat, rendez-vous au service des urgences de l&apos;hôpital le plus proche.
          </p>
        </div>
        <button type="button" onClick={onClose} className="focus-ring shrink-0 rounded-lg p-1 text-muted-foreground" aria-label="Masquer les coordonnées">
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
