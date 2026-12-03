# CLAUDE.md — Plateforme GCL (gsl-frontend)

Portail web du programme **Génération Contenu Local** (RDC, PNUD / YouthConnekt / CNJ).
Langue du projet : **français** (code commenté, UI, docs, commits). Garder cette langue.

## Périmètre de ce dépôt
- Ce dépôt contient le **front** : Next.js 15 (App Router), React 19, TypeScript, Tailwind, next-intl,
  TanStack Query, Zod. Il appelle l'API sur `/api/v1` (même origine).
- **Les trois développeurs ne travaillent QUE sur le front. Le backend ne se touche en aucun cas.**
  L'API Django (`backend/`) et l'app Flutter (`mobile/`) décrites dans le README **ne sont pas dans ce dépôt** : ne jamais les
  y ajouter, ni les copier, ni les modifier, ni inventer d'endpoint. Si le front a besoin d'une évolution de l'API,
  l'écrire dans la section « Demandes à l'équipe backend » de `MESSAGES.md` et afficher un état honnête côté interface.
- **Les endpoints existants ne changent pas.** Les appels du front pointent vers un backend qui n'est pas dans ce dépôt :
  ne jamais modifier un chemin (`/candidatures`, `/problematiques/{id}`…), ses paramètres ni le format de ses requêtes
  et réponses, et ne pas appeler de route nouvelle. On adapte l'interface, jamais le contrat d'API.
- `docker/` et Prisma/MySQL = ancienne pile, non pertinente.

