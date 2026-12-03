/**
 * Module Sujets : fermé (catégorie B, `docs/livrables/fonctions-plateforme-2026-11-25.md`). Le mode hors ligne
 * répond comme l'API quand `SUJETS_ENABLED` est faux : 404 `SUJETS_DISABLED` sur toutes les routes du module.
 */
export function isSujetsPath(path: string): boolean {
  const [pathname = ""] = path.split("?");
  return pathname.split("/").some((segment) => segment === "sujets" || segment.startsWith("sujets-")) || pathname.startsWith("/comite-technique");
}

export const sujetsClosedBody = { error: { code: "SUJETS_DISABLED", message: "Le module des sujets n'est pas ouvert." } };
