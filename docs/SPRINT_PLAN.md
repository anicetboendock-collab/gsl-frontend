# Plan de sprints — Plateforme GCL

Ce document découpe la réalisation en sprints, conformément à la méthodologie
Agile recommandée par le cahier des charges (§38). Les sprints 0 à 5 sont
**réalisés** (voir l'historique Git pour le détail commit par commit) ; les
sprints suivants sont la feuille de route recommandée pour la suite du
programme.

## Sprints réalisés

### Sprint 0 — Cadrage et socle technique
- Choix d'architecture : Next.js 15 full-stack (App Router) + Prisma/MySQL +
  Redis + MinIO, monolithe modulaire (conforme à la recommandation §31 du
  cahier des charges, adapté à la stack Node demandée)
- Schéma de données complet (32 entités, `prisma/schema.prisma`)
- Infrastructure transverse : configuration validée (Zod), logs structurés,
  chiffrement, JWT, rate limiting, stockage objet, file d'attente
  asynchrone, journal d'audit signé

### Sprint 1 — Authentification, RBAC, référentiel des guichets
- Inscription, connexion, MFA (TOTP), verrouillage de compte,
  réinitialisation de mot de passe, rotation de jetons avec détection de
  réutilisation
- Matrice de permissions par rôle et par guichet
- Référentiel des 13 guichets sectoriels (seed), traitement spécifique du
  guichet sensible GCL-DSEC
- **Vérifié de bout en bout contre une infrastructure réelle** (MySQL,
  Redis, MinIO) : chiffrement de documents confirmé par inspection directe
  du stockage, verrouillage de compte confirmé en base

### Sprint 2 — Design system et portail public
- Système de conception (palette, typographie, composants réutilisables,
  animations mesurées)
- Accueil, liste/détail des guichets, pages d'authentification
- Imagerie d'illustration auto-hébergée (aucune dépendance à un service
  d'images externe)
- Résolution d'un incident de sécurité réel : la Content-Security-Policy
  stricte à base de nonce bloquait silencieusement toute l'hydratation
  React — diagnostiqué et corrigé (voir `src/middleware.ts`)

### Sprint 3-4 — Espaces authentifiés et pages publiques restantes
- Cinq espaces construits en parallèle (étudiant, entreprise, investisseur,
  partenaire, administrateur) sur l'API et le design system stabilisés
- Pages publiques restantes (actualités, gouvernance, à-propos, parcours,
  Campus Tour, confidentialité)
- Build de production complet vérifié, zéro avertissement

### Sprint 5 — Infrastructure, sécurité, tests, documentation
- Infrastructure Docker/Nginx complète (micro-segmentation réseau, secrets
  fichier, sauvegarde/restauration, CI/CD)
- Documentation API OpenAPI/Swagger
- Suite de tests end-to-end et de non-régression visuelle
- Matrice de conformité sécurité (64 contrôles) et guide technique

## Sprints recommandés pour la suite du programme

### Sprint 6 — Suivi de projet complet
Affectation d'un mentor (professeur/expert), suivi de prototype, évaluation,
transition candidature validée → projet suivi → sPME. Le modèle de données
existe déjà ; il manque l'API et l'interface.

### Sprint 7 — Durcissement sécurité
MFA obligatoire pour les administrateurs, élévation Just-in-Time, session
back-office à durée limitée, activation du mTLS back-office et de la
restriction Cloudflare, exercice réel de sauvegarde/restauration. Voir les
recommandations détaillées de la
[matrice de conformité](./security/security-controls-mapping.md).

### Sprint 8 — Campus Tour complet
Gestion des événements, inscriptions, statistiques par campus.

### Sprint 9 — Financement et investissement
Demandes de financement structurées, manifestations d'intérêt, tableau de
bord investisseur enrichi (le module actuel est volontairement limité à la
consultation des problématiques publiées, faute de module Projet/sPME
complet).

### Sprint 10 — Préparation du déploiement national
Montée en charge (réplication de l'application, base de données), tests de
charge, formation des équipes, migration progressive depuis le pilote.

## Comment lire l'historique réel

`git log --oneline` donne la trace exacte, sprint par sprint, de ce qui a
été livré et dans quel ordre — ce plan en est le résumé, pas une
reconstruction approximative.
