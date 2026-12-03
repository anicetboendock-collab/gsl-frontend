# Tâches dev-a — Axl

> **Plan v5 (2026-12-03) : toutes les tâches ouvertes ci-dessous sont reprises par Jonathan**, qui travaille seul pour le moment. Elles restent suivies dans ce fichier. Axl : avant de reprendre, lis `MESSAGES.md` et fais `git fetch && git merge origin/main`.

**Plan du 2026-12-02 (v3).** Domaine front : site public, design system, guichets, événements, anglais / chinois, accessibilité, performance, puis espaces investisseur, partenaire, institution et détenteur de technologie.
Branche : `Axl` · Messages : [MESSAGES.md](./MESSAGES.md)

Règles communes : voir [MESSAGES.md](./MESSAGES.md) — **front uniquement (le backend ne se touche pas)**, **endpoints existants inchangés**, formulaires en modale (`Modal` / `MultiStepModal`, « Précédent » / « Suivant »), titre de commit `YY/MM/DD h:i:s v1.0.2 Axl`, une branche par développeur, `npm run typecheck` et `npm run lint` avant chaque push.
Tout besoin d'API se note dans « Demandes à l'équipe backend » de `MESSAGES.md` ; on n'invente pas d'endpoint et on affiche un état honnête côté interface.
Priorité : **P1** d'abord, puis P2, puis P3. Cocher `[x]` seulement quand c'est livré et poussé.
**Démarrage** : `git fetch && git merge origin/main`, `npm ci`, puis `npm run dev` ; sans backend sur `127.0.0.1:8000`, le mode hors ligne s'active tout seul (pastille ambrée pour changer de profil) : tu peux voir tes écrans.

Cahier des charges : §4.1 Portail public, §4.3 Guichets, §5 Ergonomie ; sprints 8 et 9 (`docs/SPRINT_PLAN.md`) ; fonctions en service (catégorie A).

