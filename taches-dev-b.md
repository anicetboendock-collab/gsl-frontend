# Tâches dev-b — Peniel

**Domaine front : authentification, accès par rôle, administration, jurys, moteur d'arbitrage, KYU, écoute et signalements, notifications et messagerie, qualité du front.**
Branche : `peniel` (déjà poussée ; les fichiers disent `Peniel`, à aligner) · Messages : [MESSAGES.md](./MESSAGES.md)

Règles communes : voir [MESSAGES.md](./MESSAGES.md) — **front uniquement (le backend ne se touche pas)**, formulaires en modale (`Modal` / `MultiStepModal`, « Précédent » / « Suivant »), titre de commit `YY/MM/DD h:i:s v1.0.2 <Prénom>`, une branche par développeur, `npm run typecheck` et `npm run lint` avant chaque push.
Tout besoin d'API se note dans « Demandes à l'équipe backend » de `MESSAGES.md` ; on n'invente pas d'endpoint et on affiche un état honnête côté interface.
Priorité : **P1** d'abord, puis P2, puis P3. Cocher `[x]` seulement quand c'est livré et poussé.

Cahier des charges : §4.2 Authentification, §4.7 Notifications, §4.8 Reporting, §4.9 Back-office ; sprint 7 (partie interface) ; fonctions en service (catégorie A).

**Dossiers dont Peniel est propriétaire** : `src/middleware.ts`, `src/lib/role-routes.ts`, `src/lib/admin-access.ts`, `src/app/(auth)/**`, `src/app/(dashboard)/admin/**`, `src/components/{admin-v75,auth,notifications,messagerie,arbitrage,juries,kyu,ecoute,signalements,barometre}/*`, espaces `espace-administrateurs`, `jury`, `espace-jury`, `suivi-jurys`, `comite-lso`, `kyu`, `kyu-revue`, `espace-ecoute`, `cellule-ethique`, `cellule-anticorruption`, `tableau-de-bord/{regulateur,auditeur,brigade}`, `.github/workflows/` (jobs du front seulement), `tests/support/`.

## P1 — Accès et administration
- [ ] **B-01 Authentification (§4.2).** Connexion, inscription par rôle, TOTP, verrouillage, mot de passe oublié (interface). Parcours par courriel = catégorie C. Voir Q3 (modales).
- [ ] **B-02 Garde d'accès.** `SPACE_ACCESS`, middleware, refus par défaut, tests de refus par rôle, cohérence des menus. Ne jamais affaiblir la CSP.
- [x] **B-03 Back-office administrateur (§4.9).** Tous les formulaires des pages `admin/**` en modale (guichets, institutions, parrains, équipe, événements, actualités, bibliothèque, candidatures/[id], problematiques/[id], suivi/[id], campagnes et seuils d'arbitrage) ; décisions de revue avec score et motif obligatoire ; confidentialité affichée en clair (pas `PUBLIC`). Réutiliser `ConfidentialityBadge`, `ProblemStatusBadge`.
  - Livrée par Jonathan (reprise, `90426fd` et suivants) : formulaires, revues et décisions du back-office en modale, motif obligatoire (10 caractères), confirmations à la place de `window.confirm` / `window.prompt`, journal d'audit plus lisible. *Restent : composants partagés `rup-register`, `admin-reports`, `admin-technologies`, `grievances`, `soutiens/admin-shared` ; manques d'API dans « Demandes à l'équipe backend ».*
- [x] **B-04 Reporting (§4.8).** Tableau de bord administrateur et composants de reporting réutilisables (consommés par A-10).
  - Livrée par Jonathan (reprise) : tableau de bord administrateur refait avec `src/components/reporting/` (`IndicatorCard`, `BreakdownChart`, `StatusBar`, `ReportState`) et `src/lib/reporting.ts`. *Composants prêts pour A-10 (Axl) ; `institution-indicators.tsx` n'est pas encore migré dessus.*

## P2 — Arbitrage, jurys, notifications
- [x] **B-05 Notifications et messagerie.** Cloche, centre de notifications, préférences, lu / non lu ; messagerie interne. Les courriels ne partent pas (catégorie C).
  - Livrée par Jonathan (reprise) : cloche regroupée par jour avec libellés d'événement, états chargement / erreur / vide, accessibilité (nom dynamique « 3 non lues », focus, Échap, `aria-live`), contrôle des pièces jointes de la messagerie (10 Mo, extensions). *Manques (API) : « tout marquer comme lu », lien vers l'objet, type d'événement, préférences ; la rédaction reste intégrée sous le fil (comportement attendu d'une messagerie).*
