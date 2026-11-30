# Tâches dev-a — Axl

**Domaine front : site public, design system, guichets, calculateurs TCO, espaces investisseur / partenaire / institution / détenteur, Foi et Prospérité, espaces parrain / particulier / « Elle fournit » / ingénieur.**
Branche : `Axl` · Messages : [MESSAGES.md](./MESSAGES.md)

Règles communes : voir [MESSAGES.md](./MESSAGES.md) — **front uniquement (le backend ne se touche pas)**, formulaires en modale (`Modal` / `MultiStepModal`, « Précédent » / « Suivant »), titre de commit `YY/MM/DD h:i:s v1.0.2 <Prénom>`, une branche par développeur, `npm run typecheck` et `npm run lint` avant chaque push.
Tout besoin d'API se note dans « Demandes à l'équipe backend » de `MESSAGES.md` ; on n'invente pas d'endpoint et on affiche un état honnête côté interface.
Priorité : **P1** d'abord, puis P2, puis P3. Cocher `[x]` seulement quand c'est livré et poussé.

Cahier des charges : §4.1 Portail public, §4.3 Guichets, §5 Ergonomie ; sprints 8 et 9 (`docs/SPRINT_PLAN.md`) ; fonctions en service (catégorie A).

**Dossiers dont Axl est propriétaire** : `src/components/ui/*`, `tailwind.config.ts`, `src/app/globals.css`, `public/`, `src/components/layout/*`, `src/app/(public)/**` (pages d'information), `src/components/{guichets,fiches,technologies,guichet-brevets,tco,verification,public}/*`, espaces `investisseur`, `partenaire`, `institution`, `detenteur`, `parrain`, `particulier`, `foi-et-prosperite`, `elle-fournit-espace`, `ingenieur`.

## P1 — Socle et site public
- [ ] **A-01 Design system et charte.** Finaliser la charte (jetons, Lora / Public Sans, composants `ui`) ; vérifier que `Modal` / `MultiStepModal` s'y accordent. *Critère : aucune couleur hors jetons.*
- [ ] **A-02 Accueil et pages d'information (§4.1).** Accueil, à propos, piliers, gouvernance, transparence, méthode, résultats, pages par public.
- [ ] **A-03 Guichets sectoriels (§4.3).** Liste et fiche des guichets, verrous filtrables, ressources téléchargeables ; le guichet sensible GCL-DSEC jamais public (12 guichets, voir Q2).
- [ ] **A-04 Actualités, agenda et Campus Tour (sprint 8).** Liste et détail, agenda, inscriptions et statistiques par campus (interface).

## P2 — International, qualité, calculateurs
- [ ] **A-05 Pages en anglais et chinois, SEO.** `(public)/en`, `(public)/zh`, métadonnées, `sitemap`, `robots`.
- [ ] **A-06 Responsive et accessibilité.** Audit 375 / 768 / 1024 px, contrastes AA, clavier, `prefers-reduced-motion` ; régénérer les tests visuels une fois la charte stable.
- [ ] **A-07 Performance.** Images auto-hébergées optimisées (CSP stricte), poids des pages, rendu serveur.
- [ ] **A-08 Calculateurs TCO (MPME, donneur d'ordre, étudiant).** Versions, comparaison, export PDF / CSV, partage et soumission signée **en modale** ; pages publiques de vérification d'un rapport TCO.

## P3 — Espaces secondaires
- [ ] **A-09 Espace investisseur.** Opportunités (réutiliser `ProblemCatalog` : recherche et filtres), manifestations d'intérêt, demandes de financement en modale à étapes (sprint 9).
- [ ] **A-10 Partenaire, institution, détenteur de technologie.** Reporting de leur périmètre (composants fournis par B-04), profils et dépôt de verrous en modale, guichet des détenteurs.
- [ ] **A-11 Foi et Prospérité.** Pages publiques (Dimanche / Vendredi / Sabbat du Contenu Local), espaces fidèle, communauté, équipe, jury ; formulaires en modale.
- [ ] **A-12 Parrain, particulier, « Elle fournit », ingénieur.** Déclarations, engagement, frais, fiche, idée, mentorat, candidatures : tous les formulaires en modale.

## Ne pas faire / à ne pas présenter comme disponible
Backend (`backend/`, `mobile/`, Ansible, jobs backend de la CI) ; modules fermés (Sujets, registre de la propriété réelle, classeurs, index LSO public, dépôt Cash-Flow Direct, page Santé mentale) ; tout ce qui repose sur courriel, SMS, paiement en ligne ou antivirus (voir `docs/livrables/fonctions-plateforme-2026-11-25.md`, catégories B et C).

## Dépendances
A-01 avant A-06 · B-04 avant A-10 · `ProblemCatalog` vient de C-04 (déjà livrée).
