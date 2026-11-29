# Répertoire des Modifications & Guide de Nettoyage (Mode Hors-Ligne)

Ce document répertorie **l'ensemble des fichiers créés et modifiés** pour permettre le test de l'application sans backend, ainsi que les **commandes exactes pour tout supprimer ou désactiver** afin de remettre le projet dans son état initial de production strict.

---

## 1. Inventaire des Éléments Ajoutés

### A. Fichiers Nouveaux (Créés pour le mode test)
Ces fichiers sont isolés dans des dossiers dédiés et peuvent être supprimés sans affecter le reste du code de base :

1. `src/lib/offline-mock/backend-probe.ts`  
   *Rôle* : Sonde ultra-rapide avec cache de 3 secondes pour tester si le backend Django répond sur `/api/v1/health`.
2. `src/lib/offline-mock/profiles.ts`  
   *Rôle* : Définition des 145 comptes de test fictifs (au moins 3 par rôle, 1 admin), et constructeur d'objets `SessionUser`.
3. `src/lib/offline-mock/mock-router.ts`  
   *Rôle* : Intercepteur de requêtes API renvoyant des données de démonstration conformes aux modèles Django (reporting, KPI, arbitrage IVP/PCL, bourses, etc.).
4. `src/lib/offline-mock/tco-bundles.json`  
   *Rôle* : Export JSON exact des schémas, saisies vierges, exemples et calculs générés par le moteur Python `backend/tco/engine` (pour les 8 onglets `DO/*`, `PME/*` et `ETU/etu`).
5. `src/lib/offline-mock/tco-handler.ts`  
   *Rôle* : Gestionnaire hors-ligne des routes `/api/v1/tco/*` (formulaires, calcul en direct, dossiers versionnés, taux BCC) s'appuyant sur `tco-bundles.json`.
6. `src/lib/offline-mock/dashboard-mocks.ts`  
   *Rôle* : Réponses simulées fidèles au backend pour l'ensemble des tableaux de bord par profil (accueil, outils, messagerie, arbitrage, KYU, suivis, finances, registre RPR, DCL, écoute, documentaire, fiches d'enregistrement, admin).
7. `src/lib/offline-mock/registration-fiches.json`  
   *Rôle* : Export JSON exact des 4 définitions de fiches d'enregistrement (`etudiant`, `encadreur`, `laboratoire`, `donneur-ordres`) depuis `backend/registration/definitions/`.
8. `src/components/offline-mock/offline-profile-switcher.tsx`  
   *Rôle* : Sélecteur flottant (pastille ambrée) permettant de permuter de profil instantanément dans le navigateur.
9. `docs/GUIDE_TEST_PROFILS.md`  
   *Rôle* : Guide utilisateur complet listant les identifiants de test pour chaque rôle.
10. `docs/CHANGELOG_MODE_OFFLINE.md` *(ce fichier)*  
    *Rôle* : Répertoire des modifications et guide de rollback.

---

### B. Fichiers Existants Modifiés (Points d'Intégration)
Seulement 4 fichiers existants ont été adaptés :

1. **`src/middleware.ts`** :
   - *Ajout* : Import de `isBackendReachable` et `handleMockApiRequest`.
   - *Comportement* : Si le backend est hors-ligne, les requêtes `/api/v1/*` sont routées vers `handleMockApiRequest`, et les accès aux espaces protégés sont accordés selon le profil simulé actif. Si le backend est en ligne, le middleware standard s'exécute à 100%.

2. **`src/lib/server-api.ts`** :
   - *Ajout* : Import de `isBackendReachable` et `getOfflineMockData`.
   - *Comportement* : Lors du rendu côté serveur Next.js (Server Components), si le backend ne répond pas, `serverApi` retourne les données simulées (guichets, articles, événements) au lieu de lever une exception réseau.

3. **`src/app/layout.tsx`** :
   - *Ajout* : Import et insertion du composant `<OfflineProfileSwitcher />` à l'intérieur de `<AppProviders>` (afin d'avoir accès au `QueryClientProvider` de React Query).
   - *Comportement* : Affiche la pastille uniquement si `health.mode === "offline_mock"`.

4. **`src/app/(auth)/connexion/page.tsx`** :
   - *Ajout* : Composant `<OfflineHelperBox />` sous le formulaire de connexion.
   - *Comportement* : Propose des raccourcis de connexion en un clic lorsque le backend est éteint.

---

## 2. Sécurité en Production : Comportement Automatique & Rollback

Le code a été conçu selon le principe de **fermeture par défaut en production** :
- **Si le backend est démarré** (cas nominal en production) : `isBackendReachable()` renvoie `true`. Les branches de simulation ne sont **jamais exécutées**, les mocks ne sont jamais appelés, et le sélecteur flottant reste totalement invisible et inerte.
- Cependant, avant la mise en production officielle, pour respecter les exigences d'audit de sécurité et avoir une base de code 100% pure connectée directement au backend, appliquez la procédure de rollback ci-dessous.

---

## 3. Commandes pour Tout Nettoyer et Revenir à l'État Initial (Avant la Production)