- [x] **B-06 Moteur d'arbitrage (interface).** Auto-évaluation MPME, évaluations du donneur d'ordre, décisions du régulateur, auditeur, contestations et invitations en modale ; comité LSO jusqu'à la décision motivée, **sans publication** avant le 30/06/2028.
  - Livrée par Jonathan (reprise) : auto-évaluation MPME en modale (un pilier par étape + récapitulatif), évaluations du donneur d'ordre, régulateur, audit, contestations, doléances, invitation d'auditeur en modale ; dossier du Comité LSO avec motif obligatoire (10 caractères) et mention « aucune publication avant le 30 juin 2028 » ; bouton de publication de l'index grisé avant cette date. *Libellés de boutons d'envoi changés (voir MESSAGES.md) ; le refus réel de publication vient de l'API.*
- [x] **B-07 Jurys.** Jury spécial TCO (`/jury`), jurys de l'Incubateur (`/espace-jury`), suivi des jurys (`/suivi-jurys`) : sessions, notation, procès-verbal, formulaires en modale.
  - Livrée par Jonathan (reprise), **sauf le jury spécial TCO** (`/jury`, qui ne fait qu'appeler `src/components/tco/*`, dossier d'Axl : à traiter dans A-08). Jurys de l'Incubateur et suivi des jurys en modale : planification, composition, dossiers, délibération, certification, notation (2 étapes), conflits d'intérêts, engagement de confidentialité, signature du PV ; confirmations pour les actions irréversibles ; convocations « dans la plateforme seulement ».
- [ ] **B-08 KYU.** Parcours du demandeur (`/kyu`) et revue (`/kyu-revue`), en modale à étapes.

## P3 — Écoute, sécurité, qualité
- [ ] **B-09 Écoute, cellules éthique et anticorruption, signalements.** Espaces et formulaires en modale.
- [ ] **B-10 Sécurité côté front.** Écrans d'activation de la double authentification, redirection quand elle est exigée, avertissement de fin de session, restriction d'accès `/admin` (`middleware.ts`). L'obligation de MFA, l'élévation Just-in-Time et la durée de session sont des règles du serveur : à noter dans « Demandes à l'équipe backend ».
- [ ] **B-11 Qualité du front.** Ajouter `npm run test:unit` à la CI (**jobs front seulement**), traiter les avertissements eslint, normaliser les fins de ligne (Q5), documenter comment lancer Playwright avec une API fournie par l'équipe backend.
- [ ] **B-12 Client API et états.** `src/lib/api-client.ts`, gestion d'erreurs homogène, états de chargement et d'erreur des listes, page `/api-docs`.

## Ne pas faire / à ne pas présenter comme disponible
Backend (`backend/`, `mobile/`, Ansible, jobs backend de la CI) ; modules fermés (Sujets, registre de la propriété réelle, classeurs, index LSO public, dépôt Cash-Flow Direct, page Santé mentale) ; tout ce qui repose sur courriel, SMS, paiement en ligne ou antivirus (voir `docs/livrables/fonctions-plateforme-2026-11-25.md`, catégories B et C).

## Dépendances
B-04 avant A-10 (Axl) · B-02 touche tout le monde : prévenir avant de modifier `role-routes.ts` ou `middleware.ts` · Q3 décide la forme de B-01.
*Ta branche actuelle contient `backend/` et `mobile/` : voir le message de blocage dans `MESSAGES.md` avant tout push.*
