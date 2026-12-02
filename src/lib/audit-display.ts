/**
 * Lisibilité du journal d'audit : libellés d'action en clair, identifiants et empreintes raccourcis, continuité de la
 * chaîne d'empreintes lorsque l'API les fournit. Aucun changement du contrat de l'API : on ne fait qu'habiller ce qu'elle renvoie.
 */

const VERBS: Record<string, string> = {
  create: "Création",
  created: "Création",
  update: "Modification",
  updated: "Modification",
  patch: "Modification",
  delete: "Suppression",
  deleted: "Suppression",
  remove: "Retrait",
  login: "Connexion",
  logout: "Déconnexion",
  view: "Consultation",
  read: "Consultation",
  list: "Consultation",
  download: "Téléchargement",
  upload: "Dépôt de fichier",
  export: "Export",
  import: "Import",
  submit: "Soumission",
  submitted: "Soumission",
  approve: "Approbation",
  approved: "Approbation",
  reject: "Rejet",
  rejected: "Rejet",
  validate: "Validation",
  validated: "Validation",
  decide: "Décision",
  decision: "Décision",
  publish: "Publication",
  published: "Publication",
  assign: "Affectation",
  send: "Envoi",
  sent: "Envoi",
  revoke: "Révocation",
  verify: "Vérification",
  close: "Clôture",
  closed: "Clôture",
  reopen: "Réouverture",
  anonymize: "Anonymisation",
  anonymise: "Anonymisation",
};

const RESOURCES: Record<string, string> = {
  user: "Utilisateur",
  users: "Utilisateurs",
  candidature: "Candidature",
  candidatures: "Candidatures",
  problematique: "Problématique",
  problematiques: "Problématiques",
  document: "Document",
  documents: "Documents",
  message: "Message",
  messages: "Messages",
  dossier: "Dossier",
  guichet: "Guichet",
  encadrement: "Encadrement",
  actualite: "Actualité",
};

function words(code: string): string[] {
  return code
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[\s._:/-]+/)
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
}

/** « USER_LOGIN » -> « Connexion · utilisateur » ; un code inconnu devient des mots lisibles (« Export formulaires »). */
export function auditActionLabel(action: string): string {
  const parts = words(action);
  if (parts.length === 0) return "Action inconnue";
  const verbIndex = parts.findIndex((p) => VERBS[p]);
  if (verbIndex === -1) return capitalize(parts.join(" "));
  const verb = VERBS[parts[verbIndex]!]!;
  const rest = parts.filter((_, i) => i !== verbIndex).map((p) => RESOURCES[p]?.toLowerCase() ?? p);
  return rest.length ? `${verb} · ${rest.join(" ")}` : verb;
}

export function auditResourceLabel(type: string): string {
  const parts = words(type);
  if (parts.length === 0) return "-";
  const single = parts.length === 1 ? RESOURCES[parts[0]!] : undefined;
  return single ?? capitalize(parts.join(" "));
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Identifiant ou empreinte raccourci(e) : début et fin, le texte complet restant disponible en infobulle. */
export function shortId(value: string | null | undefined, head = 8, tail = 0): string {
  if (!value) return "-";
  if (value.length <= head + tail + 1) return value;
  return tail > 0 ? `${value.slice(0, head)}…${value.slice(-tail)}` : `${value.slice(0, head)}…`;
}

export const shortHash = (value: string | null | undefined): string => shortId(value, 8, 4);

export interface HashedEntry {
  id: string;
  createdAt: string;
  hash?: string | null;
  previousHash?: string | null;
}

export interface ChainCheck {
  /** `none` : l'API ne fournit pas d'empreintes ; `partial` : certaines manquent ; `ok` / `broken` : résultat du contrôle. */
  state: "none" | "partial" | "ok" | "broken";
  checked: number;
  brokenIds: string[];
}

/**
 * Contrôle local, limité à la page affichée : chaque entrée doit citer l'empreinte de l'entrée qui la précède dans le
 * temps. Ce n'est PAS la vérification d'intégrité du serveur (aucune route ne l'expose).
 */
export function checkHashChain(entries: HashedEntry[]): ChainCheck {
  const hashed = entries.filter((e) => e.hash);
  if (hashed.length === 0) return { state: "none", checked: 0, brokenIds: [] };
  if (hashed.length < entries.length || entries.some((e) => e.previousHash === undefined)) {
    return { state: "partial", checked: 0, brokenIds: [] };
  }
  const recentFirst = [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const brokenIds: string[] = [];
  let checked = 0;
  for (let i = 0; i < recentFirst.length - 1; i += 1) {
    checked += 1;
    if (recentFirst[i]!.previousHash !== recentFirst[i + 1]!.hash) brokenIds.push(recentFirst[i]!.id);
  }
  return { state: brokenIds.length ? "broken" : "ok", checked, brokenIds };
}
