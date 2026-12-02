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

async function raise(res: Response, body?: ApiEnvelope<unknown>): Promise<never> {
  const err = body?.error ?? { code: "UNKNOWN", message: "Une erreur est survenue." };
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
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    credentials: "include",
    headers: { ...baseHeaders(init), ...(init?.headers as Record<string, string> | undefined) },
  });

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const body = isJson ? await res.json() : undefined;

  if (!res.ok) return raise(res, body);
  return body as ApiEnvelope<T>;
}

/**
 * Contenu binaire (pieces KYU) : jamais d'URL directe vers l'API dans le DOM,
 * le fichier est lu en memoire puis affiche par `URL.createObjectURL` (SEC-07).
 */
async function getBlob(path: string, init?: RequestInit): Promise<{ blob: Blob; headers: Headers }> {
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    method: "GET",
    credentials: "include",
    cache: "no-store",
    headers: { ...baseHeaders(), ...(init?.headers as Record<string, string> | undefined) },
  });
  if (!res.ok) {
    const isJson = res.headers.get("content-type")?.includes("application/json");
    return raise(res, isJson ? await res.json() : undefined);
  }
  return { blob: await res.blob(), headers: res.headers };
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
