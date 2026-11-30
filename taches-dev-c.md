# Tâches dev-c — Jonathan

**Domaine front : parcours « Mémoire-Projet d'Entreprise » (étudiant, chercheur, professeur, centre de recherche, entreprise, MPME, donneur d'ordre), suivi des mémoires et des boursiers, documents, finances.**
Branche : `Jonathan` · Messages : [MESSAGES.md](./MESSAGES.md)

Règles communes : voir [MESSAGES.md](./MESSAGES.md) — **front uniquement (le backend ne se touche pas)**, formulaires en modale (`Modal` / `MultiStepModal`, « Précédent » / « Suivant »), titre de commit `YY/MM/DD h:i:s v1.0.2 <Prénom>`, une branche par développeur, `npm run typecheck` et `npm run lint` avant chaque push.
Tout besoin d'API se note dans « Demandes à l'équipe backend » de `MESSAGES.md` ; on n'invente pas d'endpoint et on affiche un état honnête côté interface.
Priorité : **P1** d'abord, puis P2, puis P3. Cocher `[x]` seulement quand c'est livré et poussé.

Cahier des charges : §4.4 Candidatures, §4.5 Problématiques, §4.6 Documents ; sprint 6 ; fonctions en service (catégorie A).

**Dossiers dont Jonathan est propriétaire** : `src/components/{candidate,forms,supervision,problems,followup,pme-followup,finance,registration,public-forms,soutiens,doleances,dashboard,documentaire}/*`, espaces `etudiant`, `chercheur`, `professeur`, `centre-recherche`, `entreprise`, `suivi-memoire`, `suivi-pme`, `finances`, `validation-depenses`, `chef-projet`, `coordination`, `audit-financier`, `economiste-en-chef`, `tableau-de-bord/{pme,donneur-ordre}` (hors évaluations d'arbitrage).

## Déjà livré (branche `Jonathan`, fusionné dans `main`)
- [x] Composants `Modal` et `MultiStepModal` ; formulaires publics en modale (contact, formulaires configurés, newsletter, invitation, signalement, contribution santé, partenaire / sponsor, pièces).
- [x] **C-01** Formulaires des espaces connectés en modale : candidature (étapes par section), problématiques, doléances, fiche d'enregistrement, dépôt de pièces « Mes documents », réponse d'encadreur.
- [x] **C-02** Candidatures : pièces, complétude, frise du cycle de revue, panneau de décision. *Manque : correction / re-soumission d'une candidature « incomplète » (API).*
- [x] **C-03** Encadrement : motif de refus obligatoire, avancement des accords, listes filtrables, textes honnêtes sur les invitations.
- [x] **C-04** Problématiques : niveaux de confidentialité expliqués, cycle de revue, filtre par statut.
- [x] **C-05** Harmonisation des dialogues (signalement, message signalé, glossaire) sur `Modal`.

## P1 — Suivi et documents
- [ ] **C-06 Suivi de projet complet (sprint 6).** Mentor, prototype, évaluation, transition candidature → projet suivi → sPME ; suivi des boursiers (livrables, tranches, avis, décision, versements saisis ; montants confidentiels). *Travail partiel non commité dans l'arbre (`followup/*`, `pme-followup/*`) : à terminer et vérifier.*
- [ ] **C-07 Gestion documentaire (§4.6).** « Mes documents » dans tous les espaces, lien signé de courte durée, mention « non analysé » (antivirus non branché), documents officiels vérifiables.

## P2 — Espaces des profils
- [ ] **C-08 Espaces étudiant, chercheur, professeur, centre de recherche.** Tableaux de bord, menus, profils et messagerie binôme : tous les formulaires en modale, états vides / erreur soignés.
- [ ] **C-09 Espaces entreprise, MPME, donneur d'ordre.** Profil, fiche d'enregistrement, tableaux de bord `tableau-de-bord/{pme,donneur-ordre}` ; formulaires en modale. Les évaluations d'arbitrage sont à Peniel (B-06).
- [ ] **C-10 Finances et dépenses.** `finances`, `validation-depenses`, `chef-projet`, `coordination`, `audit-financier`, `economiste-en-chef` : engagement, validation à plusieurs niveaux, rejet, saisie de paiement (aucun paiement réel), journal d'audit ; modales. La comptabilité synchronisée est fictive (« EXEMPLE »).

## P3 — Finitions du parcours
- [ ] **C-11 Tests du parcours.** Compléter les tests Vitest de la logique pure et adapter les e2e du parcours (candidature → encadrement → suivi) ; exécution réelle quand une API est disponible (voir B-11).
- [ ] **C-12 Suivi des mémoires et des PME (`suivi-memoire`, `suivi-pme`).** Fils d'échange, validation de conformité d'une tranche, annuaire, indicateurs ; formulaires en modale.

## Ne pas faire / à ne pas présenter comme disponible
Backend (`backend/`, `mobile/`, Ansible, jobs backend de la CI) ; modules fermés (Sujets, registre de la propriété réelle, classeurs, index LSO public, dépôt Cash-Flow Direct, page Santé mentale) ; tout ce qui repose sur courriel, SMS, paiement en ligne ou antivirus (voir `docs/livrables/fonctions-plateforme-2026-11-25.md`, catégories B et C).

## Dépendances
C-06 avant C-12 · C-07 consommé par A-10 et B-03 · les formulaires des profils investisseur / partenaire / institution sont à Axl.
