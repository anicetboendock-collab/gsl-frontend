/** Rubriques du Registre de la propriété réelle : fermé tant que OWNERSHIP_REGISTRY_ENABLED est faux côté API. */
export function isRegistryHref(href: string): boolean {
  return (href.split("?")[0] ?? "").split("/").includes("propriete-reelle");
}

/**
 * Retire les entrées du Registre de la propriété réelle tant que le module n'est pas confirmé ouvert.
 * `enabled` indéfini (chargement ou erreur) = fermé : rien n'apparaît puis ne disparaît.
 */
export function withoutClosedRegistry<T extends { href: string }>(items: T[], enabled: boolean | undefined): T[] {
  return enabled ? items : items.filter((item) => !isRegistryHref(item.href));
}