Pour restaurer le projet dans son état d'origine exact (connecté exclusivement au backend réel) :

### Option A : En une commande Git (Recommandé)
Exécutez dans un terminal PowerShell ou Bash à la racine du projet :

```bash
# 1. Annuler les modifications sur les 4 fichiers existants
git checkout -- src/middleware.ts src/lib/server-api.ts src/app/layout.tsx "src/app/(auth)/connexion/page.tsx"

# 2. Supprimer les fichiers créés pour le mode hors-ligne
rm -rf src/lib/offline-mock src/components/offline-mock
```

*(En PowerShell sur Windows) :*
```powershell
git checkout -- src/middleware.ts src/lib/server-api.ts src/app/layout.tsx "src/app/(auth)/connexion/page.tsx" src/components/matching/matching-panels.tsx src/components/tco/access.tsx
Remove-Item -Recurse -Force src/lib/offline-mock
Remove-Item -Recurse -Force src/components/offline-mock
```

---

### Option B : Désactivation Manuelle Fichier par Fichier (Sans Git)

Si vous préférez retirer manuellement le code :

1. **Dans `src/app/layout.tsx`** :
   - Retirez `import { OfflineProfileSwitcher } from "@/components/offline-mock/offline-profile-switcher";`
   - Remettez `<AppProviders>{children}</AppProviders>` (en retirant `<OfflineProfileSwitcher />`).
2. **Dans `src/app/(auth)/connexion/page.tsx`** :
   - Retirez `<OfflineHelperBox ... />` et sa fonction `OfflineHelperBox`.
   - Retirez les imports `MOCK_PROFILES`, `useQuery`, `ShieldAlert`, `Zap`.
3. **Dans `src/middleware.ts`** :
   - Retirez l'import de `isBackendReachable`, `getSelectedMockProfile`, `handleMockApiRequest`.
   - Retirez le bloc `const backendOnline = await isBackendReachable(); if (!backendOnline) { ... }`.
4. **Dans `src/lib/server-api.ts`** :
   - Retirez les imports de `isBackendReachable`, `findMockProfile`, `MOCK_PROFILES`, `MOCK_PROFILE_COOKIE_NAME`.
   - Retirez le bloc `const online = await isBackendReachable(); if (!online) { ... }` et la fonction `getOfflineMockData`.
5. **Supprimez les répertoires** :
   - `src/lib/offline-mock/`
   - `src/components/offline-mock/`

---

## 4. Vérification Post-Nettoyage

Après avoir appliqué le rollback, lancez la vérification des types et des tests unitaires :

```bash
npm run typecheck
npm run test:unit
```
Le projet se comportera alors exactement comme à l'origine, en exigeant impérativement que PostgreSQL, Redis et Django soient lancés pour fonctionner.

---

## Ajouts récents — Compte & Espace `ELLE_FOURNIT` (Bootcamp Elle Fournit 2027)
- **Rôle & Routage** : ajout de `ELLE_FOURNIT` dans `src/hooks/use-session.ts`, `src/lib/role-routes.ts` (`/elle-fournit-espace`), `src/lib/status-labels.ts`, et 3 comptes de démonstration dans `src/lib/offline-mock/profiles.ts`.
- **Mocks hors ligne dédiés** : `src/lib/offline-mock/elle-fournit-mocks.ts` (branché dans `mock-router.ts`) pour `/elle-fournit/2027*`, `/comite/elle-fournit/2027/candidatures*` et `/elle-fournit-espace/*`, ainsi que `/sujets/referentiels` dans `src/lib/offline-mock/dashboard-mocks.ts`.
- **Interfaces `ELLE_FOURNIT`** (`src/app/(dashboard)/elle-fournit-espace/`) :
  - `layout.tsx` & `page.tsx` : charte visuelle Bootcamp Elle Fournit 2027 (bleu nuit `#0C1B33`, liseré tricolore GCL, or `#F0C000`, bleu `#5BA4F5`), parcours en 8 étapes et bouton permanent **Cellule d'écoute (`0999 900 057`)** sans suivi analytique.
  - `candidature/page.tsx` : formulaire de déclaration de propriété effective anti-prête-nom `GCL-EF-FORM-2026-01` (7 chapitres, seuil ≥ 51 %).
  - `diagnostic/page.tsx` : grille de diagnostic `GCL-EF-CL-2026-02` (5 axes pondérés, 23 critères, score/100 et plan d'action automatique).
  - `conformite/page.tsx` : suivi RCCM, NIF, CNSS, ARSP, quitus fiscal et rendez-vous Clinique de conformité.
  - `academie/page.tsx` : 7 modules de l'Académie Elle Fournit (attestations QR) et suivi de mentorat.
  - `marche/page.tsx` : groupements de fournisseuses, consultations réservées, contrats, financement (dont Cash-Flow Direct) et fiche au répertoire.
  - `calculateur-tco/page.tsx` : calculateur TCO `GCL-EF-CL-2026-03` (11 postes + exemple Uniformes) et impact estimé sur l'Indice Genre `GCL-EF-CL-2026-01`.
