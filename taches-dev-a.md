# Tâches dev-a — Axl

**Domaine : site public, design system, guichets, événements, investisseurs et partenaires.**
Branche : `Axl` · Messages : [MESSAGES.md](./MESSAGES.md) · Règles communes : voir `MESSAGES.md` (formulaires en modale, format de commit, branches).
Cahier des charges : §4.1 Portail public, §4.3 Guichets sectoriels, §5 Ergonomie et cohérence visuelle ; feuille de route sprints 8 et 9 (`docs/SPRINT_PLAN.md`).

**Fichiers dont Axl est propriétaire** : `src/components/ui/*`, `tailwind.config.ts`, `src/app/globals.css`, `src/app/(public)/**` (pages d'information), `src/components/layout/*`, `public/`.
Priorité : **P1** d'abord, puis P2, puis P3. Cocher `[x]` seulement quand c'est livré et poussé.

## P1 — Socle et site public
- [ ] **A-01 Design system et charte.** Finaliser la nouvelle charte (jetons, typographie Lora / Public Sans, composants `ui`). Vérifier que les `Modal` / `MultiStepModal` (utilisent `accent`, `heading`, `font-display`) s'accordent à la nouvelle charte ; ajouter variantes (états, mode sombre si prévu). *Critère : aucune page n'utilise de couleur hors jetons ; typecheck et lint passent.*
- [ ] **A-02 Accueil et pages d'information (§4.1).** Accueil (proposition de valeur, indicateurs clés, accès aux guichets), à propos, piliers, gouvernance, transparence, méthode contenu local, résultats, pages par public (MPME, entreprises, étudiants et chercheurs, universités et laboratoires, investisseurs).
- [ ] **A-03 Guichets sectoriels (§4.3).** Liste et fiche de chaque guichet (objectifs, sous-guichets, ressources téléchargeables, statistiques), verrous publiés filtrables (`/verrous`), 46 documents PDF de `/ressources`. Le guichet sensible GCL-DSEC n'apparaît jamais dans les listes publiques. *Attention : 12 guichets dans la plateforme actuelle (voir Q2).*
- [ ] **A-04 Actualités et agenda.** Liste et détail par catégorie, agenda des événements, lien vers la demande d'invitation (formulaire en modale, déjà fait).

## P2 — Événements, international, qualité
- [ ] **A-05 Campus Tour complet (sprint 8).** Gestion des événements, inscriptions, statistiques par campus (côté interface ; dépend de l'API). Formulaires en modale.
- [ ] **A-06 Pages en anglais et chinois, SEO.** `(public)/en`, `(public)/zh`, métadonnées, `sitemap`, `robots`, cohérence des liens.
- [ ] **A-07 Responsive et accessibilité.** Audit des pages publiques à 375 / 768 / 1024 px (`tests/e2e/responsive.spec.ts`), contrastes AA, navigation clavier, `prefers-reduced-motion`, focus visibles. Régénérer les tests visuels (`npm run test:visual`) quand la charte est stable.
- [ ] **A-08 Performance.** Images auto-hébergées optimisées (aucune dépendance externe : CSP stricte), poids des pages, rendu serveur des pages publiques.

## P3 — Espaces investisseur, partenaire, institution (sprint 9)
- [ ] **A-09 Espace investisseur (`/investisseur`).** Consultation des problématiques publiées, manifestations d'intérêt, tableau de bord enrichi (dépend de l'API).
- [ ] **A-10 Espace partenaire (`/partenaire`) et institution (`/institution`).** Reporting de leur périmètre (composants de reporting fournis par B-04), formulaires en modale.
- [ ] **A-11 Demandes de financement structurées (sprint 9).** Formulaire multi-étapes en modale ; ne pas afficher de paiement en ligne (il n'y en a pas).
- [ ] **A-12 Foi et Prospérité — pages publiques.** Présentation, Dimanche / Vendredi / Sabbat du Contenu Local, liste publique des projets, inscriptions (déjà en modale côté formulaires configurés : vérifier).

## Ne pas faire / à ne pas présenter comme disponible
Module Sujets, registre de la propriété réelle, classeurs, index LSO public, dépôt Cash-Flow Direct, page Santé mentale (catégorie B) ; tout ce qui repose sur courriel / SMS (catégorie C).

## Dépendances
- A-01 avant A-07 (régénération des captures visuelles).
- A-10 dépend de B-04 (composants de reporting).
- A-09 et A-11 dépendent de l'API (voir Q4).
