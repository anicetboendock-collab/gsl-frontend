/**
 * Detection de disponibilite du backend Django (`API_INTERNAL_URL`).
 *
 * IMPORTANT : le mode hors-ligne ne s'active QUE lorsque le backend est
 * injoignable (erreur reseau / ECONNREFUSED / timeout). Des que le backend
 * repond, le proxy et le middleware utilisent exclusivement le vrai backend.
 */

const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:8000";

export const MOCK_PROFILE_COOKIE_NAME = "gcl_mock_profile";

interface ProbeCache {
  reachable: boolean;
  checkedAt: number;
}

const PROBE_TTL_MS = 3_000;
let probeCache: ProbeCache | null = null;

/**
 * Verifie rapidement si le backend Django repond sur `/api/v1/health`.
 * Resultat mis en cache 3 secondes pour eviter de ralentir chaque requete
 * parallele d'une page tout en basculant quasi instantanement si le backend
 * demarre ou s'arrete.
 */
export async function isBackendReachable(): Promise<boolean> {
  const now = Date.now();
  if (probeCache && now - probeCache.checkedAt < PROBE_TTL_MS) {
    return probeCache.reachable;
  }

  try {
    const res = await fetch(`${API_INTERNAL_URL}/api/v1/health`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(800),
    });
    // Toute reponse HTTP du serveur Django (meme 4xx/5xx) signifie qu'il est lance.
    const reachable = res.status > 0;
    probeCache = { reachable, checkedAt: Date.now() };
    return reachable;
  } catch {
    probeCache = { reachable: false, checkedAt: Date.now() };
    return false;
  }
}

export function markBackendUnreachable() {
  probeCache = { reachable: false, checkedAt: Date.now() };
}

export function markBackendReachable() {
  probeCache = { reachable: true, checkedAt: Date.now() };
}

export function getApiInternalUrl(): string {
  return API_INTERNAL_URL;
}
