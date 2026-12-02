# Tâches dev-b — Peniel

**Plan du 2026-12-02 (v3).** Domaine front : authentification, accès par rôle, écoute et signalements, sécurité côté interface, composants partagés du back-office, qualité du front.
Branche : `peniel` (déjà poussée ; les fichiers disent `Peniel`, à aligner) · Messages : [MESSAGES.md](./MESSAGES.md)

Règles communes : voir [MESSAGES.md](./MESSAGES.md) — **front uniquement (le backend ne se touche pas)**, **endpoints existants inchangés**, formulaires en modale (`Modal` / `MultiStepModal`, « Précédent » / « Suivant »), titre de commit `YY/MM/DD h:i:s v1.0.2 Peniel`, une branche par développeur, `npm run typecheck` et `npm run lint` avant chaque push.
Tout besoin d'API se note dans « Demandes à l'équipe backend » de `MESSAGES.md` ; on n'invente pas d'endpoint et on affiche un état honnête côté interface.
Priorité : **P0** puis P1, P2, P3. Cocher `[x]` seulement quand c'est livré et poussé.
**Démarrage** : `git fetch && git merge origin/main`, `npm ci`, puis `npm run dev` ; sans backend sur `127.0.0.1:8000`, le mode hors ligne s'active tout seul (pastille ambrée pour changer de profil).

Cahier des charges : §4.2 Authentification, §4.7 Notifications, §8 Sécurité ; sprint 7 (partie interface) ; fonctions en service (catégorie A).

**Dossiers dont Peniel est propriétaire** : `src/middleware.ts`, `src/lib/role-routes.ts`, `src/lib/admin-access.ts`, `src/lib/api-client.ts`, `src/app/(auth)/**`, `src/components/{auth,ecoute,signalements,barometre}/*`, espaces `espace-ecoute`, `cellule-ethique`, `cellule-anticorruption`, `.github/workflows/` (jobs du front seulement), `tests/support/`, `playwright.config.ts`.

## Déjà fait pour toi par Jonathan (ne pas refaire)
- **B-03** Back-office administrateur en modale (3 lots : gestion du programme, revues et décisions, formulaires reçus et journal d'audit).
- **B-04** Reporting : tableau de bord administrateur et `src/components/reporting/`.
- **B-05** Notifications (cloche) et messagerie.
- **B-06** Moteur d'arbitrage (interface) et dossier du Comité LSO.
- **B-07** Jurys de l'Incubateur et suivi des jurys (le jury spécial TCO est dans `components/tco`, voir C-13).
- **B-08** KYU : parcours du demandeur et revue en modale (reste : `kyu/kyu-register-form.tsx`, formulaire d'inscription, lié à B-01 et Q3).

## P0 — Remettre la branche d'équilibre
- [ ] **B-00 Nettoyer ta branche.** `peniel` contient `backend/` (1126 fichiers) et `mobile/` (104) et supprime `src/lib/server-api.ts` et le garde hors ligne de `middleware.ts`. Ne rien fusionner tel quel. Repars de `main` (`git checkout -b peniel-front origin/main`), reprends seulement tes changements de `src/` utiles, et réponds dans `MESSAGES.md` : la suppression du mode hors ligne a-t-elle été demandée par le client ? (sinon on le garde : il permet de voir les écrans sans API). Dis aussi quel nom de branche tu gardes (`peniel` ou `Peniel`).

## P1 — Accès
- [ ] **B-01 Authentification (§4.2).** Connexion, inscription par rôle, TOTP, verrouillage, mot de passe oublié (interface) ; `kyu/kyu-register-form.tsx` (inscription KYU). Voir Q3 : connexion et inscription en modale (routes `/connexion` et `/inscription` conservées). Réutiliser `dashboard/account-security.tsx` (mot de passe et double authentification en modale). Parcours par courriel = catégorie C.
- [ ] **B-02 Garde d'accès.** `SPACE_ACCESS`, middleware, refus par défaut, tests de refus par rôle, cohérence des menus avec les rôles. Ne jamais affaiblir la CSP. Prévenir ici avant de modifier `role-routes.ts` ou `middleware.ts`.

## P2 — Écoute, composants partagés, sécurité
- [ ] **B-09 Écoute, cellules éthique et anticorruption, signalements.** Espaces `espace-ecoute`, `cellule-ethique`, `cellule-anticorruption` et leurs formulaires en modale ; composant partagé `signalements/rup-register` (aussi utilisé par l'admin).
- [ ] **B-13 Composants partagés du back-office restés en ligne.** `fiches/admin-reports` (partagé avec suivi-mémoire), `technologies/admin-technologies`, `arbitrage/grievances` (partagé avec donneur d'ordre ; déjà en modale mais à vérifier), `soutiens/admin-shared` (`PiecesPanel`), grilles KYU G1 à G8 et éditions en ligne des tableaux KYU, bloc « Valeurs à arrêter par la direction » de `registration/admin-fiches.tsx`. Sans changer les endpoints.
- [ ] **B-10 Sécurité côté front.** Écrans d'activation de la double authentification, redirection quand elle est exigée, avertissement de fin de session, restriction d'accès `/admin` (`middleware.ts`). L'obligation de MFA, l'élévation Just-in-Time et la durée de session sont des règles du serveur : à noter dans « Demandes à l'équipe backend ».

## P3 — Qualité
- [ ] **B-11 Qualité du front.** Ajouter `npm run test:unit` à la CI (**jobs front seulement**), traiter les avertissements eslint (9 restants), normaliser les fins de ligne (Q5), documenter comment lancer Playwright avec une API fournie par l'équipe backend, puis **exécuter les e2e** dès qu'une API est disponible et corriger les sélecteurs.
- [ ] **B-12 Client API et états.** `src/lib/api-client.ts`, gestion d'erreurs homogène, états de chargement et d'erreur des listes, page `/api-docs`.

## Ne pas faire / à ne pas présenter comme disponible
Backend (`backend/`, `mobile/`, Ansible, jobs backend de la CI) ; modules fermés (Sujets, registre de la propriété réelle, classeurs, index LSO public, dépôt Cash-Flow Direct, page Santé mentale) ; tout ce qui repose sur courriel, SMS, paiement en ligne ou antivirus (voir `docs/livrables/fonctions-plateforme-2026-11-25.md`, catégories B et C).

## Dépendances
B-00 avant tout push · Q3 décide la forme de B-01 · B-02 touche tout le monde (prévenir) · B-11 (exécution des e2e) dépend d'une API.
