/**
 * Hierarchie d'erreurs metier -> reponse HTTP. `apiHandler()`
 * (src/lib/api-guard.ts) intercepte toute instance d'`ApiError` et la
 * traduit en JSON `{ error: { code, message } }` avec le bon status ;
 * `code` est une constante stable destinee au client (jamais traduite),
 * `message` est le texte affichable a l'utilisateur. Ne jamais laisser fuir
 * une erreur non catalogue ici avec des details internes (stack, requete
 * SQL, etc.) - `apiHandler` retombe sur un 500 generique dans ce cas.
 */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class UnauthorizedError extends ApiError {
  constructor(message = "Authentification requise.") {
    super(401, "UNAUTHORIZED", message);
  }
}

export class ValidationError extends ApiError {
  constructor(
    message: string,
    public readonly issues?: unknown,
  ) {
    super(400, "VALIDATION_ERROR", message);
  }
}

export class NotFoundError extends ApiError {
  constructor(message = "Ressource introuvable.") {
    super(404, "NOT_FOUND", message);
  }
}

export class ConflictError extends ApiError {
  constructor(message = "Conflit avec l'etat actuel de la ressource.") {
    super(409, "CONFLICT", message);
  }
}

export class RateLimitedError extends ApiError {
  constructor(
    message = "Trop de requetes, veuillez reessayer plus tard.",
    /** Epoch seconds auquel la fenetre de rate limit se reinitialise (voir src/lib/rate-limit.ts). */
    public readonly resetAt?: number,
  ) {
    super(429, "RATE_LIMITED", message);
  }
}

export class PayloadTooLargeError extends ApiError {
  constructor(message = "Contenu trop volumineux.") {
    super(413, "PAYLOAD_TOO_LARGE", message);
  }
}
