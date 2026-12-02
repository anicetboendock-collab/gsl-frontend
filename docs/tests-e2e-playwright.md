# Lancer les tests Playwright (E2E) avec l'API backend

Les tests Playwright (`tests/e2e/*.spec.ts`) s'exécutent contre un serveur Next.js compilé (`npm run build && npm run start`) et une instance réelle de l'API Django fournie par l'équipe backend.

## 1. Prérequis côté API backend

D'après [`playwright.config.ts`](../playwright.config.ts) et [`tests/support/global-setup.ts`](../tests/support/global-setup.ts), l'API backend (par défaut sur `http://127.0.0.1:8000`) et son worker Celery doivent être démarrés avec les variables de test suivantes *(uniquement en environnement de test, jamais en production)* :

```env
SMS_DEMO_ECHO=true
KYU_WEBAUTHN_ORIGIN=http://localhost:3000
DJANGO_DEBUG=true
KYU_TEST_TOOLS_ENABLED=true
RATE_LIMIT_USER_PER_MINUTE=200
```

- `SMS_DEMO_ECHO=true` permet aux helpers E2E de lire le code OTP renvoyé par l'API.
- `KYU_WEBAUTHN_ORIGIN` doit correspondre à `E2E_BASE_URL` (par défaut `http://localhost:3000`, contexte sécurisé exigé pour WebAuthn et `getUserMedia`).
- `RATE_LIMIT_USER_PER_MINUTE=200` évite le blocage des envois rapides de pièces/vidéo KYU.
- `global-setup.ts` relève temporairement `SEUIL_INSCRIPTIONS` à `1000` (restauré par `global-teardown.ts`) et génère les captures caméra simulées via `ffmpeg`.

## 2. Préparation et exécution du front

```bash
# 1. Installer les dépendances et les navigateurs Playwright
npm ci
npx playwright install chromium

# 2. Compiler et démarrer le front en mode production (CSP stricte active)
export API_INTERNAL_URL=http://127.0.0.1:8000
export APP_URL=http://localhost:3000
npm run build
npm run start
```

Dans un second terminal :

```bash
# Exécuter toute la suite E2E (1 worker séquentiel)
npm run test:e2e

# Ou cibler un fichier précis
npx playwright test tests/e2e/role-guard.spec.ts
```

## 3. Variables utiles

- `E2E_BASE_URL` : URL du serveur Next.js (défaut `http://localhost:3000`).
- `API_INTERNAL_URL` : URL interne de l'API Django appelée par Next.js (défaut `http://127.0.0.1:8000`).
- `JWT_PUBLIC_KEY` : clé publique RS256 correspondant à la clé privée utilisée par le backend pour signer les jetons d'accès (`src/middleware.ts`).
