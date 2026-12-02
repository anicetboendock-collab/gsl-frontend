/**
 * Logique pure du reporting (cahier des charges §4.8) : formatage, regroupement et calcul de parts.
 * Réutilisée par les composants de `src/components/reporting` (tableau de bord administrateur,
 * espace partenaire / institution). Aucune donnée n'est inventée : on ne calcule que ce que
 * l'appelant fournit.
 */

export interface BreakdownInput {
  /** Identifiant stable (code de guichet, statut…). */
  key: string;
  /** Libellé affiché. */
  label: string;
  /** Valeur ; `null` = masquée par le serveur (ex. case de moins de 3 éléments). */
  value: number | null;
}

export interface BreakdownRow extends BreakdownInput {
  /** Part entière en % du total des valeurs visibles (0 si masquée ou total nul). */
  percent: number;
}

/** Nombre au format français (espace fine insécable). `null`/`undefined` -> « – ». */
export function formatNumber(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "–";
  return value.toLocaleString("fr-FR");
}

/** Montant en dollars américains, comme le reste du portail. */
export function formatUsd(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "–";
  return `${value.toLocaleString("fr-FR")} USD`;
}

/** Pourcentage entier, ex. « 42 % ». */
export function formatPercent(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "–";
  return `${Math.round(value)} %`;
}

/** Part de `part` dans `total` en %, `null` si le total est nul ou invalide. */
export function ratioPercent(part: number | null | undefined, total: number | null | undefined): number | null {
  if (part == null || total == null || total <= 0) return null;
  return Math.min(100, Math.max(0, (part / total) * 100));
}

/**
 * Trie par valeur décroissante (ex æquo : libellé), valeurs masquées en dernier, et calcule des
 * parts entières dont la somme fait exactement 100 (méthode du plus fort reste).
 */
export function computeBreakdown(items: BreakdownInput[]): BreakdownRow[] {
  const sorted = [...items].sort((a, b) => {
    const av = a.value ?? -1;
    const bv = b.value ?? -1;
    if (bv !== av) return bv - av;
    return a.label.localeCompare(b.label, "fr");
  });
  const total = sorted.reduce((sum, item) => sum + (item.value ?? 0), 0);
  if (total <= 0) return sorted.map((item) => ({ ...item, percent: 0 }));

  const raw = sorted.map((item) => ((item.value ?? 0) / total) * 100);
  const floors = raw.map((r) => Math.floor(r));
  let remaining = 100 - floors.reduce((s, f) => s + f, 0);
  const order = raw
    .map((r, index) => ({ index, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);
  for (const { index } of order) {
    if (remaining <= 0) break;
    if ((sorted[index]?.value ?? 0) > 0) {
      floors[index] = (floors[index] ?? 0) + 1;
      remaining -= 1;
    }
  }
  return sorted.map((item, i) => ({ ...item, percent: floors[i] ?? 0 }));
}

/** Plus grande valeur visible (au moins 1, pour éviter une division par zéro). */
export function maxValue(rows: { value: number | null }[]): number {
  return Math.max(1, ...rows.map((r) => r.value ?? 0));
}

/** Largeur de barre en % (0 à 100) pour une valeur donnée. */
export function barWidth(value: number | null, max: number): number {
  if (value == null || value <= 0 || max <= 0) return 0;
  return Math.min(100, (value / max) * 100);
}
