# Tâches dev-c — Jonathan

**Domaine : parcours métier « Mémoire-Projet d'Entreprise » — candidatures, encadrement, problématiques, documents, suivi, calculateurs TCO, moteur d'arbitrage, finances ; et migration des formulaires en modale.**
Branche : `Jonathan` · Messages : [MESSAGES.md](./MESSAGES.md) · Règles communes : voir `MESSAGES.md` (formulaires en modale, format de commit, branches).
Cahier des charges : §4.4 Candidatures, §4.5 Problématiques, §4.6 Gestion documentaire ; feuille de route sprint 6 ; fonctions de `docs/livrables/fonctions-plateforme-2026-11-25.md` (catégorie A).

**Fichiers dont Jonathan est propriétaire** : `src/components/candidate/*`, `src/components/forms/*`, `src/components/supervision/*`, `src/components/problems/*`, `src/components/followup/*`, `src/components/doleances/*`, `src/components/registration/*`, `src/components/public-forms/*`, `src/components/soutiens/*`, espaces `etudiant`, `chercheur`, `professeur`, `centre-recherche`, `entreprise`. *(Proposé à Peniel, une fois accepté : `documentaire/*`, `tco/*`, `arbitrage/*`, `finance/*` et les espaces `finances`, `validation-depenses`.)*
Priorité : **P1** d'abord, puis P2, puis P3. Cocher `[x]` seulement quand c'est livré et poussé.

## Déjà fait (branche Jonathan, fusionnée avec `main`)
- [x] Composants `Modal` et `MultiStepModal` (`src/components/ui/`).
- [x] Formulaires publics en modale : contact, formulaires configurés (`/formulaires/*`), newsletter, invitation, signalement, contribution santé, partenaire / sponsor, pièces.
- [x] Tests e2e et scripts de capture adaptés à ces modales (non exécutés).

## P1 — Formulaires des espaces connectés et candidatures
- [ ] **C-01 Formulaires des espaces connectés en modale** *(en cours)*.
  - [x] Candidature : `candidate/new-application-modal.tsx`, `forms/dynamic-form-steps.ts` (étapes par section, 8 tests unitaires).
  - [x] Problématiques (`problems/own-problems.tsx`), doléances et suivi par code (`doleances/*`), réponse d'encadreur (`supervision/endorsement-requests.tsx`).
  - [x] Tests e2e et scripts de capture adaptés (non exécutés : il faut le front et l'API).
  - [x] Fiche d'enregistrement (`registration/fiche-page.tsx` : modale à étapes Candidature / sections / Pièces / Déclarations) et dépôt de pièces « Mes documents » (modale dans `dashboard/my-documents-page.tsx`, hors `documentaire/*`). e2e et captures adaptés (non exécutés).
  - Les anciennes pages dédiées gardent leur URL et ouvrent la modale.
- [x] **C-02 Candidatures (§4.4).** Brouillon persistant entre sessions, pièces requises (CV obligatoire, mémoire optionnel), contrôle de complétude avant « soumise », suivi du cycle soumise → en revue → incomplète / validée / rejetée avec score et commentaire (côté étudiant et chercheur).
  - Fait côté interface : liste de contrôle des pièces, complétude avant soumission, frise du cycle de revue, panneau de décision (score, commentaire), état « incomplète ». *Manque : correction et re-soumission d'une candidature incomplète (aucun contrat d'API visible).*
- [x] **C-03 Encadrement.** Désignation et accord de l'encadreur (professeur / expert) et du centre de recherche, espaces `professeur`, `centre-recherche`, `chercheur`. *Les invitations par courriel sont de catégorie C.*
  - Fait côté interface : motif obligatoire au refus, bandeau d'avancement des accords, listes filtrables pour professeur / expert / centre, textes honnêtes sur les invitations (aucun courriel n'est envoyé). *Manque côté API : envoi réel des courriels, notification interne, relance, annulation.*

## P2 — Problématiques, documents, suivi
- [x] **C-04 Problématiques industrielles (§4.5).** Publication par entreprise / donneur d'ordre, rattachement à un guichet, niveau de confidentialité (publique, restreinte, confidentielle), verrou anonyme, suivi du cycle de revue.
  - Fait côté interface : explication des niveaux de confidentialité, badges de statut, cycle de revue avec motif de rejet, filtre par statut, états d'erreur. *Manque : brouillon, changement de confidentialité après dépôt (pas d'endpoint) ; vue admin et page investisseur hors périmètre.*
- [ ] *(proposé à Peniel : devient B-11 dans `taches-dev-b.md`, en attente de son accord)* **C-05 Gestion documentaire (§4.6).** « Mes documents » dans tous les espaces, téléchargement par lien signé de courte durée, mention « non analysé » (antivirus non branché), documents officiels vérifiables.
- [ ] **C-06 Suivi de projet complet (sprint 6).** Affectation d'un mentor, suivi de prototype, évaluation, transition candidature validée → projet suivi → sPME ; suivi des boursiers (livrables, tranches, avis de l'encadreur, décision, versements saisis). Les montants restent confidentiels.
- [ ] **C-07 Harmonisation des dialogues.** Faire reposer `tco/dialog.tsx` et `signalements/report-dialog.tsx` sur `Modal` ; supprimer `Stepper` / `StepNav` inutilisés de `soutiens/fiche-kit.tsx` une fois C-01 terminé.

## P3 — Calculateurs, arbitrage, finances
- [ ] *(proposé à Peniel : devient B-12 dans `taches-dev-b.md`, en attente de son accord)* **C-08 Calculateurs TCO (MPME, donneur d'ordre, étudiant) et Jury spécial.** Versions, export PDF / CSV, comparaison, partage, soumission signée ; partage et soumission en modale.
- [ ] *(proposé à Peniel : devient B-13 dans `taches-dev-b.md`, en attente de son accord)* **C-09 Moteur d'arbitrage.** Auto-évaluation MPME, évaluations du donneur d'ordre, décisions du régulateur, contestations, invitations d'auditeur en modale ; comité LSO (instruction jusqu'à la décision motivée, **sans publication** avant le 30/06/2028).
- [ ] *(proposé à Peniel : devient B-14 dans `taches-dev-b.md`, en attente de son accord)* **C-10 Finances et validation des dépenses.** Engagement, validation à plusieurs niveaux, saisie de paiement (aucun paiement réel), journal d'audit ; modales d'engagement, de validation et de rejet. La comptabilité synchronisée est fictive (« EXEMPLE »).

## Ne pas faire / à ne pas présenter comme disponible
Module Sujets, registre de la propriété réelle, classeurs, index LSO public, dépôt Cash-Flow Direct (catégorie B) ; envois de courriel / SMS, paiements en ligne, antivirus (catégorie C).

## Dépendances
- C-01 avant C-07 et avant C-02 / C-04 (même renderer de formulaire).
- Les tests e2e de C-01 ne seront validés qu'une fois B-09 fait (front + API).
- Q3 (authentification en modale) : décision partagée avec Peniel (B-01).
