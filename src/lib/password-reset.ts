/**
 * Demande de réinitialisation du mot de passe : que dire quand l'envoi échoue ? Règle AUTH-04 : la réponse ne doit
 * jamais permettre de savoir si un compte existe. Les messages sont donc fixes (jamais ceux du serveur), et seules les
 * pannes qui ne dépendent pas du compte sont annoncées comme des échecs.
 */
import { ApiClientError } from "@/lib/api-client";

export const RESET_ANTIBOT_MESSAGE =
  "La vérification anti-robot n'a pas pu être effectuée. La demande n'a pas été envoyée : réessayez dans un instant.";
export const RESET_UNAVAILABLE_MESSAGE =
  "La demande n'a pas pu être envoyée. Vérifiez votre connexion puis réessayez.";
export const RESET_RATE_LIMIT_MESSAGE = "Trop de demandes. Patientez quelques minutes avant de réessayer.";

/** Refus de forme ou de transport, prononcés sans regarder si le compte existe. */
const REQUEST_FAILURE_STATUSES = new Set([400, 408, 413, 422]);

/**
 * Message d'échec de l'appel `POST /auth/password-reset/request`, ou null quand l'écran de confirmation neutre doit
 * s'afficher (autres refus 4xx, qui pourraient dépendre du compte : 401, 403, 404, 409...).
 */
export function passwordResetFailure(error: unknown): string | null {
  // Pas de réponse exploitable : réseau coupé, réponse illisible.
  if (!(error instanceof ApiClientError)) return RESET_UNAVAILABLE_MESSAGE;
  if (/ALTCHA|CAPTCHA|ANTI_?ROBOT/i.test(error.code)) return RESET_ANTIBOT_MESSAGE;
  if (error.status === 429) return RESET_RATE_LIMIT_MESSAGE;
  if (error.status >= 500 || REQUEST_FAILURE_STATUSES.has(error.status)) return RESET_UNAVAILABLE_MESSAGE;
  return null;
}
