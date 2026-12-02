/**
 * Logique pure de « Mes documents » (C-07) : téléchargement protégé, mention d'analyse, vérification publique.
 * Aucun appel réseau ici ; les chemins d'API existants ne sont ni modifiés ni complétés.
 */

const API_PREFIX = "/api/v1";

/** Chemin relatif au client d'API (`/documents-officiels/1/pdf`) à partir d'un lien `/api/v1/...` du même site ; null sinon. */
export function apiPathFromHref(href: string): string | null {
  if (!href.startsWith(`${API_PREFIX}/`)) return null;
  const path = href.slice(API_PREFIX.length);
  return path.includes("..") ? null : path;
}

export type DownloadFailure = "expired" | "forbidden" | "not-found" | "network" | "other";

export interface DownloadProblem {
  kind: DownloadFailure;
  message: string;
  /** Proposer « Redemander le lien » : le lien de courte durée a pu expirer ou la connexion a échoué. */
  canRetry: boolean;
}

/** Classe l'échec d'un téléchargement (statut HTTP et code d'erreur de l'API, s'ils existent) en message clair. */
export function describeDownloadFailure(status: number | null, code?: string): DownloadProblem {
  if (status === null) {
    return { kind: "network", message: "La connexion a été interrompue. Vérifiez votre réseau, puis redemandez le lien.", canRetry: true };
  }
  if (status === 410 || status === 401 || /EXPIRED|TOKEN|SIGNATURE/i.test(code ?? "")) {
    return {
      kind: "expired",
      message: "Le lien de téléchargement a expiré ou votre session s'est terminée. Redemandez le lien pour obtenir le fichier.",
      canRetry: true,
    };
  }
  if (status === 403) {
    return { kind: "forbidden", message: "Vous n'avez pas accès à ce fichier.", canRetry: false };
  }
  if (status === 404) {
    return { kind: "not-found", message: "Ce fichier n'est plus disponible. Contactez l'équipe du Programme si vous en avez besoin.", canRetry: false };
  }
  return { kind: "other", message: "Le téléchargement a échoué. Réessayez dans un instant.", canRetry: true };
}

/** Nom de fichier proposé : celui de `Content-Disposition` s'il existe, sinon le nom de repli. */
export function fileNameFromDisposition(disposition: string | null | undefined, fallback: string): string {
  if (!disposition) return fallback;
  const star = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(disposition);
  if (star?.[1]) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, "")) || fallback;
    } catch {
      /* repli ci-dessous */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  return plain?.[1]?.trim() || fallback;
}

/**
 * Mention d'analyse d'une pièce déposée. L'antivirus n'est pas branché : on ne présente jamais un fichier comme
 * « sain » ; seul un signalement explicite de l'API est relayé.
 */
export function scanNotice(scanStatus: string | null | undefined): { label: string; tone: "muted" | "danger"; hint: string } {
  if (scanStatus === "INFECTED") {
    return { label: "Fichier signalé", tone: "danger", hint: "Ce fichier a été signalé comme dangereux : ne l'ouvrez pas." };
  }
  return {
    label: "Non analysé",
    tone: "muted",
    hint: "Aucune analyse antivirus n'est effectuée : n'ouvrez que les fichiers dont vous connaissez l'origine.",
  };
}

/** Code de vérification en groupes lisibles (XXXX-XXXX-XXXX) ; renvoyé tel quel s'il a déjà une autre forme. */
export function formatVerificationCode(code: string): string {
  const compact = code.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z0-9]{12}$/.test(compact)) return code;
  return compact.replace(/(.{4})(?=.)/g, "$1-");
}

/** Chemin de la page publique de vérification (existante) d'un document officiel. */
export function verificationPath(code: string): string {
  return `/verifier/${encodeURIComponent(code)}`;
}

/** Adresse complète à partager pour vérifier un document ; chemin seul si l'origine est inconnue (rendu serveur). */
export function verificationUrl(code: string, origin?: string): string {
  return `${origin ?? ""}${verificationPath(code)}`;
}
