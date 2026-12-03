# Tâches dev-c — Jonathan

**Plan du 2026-12-02 (v3).** Domaine front : parcours « Mémoire-Projet d'Entreprise », suivi, documents, finances (livrés) ; puis calculateurs TCO, Foi et Prospérité, espaces parrain / particulier / « Elle fournit » / ingénieur, tests et vérification à l'écran.
Branche : `Jonathan` · Messages : [MESSAGES.md](./MESSAGES.md)

Règles communes : voir [MESSAGES.md](./MESSAGES.md) — **front uniquement (le backend ne se touche pas)**, **endpoints existants inchangés**, formulaires en modale (`Modal` / `MultiStepModal`, « Précédent » / « Suivant »), titre de commit `YY/MM/DD h:i:s v1.0.2 Jonathan`, une branche par développeur, `npm run typecheck` et `npm run lint` avant chaque push.
Priorité : **P1** d'abord, puis P2, puis P3. Cocher `[x]` seulement quand c'est livré et poussé.

**Dossiers dont Jonathan est propriétaire** : `src/components/{candidate,forms,supervision,problems,followup,pme-followup,finance,registration,public-forms,soutiens,doleances,dashboard,documentaire,admin,admin-programme,admin-v75,arbitrage,juries,kyu,notifications,messagerie,reporting,tco,dcl,elle-fournit,parrains,plan-affaires}/*`, espaces `etudiant`, `chercheur`, `professeur`, `centre-recherche`, `entreprise`, `suivi-memoire`, `suivi-pme`, `finances`, `validation-depenses`, `chef-projet`, `coordination`, `audit-financier`, `economiste-en-chef`, `tableau-de-bord/**`, `comite-lso`, `jury`, `espace-jury`, `suivi-jurys`, `kyu`, `kyu-revue`, `admin/**`, `foi-et-prosperite`, `parrain`, `particulier`, `elle-fournit-espace`, `ingenieur`, `src/lib/offline-mock/*`.

## Déjà livré (branche `Jonathan`, fusionné dans `main`)
- [x] `Modal` et `MultiStepModal` ; formulaires publics en modale (contact, formulaires configurés, newsletter, invitation, signalement, soutiens).
- [x] **C-01 à C-10 et C-12** : formulaires des espaces connectés, candidatures, encadrement, problématiques, dialogues, suivi de projet, documents, espaces étudiant / chercheur / professeur / centre / entreprise, finances, suivi des mémoires et des PME.
- [x] Revue de sécurité du front et corrections ; données hors ligne des finances.
- [x] **Reprises de Peniel** : B-03 back-office admin, B-04 reporting, B-05 notifications et messagerie, B-06 moteur d'arbitrage, B-07 jurys (hors jury spécial TCO), B-08 KYU (hors formulaire d'inscription).