**Dossiers dont Axl est propriétaire** : `src/components/ui/*`, `tailwind.config.ts`, `src/app/globals.css`, `public/`, `src/components/layout/*`, `src/app/(public)/**` (pages d'information), `src/components/{guichets,fiches,technologies,guichet-brevets,verification,public}/*`, espaces `investisseur`, `partenaire`, `institution`, `detenteur`.

## Déjà fait pour toi par Jonathan (ne pas refaire)
- Formulaires publics en modale (contact, formulaires configurés, newsletter, invitation, signalement, soutiens) ; `Modal` et `MultiStepModal` (correctifs : bannière des cookies, hydratation).
- Composants de reporting réutilisables : `src/components/reporting/` (`IndicatorCard`, `BreakdownChart`, `StatusBar`, `ReportState`) — à utiliser en A-10.
- `ProblemCatalog` et badges de confidentialité (`src/components/problems/confidentiality.tsx`) — à utiliser en A-09.
- Les formulaires du back-office des guichets (`admin/guichets/**`) sont en modale ; reste à toi le côté public des guichets.

## P1 — Socle et site public
- [x] **A-01 Design system et charte.** Finaliser la charte (jetons, Lora / Public Sans, composants `ui`) ; vérifier que `Modal` / `MultiStepModal` s'y accordent. À traiter dans `ui/modal.tsx` : (1) Échap ne doit fermer que la **dernière** modale ouverte quand deux sont empilées ; (2) option « modifications non enregistrées » avant fermeture d'une modale remplie ; (3) garder la modale au-dessus de la bannière des cookies. *Critère : aucune couleur hors jetons.*
  - Livrée : modales empilées, confirmation « Fermer sans enregistrer ? » sur les modales à étapes, bandeau des cookies, touche Entrée, « Erreur : », polices Lora / Public Sans rétablies.
- [x] **A-02 Accueil et pages d'information (§4.1).** Accueil, à propos, piliers, gouvernance, transparence, méthode, résultats, pages par public.
  - Livrée : indicateurs clés sur l'accueil, mentions honnêtes sur les services non actifs, liens vers les actualités. *Contenus attendus du client : voir les demandes dans `MESSAGES.md`.*
- [x] **A-03 Guichets sectoriels (§4.3).** Liste et fiche des guichets, verrous filtrables, ressources téléchargeables ; guichet sensible GCL-DSEC jamais public (12 guichets, voir Q2).
  - Livrée : filtres des verrous, fiches des guichets, guichet sensible limité aux informations générales et aux TDR.
- [x] **A-04 Actualités, agenda et Campus Tour (sprint 8).** Liste et détail, agenda, inscriptions et statistiques par campus (interface).
  - Livrée : liste des actualités filtrable, demandes d'invitation (agenda, Campus Tour) en modale, étapes par campus. *Statistiques par campus : demandent une API.*

## P2 — International et qualité
- [x] **A-05 Pages en anglais et chinois, SEO.** `(public)/en`, `(public)/zh`, métadonnées, `sitemap`, `robots`.
  - Livrée : liens entre langues, plan du site, adresses canoniques, authentification non indexée. *Relecture du chinois par un locuteur natif à faire.*
- [x] **A-06 Responsive et accessibilité.** Audit 375 / 768 / 1024 px, contrastes AA, clavier, `prefers-reduced-motion` ; régénérer les tests visuels une fois la charte stable. **Vérifier les modales sur téléphone** (aucune n'a été vue en mobile) et le récapitulatif d'erreurs des formulaires publics (`form-kit`) qui répète « Ce champ est obligatoire » sans nommer le champ.
  - Livrée pour l'essentiel : débordements contrôlés à 375, 768 et 1280 px sur 28 pages, contrastes AA, clavier, mouvement réduit, récapitulatif d'erreurs. *Reste : bordures des champs sous 3:1 (décision de charte), tests visuels à régénérer.*
- [x] **A-07 Performance.** Images auto-hébergées optimisées (CSP stricte), poids des pages, rendu serveur.
  - Livrée : graphiques et profils hors ligne chargés à la demande (premier chargement : donneur d'ordre 333 → 235 ko, finances 308 → 210 ko, régulateur 270 → 174 ko), affiches optimisées. `next.config.ts` : `images.qualities` ajouté.

## P3 — Espaces secondaires
- [x] **A-09 Espace investisseur.** Opportunités (réutiliser `ProblemCatalog` : recherche et filtres), manifestations d'intérêt, demandes de financement en modale à étapes (sprint 9).
  - Livrée dans la limite de l'API : opportunités avec recherche et filtres, manifestation d'intérêt par le formulaire de rendez-vous existant. *Demandes de financement : aucun endpoint.*
- [x] **A-10 Partenaire, institution, détenteur de technologie.** Reporting de leur périmètre avec les composants `src/components/reporting/` (remplacer `AggregateBars` / `StatTile` de `dashboard/institution-indicators.tsx`), profils et dépôt de verrous en modale, guichet des détenteurs.
  - Livrée : composants de reporting, profils et détenteur de technologie en modale. *Indicateurs propres à un partenaire : `/reporting/kpi` est global.*

## Repris par Jonathan (plan v3)
A-08 (calculateurs TCO), A-11 (Foi et Prospérité), A-12 (parrain, particulier, « Elle fournit », ingénieur) : voir `taches-dev-c.md` (C-13 à C-15). Ne pas y toucher sans message.

## Ne pas faire / à ne pas présenter comme disponible
Backend (`backend/`, `mobile/`, Ansible, jobs backend de la CI) ; modules fermés (Sujets, registre de la propriété réelle, classeurs, index LSO public, dépôt Cash-Flow Direct, page Santé mentale) ; tout ce qui repose sur courriel, SMS, paiement en ligne ou antivirus (voir `docs/livrables/fonctions-plateforme-2026-11-25.md`, catégories B et C).

## Dépendances
A-01 avant A-06 · A-09 et A-10 utilisent des composants déjà livrés (voir plus haut).
