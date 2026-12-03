/**
 * Logique pure de l'espace investisseur (sprint 9). Aucun endpoint de manifestation d'intérêt ni de
 * demande de financement n'existe : l'intérêt passe par le formulaire « Rendez-vous investisseur »
 * déjà en service. On ne fait ici que préremplir ses champs, que l'investisseur voit et peut modifier.
 */

/** Borne du champ « message » du formulaire de rendez-vous. */
export const INTEREST_MESSAGE_MAX = 2000;

export interface InterestProblem {
  title: string;
  guichet: { code: string; name: string };
  company: { name: string };
}

/** Texte proposé dans le message quand la demande part d'une problématique publiée. */
export function interestMessage(problem: InterestProblem): string {
  const text = `Intérêt pour la problématique « ${problem.title} » (${problem.guichet.code} · ${problem.guichet.name}), publiée par ${problem.company.name}.`;
  return text.slice(0, INTEREST_MESSAGE_MAX);
}

/** Champs préremplis : identité du compte connecté et, le cas échéant, la problématique visée. */
export function interestInitialValues(
  user: { fullName?: string | null; email?: string | null } | null | undefined,
  problem?: InterestProblem,
): Record<string, string> {
  const values: Record<string, string> = {};
  if (user?.fullName) values.fullName = user.fullName;
  if (user?.email) values.email = user.email;
  if (problem) values.message = interestMessage(problem);
  return values;
}
