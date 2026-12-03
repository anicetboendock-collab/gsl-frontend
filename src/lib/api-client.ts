"use client";

import { getDeviceId } from "@/lib/device-id";

/**
 * Client HTTP cote navigateur pour l'API `/api/v1/*` : normalise les
 * erreurs (`ApiClientError`) et transmet toujours les cookies de session
 * (WEB-06) plutot qu'un token manipule en JavaScript.
 *
 * Chaque requete porte l'en-tete `X-Device-Id` (contrat KYU §1). Une reponse
 * 403 `KYU_PENDING` (compte etudiant dont le dossier KYU n'est pas valide,
 * KYU-INS-11) renvoie vers le parcours `/kyu`.
 */

/** Erreur normalisee a partir de l'enveloppe `{ error: { code, message, details } }` renvoyee par l'API. */
export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly issues?: unknown,
    /** `error.details` (KYU : `issues[]`, `missing[]`, `availableAt`...). */
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

/**
 * Reseau coupe, DNS, serveur injoignable. Reste un `TypeError` (comme `fetch`) : la reprise du calcul TCO et de
 * l'envoi des pieces KYU le reconnait ainsi ; seul le message devient lisible en francais.
 */
export class NetworkError extends TypeError {
  constructor() {
    super("Connexion impossible. Vérifiez votre réseau puis réessayez.");
    this.name = "NetworkError";
  }
}

/** Seul un `TypeError` est une panne reseau : une annulation (`AbortError`) est relancee telle quelle. */
function asNetworkError(error: unknown): unknown {
  return error instanceof TypeError ? new NetworkError() : error;
}

interface ApiEnvelope<T> {
  data?: T;
  message?: string;
  error?: { code: string; message: string; issues?: unknown; details?: Record<string, unknown> };
  [key: string]: unknown;
}

function baseHeaders(init?: RequestInit): Record<string, string> {
  const headers: Record<string, string> = {};
  if (typeof init?.body === "string") headers["Content-Type"] = "application/json";
  const deviceId = getDeviceId();
  if (deviceId) headers["X-Device-Id"] = deviceId;
  return headers;
}

function redirectIfKyuPending(status: number, code: string) {
  if (status !== 403 || code !== "KYU_PENDING" || typeof window === "undefined") return;
  if (!window.location.pathname.startsWith("/kyu")) window.location.assign("/kyu");
}

function notifyIfMfaRequired(status: number, code: string) {
  if (status !== 403 || code !== "MFA_REQUIRED" || typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("gcl:mfa-required"));
}

/** Message de repli quand la reponse d'erreur n'a pas l'enveloppe de l'API (page HTML d'un serveur intermediaire...). */
function fallbackMessage(status: number): string {
  if (status === 502 || status === 503 || status === 504) return "Le service est momentanément indisponible. Réessayez dans quelques instants.";
  if (status === 413) return "Contenu trop volumineux.";
  if (status === 429) return "Trop de requêtes. Patientez quelques instants puis réessayez.";
  return "Une erreur est survenue.";
}

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    throw asNetworkError(error);
  }
}

const contentType = (res: Response) => res.headers.get("content-type") ?? "";

/** Corps JSON, ou `undefined` si la reponse n'en est pas ; `unreadable` : annonce en JSON mais illisible. */
async function readJson(res: Response): Promise<{ body?: ApiEnvelope<unknown>; unreadable?: boolean }> {
  if (!contentType(res).includes("application/json")) return {};
  try {
    return { body: await res.json() };
  } catch (error) {
    if (error instanceof SyntaxError) return { unreadable: true };
    throw asNetworkError(error);
  }
}

async function raise(res: Response, body?: ApiEnvelope<unknown>): Promise<never> {
  const err = body?.error ?? { code: "UNKNOWN", message: fallbackMessage(res.status) };
  redirectIfKyuPending(res.status, err.code);
  notifyIfMfaRequired(res.status, err.code);
  throw new ApiClientError(res.status, err.code, err.message, err.issues, err.details);
}

/**
 * Client fetch minimal, sans dependance externe : `credentials: "include"`
 * transmet automatiquement les cookies httpOnly de session (WEB-06) - le
 * JavaScript cote client ne manipule jamais directement le JWT.
 */
async function request<T>(path: string, init?: RequestInit): Promise<ApiEnvelope<T>> {
  const res = await send(`/api/v1${path}`, {
    ...init,
    credentials: "include",
    headers: { ...baseHeaders(init), ...(init?.headers as Record<string, string> | undefined) },
  });

  const { body, unreadable } = await readJson(res);

  if (!res.ok) return raise(res, body);
  // Succes annonce mais corps illisible ou page HTML : ne pas le faire passer pour une reponse vide.
  if (unreadable || contentType(res).includes("text/html")) {
    throw new ApiClientError(res.status, "INVALID_RESPONSE", "Réponse inattendue du serveur. Réessayez dans quelques instants.");
  }
  return body as ApiEnvelope<T>;
}

/**
 * Contenu binaire (pieces KYU) : jamais d'URL directe vers l'API dans le DOM,
 * le fichier est lu en memoire puis affiche par `URL.createObjectURL` (SEC-07).
 */
async function getBlob(path: string, init?: RequestInit): Promise<{ blob: Blob; headers: Headers }> {
  const res = await send(`/api/v1${path}`, {
    ...init,
    method: "GET",
    credentials: "include",
    cache: "no-store",
    headers: { ...baseHeaders(), ...(init?.headers as Record<string, string> | undefined) },
  });
  if (!res.ok) return raise(res, (await readJson(res)).body);
  try {
    return { blob: await res.blob(), headers: res.headers };
  } catch (error) {
    throw asNetworkError(error);
  }
}

const json = (data?: unknown) => (data !== undefined ? JSON.stringify(data) : undefined);

/** Raccourcis par verbe HTTP au-dessus de `request()` ; `upload` laisse le navigateur fixer le `Content-Type` multipart (boundary) en passant un `FormData` brut. */
export const apiClient = {
  get: <T>(path: string) => request<T>(path, { method: "GET" }),
  post: <T>(path: string, data?: unknown, signal?: AbortSignal) =>
    request<T>(path, { method: "POST", body: json(data), signal }),
  put: <T>(path: string, data?: unknown) => request<T>(path, { method: "PUT", body: json(data) }),
  patch: <T>(path: string, data?: unknown) => request<T>(path, { method: "PATCH", body: json(data) }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  upload: <T>(path: string, formData: FormData) => request<T>(path, { method: "POST", body: formData }),
  /** Corps binaire brut (morceaux du televersement resumable KYU). */
  putBinary: <T>(path: string, body: Blob, headers: Record<string, string> = {}, signal?: AbortSignal) =>
    request<T>(path, { method: "PUT", body, signal, headers: { "Content-Type": "application/octet-stream", ...headers } }),
  getBlob,
};

/** Message lisible pour un toast a partir d'une erreur quelconque. */
export function errorMessage(error: unknown, fallback = "Une erreur est survenue."): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
