# Rapport d'écarts — MoU GCL / PNUD v1.0 face à la plateforme livrée

*Document de réponse à la question « tout est-il fait ? ». Chaque exigence du
Mémorandum d'Entente (v1.0 du 23/09/2026) est rapprochée de ce qui existe dans le
dépôt, avec la preuve vérifiable. Sources : MoU v1.0, Cahier d'Orientation
Technique V3.5/V3.6, dossier d'infrastructure OVHcloud v2.1, courriel de la
Coordination sur le moteur d'arbitrage, quatre classeurs de grilles,
demandes complémentaires du client d'octobre 2026 (§1 bis).*

**Légende des statuts**

| Statut | Signification |
|---|---|
| **Fait** | Réalisé et prouvé par un test automatisé ou une vérification reproductible dans le dépôt. |
| **Fait (code)** | Code livré et vérifié localement, mais la preuve finale exige l'environnement réel (serveurs, opérateurs). |
| **Partiel** | Réalisé en partie ; le reste est décrit. |
| **Dépend du Commanditaire** | Ne peut pas être réalisé par le Prestataire seul (MoU chap. 18 et 23). |
| **Hors phase 1** | Exclu explicitement par le MoU (tableau 5). |
| **Retiré** | Réalisé puis supprimé à la demande du Commanditaire ; la preuve est la suppression elle-même. |

Vérification globale à la date du rapport (30/09/2026) :

