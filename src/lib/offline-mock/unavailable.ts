/**
 * Lectures pour lesquelles le mode hors ligne n'a pas de données conformes : répondre `[]` ou un objet
 * générique faisait planter les pages. On répond honnêtement « indisponible » (503) : la page affiche son
 * état d'erreur.
 */
const WITHOUT_DATA: RegExp[] = [
  /^\/admin\/(equipe|particuliers|appels-d-offres|bibliotheque|carrieres(\/.*)?|barometre(\/.*)?)$/,
  /^\/admin\/classeurs\/(outils|exemplaires)$/,
  /^\/(admin\/)?reserve-ingenieurs(\/(admin\/)?(dossiers|mon-dossier))?$/,
  /^\/arbitrage\/(index\/activation|index\/apercu|grilles\/[^/]+)$/,
  /^\/documentaire\/(registre|referentiel|journal)$/,
  /^\/documents-du-programme\/budget$/,
  /^\/detenteur\/vue-ensemble$/,
  /^\/tableau-de-bord\/institution\/indicateurs$/,
  /^\/(suivi-memoire|suivi-pme)\/indicateurs$/,
  /^\/suivi-jurys\/(apercu|suivi-evaluation|sessions\/[^/]+)$/,
  /^\/kyu\/(supervision\/file|tableau-de-bord)$/,
  /^\/ecoute\/statistiques$/,
  /^\/doleances\/statistiques$/,
  /^\/(particulier|parrain)\/tableau-de-bord$/,
  /^\/parrain\/(college|declarations|engagement)$/,
];

export function hasNoOfflineData(path: string): boolean {
  return WITHOUT_DATA.some((pattern) => pattern.test(path));
}

export const unavailableBody = {
  error: { code: "OFFLINE_NO_DATA", message: "Données non disponibles en mode hors ligne (démonstration sans serveur)." },
};
