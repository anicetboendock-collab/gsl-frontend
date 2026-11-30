# Tâches dev-b — Peniel

**Domaine : authentification, contrôle d'accès, back-office administrateur, reporting, notifications, sécurité, qualité et déploiement.**
Branche : `Peniel` · Messages : [MESSAGES.md](./MESSAGES.md) · Règles communes : voir `MESSAGES.md` (formulaires en modale, format de commit, branches).
Cahier des charges : §4.2 Authentification, §4.7 Notifications, §4.8 Reporting, §4.9 Back-office, §4.10 Documentation API, §5 non fonctionnel, §8 Sécurité, §9 Déploiement ; feuille de route sprints 7 et 10.

**Fichiers dont Peniel est propriétaire** : `src/middleware.ts`, `src/lib/role-routes.ts`, `src/lib/admin-access.ts`, `src/app/(auth)/**`, `src/app/(dashboard)/admin/**`, `src/components/admin-v75/*`, `src/components/auth/*`, `src/components/notifications/*`, `.github/workflows/`, `infra/`, `scripts/` (hors captures du guide).
Priorité : **P1** d'abord, puis P2, puis P3. Cocher `[x]` seulement quand c'est livré et poussé.

## P1 — Accès et administration
- [ ] **B-01 Authentification (§4.2).** Inscription par rôle, connexion, double authentification TOTP, verrouillage après 5 échecs, mot de passe oublié, vérification d'adresse. *Les parcours par courriel sont de catégorie C : ils s'arrêtent sans service de messagerie, ne pas les présenter comme fonctionnels.* Voir Q3 : formulaires de connexion / inscription en modale (routes conservées).
- [ ] **B-02 Garde d'accès.** Revoir `SPACE_ACCESS` (`role-routes.ts`) et le middleware : refus par défaut, tests de refus par rôle (un rôle ne voit pas l'espace d'un autre), cohérence des 18 rôles avec le menu de chaque espace. Ne jamais affaiblir la CSP à nonce.
- [ ] **B-03 Back-office administrateur (§4.9).** Gestion des utilisateurs (rôles, statut, déblocage), des guichets, universités et hubs, modération des actualités, journal d'audit consultable. Toutes les créations / éditions / décisions en **modale** (décision de revue : validée / rejetée / incomplète avec score et commentaire).
- [ ] **B-04 Reporting (§4.8).** Tableau de bord administrateur (candidatures reçues / validées, problématiques à réviser, répartition par guichet) et **composants de reporting réutilisables** pour partenaire et institution (consommés par A-10).

## P2 — Notifications et sécurité
- [ ] **B-05 Notifications (§4.7).** Cloche et centre de notifications dans la plateforme, préférences, marquage lu / non lu ; messagerie interne. Les courriels ne partent pas (catégorie C).
- [ ] **B-06 Durcissement sécurité (sprint 7).** **partie interface uniquement** : écrans d'activation de la double authentification, message et redirection quand elle est exigée, avertissement de fin de session, restriction d'accès `/admin` côté `middleware.ts`. L'obligation de MFA, l'élévation Just-in-Time et la durée de session sont des règles du serveur : les consigner dans « Demandes à l'équipe backend » (`MESSAGES.md`). Reprendre les écarts de `docs/security/security-controls-mapping.md`.
- [ ] **B-07 Documentation API (§4.10).** Page `/api-docs` (Swagger), cohérence du client `src/lib/api-client.ts`, gestion d'erreurs homogène (toasts), états de chargement et d'erreur des listes.

## P3 — Qualité, CI, déploiement
- [ ] **B-08 CI/CD et qualité.** Ajouter `npm run test:unit` à la CI (`.github/workflows/ci.yml`, **jobs du front seulement** : ne pas modifier les jobs backend / Ansible), traiter les avertissements eslint existants, normaliser les fins de ligne (voir Q5), vérifier `npm audit` et SBOM.
- [ ] **B-09 Tests e2e.** Documenter la procédure pour lancer la suite Playwright (front + une API fournie par l'équipe backend ; **ne pas modifier ni versionner le backend**) ; exécuter les tests adaptés aux modales (écrits mais jamais lancés).
- [ ] **B-10 Préparation déploiement national (sprint 10).** **À confirmer, probablement hors périmètre front** : `infra/` (Ansible, Docker) et la sauvegarde / restauration relèvent du déploiement de la plateforme. Ne traiter que ce qui concerne le build et l'image du front, après accord dans `MESSAGES.md`.

## Tâches proposées par Jonathan (en attente de ton accord, Peniel)
*Jonathan propose de te confier ces quatre tâches, car elles touchent à l'administration, aux rôles et au reporting. Réponds dans `MESSAGES.md` : tant que tu n'as pas accepté, elles restent chez Jonathan. Les formulaires restent en modale (`Modal` / `MultiStepModal`).*
- [ ] **B-11 Gestion documentaire (ex C-05, §4.6).** « Mes documents » dans tous les espaces, téléchargement par lien signé de courte durée, mention « non analysé » (antivirus non branché), documents officiels vérifiables. Dossiers : `src/components/documentaire/*`, `src/components/dashboard/my-documents-page.tsx` (déjà en modale pour le dépôt).
- [ ] **B-12 Calculateurs TCO et Jury spécial (ex C-08).** MPME, donneur d'ordre, étudiant : versions, export PDF / CSV, comparaison, partage, soumission signée ; partage et soumission en modale. Dossier : `src/components/tco/*` (dont `tco/dialog.tsx` à faire reposer sur `Modal`).
- [ ] **B-13 Moteur d'arbitrage (ex C-09).** Auto-évaluation MPME, évaluations du donneur d'ordre, décisions du régulateur, contestations, invitations d'auditeur en modale ; comité LSO (instruction jusqu'à la décision motivée, **sans publication** avant le 30/06/2028). Dossier : `src/components/arbitrage/*`.
- [ ] **B-14 Finances et validation des dépenses (ex C-10).** Engagement, validation à plusieurs niveaux, saisie de paiement (aucun paiement réel), journal d'audit ; modales d'engagement, de validation et de rejet. La comptabilité synchronisée est fictive (« EXEMPLE »). Dossiers : `src/components/finance/*`, espaces `finances`, `validation-depenses`.

## Ne pas faire / à ne pas présenter comme disponible
Modules fermés (catégorie B) ; fonctions dépendant de courriel / SMS / paiement / antivirus (catégorie C) ; ne pas affaiblir la sécurité pour faire passer un test.

## Dépendances
- B-04 avant A-10 (composants de reporting).
- B-09 avant de considérer les tests e2e de tous comme validés (tâches A-07, C-01).
- B-02 touche à tous : prévenir dans `MESSAGES.md` avant de modifier `role-routes.ts`.
