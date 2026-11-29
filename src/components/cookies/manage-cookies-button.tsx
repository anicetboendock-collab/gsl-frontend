"use client";

import type { MouseEvent } from "react";
import { openCookiePreferences } from "@/lib/cookie-consent";

/** Section « Cookies » de la politique de confidentialité : destination du lien sans JavaScript. */
export const COOKIES_POLICY_HREF = "/confidentialite#cookies";

/**
 * Lien « Gérer les cookies » du pied de page (note GCL-SITE-2026-11-COR, section 8 : plus de lien sans destination).
 * Il rouvre le panneau de consentement pour modifier le choix enregistré ; sans JavaScript, ou si l'utilisateur ouvre le
 * lien dans un nouvel onglet, il mène à la section « Cookies » de la politique de confidentialité.
 */
export function ManageCookiesButton({ className }: { className?: string }) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openCookiePreferences();
  }
  return (
    <a href={COOKIES_POLICY_HREF} onClick={onClick} className={className} data-testid="manage-cookies">
      Gérer les cookies
    </a>
  );
}