## P1 — Reprises d'Axl
- [x] **C-13 (ex A-08) Calculateurs TCO et jury spécial.** MPME, donneur d'ordre, étudiant : versions, comparaison, export PDF / CSV, partage et soumission signée **en modale** ; faire reposer `tco/dialog.tsx` sur `Modal` ; pages publiques de vérification d'un rapport TCO ; **jury spécial TCO** (`/jury`) : accepter ou demander une correction avec motif d'au moins 10 caractères en modale. Dossier `src/components/tco/*`.
  - Livrée : `tco/dialog.tsx` repose sur `Modal` ; jury spécial (confirmation d'acceptation, correction motivée de 10 caractères), commentaire, partage, révocation, soumission signée, versions et paramètres (4 étapes) en modale. *Pas de renommage de dossier (aucune route) ; données hors ligne TCO à corriger en C-16.*
- [x] **C-14 (ex A-11) Foi et Prospérité.** Pages publiques (Dimanche / Vendredi / Sabbat du Contenu Local), espaces fidèle, communauté, équipe GCL, jury du Prix ; formulaires en modale ; le code SMS de démonstration ne se présente jamais comme réel.
  - Livrée : inscriptions (4 étapes), espaces fidèle, communauté et équipe GCL, signalement public en modale ; motifs et confirmations ; valeurs envoyées inchangées (les montants s'écrivent avec un point). *Données hors ligne `/dcl` vides : à faire en C-16.*
- [x] **C-15 (ex A-12) Parrain, particulier, « Elle fournit », ingénieur.** Déclarations, engagement, frais, fiche, idée, mentorat, candidatures : tous les formulaires en modale.
  - Livrée : parrain, particulier, « Elle fournit » (dont le formulaire partenaire, habillage d'Axl conservé), fiche ingénieur et plan d'affaires en modale ; l'espace participante, sans API, est signalé « démonstration » (données et déclaration pré-cochée retirées).

## P2 — Qualité et vérification
- [ ] **C-11 Tests du parcours.** Les e2e sont adaptés aux modales mais **jamais exécutés** : les lancer dès qu'une API est disponible (voir B-11) et corriger les sélecteurs. En attendant, compléter les tests Vitest de la logique pure.
  - En partie : 80 tests Vitest ajoutés sur la logique pure (480 tests au total). **Les e2e restent jamais exécutés** (pas d'API).
- [ ] **C-16 Vérification à l'écran.** Parcourir en mode hors ligne tous les espaces migrés (aucune modale n'a été vue sur téléphone ; centre de recherche, suivi des mémoires, modales de validation / rejet / paiement des finances, étapes 2 et 3 des formulaires) et corriger les défauts. Ajouter des données hors ligne manquantes (`/reporting/kpi` pour le tableau de bord admin, le module Sujets déclaré ouvert à tort dans le mode hors ligne).
  - En partie : données hors ligne corrigées (Foi et Prospérité, TCO, problématiques, module Sujets fermé, choix du compte) ; pages et comptes contrôlés automatiquement (réponses du serveur local). **Reste la vérification visuelle**, dont le téléphone : navigateur non connecté le 03/12.

## Reprises de Peniel (plan v4, 2026-12-02)
Dossiers ajoutés : `src/middleware.ts`, `src/lib/role-routes.ts`, `src/lib/admin-access.ts`, `src/lib/api-client.ts`, `src/app/(auth)/**`, `src/components/{auth,ecoute,signalements,barometre,fiches,technologies}/*`, espaces `espace-ecoute`, `cellule-ethique`, `cellule-anticorruption`, `.github/workflows/` (jobs front seulement), `tests/support/`, `playwright.config.ts`.
*Déjà repris de sa branche `peniel-front` : connexion, inscription et mot de passe oublié en modale ; page « Sécurité du compte » admin et avertissement de fin de session ; annuaire, ateliers et espace d'écoute en modale ; `npm run test:unit` dans la CI ; guide `docs/tests-e2e-playwright.md`.*
- [x] **C-17 Authentification, reste (ex B-01).** `reinitialiser/[token]`, `kyu/kyu-register-form.tsx`, double authentification à la connexion, verrouillage ; vérifier à l'écran les modales de connexion et d'inscription et adapter les e2e qui les utilisent.
  - Livrée : erreurs d'authentification en français, inscription en modale à étapes avec titre unique, inscription KYU, réinitialisation en modale. *À voir : double authentification et verrouillage avec une vraie API ; « Email envoyé » affiché même si la demande de réinitialisation échoue (C-22).*
- [x] **C-18 Garde d'accès (ex B-02).** `SPACE_ACCESS`, middleware, refus par défaut, tests de refus par rôle, cohérence des menus. Ne jamais affaiblir la CSP.
  - Livrée : **faille corrigée** (le mode hors ligne pouvait s'activer en production et ouvrir les espaces privés sans jeton), redirection après connexion durcie, menus filtrés par les droits, tests de refus par rôle. *À arbitrer : lien vers `/espace-jury`, accès ADMIN sans menu, `/api-docs` hors `ADMIN_HOSTS`, entrée « Classeurs » du menu admin ; `server-api.ts` en cours (C-22).*
- [x] **C-19 Écoute, cellules, signalements (ex B-09).** Reste : `cellule-ethique`, `cellule-anticorruption`, `signalements/rup-register`.
  - Livrée : traitement des signalements en modale, clôture avec réponse de 10 caractères puis confirmation, aucune donnée gardée en cache, saisie remise à zéro d'un signalement à l'autre.
- [x] **C-20 Composants partagés du back-office restés en ligne (ex B-13).** `fiches/admin-reports`, `technologies/admin-technologies`, `arbitrage/grievances` (à vérifier), `soutiens/admin-shared` (`PiecesPanel`), grilles KYU et éditions en ligne des tableaux KYU, « Valeurs à arrêter par la direction » de `registration/admin-fiches.tsx`.
  - Livrée : notes des signalements de fiches, publication de l'accord de confidentialité (2 étapes), pièces, écrans KYU (grilles, paramètres, divisions, clés) et valeurs de la direction en modale. *Les changements de statut des signalements de fiches restent en un clic.*
- [x] **C-21 Centre de notifications (ex B-05 / B-10).** Page dédiée avec les appels existants seulement : **pas** de `POST /notifications/read-all` ni de préférences (aucun endpoint) ; lien depuis la cloche ; sécurité côté interface restante.
  - Livrée : page `/notifications` (réservée aux comptes connectés), lien depuis la cloche, appels existants seulement.
- [x] **C-22 Qualité et client API (ex B-11 / B-12).** Avertissements eslint restants, fins de ligne (Q5), gestion d'erreurs homogène, états des listes, `/api-docs`.
  - Livrée : états « indisponible » avec « Réessayer » sur les listes et tableaux de bord, erreurs réseau en français. *Reste, sans caractère bloquant : listes déroulantes et données annexes vides sans message en cas d'échec ; balayage non garanti exhaustif.*

## Ne pas faire / à ne pas présenter comme disponible
Backend (`backend/`, `mobile/`, Ansible, jobs backend de la CI) ; modules fermés (Sujets, registre de la propriété réelle, classeurs, index LSO public, dépôt Cash-Flow Direct, page Santé mentale) ; tout ce qui repose sur courriel, SMS, paiement en ligne ou antivirus (voir `docs/livrables/fonctions-plateforme-2026-11-25.md`, catégories B et C).

## Dépendances
C-13 avant C-16 pour la partie TCO · C-11 dépend d'une API.
