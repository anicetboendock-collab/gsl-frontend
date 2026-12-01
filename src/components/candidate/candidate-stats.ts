/** Indicateurs du tableau de bord candidat (étudiant ou chercheur), calculés à partir de /candidatures?scope=own. */

export interface StatApplication {
  id: string;
  status: string;
  createdAt: string;
}

export function computeApplicationStats<T extends StatApplication>(applications: T[] | undefined) {
  const list = applications ?? [];
  return {
    total: list.length,
    inReview: list.filter((a) => a.status === "SUBMITTED" || a.status === "UNDER_REVIEW").length,
    incomplete: list.filter((a) => a.status === "INCOMPLETE"),
    validated: list.filter((a) => a.status === "VALIDATED").length,
    rejected: list.filter((a) => a.status === "REJECTED").length,
    drafts: list.filter((a) => a.status === "DRAFT").length,
  };
}

export function mostRecent<T extends { createdAt: string }>(items: T[] | undefined, count: number): T[] {
  return [...(items ?? [])]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, count);
}

/** « 1 demande », « 3 demandes » : accord du nom selon le nombre. */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count > 1 ? plural : singular}`;
}
