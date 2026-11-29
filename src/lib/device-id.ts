"use client";

/**
 * Identifiant aleatoire de l'appareil (contrat KYU §1, en-tete `X-Device-Id`).
 *
 * Genere une seule fois (32 octets aleatoires en base64url, 43 caracteres
 * `[A-Za-z0-9_-]`) puis conserve dans `localStorage`. Le serveur n'en garde
 * que des empreintes (SHA-256) pour la limite d'inscriptions (SEC-04), la
 * detection multi-comptes (AUTO-06) et la liste d'exclusion (EXC-01) : ce
 * n'est ni un secret ni une donnee personnelle.
 */
const STORAGE_KEY = "gcl_device_id";
const VALID = /^[A-Za-z0-9_-]{16,128}$/;

let memoryFallback: string | null = null;

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function getDeviceId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && VALID.test(stored)) return stored;
    const created = randomId();
    window.localStorage.setItem(STORAGE_KEY, created);
    return created;
  } catch {
    // Navigation privee ou stockage bloque : identifiant de la seule page courante.
    memoryFallback ??= randomId();
    return memoryFallback;
  }
}
