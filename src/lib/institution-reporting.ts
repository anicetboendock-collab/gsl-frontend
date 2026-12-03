/**
 * Mise en forme du reporting des espaces institution et partenaire pour les composants de
 * `src/components/reporting`. Aucune donnée n'est calculée à la place du serveur : on ne fait que
 * traduire les cases reçues (une case masquée reste masquée).
 */
import type { BreakdownInput } from "@/lib/reporting";

/** Case agrégée de `GET /tableau-de-bord/institution/indicateurs`. */
export interface AggregateCell {
  label: string;
  value: number | null;
  masked: boolean;
}

/**
 * Cases agrégées -> barres. `labelFor` n'agit que sur l'affichage. Une case masquée n'a pas de
 * valeur (« < 3 ») ; une case non masquée sans valeur compte pour zéro.
 */
export function aggregateItems(cells: AggregateCell[], labelFor: (label: string) => string = (label) => label): BreakdownInput[] {
  return cells.map((cell) => ({
    key: cell.label,
    label: labelFor(cell.label),
    value: cell.masked ? null : (cell.value ?? 0),
  }));
}

/** Libellé « code nom » d'un guichet, ou le code seul s'il est inconnu. */
export function guichetLabel(guichets: { code: string; name: string }[]): (code: string) => string {
  const names = new Map(guichets.map((g) => [g.code, g.name]));
  return (code) => {
    const name = names.get(code);
    return name ? `${code} ${name}` : code;
  };
}

export interface GuichetProjects {
  guichet?: { id: string; name: string; code: string };
  projectsCount: number;
}

/** `byGuichet` de `GET /reporting/kpi` -> barres ; les lignes sans guichet sont écartées. */
export function projectsByGuichet(rows: GuichetProjects[] | null | undefined): BreakdownInput[] {
  return (rows ?? []).flatMap((row) =>
    row.guichet ? [{ key: row.guichet.id, label: row.guichet.name, value: row.projectsCount }] : [],
  );
}