| Contrôle | Résultat |
|---|---|
| Backend `pytest` | 218 tests, 0 échec |
| Couverture des composants critiques (accounts, documents, arbitrage, collecte, ussd, doleances) | 90 % (objectif MoU : 80 %) |
| Spécification OpenAPI | générée sans avertissement, validée (`swagger-cli`), 50 opérations historiques présentes |
| Application mobile | `flutter analyze` sans remarque, `flutter test` 59 tests ; synchronisation réelle contre l'API réussie |
| Front | `tsc`, `eslint`, `next build` sans erreur |
| E2E Playwright contre Django | 29 tests (19 historiques inchangés + 7 du moteur + 3 responsive), 0 échec |
| Responsive (MoU tableau 11 : « conception pour mobile d'abord ») | audit de 79 pages × 3 largeurs (375, 768, 1024 px) : aucun défilement horizontal ; tableaux en fiches sur téléphone |
| Tests visuels | 8/8 (captures de référence mises à jour) |
| Infrastructure | `ansible-playbook --syntax-check` (11 playbooks × 4 environnements), `ansible-lint`, `yamllint`, `hadolint`, `nginx -t`, `promtool` : sans erreur |

---

## 1. Périmètre de l'entente (tableau 5)

| Composant | Statut | Preuve dans le dépôt | Reste à faire |
|---|---|---|---|
| Portail public et guichets (pages, ressources, filtres, reporting par guichet) | **Fait** | `src/app/(public)/guichets`, `backend/guichets` (référentiel `catalogue.py`), `backend/reporting` ; tests `guichets/tests` (dont `test_dossier_v18_migration.py`), `reporting/tests`, E2E `tests/e2e/site-public.spec.ts` | Depuis le 18/10/2026, la plateforme porte les **12 guichets** du MoU et de la fiche B14 du dossier des contenus v1.8 : renommages (ACBA → CEIDA, SSGH → SECE, MSPS → SMAP, TREVT → HGTT), ajouts BLAS et RAIT, IHGE et WASH archivés et rattachés à GIC et HCRC (migration `guichets/0004_dossier_v18_guichets`, sans suppression) ; GCL-DSEC est présenté publiquement avec ses dispositions particulières, sans dépôt en ligne (contact préalable avec l'Incubateur), hors catalogue et sans compteur public. |
| Espaces authentifiés par rôle : PME, donneur d'ordre, ARSP, citoyens, auditeur, administration | **Fait** | `src/app/(dashboard)/tableau-de-bord/{pme,donneur-ordre,regulateur,auditeur,brigade}`, `src/app/(dashboard)/admin/arbitrage` ; citoyens : pages publiques `/doleances`, `/index-lso` et application mobile ; E2E `tests/e2e/moteur-arbitrage.spec.ts` | — |
| Référentiels IVP, PCL, IAC, IIAC (grilles paramétrables, pièces, audit contradictoire) | **Fait** | `backend/arbitrage/fixtures/grids_v1.json` (extrait des 4 classeurs), versions de grilles `POST /arbitrage/grilles/<code>/versions`, justificatifs par critère, contestations, certification par auditeur ; `arbitrage/tests` | Validation formelle des grilles par le Commanditaire (tableau 18, « A »). |
| Moteur d'arbitrage : sas IIAC, verrous, score LSO, classification | **Fait** | `backend/arbitrage/engine.py` ; tests moteur (`arbitrage/tests/test_engine.py`) reproduisant les totaux des classeurs (PCL 94, IIAC 100, IAC 84, IVP 94 et leurs sommes de contrôle SUMPRODUCT) et le cas du tableau 10 (LSO 88,0 classe A) | — |
| Moteur d'arbitrage : ICV et onglet TCO (dépouillement des appels d'offres au prix ajusté par l'IVP, tableau 9) | **Retiré** à la demande du client le 11/10/2026, remplacé par les calculateurs TCO (§1 bis) | Livré puis supprimé : modèles `Tender`, `Bid` et coefficient `ThresholdSet.icv_coefficient` (`backend/arbitrage/migrations/0005_remove_tenders_and_icv.py`), fonctions `adjusted_price` et `rank_bids`, routes `/arbitrage/appels-offres*` et `/arbitrage/offres` (`backend/arbitrage/urls.py`), écrans `tableau-de-bord/pme/appels-offres` et `tableau-de-bord/donneur-ordre/appels-offres`, appel d'offres du jeu de démonstration ; la bonification IVP de comparaison subsiste dans le calculateur TCO du donneur d'ordre (`backend/tco/engine/equip_do.py`) | Exporter, avant la migration, les appels d'offres d'une base réelle qui en contiendrait (la migration supprime les tables et leurs données). |
| Application de collecte hors ligne (Android, chiffrement local, preuve horodatée et géolocalisée) | **Fait (code)** | `mobile/` Flutter : SQLCipher, géorepérage, appareil photo seul avec incrustation, empreintes SHA-256, synchronisation idempotente, consentement ; 59 tests + synchronisation réelle contre l'API | Génération de l'APK signé (SDK Android et clé de signature), campagne pilote (tableau 19). |
| Sondage USSD *404# et SMS | **Fait (code)** | `backend/ussd` : rappel signé et horodaté, numéro haché, un vote par numéro, simulateur ; tests `collecte/tests/test_api.py` | **Dépend du Commanditaire** : location du code USSD et contrat d'agrégateur ; test réel sur un opérateur (tableau 19). |
| Portail de signalement isolé | **Partiel** | Rôle Ansible GlobaLeaks sur VPS dédié, sans lien avec la base principale (`infra/`) | Déploiement et démonstration « dépôt et lecture chiffrés » sur l'environnement réel. |
| Tableaux de bord exécutifs : histogramme déclaratif/terrain, analyse d'écart, jauges | **Fait** | Tableau de bord régulateur et décision (`src/components/arbitrage/charts.tsx`, `decision-view.tsx`) ; même contenu côté serveur dans le certificat PDF (`backend/arbitrage/tasks.py`, page 2) | Correspondance des axes PCL/IAC proposée, à valider (voir §7). |
| KYU Étudiant : vérification d'identité et de légitimité avant activation du compte (ajout au périmètre, *Spécification fonctionnelle du KYU — Profil Étudiant*, 6 octobre 2026) | **Fait (code)** | `backend/kyu`, écrans `/kyu`, `/kyu-revue`, `/admin/kyu` ; exigence par exigence, avec ses tests : [`docs/kyu/conformite.md`](../kyu/conformite.md) ; contrat : [`docs/kyu/contrat-api.md`](../kyu/contrat-api.md) ; E2E `tests/e2e/kyu.spec.ts` ; guide technique chap. 8, guide utilisateur chap. 8 et 14 à 16 | Agrégateur SMS (le code n'est affiché qu'en démonstration), clés de sécurité physiques des agents, amorçage du premier superviseur, hébergement et sauvegardes en RDC ; points ouverts de `conformite.md` §14 (années terminales, durées légales de conservation, formats des pièces, source officielle des établissements). |
| Paiements en ligne, ERP, signature électronique avancée, interconnexion ARSP/ARMP | **Hors phase 1** | — | — |

## 1 bis. Demandes complémentaires du client (octobre 2026)

| Demande | Statut | Preuve dans le dépôt | Reste à faire |
|---|---|---|---|
| **Calculateurs TCO** du donneur d'ordre, de la PME et des étudiants-chercheurs, en parité avec les trois prototypes fournis (`docs/tco/prototypes/`) ; dossiers versionnés et signés ; **Jury Spécial** (rôle `JURY`) qui commente, demande une correction ou accepte | **Fait** | Moteur pur `backend/tco/engine/`, API `/api/v1/tco` (`backend/tco/api.py`), exports CSV et PDF avec QR code (`backend/tco/exports.py`, `pdf.py`), vérification publique par empreinte, versions, signatures, commentaires et décisions en ajout seul imposé par la base (`backend/tco/migrations/0002_append_only.py`), paramètres de référence versionnés (`0003_seed_reference_parameters.py`), taux BCC manuel et tâche automatique désactivée par défaut (`backend/tco/tasks.py`) ; tests `backend/tco/tests/test_engine_parity.py` (65 cas, 647 valeurs identiques aux prototypes, 327 phrases reprises mot pour mot), `test_engine.py`, `test_api.py` ; documentation `docs/tco/moteur-tco.md`, guide technique chap. 9 ; écrans `src/components/tco/` et pages `/tableau-de-bord/donneur-ordre/tco`, `/tableau-de-bord/pme/tco`, `/entreprise/tco`, `/etudiant/viabilite`, `/chercheur/viabilite`, `/professeur/viabilite`, `/centre-recherche/viabilite`, `/jury`, `/admin/tco`, `/tco/verification/<empreinte>` ; E2E `tests/e2e/tco.spec.ts` | Reste à valider : arbitrage des anomalies relevées dans les prototypes (`moteur-tco.md` §11) ; points juridiques (`moteur-tco.md` §12, guide technique §9.12) ; source officielle du taux BCC pour la mise à jour automatique. |
| **Retrait des appels d'offres** du moteur d'arbitrage | **Retiré** (11/10/2026) | Voir §1 : `backend/arbitrage/migrations/0005_remove_tenders_and_icv.py`, routes et écrans supprimés, tests `backend/arbitrage/tests` mis à jour | — |
| **Encadrement des mémoires** : le candidat désigne un encadreur (professeur, recherche par nom ou invitation par e-mail) et un centre de recherche (recherche ou invitation) ; les deux acceptent avant la soumission (étudiant : les deux obligatoires ; chercheur : centre obligatoire, encadreur facultatif) | **Fait** | `backend/applications/endorsements.py`, modèle `ApplicationEndorsement` (`backend/applications/migrations/0003_…`, `0004_…`), application `backend/research` (centres, membres, invitations à jeton haché, à usage unique, valable 30 jours) ; inscription par `invitationToken` (`backend/accounts/api.py`) ; écrans `src/components/candidate/encadrement.tsx`, `src/components/supervision/`, `src/app/(dashboard)/professeur/encadrements`, `src/app/(dashboard)/centre-recherche`, `src/app/(dashboard)/admin/centres-recherche` ; tests `backend/applications/tests/test_endorsements.py`, `backend/research/tests/test_research.py` ; jeu de démonstration `backend/core/demo/research_seed.py` | Vérification, par l'administration, des centres créés par invitation (exploitation courante). |
| **Profil chercheur**, distinct de l'étudiant (rôle `RESEARCHER`, sans KYU) et rôle **responsable de centre de recherche** (`RESEARCH_CENTER`) | **Fait** | `ResearcherProfile` (`backend/accounts/models.py`, migrations `accounts/0005`, `0006`), `GET/PATCH /auth/profil-chercheur`, formulaire de candidature propre au profil (`backend/applications/dynamic_form.py`), espaces `src/app/(dashboard)/chercheur` et `src/app/(dashboard)/centre-recherche` ; permissions `backend/core/permissions.py` ; tests `backend/accounts/tests/test_researcher.py`, `backend/applications/tests/test_endorsements.py` | — |
| **Problématiques des donneurs d'ordre** : un `PRINCIPAL` publie des problématiques comme une entreprise, avec un profil entreprise aligné sur son entité évaluée | **Fait** | Permissions `problem:create-own` et `problem:read-own` du rôle `PRINCIPAL` (`backend/core/permissions.py`), `arbitrage.services.ensure_company_profile`, migration de données `backend/problems/migrations/0002_company_profiles_for_organizations.py`, écrans `src/app/(dashboard)/tableau-de-bord/donneur-ordre/problematiques` ; tests `backend/problems/tests/test_principal_problems.py` ; deux problématiques du donneur d'ordre Nzuri dans le jeu de démonstration | — |
| **Suivi et évaluation des boursiers, bourse versée par livrable** (demande du client, 21/10/2026 : « l'obtention de la bourse se fait par livrables ») : dossier de suivi ouvert depuis une candidature retenue, convention tripartite, plan de livrables avec tranches (somme égale à la bourse avant signature), dépôts, avis de l'encadreur et du tuteur industriel (grille versionnée), décision du Programme, versements et contre-passations, montants confidentiels (jamais affichés à l'encadrement ni au public), attestations de validation de livrable et de fin de parcours, rappels J-14 / J-3 / J+1 | **Fait** | Application `backend/followup` (modèles, déclencheurs d'ajout seul `migrations/0002_append_only.py`, grille par défaut `0003_default_grid.py`, contrôle objet `access.py`, règles `rules.py`, tâche `tasks.py`), permissions `followup:*` (`backend/core/permissions.py`), documents officiels `ATTESTATION_LIVRABLE` et `ATTESTATION_FIN_PARCOURS`, écrans `src/app/(dashboard)/admin/suivi`, `…/etudiant/suivi`, `…/chercheur/suivi`, `…/professeur/suivi`, `…/centre-recherche/suivi`, `…/entreprise/suivi`, `…/tableau-de-bord/donneur-ordre/suivi`, composants `src/components/followup/` ; tests `backend/followup/tests/`, E2E `tests/e2e/suivi-boursier.spec.ts` ; jeu de démonstration `backend/core/demo/followup_seed.py` ; guide technique chap. 12 | Règles à valider par la direction (guide technique §12.6) : répartition des tranches (25 % par défaut), grille d'évaluation, calendrier des rappels, plan de recherche comme premier livrable, visibilité des montants. Aucun paiement automatique (versements enregistrés après exécution). |
| **Site public du dossier des contenus v1.8** (18/10/2026) : fiches B1 à B18 (accueil, à propos, Guichet international FR/EN, bootcamps, piliers, commande ferme, Cash-Flow Direct, IS-Santé, gouvernance, parcours par profil, Campus Tour, agenda, pages légales), menus déroulants et pied de page, catalogue public des verrous, sitemap et robots, redirections 301 ; retrait des compteurs et des actualités fictives ; ambitions présentées comme des projections | **Fait** | `src/app/(public)/`, `src/components/layout/navbar.tsx`, `footer.tsx`, `src/app/sitemap.ts`, `robots.ts`, `src/lib/seo.ts`, `redirects()` de `next.config.ts`, migration `backend/articles/migrations/0002_archive_fictitious_articles.py` ; E2E `tests/e2e/site-public.spec.ts` ; guide technique chap. 11, §11.1 | Fichiers à télécharger encore attendus de la direction (boutons masqués, `src/lib/public-links.ts`) ; hébergeur des mentions légales à mettre à jour au passage en production (`src/lib/legal.ts`). |
| **Charte graphique** (21/10/2026) : bleu vif, jaune, rouge-orange et bleu nuit (sans logo de partenaire), vert des validations, titres en Lora et texte en Public Sans, motifs géométriques, sections numérotées, défilement des 12 guichets, animations discrètes désactivées en mouvement réduit ; contrastes WCAG 2.1 AA vérifiés jeton par jeton | **Fait** | Jetons `src/app/globals.css` (`:root`, `.dark`, `.tone-ink`), `tailwind.config.ts`, polices `src/app/layout.tsx`, `src/components/public/ui.tsx`, `illustrations.tsx`, `guichets-marquee.tsx`, `src/components/motion/reveal.tsx` ; captures de référence `tests/visual/` ; guide technique §2.7.2 | Identité visuelle définitive à valider par le Commanditaire (§9, point 3). |
| **12 guichets du dossier v1.8** : renommages, BLAS et RAIT, DSEC à dispositions particulières, IHGE et WASH archivés, TDR téléversables | **Fait** | `backend/guichets/catalogue.py`, migrations `guichets/0003` à `0005`, ressources `kind=TDR` ; tests `backend/guichets/tests/test_dossier_v18_migration.py`, `test_guichets.py` ; guide technique §11.2 | TDR officiels à téléverser par l'administration. |
| **Formulaires publics** : contact routé par objet (table de routage administrable), signalement d'abus et de manquement, lettre d'information en double consentement, demandes d'invitation aux événements, Pack Maturité 2027, NMVF, Campus Tour, investisseurs, partenariat ; ALTCHA, champ piège, limites de débit, anonymisation deux ans après le dernier échange | **Fait** | Application `backend/contact` (`catalog.py`, `inputs.py`, `services.py`, `tasks.py`, migrations `0001`, `0002_default_routing`), tâches beat `contact.tasks.retention_purge` et `dispatch_pack_maturity`, écrans `/contact`, `/formulaires/*`, `/admin/messages`, `/admin/formulaires`, `/admin/abonnements`, `/admin/invitations`, `/admin/routage` ; tests `backend/contact/tests/` ; E2E `tests/e2e/formulaires-publics.spec.ts` ; guide technique §11.3 | Adresses internes de routage à confirmer par la direction ; PDF du Pack Maturité 2027 à publier. |
| **Agenda des événements** public (fiche B10) et son administration | **Fait** | `backend/projects/events.py`, `events_api.py`, migration `projects/0002_event_public_agenda` ; écrans `/agenda`, `/agenda/<id>`, `/admin/evenements` ; tests `backend/projects/tests/test_events.py` ; guide technique §11.5 | Dates à confirmer et à publier par l'administration. |
| **Tableaux de bord** (Partie C) : messages de bienvenue, espace « Mes documents » (bibliothèque, pièces à déposer, documents officiels numérotés avec QR et vérification publique `/verifier`), modèles Word D1 et D2 | **Fait** | `backend/dashboards`, `backend/documents/official.py`, `official_pdf.py`, `templates_builder.py`, migrations `documents/0002`, `0003` (ajout seul) ; tests `backend/dashboards/tests/`, `backend/documents/tests/test_official.py` ; E2E `tests/e2e/mes-documents.spec.ts` ; guide technique chap. 10 | Documents « Bientôt disponible » à fournir par la direction (liste au §10.3 du guide technique). |
| **Calculateurs TCO, règles de la Partie C** : mention « Outil indicatif », exemples réservés à la démonstration (`DEMO_FEATURES_ENABLED`), pré-remplissage, duplication, comparaison, partage d'un argumentaire PME avec un donneur d'ordre ; appellation « Jury Spécial » | **Fait** | `backend/tco/sharing.py`, `prefill.py`, `exports.py`, `pdf.py`, migration `tco/0004_jury_special_tco_shares`, `src/components/tco/dossier-tools.tsx` ; tests `backend/tco/tests/test_sharing.py` ; guide technique §9.13, `docs/tco/moteur-tco.md` § 10 bis | Revue indépendante de la méthode (condition du retrait de la mention). |
| **Détenteurs de technologies** (Guichet international) : rôle `TECH_HOLDER`, espace `/detenteur`, accord de confidentialité préalable, fiche FE-GCL-BREVET-2026, revue, appariement avec les verrous et rapport | **Fait** | Application `backend/technologies` (déclencheurs d'ajout seul et d'immuabilité dans `migrations/0001_initial.py`, `nda_projet_v1.txt`), écrans `src/app/(dashboard)/detenteur/`, `/admin/technologies`, `/admin/accords-confidentialite` ; tests `backend/technologies/tests/test_technologies.py` ; E2E `tests/e2e/detenteur-technologie.spec.ts` ; guide technique §11.6 | Texte de l'accord de confidentialité à valider par la direction (version 1 marquée « projet »). |
| **Verrou anonyme** : publication sans le nom de l'entreprise, accès à l'identité réservé à l'encadrement d'un candidat retenu, sous engagement signé et journalisé | **Fait** | `backend/problems/anonymity.py`, `identity.py`, migration `problems/0003_anonymous_problems_identity_access` ; `src/components/problems/anonymity.tsx`, `identity-access.tsx` ; tests `backend/problems/tests/test_anonymity.py` ; E2E `tests/e2e/verrou-anonyme.spec.ts` ; guide technique §11.7 | Texte de l'engagement à valider par la direction. |
| **Consentement à l'inscription** (case non pré-cochée, vérifiée côté serveur, journalisée avec la version des textes) et **bandeau cookies** (cookies strictement nécessaires, choix conservé six mois) | **Fait** | `backend/accounts/consent.py`, migration `accounts/0008_user_consents` (ajout seul), `src/components/auth/terms-consent.tsx` ; `src/components/cookies/cookie-banner.tsx`, `src/lib/cookie-consent.ts` ; tests `backend/accounts/tests/test_consent.py`, E2E `tests/e2e/cookie-banner.spec.ts` ; guide technique §11.8, §11.9 | Versions des textes légaux à rendre configurables (`LEGAL_TERMS_VERSION`, `LEGAL_PRIVACY_VERSION`) ; lien « Gérer les cookies » à ajouter au pied de page. |

## 2. Accès et rôles (tableau 13, §13)

| Exigence | Statut | Preuve |
|---|---|---|
| Rôles PME, donneur d'ordre, ARSP/Ministère, auditeur, citoyens, administration | **Fait** | `backend/core/permissions.py` (SME, PRINCIPAL, REGULATOR, AUDITOR, FIELD_SURVEYOR, ADMIN) |
| Rôle ajouté le 18/10/2026 : détenteur de technologie (`TECH_HOLDER`, auto-inscriptible, espace `/detenteur`) ; inscription libre des laboratoires (`RESEARCH_CENTER`, centre en attente de vérification) | **Fait** | `backend/core/enums.py`, `backend/core/permissions.py` (`technology:submit-own`, `technology:review`), `SELF_REGISTRABLE_ROLES` (`backend/accounts/api.py`), `src/lib/role-routes.ts` ; tests `backend/accounts/tests/test_consent.py`, `backend/technologies/tests/test_technologies.py` |
| Rôles ajoutés à la demande du client : chercheur, responsable de centre de recherche, membre du Jury Spécial | **Fait** | `backend/core/permissions.py` (RESEARCHER, RESEARCH_CENTER, JURY ; permissions `tco:*`, `supervision:respond`, `research-center:manage`) ; espaces `/chercheur`, `/centre-recherche`, `/jury` (`src/lib/role-routes.ts`) ; `JURY` attribué par l'administration, `RESEARCH_CENTER` par invitation ou par l'administration |
| Chemins `/tableau-de-bord/pme`, `/donneur-ordre`, `/regulateur` | **Fait** | `src/app/(dashboard)/tableau-de-bord/*` |
| Auditeur : invitation nominative, limitée à une entité et à une durée, révoquée en fin de mission, jamais par l'entité auditée | **Fait** | `arbitrage/services.py::invite_auditor` ; tests `test_auditor_invitation_rules` et E2E (403 depuis un compte d'entreprise) |
| Index public : lecture seule, sans compte, après 30 jours de contradiction, décision ARSP ou Coordination, désactivé par défaut | **Fait** | `publish_decision`, `set_public_index` ; test `test_public_index_is_off_by_default_and_respects_the_contradiction_period` |
| Citoyens : saisie des doléances | **Fait** | `backend/doleances` (dépôt anonyme avec code de suivi, anti-robot, traitement par la concession, statistiques pour le critère AC5.1) ; page `/doleances` ; saisie dans l'application |

## 3. Collecte citoyenne et chaîne de preuve (tableau 12, chap. 12 et 26)

| Exigence | Contrôle technique | Statut |
|---|---|---|
| Saisie hors ligne complète, base chiffrée liée au compte, effacement après synchronisation | `mobile/lib/data` (SQLCipher, clé par enquêteur) | **Fait (code)** — chiffrement réel à vérifier sur un appareil |
| Position < 10 m et dans le périmètre ; heure serveur retenue, comparée à l'heure du terminal | `collecte/engine.py::check_submission` + contrôle local dans l'application | **Fait** |
| Deux photos prises dans l'application, galerie désactivée, métadonnées incrustées | `mobile/lib/camera` ; aucune dépendance de galerie (test) | **Fait (code)** |
| Empreinte SHA-256 de chaque formulaire et photo, conservée au journal chaîné | `collecte/services.py` (`photoHashes` dans l'entrée d'audit) | **Fait** |
| Doublons : position, identifiant de ménage, numéro haché USSD | rayon paramétrable (3 m), identifiant de ménage, contrainte unique `ussd_votes` | **Fait** |
| Quorum : 100 ménages, 3 chefferies ; IAC calculé seulement sur campagne recevable | `collecte/engine.py::quorum`, `compute_iac` | **Fait** |
| Ménages informés de l'objet de l'enquête (chap. 26) | `informedConsent` obligatoire à la synchronisation ; étape de consentement dans l'application | **Fait** |

## 4. Sécurité et conformité (tableau 14)

| Domaine | Mesure du MoU | Statut | Preuve |
|---|---|---|---|
| Authentification | RS256, clé privée confinée, Argon2, jetons courts renouvelables | **Fait** | `core/tokens.py`, `core/crypto.py` ; le front ne détient que la clé publique (`src/middleware.ts`) |
| Autorisation | RBAC et contrôle au niveau de l'objet | **Fait** | `core/permissions.py`, contrôles de périmètre dans chaque service (404 hors périmètre) ; tests par rôle |
| Transport | TLS, en-têtes, HSTS | **Fait (code)** | `next.config.ts`, CSP à nonce, configuration Nginx dans `infra/` |
| Données au repos | chiffrement des volumes, chiffrement applicatif, clés séparées | **Fait (code)** | pièces AES-256-GCM, contacts de doléances chiffrés ; chiffrement des volumes et coffre de secrets dans `infra/` |
| Traçabilité | journal en ajout seul, empreintes chaînées, heure serveur | **Fait** | `core/audit.py`, `GET /admin/audit/verify` ; la suppression d'un compte ne modifie plus le journal (test `test_audit_integrity.py`) |
| Code et dépendances | revue, analyse statique, veille | **Fait (code)** | `ruff`, `eslint`, CI GitHub Actions avec analyse d'images Trivy ; revue obligatoire : paramétrage de branche protégée côté dépôt du Commanditaire |
| Sauvegardes | quotidienne chiffrée externalisée, restauration testée, RPO 24 h, RTO 8 h | **Fait (code)** | pgBackRest chiffré vers une seconde région (`infra/`) ; procès-verbal de restauration à produire sur l'environnement réel |
| Tests d'intrusion | test indépendant avant production | **Dépend du Commanditaire** | Hors prestation (tableau 18 : réalisé par l'auditeur) |
| Données personnelles | minimisation, information, droits, conservation | **Partiel** | minimisation (numéros hachés, aucune identité de ménage, IP hachées dans les formulaires et les consentements), consentement (journal `user_consents` en ajout seul), pages légales (fiche B11), anonymisation des formulaires publics deux ans après le dernier échange (`contact.tasks.retention_purge`), export ; la politique de durée de conservation des autres données doit être arrêtée par le Commanditaire |
| Signalement | canal indépendant, anonyme, chiffré | **Partiel** | voir §1 (GlobaLeaks) |

## 5. Plan de consolidation (tableau 15)

| Constat | Engagement | Statut | Preuve |
|---|---|---|---|
| Vulnérabilités exploitables sans authentification | correction et non-régression | **Fait** | authentification par défaut sur toutes les routes (`core/views.py`), routes publiques déclarées explicitement et testées |
| Données non persistantes, pas de sauvegarde | volumes persistants, sauvegarde chiffrée, test de restauration | **Fait (code)** | `infra/` (pgBackRest, stockage objet) ; PV de restauration sur l'environnement réel |
| Couche de démonstration active | suppression, indicateurs branchés sur l'API | **Fait** | compteurs retirés du site public et actualités fictives archivées (dossier des contenus v1.8, migration `articles/0002_archive_fictitious_articles`) ; exemples TCO réservés au serveur de démonstration (`DEMO_FEATURES_ENABLED`) ; données de démonstration uniquement par `manage.py seed_demo`, supprimables par `--reset-demo` |
| Intégration interface / services non engagée | contrat OpenAPI unique, passerelle API | **Fait** | `/api/docs/openapi.json` (103 opérations, 0 avertissement, test `core/tests/test_openapi.py`) ; front et mobile consomment le même contrat |
| Branches longues | branche principale protégée, revue | **Dépend du Commanditaire** | à activer sur le dépôt placé sous son compte (chap. 22) |
| Chaîne documentaire incomplète | stockage objet, adresses signées, type réel, antivirus, accusé | **Fait** | `documents/` : détection du type réel, neutralisation, chiffrement, analyse ClamAV en tâche asynchrone, lien signé de 15 min ; tests `documents/tests` |
| Rôles absents du service d'identité | rôles du Cahier V3.6 §3.1 | **Fait** | voir §2 |
| Formulaires sans anti-robot | anti-robot et limitation de débit | **Fait** | preuve de travail ALTCHA auto-hébergée (inscription, mot de passe oublié, doléances, formulaires publics du site, avec champ piège et limite globale de 20 dépôts par heure et par IP) ; limitation de débit Redis sur toutes les routes ; la connexion est protégée par limite de débit et verrouillage de compte |
| Couverture ~60 % | ≥ 80 % sur les composants critiques | **Fait** | `pytest --cov` : 90 % sur accounts, documents, arbitrage, collecte, ussd, doleances |
| Livrables de conception non formalisés | système de conception, maquettes | **Partiel** | composants partagés `src/components/ui`, captures du guide utilisateur ; dossier de conception formel à remettre |

## 6. Livrables (tableau 19) et jalons (tableau 16)

| Livrable | Statut | Condition d'acceptation restante |
|---|---|---|
| Contrat d'interface (J1) | **Fait** | Signature du référent technique |
| Plateforme consolidée (J2) | **Fait (code)** | Contre-audit sur l'environnement de recette |
| Modèle de données (J3) | **Fait** | Revue d'architecture (`docs/technical-guide/03-modele-donnees.md`) |
| Moteur d'arbitrage (J3) | **Fait** | Recette des cas du Cahier V3.6 (couverts par les tests du moteur) |
| Application de collecte (J4) | **Fait (code)** | APK signé, campagne pilote conforme au tableau 12 |
| Sondage USSD et SMS (J4) | **Fait (code)** | Test réel sur un opérateur — dépend du contrat d'agrégateur |
| Portail de signalement (J4) | **Partiel** | Déploiement de l'instance isolée et démonstration |
| Tableaux de bord (J4) | **Fait** | Recette par rôle |
| Documentation (J5) | **Fait** | Relecture du Commanditaire (`docs/`, guide utilisateur PDF) |
| Mise en production (J5) | **Dépend du Commanditaire** | Compte OVHcloud, moyen de paiement, domaine ; le code d'infrastructure est prêt (`infra/`) |

## 7. Écarts entre les sources et décisions prises

| Sujet | Sources en conflit | Décision appliquée |
|---|---|---|
| Seuils de classe et de disjoncteur | MoU et classeurs : 35 / 60 / 85 ; courriel : 50 | 35, en base et versionné (`ThresholdSet`) : modifiable par l'administration sans code. |
| Discordance | MoU : PCL − IAC ≥ 30 ; courriel : \|PCL − IAC\| | Règle du MoU (écart signé) ; seuil paramétrable. |
| Verrou RSE 0,3 % | Cahier : « mise à zéro du Pilier 4 PCL », or ce pilier porte sur les délais de paiement | Pilier ciblé paramétrable, défaut P4 ; **à trancher par la Coordination.** |
| Rôles | Courriel (brigades, auditeurs forensic, pôle macro) vs MoU §13.1 | MoU ; brigades = rôle de collecte, audit forensic = rôle auditeur. |
| Classeur IAC | Affiche « CLASSE A » pour un score de 84 (classe B selon les paliers) | La plateforme applique les paliers (84 → B) ; signalé. |
| Classeur PCL | Onglet nommé « IVP_Plan_Conformite_Diaspora » | Contenu PCL retenu (références PCL1.1 à PCL5.3). |
| Axes de l'histogramme PCL/IAC | Les grilles n'ont pas de correspondance pilier à pilier | Proposition : emploi des jeunes (PCL P2 ↔ IAC P3), réalisations RSE et vigilance (PCL P5 ↔ IAC P2), ensemble ; paramètre `lso_axes`, **à valider.** |
| Technologie du portail web | MoU tableau 11 : React + Vite | Next.js (React) conservé à votre demande ; mêmes exigences de rendu et de sécurité. |
| Tableau de consolidation | Mentionne un microservice « projets et jurys » d'un livrable antérieur absent de ce dépôt | Sans objet dans ce dépôt ; le modèle `projects` existant est conservé. |

## 8. Ce qui ne peut pas être prouvé depuis ce poste

- Déploiement sur OVHcloud : pas de compte ni de moyen de paiement (prérequis du Commanditaire). Le code d'infrastructure est vérifié par analyse syntaxique et lint.
- USSD/SMS réels : code et contrat d'agrégateur à obtenir ; livré avec simulateur.
- GlobaLeaks : ne tourne pas sur ce poste sans Docker ; livré sous forme de rôle Ansible documenté.
- Test d'intrusion indépendant : hors prestation.
- APK Android signé et test sur appareil réel (GPS, appareil photo, SQLCipher) : SDK Android et clé de signature nécessaires.

## 9. Engagements du Commanditaire à lever (chapitre 23)

1. Référent technique désigné (signature J1).
2. Versions validées et gelées des quatre grilles et barèmes, y compris les points ouverts du §7.
3. Contenus des guichets et identité visuelle définitive.
4. Ouverture du code USSD *404# et contrat d'agrégateur SMS.
5. Recrutement des enquêteurs et du comité de vigilance pour la campagne pilote.
6. Accès aux environnements OVHcloud, au dépôt et aux comptes de service ; protection de la branche principale.
7. Organisation des recettes, budget d'exploitation, politique de conservation des données.

## 10. Choix d'infrastructure à valider en comité de pilotage

| Sujet | Dossier d'hébergement v2.1 | Choix livré | Raison |
|---|---|---|---|
| Pare-feu applicatif | Coraza | ModSecurity v3 + règles OWASP CRS, en détection au démarrage | Le connecteur Coraza pour Nginx est encore expérimental |
| Stockage objet de recette | MinIO | SeaweedFS (recette, CI) ; OVH Object Storage en préproduction et production | Les images MinIO ne sont plus publiées sur Docker Hub |
| Collecte des journaux | promtail | Grafana Alloy | promtail est en fin de vie depuis le 2 mars 2026 |
| Objectifs de sauvegarde | MoU : test trimestriel, perte ≤ 24 h, reprise ≤ 8 h | Dossier : test mensuel, perte ≤ 15 min | Les objectifs les plus stricts sont appliqués |
| Régions | à préciser à la commande | documents GRA, sauvegardes DE, nœuds GRA/SBG/DE (valeurs par défaut) | À confirmer à la commande OVHcloud |

## 11. Autres points ouverts connus

- **Clés de chiffrement non versionnées** : `FILE_ENCRYPTION_KEY` et
  `AUDIT_LOG_SIGNING_KEY` ne peuvent pas être renouvelées à chaud (procédure de
  re-chiffrement décrite dans `infra/README.md`) ; la rotation de la clé JWT
  déconnecte tous les utilisateurs.
- **Vérification d'e-mail non exigée à la connexion** (comportement hérité de la
  plateforme précédente, conservé pour ne pas casser les parcours) ; MFA
  facultative pour les rôles sensibles. À décider avec le Commanditaire.
- **Copie anonymisée de la production vers la préproduction** : non automatisée
  (commande d'anonymisation à écrire).
- **Déploiement continu vers la recette** : la CI publie des images signées mais
  n'a pas d'accès réseau aux serveurs du Commanditaire.