## Commandes
- `npm run dev` — serveur de dev (http://localhost:3000)
- `npm run lint` · `npm run typecheck` · `npm run build` — la CI exécute ces trois (`.github/workflows/ci.yml`)
- `npm run test:unit` (Vitest) · `npm run test:e2e` (Playwright, nécessite front + API) · `npm run test:visual`
- Avant tout push : lint + typecheck doivent passer.

## Structure utile
- `src/app/(public)` pages publiques · `src/app/(dashboard)` espaces par profil (étudiant, entreprise, jury, finances…)
- `src/components/<domaine>` composants par fonctionnalité · `src/components/ui` design system
- `src/lib` utilitaires et clients d'API par domaine (tests colocalisés `*.test.ts`)
- `src/modules` schémas Zod par domaine · `src/middleware.ts` auth, garde de rôle, CSP à nonce
- `src/lib/role-routes.ts` : `SPACE_ACCESS` (rôle → espace, refus par défaut)
- `tests/e2e`, `tests/visual` · `docs/` documentation (guide technique, cahier des charges, MoU, sécurité)

## Règles de travail
- **Sécurité d'abord** : jamais d'autorisation côté client seulement ; entrées validées par Zod ;
  ne pas affaiblir la CSP/middleware ; aucun secret en dur (`.env.local`, jamais commité).
- Charte graphique : bleu vif, jaune, rouge-orange, bleu nuit ; titres Lora, texte Public Sans.
- Réutiliser les composants et helpers existants avant d'en créer.
- **Formulaires = boîtes modales** (consigne du client). Aucune page dédiée à un seul formulaire : le formulaire
  s'ouvre en modale depuis la page ou le bouton concerné. Si le formulaire est long, la modale est découpée en
  **étapes/onglets** avec les boutons **« Précédent »** et **« Suivant »** (le dernier « Suivant » devient
  « Envoyer »), indicateur d'étape visible, validation Zod par étape avant de passer à la suivante, données
  conservées en navigant entre étapes. Accessibilité : `role="dialog"`, `aria-modal`, piège de focus, fermeture
  par Échap, retour du focus au déclencheur. Utiliser `Modal` et `MultiStepModal`
  (`src/components/ui/modal.tsx`, `multi-step-modal.tsx`) ; migrer les formulaires
  (`src/components/public-forms`, `forms`, formulaires des espaces) au fil des fonctions traitées.
  Fait : formulaire de contact. Les tests e2e doivent suivre (ouvrir la modale, parcourir les étapes).
- Statut des fonctions (en service / fermées / dépendant d'un service externe) :
  `docs/livrables/fonctions-plateforme-2026-11-25.md`. Ne pas présenter une fonction fermée comme disponible.
- Le modèle de PR (`.github/pull_request_template.md`) contient une checklist de sécurité : la remplir honnêtement.
  Il cite `src/modules/auth/permissions-matrix.ts` et `src/lib/openapi.ts`, absents de ce dépôt : écrire « N/A ».

## Équipe et organisation
Répartition actuelle (plan v5, 2026-12-03) : **Jonathan travaille seul** et reprend toutes les tâches ; Axl et Peniel n'en ont pas pour l'instant. Chacun sur sa branche : **dev-a Axl** (`Axl`), **dev-b Peniel** (`Peniel`), **dev-c Jonathan** (`Jonathan`).
Tout le monde n'utilise pas forcément Claude Code : ce fichier et `.claude/` sont versionnés pour ceux qui l'utilisent,
mais la coordination se fait par des fichiers lisibles par tous, à la racine :
- `MESSAGES.md` — communication entre développeurs (questions, décisions, blocages, annonces de fusion)
- `taches-dev-a.md`, `taches-dev-b.md`, `taches-dev-c.md` — tâches de chacun, issues du cahier des charges
Lire `MESSAGES.md` et son fichier de tâches avant de commencer, et les mettre à jour en fin de tâche.
Ne pas travailler dans les dossiers « propriétaires » d'un autre développeur sans l'annoncer dans `MESSAGES.md`.

## Git
- Chaque développeur pousse sur **sa** branche (`Axl`, `Peniel`, `Jonathan`), jamais directement sur `main`.
  `main` reçoit les fusions (annoncées dans `MESSAGES.md`). Récupérer `main` régulièrement : `git fetch && git merge origin/main`.
- Un commit par tâche/fonction.
- **Format obligatoire du message de commit** (avant tout push) : `YY/MM/DD h:i:s v1.0.2 <Prénom>`
  (date et heure réelles du commit, ex. `26/11/29 14:05:09 v1.0.2 Jonathan`). Générer l'horodatage avec
  `date +"%y/%m/%d %H:%M:%S v1.0.2 Jonathan"` (remplacer le prénom par celui du développeur). Ce format est la ligne
  de titre ; on peut ajouter une description en français (à l'impératif, précise) dans le corps du message.
- `.claude/` et `CLAUDE.md` sont **versionnés** (plus ignorés). Restent ignorés : `instruictions.md` (consignes
  personnelles) et les réglages locaux `.claude/settings.local.json`. Toute modification de `CLAUDE.md` est petite,
  ciblée, et signalée dans `MESSAGES.md`.
- Conflits : voir l'agent `gestionnaire-conflits`. Ne jamais forcer un push (`--force`) sur une branche partagée.
- Ne pas commiter `.env*` (sauf `.env.example`), clés, exports de données.
- Push uniquement sur demande explicite de l'utilisateur.

## Périmètre du moment
Le travail suit le cahier des charges complet, réparti dans `taches-dev-a.md`, `taches-dev-b.md` et `taches-dev-c.md`.
Les questions ouvertes (liste réelle des issues GitHub, source de vérité du nombre de guichets, etc.) sont dans `MESSAGES.md`.

## Sous-agents (`.claude/agents/`)
- `cdc-analyste` — lit le cahier des charges et les docs, cadre une fonction (lecture seule)
- `dev-frontend` — implémente pages, composants, clients d'API
- `designer-ui` — humanise et polit l'aspect visuel (charte, accessibilité, mobile), sans toucher à la logique
- `testeur` — écrit et lance les tests Vitest / Playwright
- `revue-securite` — relit un diff selon la checklist de sécurité GCL (lecture seule)
- `gestionnaire-conflits` — résout les conflits Git/GitHub (dont `CLAUDE.md`) sans écraser le travail des autres
- `coordinateur` — tient `MESSAGES.md` et les fichiers `taches-dev-*.md` à jour, repère les chevauchements
