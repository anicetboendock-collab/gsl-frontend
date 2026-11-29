/**
 * Le serveur applique un rate limiting anonyme de 5 requetes/60s par IP sur
 * /api/v1/auth/register et /api/v1/auth/login (anonymousRateLimit dans les
 * routes correspondantes). Cette suite E2E cree de nombreux comptes/sessions
 * jetables ; plutot que de reagir a des 429, on se limite volontairement a
 * 4 requetes par fenetre glissante de 65s (marge de securite) par "bucket"
 * (register / login), en espacant proactivement les appels si necessaire.
 *
 * Etat de module partage entre les fichiers de test : Playwright execute
 * tous les tests dans le meme process worker (`workers: 1` dans
 * playwright.config.ts, sans isolation de module entre fichiers), donc ce
 * compteur reste coherent sur l'ensemble de la suite.
 *
 * Marge volontairement large (2 sur 5 autorisees) : certains tests (le
 * verrouillage de compte notamment) emettent des requetes /login brutes en
 * dehors de ce throttle, ce qui peut desynchroniser legerement le compteur
 * client de l'etat reel cote serveur - mieux vaut une suite plus lente
 * qu'une suite intermittente a cause du rate limiting lui-meme.
 */
const windows: Record<string, number[]> = {};

export async function throttle(bucket: string, maxPerWindow = 2, windowMs = 70_000): Promise<void> {
  const now = Date.now();
  const arr = (windows[bucket] ??= []);
  while (arr.length > 0 && now - arr[0]! > windowMs) arr.shift();
  if (arr.length >= maxPerWindow) {
    const oldest = arr[0]!;
    const waitMs = windowMs - (now - oldest) + 250;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    await throttle(bucket, maxPerWindow, windowMs);
    return;
  }
  arr.push(Date.now());
}
