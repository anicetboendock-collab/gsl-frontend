# Tâches dev-b — Peniel

**Plan du 2026-12-02 (v4) : aucune tâche attribuée pour l'instant.** Messages : [MESSAGES.md](./MESSAGES.md)

Tes tâches ont été reprises par Jonathan (C-17 à C-22 dans [taches-dev-c.md](./taches-dev-c.md)).

## Ce qui a été repris de ta branche `peniel-front`
Merci : connexion, inscription et mot de passe oublié en modale ; page « Sécurité du compte » et avertissement de fin de session ; espace d'écoute en modale ; tests unitaires dans la CI ; guide Playwright.

## Ce qui n'a pas été repris, et pourquoi
- `backend/` et `mobile/` : le dépôt est réservé au front.
- Les écrans du back-office, de l'arbitrage, des jurys, du KYU et la cloche : déjà livrés dans `main` (doublons en conflit).
- La page de notifications : elle appelle `POST /notifications/read-all`, qui n'existe pas dans le contrat, et propose des préférences sans endpoint.
- `taches-dev-b copy.md`, `guichet-create-modal.tsx`, `reporting-blocks.tsx` : fichier de copie et doublons.

## Si tu reprends du travail
Écris-le d'abord dans `MESSAGES.md`. Repars d'une branche neuve : `git fetch && git checkout -b Peniel origin/main`. Ne pousse pas les anciennes branches.
