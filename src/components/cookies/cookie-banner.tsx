"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Cookie } from "lucide-react";
import { Button } from "@/components/ui/button";
import { focusTopModal } from "@/components/ui/modal-stack";
import {
  COOKIE_PREFERENCES_EVENT,
  type CookieConsentChoice,
  writeCookieConsent,
} from "@/lib/cookie-consent";

/**
 * Bandeau cookies (note p. 62 du dossier des contenus) : « Accepter » et « Refuser » de meme
 * visibilite (meme composant, meme variante, meme taille, meme ordre de tabulation).
 *
 * - Rendu par le serveur uniquement si aucun choix n'est enregistre (`initiallyOpen`) : pas
 *   d'apparition apres hydratation ni de saut de mise en page (position fixe, hors flux).
 * - Non modal : la page reste utilisable ; place en tete du document pour etre atteint en
 *   premier au clavier ; apres le choix, le focus passe au contenu principal.
 * - Aucun cookie de mesure d'audience n'est depose, quel que soit le choix.
 * - Compatible avec les modales (pages d'authentification) : sa hauteur est publiee dans
 *   `--cookie-banner-height` pour que la modale s'arrete au-dessus, et `data-modal-companion` l'inclut dans le
 *   piege de focus.
 */
export function CookieBanner({ initiallyOpen }: { initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const titleId = useId();
  const descriptionId = useId();
  const regionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function reopen() {
      setOpen(true);
      // Rouvert a la demande : le focus va au bandeau pour que le choix soit immediatement accessible.
      window.requestAnimationFrame(() => regionRef.current?.focus());
    }
    window.addEventListener(COOKIE_PREFERENCES_EVENT, reopen);
    return () => window.removeEventListener(COOKIE_PREFERENCES_EVENT, reopen);
  }, []);

  useEffect(() => {
    const region = regionRef.current;
    if (!open || !region) return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty("--cookie-banner-height", `${region.offsetHeight}px`);
    publish();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(publish);
    observer?.observe(region);
    return () => {
      observer?.disconnect();
      root.style.removeProperty("--cookie-banner-height");
    };
  }, [open]);

  function choose(choice: CookieConsentChoice) {
    writeCookieConsent(choice);
    setOpen(false);
    // Une modale ouverte garde le focus ; sinon il passe au contenu principal.
    if (focusTopModal()) return;
    const main = document.querySelector<HTMLElement>("main, [role='main']");
    if (main) {
      if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
    }
  }

  if (!open) return null;

  return (
    <div
      ref={regionRef}
      role="region"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      tabIndex={-1}
      data-testid="cookie-banner"
      data-modal-companion=""
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-border bg-background/95 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur focus:outline-none print:hidden"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-6 sm:px-6">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <Cookie className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0">
            <p id={titleId} className="font-sans text-sm font-semibold text-foreground">
              Cookies
            </p>
            <p id={descriptionId} className="mt-0.5 text-sm text-muted-foreground">
              Le site utilise des cookies strictement nécessaires à son fonctionnement (session, sécurité, langue). Les
              cookies de mesure d&apos;audience ne sont déposés qu&apos;avec votre accord.{" "}
              <Link href="/confidentialite#cookies" className="font-medium text-primary underline-offset-2 hover:underline">
                En savoir plus
              </Link>
            </p>
          </div>
        </div>
        <div className="grid shrink-0 grid-cols-2 gap-3 sm:flex">
          <Button type="button" variant="primary" size="md" className="min-w-[7.5rem] justify-center" onClick={() => choose("accepted")}>
            Accepter
          </Button>
          <Button type="button" variant="primary" size="md" className="min-w-[7.5rem] justify-center" onClick={() => choose("refused")}>
            Refuser
          </Button>
        </div>
      </div>
    </div>
  );
}
