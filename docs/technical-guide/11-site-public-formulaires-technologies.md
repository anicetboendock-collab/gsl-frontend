# 11. Site public, formulaires et détenteurs de technologies

Ce chapitre décrit ce qu'apporte la Partie B du dossier des contenus v1.8
(`docs/contenus/00_Dossier_Complet_Developpeur_v1.8.pdf`, fiches B1 à B18), mise en
ligne le 18 octobre 2026 : le site public refondu, les 12 guichets, les formulaires
publics (application `backend/contact`), l'agenda des événements, le Guichet
international et ses détenteurs de technologies (application `backend/technologies`),
le verrou anonyme, le consentement à l'inscription et le bandeau cookies. Les
tableaux de bord et l'espace « Mes documents » sont décrits au
[chapitre 10](./10-tableaux-de-bord.md). Les règles propres aux calculateurs TCO
sont au [chapitre 9](./09-calculateurs-tco.md), §9.13.

## 11.1 Pages publiques (fiches B1 à B18)

Toutes les pages sont des Server Components du groupe `src/app/(public)/`. Leurs
textes reprennent ceux du dossier, accents compris. Elles déclarent leurs
métadonnées par `pageMetadata()` (`src/lib/seo.ts`) : titre tiré du H1, description
tirée de l'accroche, adresse canonique, Open Graph (`fr_CD`) et, pour le Guichet
international, les versions linguistiques (`languages`). `next.config.ts` fixe
`htmlLimitedBots: /.*/` : les balises meta sont toujours rendues dans `<head>`,
jamais dans le corps de la page (Partie A, section 2).

| Fiche | Adresse | Fichier | Données |
|---|---|---|---|
| B1 Accueil | `/` | `page.tsx` | Bandeau Elle Fournit pendant la période de candidature et bloc « À la une » (Elle Fournit, santé mentale), liste fixe unique des 12 guichets (chapitre 26) ; trois derniers articles (`GET /actualites`, lus à `/actualites/<slug>` depuis le 19 novembre 2026) ; ambitions à cinq ans présentées comme des **projections** (« Projections du Programme selon trois scénarios, et non résultats acquis ») ; aucun compteur |
| B2 À propos | `/a-propos` | `a-propos/page.tsx` | Statique |
| B3 Guichet international | `/guichet-international` (FR), `/en/international-desk` (EN) | `guichet-international/page.tsx`, `en/international-desk/page.tsx`, composant `src/components/public/international-desk.tsx` (`lang="fr"` ou `"en"`) | Statique ; boutons « Présenter ma technologie » / « Submit my technology » vers l'inscription `?profil=detenteur` ; section « Guichet Co-Research & Tech Transfer » (ancre `#co-research`, FR et EN : binôme d'innovation, 51 % / 49 %, cinq étapes, Welcoming Package, montants « à titre indicatif » ; chapitre 17) |
| B4 Bootcamps | `/bootcamps` | `bootcamps/page.tsx` | Statique ; lien vers le formulaire NMVF |
| B5 Étudiants et chercheurs | `/etudiants-chercheurs` | `etudiants-chercheurs/page.tsx` | Statique (remplace `/parcours`) |
| B6 MPME | `/pme` | `pme/page.tsx` | Statique |
| B7 Entreprises donneuses d'ordre | `/entreprises` | `entreprises/page.tsx` | Statique ; dépôt d'un verrou (`src/components/public/deposer-verrou-link.tsx`) |
| B8 Investisseurs | `/investisseurs` | `investisseurs/page.tsx` | Statique ; rendez-vous investisseur |
| B9 Campus Tour | `/campus-tour` | `campus-tour/page.tsx` | Statique ; formulaires Campus Tour et ambassadeur |
| B10 Agenda | `/agenda`, `/agenda/<id>`, `/agenda/cap-contenu-local-2027`, `/agenda/elle-fournit-2027`, `/agenda/local-content-share-award-2028` | `agenda/…` | `GET /evenements` (§11.5) et grands rendez-vous programmés de `src/lib/agenda-programme.ts` (chapitre 23) |
| B11 Pages légales | `/mentions-legales`, `/confidentialite`, `/conditions-utilisation`, `/charte-confidentialite` | `src/components/public/legal-page.tsx`, constantes `src/lib/legal.ts` | Statique |
| B12 Contact | `/contact` | `contact/page.tsx` | Formulaire de contact (§11.3) |
| B13 Gouvernance | `/gouvernance` | `gouvernance/page.tsx` | En tête, « Le Conseil d'Administration », « La Coordination » et « Rencontrer notre équipe » (fiches `GET /equipe`, chapitre 26) ; organes (Conseil d'Administration, Coordination Générale et ses directions), composition du Jury Spécial (note COR v2, §23.7) ; « Signaler un manquement » |
| B14 Guichets | `/guichets`, `/guichets/<slug>` | `guichets/page.tsx`, `guichets/[slug]/page.tsx`, `src/components/guichets/guichet-presentation.tsx` | `GET /guichets`, `GET /guichets/{slug}` (§11.2) |
| B15 Piliers | `/piliers` | `piliers/page.tsx` | Statique |
| B16 Commande ferme | `/commande-ferme` | `commande-ferme/page.tsx` | Statique |
| B17 Cash-Flow Direct | `/cash-flow-direct` | `cash-flow-direct/page.tsx` | Statique |
| B18 IS-Santé GCL | `/is-sante` | `is-sante/page.tsx` | Statique |
| Catalogue des verrous | `/verrous[?guichet=<slug>]` | `verrous/page.tsx` | `GET /guichets` et `GET /problematiques?scope=public[&guichetId=]` ; un verrou anonyme s'affiche « Entreprise confidentielle » (§11.7) ; « Proposer mon mémoire » mène à `/connexion?next=/etudiant/problematiques/<id>` |
| Appels d'offres (remplace Actualités depuis le 14 novembre 2026) | `/appels-d-offres` | `appels-d-offres/page.tsx` | `GET /appels-d-offres` ; sous-rubriques « Jobs, carrières et stages » et « Appels d'offres », blocs « Offres en cours » et « Appels en cours » (chapitre 24) |
| Baromètre citoyen de l'acceptabilité (remplace l'ancienne page des doléances) | `/barometre`, `/barometre/faire-entendre-votre-voix`, `/barometre/donner-votre-avis`, `/barometre/resultats`, `/barometre/suivi` | `barometre/` | `GET /doleances/concessions`, `POST /doleances`, `GET /doleances/suivi/<code>` ; enquête et résultats en attente (chapitre 24) |
| Vérification d'un document officiel | `/verifier`, `/verifier/<code>` | chapitre 10, §10.3 | `GET /verification/{code}` |
| Formulaires | `/formulaires/*` | §11.3 | API `/formulaires/*` |
| Documents par code (QR codes) | `/ressources/<code>` | `ressources/[code]/page.tsx`, `src/lib/resource-codes.ts` | Statique (chapitre 23) |
| Index LSO et vérification d'une attestation | `/index-lso`, `/lso/verifier/<numero>` | `index-lso/page.tsx`, `lso/verifier/` | `GET /arbitrage/index`, `GET /arbitrage/verification/<numero>` (chapitre 22) |
| Vérification d'un classeur | `/verifier/classeur/<identifiant>` | `verifier/classeur/[id]/page.tsx` | `GET /classeurs/verification/<id>` ; module fermé en production (chapitre 22) |
| Santé mentale et bien-être | `/ecoute` (`/sante-mentale` : 301) | `ecoute/page.tsx` | Statique ; publiée depuis le 19 novembre 2026 (chapitre 22) |
| Gouvernance : Conseil d'Administration et équipe | `/gouvernance` | `gouvernance/page.tsx`, `components/public/equipe-fiches.tsx` | `GET /equipe` (fiches, accord écrit), `GET /equipe/fiches/<id>/photo` ; administration `/admin/equipe` (`backend/equipe`) |
| Elle Fournit 2027 (FR, EN, ZH) | `/elle-fournit`, `/elle-fournit/partenaires`, `/elle-fournit/acheteurs`, `/elle-fournit/indice` ; `/en/elle-fournit/…` et `/zh/elle-fournit/…` ; `/elle-fournit/candidature` (redirection) | `elle-fournit/`, `en/elle-fournit/`, `zh/elle-fournit/`, `src/components/elle-fournit/public/` | `POST /elle-fournit/demandes`, `POST /elle-fournit/canal/visite` ; compte à rebours, `?canal=AFF` (chapitre 26) |
| Carrières et engagement | `/carrieres` | `carrieres/page.tsx`, `src/components/carrieres/candidature-form.tsx` | `GET /appels-d-offres?rubrique=CARRIERES&statut=EN_COURS`, `POST /carrieres/candidatures` (chapitre 26) |
| Article d'actualité | `/actualites/<slug>` (la liste `/actualites` : 301 vers `/appels-d-offres`) | `actualites/[slug]/page.tsx` | `GET /actualites/<slug>` (articles publiés depuis `/admin/actualites`) |
| B19 Transparence et équité | `/transparence`, `/transparence/signaler` | `transparence/page.tsx`, `transparence/signaler/page.tsx` | Statique. Depuis le 13 novembre 2026 (note GCL-SITE-2026-11-TRA), **aucun montant** : le budget et les documents chiffrés sont dans l'espace partenaire, réservés aux comptes validés ; formulaire « Signaler une sollicitation suspecte » (chapitre 23) ; « Devenir partenaire » mène à la fiche Partenaire/Sponsor |
| Fiches Contributeur santé, Partenaire/Sponsor, dépôt de pièces | `/formulaires/contribution-sante`, `/formulaires/partenaire-sponsor`, `/formulaires/pieces?jeton=` | §11.3 et chapitre 16 | API `/formulaires/contribution-sante`, `/formulaires/partenaire-sponsor`, `/formulaires/pieces` |

Les boutons du site ont leurs destinations dans `src/lib/public-links.ts`.
`contactHref(objet)` produit `/contact?objet=<objet>` : l'objet est présélectionné,
par exemple `abus` ou `manquement`. `inscriptionHref(profil)` produit
`/inscription?profil=<profil>` (etudiant, chercheur, pme, donneur-ordre, detenteur,
laboratoire ; depuis le 28 octobre 2026 aussi chercheur-independant, encadreur et donneur-ordres, liens de la note
d'architecture du portail). `FORMS.contributionSante` et `FORMS.partenaireSponsor` portent les deux fiches de soutien
(« Je contribue » de `/is-sante`, « Devenir partenaire » de `/a-propos` et `/transparence`). `FORMS` liste les adresses des formulaires. Les fichiers à télécharger
que la direction n'a pas encore remis (`DOWNLOADS` : Pack Maturité 2027, guides
étudiants, manuel MPME) valent `null`, et leur bouton n'est pas affiché.

**Contenus retirés.** Les références aux partenaires institutionnels (logos, noms et
badges) ont été retirées du site, ainsi que les compteurs animés : la page d'accueil n'appelle plus `/stats/home`. La
migration `articles/0002_archive_fictitious_articles` passe au statut `ARCHIVED`
les sept actualités fictives du jeu de démonstration historique, reconnues à la fois
par leur slug **et** leur titre exacts. Aucune n'est supprimée, et un article réel ou
modifié n'est pas touché. `articles/0003_french_category_names` renomme en français
les catégories du jeu. La page `/parcours` a été supprimée.

### Navigation

- **Barre de navigation** (`src/components/layout/navbar.tsx`, `NAV_GROUPS`) :
  menus déroulants accessibles au clavier, repliés dans un tiroir sur téléphone.
  - « Le Programme » : À propos, Guichets sectoriels, Guichet international,
    Bootcamps, Nos piliers (avec, en retrait, Commande ferme, Cash-Flow Direct,
    IS-Santé GCL), Gouvernance.
  - « Participer » : Étudiants et chercheurs, MPME, Entreprises donneuses d'ordre,
    Détenteurs de technologies (`/guichet-international`), Investisseurs ; depuis le
    14 novembre 2026, « Baromètre citoyen de l'acceptabilité » et, en retrait, ses trois
    entrées (chapitre 24).
  - « Événements » : Campus Tour, Agenda des événements.
  - Liens directs « Appels d'offres » (qui remplace « Actualités » depuis le 14 novembre 2026)
    et « Ressources », puis Connexion et Inscription.
- **Pied de page** (`src/components/layout/footer.tsx`) :
  - groupe « Le Programme » : À propos, Guichets sectoriels, Gouvernance, Transparence et
    équité, Index public des LSO, Résultats du Programme, Appels d'offres, Ressources ;
  - groupe « Participer » : Parcours MPME, Investisseurs, Agenda, Contact ;
  - groupe « Plateforme » : Connexion, Rejoindre le Programme, Vérifier une
    attestation, Baromètre citoyen de l'acceptabilité ;
  - ligne légale : Mentions légales, Confidentialité, Conditions d'utilisation,
    Charte de confidentialité ;
  - coordonnées : `contact@generationcontenulocal.cd`, téléphone.
- **Garde des espaces** (`src/middleware.ts`) : les préfixes protégés sont désormais
  comparés par segment (`pathname === prefix` ou `prefix + "/"`). Ainsi, les pages
  publiques `/entreprises`, `/investisseurs` et `/etudiants-chercheurs` ne sont pas
  prises pour les espaces `/entreprise`, `/investisseur` ou `/etudiant`. `/detenteur`
  a été ajouté aux préfixes protégés.

![Figure : Menu à listes déroulantes du site public (src/components/layout/navbar.tsx) : liste « Le Programme » ouverte](images/site-menu-programme.png)

### Apparence

Depuis le 26 octobre 2026, le site public, les pages de connexion et d'inscription et
les espaces connectés suivent la charte décrite au §2.7.2 (couleurs du logo officiel seulement :
bandeaux bleu `#0050B8`, accents jaune et rouge, texte en gris neutres, titres en Lora, texte en
Public Sans). L'accueil s'ouvre sur un bandeau bleu du logo (« Produire ici ce que nous achetons
ailleurs. », mot « ici » en jaune souligné de rouge, illustration géométrique), avec le logo officiel GCL
dans la navigation, sans badge ni logo de partenaire ni photo de personne ; il présente
les 12 guichets en défilement lent (`GuichetsMarquee`) et numérote ses sections « 01 »,
« 02 »… Les bandeaux bleus (`Section tone="ink"`, pied de page) alternent avec des
sections claires ; les motifs (losanges, zigzags, chevrons) sont purement décoratifs
(`aria-hidden`). Le quadrillage de fond des bandeaux, de la carte du contact et des
articles a été retiré.

### Référencement et redirections

| Élément | Fichier | Contenu |
|---|---|---|
| `sitemap.xml` | `src/app/sitemap.ts` | `PUBLIC_ROUTES` de `src/lib/seo.ts` (25 adresses) et les 12 fiches `/guichets/<slug>` ; base `APP_URL` ; fréquence hebdomadaire pour `/appels-d-offres`, `/agenda` et `/verrous`, mensuelle ailleurs |
| `robots.txt` | `src/app/robots.ts` | `allow: /` ; `disallow` : `/api/`, `/api-docs`, `/admin`, les espaces connectés (`/etudiant/`, `/professeur`, `/entreprise/`, `/investisseur/`, `/partenaire`, `/tableau-de-bord`, `/kyu`, `/chercheur`, `/centre-recherche`, `/jury`, `/detenteur`), `/connexion`, `/inscription`, `/formulaires/` ; lien vers le sitemap |
| Redirections 301 | `redirects()` de `next.config.ts` | `/parcours` → `/etudiants-chercheurs` ; `/en` → `/en/international-desk` ; anciens sigles de guichets : `gcl-acba` → `gcl-ceida`, `gcl-ssgh` → `gcl-sece`, `gcl-msps` → `gcl-smap`, `gcl-trevt` → `gcl-hgtt`, `gcl-ihge` → `gcl-gic`, `gcl-wash` → `gcl-hcrc` ; depuis le 14 novembre 2026 : `/doleances` → `/barometre/faire-entendre-votre-voix`, `/doleances/suivi` → `/barometre/suivi` (chaîne de requête conservée), `/actualites` → `/appels-d-offres` (la redirection des articles `/actualites/<…>` est retirée le 19 novembre 2026) ; depuis le 19 novembre 2026 : `/sante-mentale` → `/ecoute` |

Les redirections sont appliquées par Next.js. En production, Nginx doit transmettre
ces adresses au front et ne pas les intercepter.

Contrôle : `tests/e2e/site-public.spec.ts` vérifie plusieurs points :
- l'accueil, avec les projections et sans actualité fictive ;
- les menus déroulants au clavier ;
- le menu mobile à 375 px, sans défilement horizontal ;
- les redirections 301 ;
- la version anglaise (`lang=en`, sélecteur FR / EN) ;
- l'agenda sans date publiée ;
- le sitemap et le robots.

## 11.2 Les 12 guichets

La référence est `backend/guichets/catalogue.py` (`GUICHETS`, fiche B14). Chaque
guichet a un nom français, un nom anglais (`english_name`) et trois textes affichés
après un libellé fixe :
- `imports_text`, après « Ce que les entreprises importent aujourd'hui » ;
- `subjects_text`, après « Exemples de sujets » ;
- `disciplines_text`, après « Filières concernées ».

Le slug est le code en minuscules (`slug_for`).

| Code | Nom |
|---|---|
| `GCL-MVCS` | Chaîne de valeur minière et approvisionnement local |
| `GCL-BLAS` | Biotechnologies, laboratoire et sciences appliquées (ajouté) |
| `GCL-GIC` | Innovation verte (reprend IHGE) |
| `GCL-RAIT` | Agro-industrialisation rurale et résilience des territoires (ajouté) |
| `GCL-HGTT` | Hôtellerie, gastronomie et tourisme (ex-TREVT) |
| `GCL-CEIDA` | Économie créative, design industriel et architecture (ex-ACBA) |
| `GCL-DFIC` | Finance numérique et innovation |
| `GCL-ATRC` | Assurance et résilience financière |
| `GCL-HCRC` | Santé numérique, santé mentale et résilience communautaire (reprend WASH) |
| `GCL-SMAP` | Médecine du sport et performance physique (ex-MSPS) |
| `GCL-SECE` | Ingénierie sociale, ESG et engagement communautaire (ex-SSGH) |
| `GCL-DSEC` | Défense, sécurité et ingénierie tactique (dispositions particulières) |

**Nouveaux champs de `guichets`** (migration `guichets/0003_guichet_public_content`) :
- `english_name`, `imports_text`, `subjects_text`, `disciplines_text` ;
- `special_provisions` ;
- `call_status` (`OPEN` ou `CLOSED`, appel à candidatures ouvert ou fermé) ;
- `call_period` (période de l'appel ; vide, rien n'est affiché) ;
- `guichet_resources.kind` (`TDR` ou `OTHER`).

Ces champs sont modifiables depuis la fiche du guichet dans le back-office
(`src/components/guichets/guichet-public-content-admin.tsx`).

**Migration de données `guichets/0004_dossier_v18_guichets`**, sur une base
existante (production comprise), sans jamais supprimer de guichet :
- renomme ACBA, SSGH, MSPS et TREVT en conservant la même ligne et le même
  identifiant (`RENAMED_CODES`) ;
- rattache à GIC et HCRC les problématiques, candidatures, projets, ressources,
  sous-guichets, responsables et rôles restreints d'IHGE et de WASH, puis archive
  ces deux guichets (`MERGED_CODES`, statut `ARCHIVED`) ;
- crée BLAS, RAIT et DSEC s'ils manquent ;
- écrit les textes de la fiche B14, l'ordre et le statut `ACTIVE` sur les 12 guichets ;
- archive tout autre guichet encore actif.

Une base vide n'est pas modifiée : `seed_demo` crée alors les 12 guichets. Les
textes sont figés dans la migration pour qu'elle reste rejouable, et elle est
irréversible côté données. Tests : `guichets/tests/test_dossier_v18_migration.py`
(base vide intacte, données de type production migrées sans suppression, renommage
vers un code déjà présent fusionné puis archivé).

La migration `guichets/0005_accentuate_demo_problems` corrige les accents des
problématiques du jeu de démonstration. Elle ne touche que celles dont le titre **et**
la description sont exactement les textes historiques.

**GCL-DSEC.** Le guichet `is_sensitive` est désormais **présenté publiquement**
(`guichets.services.visible_guichets` ne filtre plus que le statut `ACTIVE`), avec
son texte `DSEC_SPECIAL_PROVISIONS` : « Les sujets de ce guichet sont soumis à des
règles de confidentialité et de sécurité renforcées. Avant toute candidature,
contactez l'Incubateur Génération Contenu Local ou le Ministère de la Défense
nationale. » Le reste demeure fermé :
- aucune candidature n'y est créée (`applications.services`, 404 « Guichet
  introuvable ou non ouvert aux candidatures ») ;
- aucune problématique n'y est déposée (`problems.services`) ;
- ses problématiques restent hors du catalogue public (`guichet__is_sensitive=False`) ;
- ses compteurs publics valent zéro (`guichets.services._public_counts`) ;
- sur sa fiche, les boutons « Appel à candidatures » et « Déposer un verrou »
  mènent au formulaire de contact (`contactHref`) au lieu de l'inscription.

**TDR.** Une ressource de type `TDR` dont le document est PUBLIC et sain fournit
`tdrDownloadUrl` dans `GET /guichets` et le détail ; le site affiche alors
« Télécharger le TDR ». `POST /guichets/{id}/resources` accepte `kind`, et
`PATCH /guichets/{id}/ressources/{resourceId}` `{kind}` change le type
(`guichet:manage`, audit `guichet.resource_kind_changed`).

## 11.3 Formulaires publics (`backend/contact`)

```mermaid
%% Figure : Traitement d'un formulaire public : contrôles, enregistrement, routage et accusé de réception
flowchart LR
    V[Visiteur] -->|POST /contact/messages ou /formulaires/...| G{guard_public_submission}
    G -->|20 envois / h / IP dépassés| R429[429 RATE_LIMITED]
    G -->|ALTCHA invalide| R400[400]
    G -->|champ piège website rempli| FAKE[201 simulé, rien n'est enregistré]
    G -->|valide| S[(contact_messages ou<br/>contact_form_submissions)]
    S --> RT[routing_email : table contact_routing_rules]
    RT -->|e-mail après commit| EQ[Adresse interne de l'équipe]
    S -->|e-mail après commit| ACK[Accusé de réception<br/>référence MSG- / FRM- / INV-]
    EQ --> ADM["/admin/messages, /admin/formulaires"]
```

### Formulaires et routes

Les routes publiques sont toutes `public = True`.

| Formulaire | Page | Route de l'API | Enregistrement |
|---|---|---|---|
| Contact (B12), dont « Signaler un abus », « Signaler un manquement », « Vos données personnelles » | `/contact[?objet=…]` (`src/components/public-forms/contact-form.tsx`) | `POST /contact/messages` | `ContactMessage` |
| Lettre d'information (listes `ACTUALITES`, `AGENDA`) | `/formulaires/newsletter?liste=…` (`newsletter-form.tsx`) | `POST /formulaires/newsletter`, `POST /formulaires/newsletter/confirmer`, `POST /formulaires/newsletter/desinscrire` | `NewsletterSubscription` |
| Demande d'invitation à un événement | `/formulaires/demande-invitation?evenement=<id>` (`invitation-form.tsx`) | `GET /formulaires/evenements/{id}`, `POST /formulaires/evenements/{id}/invitation` | `EventInvitationRequest` |
| Pack Maturité 2027 | `/formulaires/pack-maturite` | `POST /formulaires/pack-maturite` ; `GET /formulaires/pack-maturite/telechargement?jeton=` | `FormSubmission` (`PACK_MATURITE`) |
| Demande de présentation du Pack, diagnostic, rendez-vous investisseur, présentation du Programme, Campus Tour, ambassadeur, NMVF, partenariat | `/formulaires/<slug>` (`configured-form.tsx`, configuration `src/lib/public-forms.ts`) | `POST /formulaires/<slug>` : `demande-presentation`, `diagnostic`, `rendez-vous-investisseur`, `presentation-programme`, `campus-tour`, `ambassadeur`, `nmvf`, `partenariat` | `FormSubmission` (`FormKind`) |

Les référentiels sont dans `backend/contact/catalog.py` :
- `Audience` : colonne « Vous êtes… » ;
- `Subject` : objets du contact ;
- `FormKind` et `FORM_SLUGS` ;
- listes de choix : `NMVF_ZONES`, `INVESTOR_TYPES`, les 26 `PROVINCES`,
  `COMPANY_STATUSES`, `PARTNERSHIP_TYPES`, `ORGANIZATION_TYPES`.

Chaque formulaire a un sérialiseur strict dans `backend/contact/inputs.py` : champs
inconnus refusés, longueurs et choix contrôlés, texte brut seulement, adresse en
minuscules (`LowerEmailField`), consentement obligatoire. Le `payload` d'une
`FormSubmission` ne contient que les champs validés, sans les champs techniques
(`TECHNICAL_FIELDS`).

**Accusés de réception.** Chaque dépôt reçoit une référence `MSG-`, `FRM-` ou
`INV-<année>-<6 hex>`, puis deux courriels partent après validation de la
transaction (`enqueue_external_email`) : la notification à l'adresse interne et
l'accusé de réception. L'accusé ne reprend jamais le texte saisi (ni nom, ni
message) : le formulaire ne peut pas servir de relais de courriels indésirables.
Les objets `ABUS` et `MANQUEMENT` sont traités comme confidentiels : sujet marqué
« (confidentiel) » côté équipe, et l'accusé ajoute « Votre signalement reste
confidentiel. »

### Routage par objet

`RoutingRule` (table `contact_routing_rules`, unicité (`scope`, `code`)) associe une
adresse interne à chaque objet du contact (`SUBJECT`), à chaque formulaire (`FORM`)
et aux demandes d'invitation (`FORM` / `INVITATION`). La migration
`contact/0002_default_routing` crée la table initiale :
- tout va vers `contact@generationcontenulocal.cd` ;
- sauf « Question technique », vers `support@generationcontenulocal.cd` ;
- et « Vos données personnelles », vers `protection.donnees@generationcontenulocal.cd`.

Ces adresses sont à confirmer par la direction (mode d'emploi, section 7), puis à
modifier depuis `/admin/routage` (`GET`/`PUT /admin/routage`). Sans ligne, la valeur
par défaut s'applique (`default_routing_email`). L'adresse retenue est copiée dans
`routed_to` au dépôt.

![Figure : Écran /admin/routage : adresse interne de chaque objet du formulaire de contact et de chaque formulaire public](images/admin-routage.png)

### Double consentement de la lettre d'information

1. `POST /formulaires/newsletter` crée ou réactive une inscription `PENDING` et
   envoie un lien `/formulaires/newsletter/confirmation?jeton=…`. Le jeton est signé
   par `django.core.signing` (sel `contact.newsletter.confirm`) et valable 7 jours.
2. La page de confirmation appelle `POST /formulaires/newsletter/confirmer`, qui
   passe l'inscription à `CONFIRMED` et envoie un courriel de bienvenue avec le lien
   de désinscription. Ce lien est signé (sel `contact.newsletter.unsubscribe`) et
   n'expire pas.
3. La réponse est identique quel que soit l'état de l'adresse : aucune énumération
   n'est possible. Une confirmation n'est pas renvoyée moins de 10 minutes après la
   précédente (`CONFIRMATION_RESEND_DELAY`). Une adresse désinscrite qui se réinscrit
   doit confirmer de nouveau.
4. Seuls l'adresse, la liste, l'état et les dates de consentement sont conservés.
   Contrainte `contact_newsletter_unique_list_email`.

### Demandes d'invitation

Une demande d'invitation n'est ouverte que pour un événement de l'agenda public
(§11.5) qui remplit trois conditions :
- son statut est `PLANNED` ou `ONGOING` ;
- il n'a pas commencé ;
- il a une date.

Sinon, la réponse est 404. Une demande `PENDING` déjà déposée pour la même adresse
est renvoyée telle quelle, sans doublon. L'administration (`/admin/invitations`,
`POST /admin/invitations/{id}/decision {decision: ACCEPTED | REFUSED, notes}`) peut :
- accepter : une **invitation nominative** part par courriel (événement, date, lieu,
  référence à présenter à l'accueil) ;
- refuser : un courriel de refus courtois part.

La décision ne se prend qu'une fois (409 sinon) et elle est tracée
(`contact.invitation.decide`).

### Pack Maturité 2027

La version en vigueur du PDF (`PackMaturityRelease`, table
`contact_pack_maturity_releases`) est téléversée depuis `/admin/formulaires/pack-maturite`
(`POST /admin/pack-maturite`, PDF seulement). Selon qu'elle est utilisable ou non :
- **PDF publié et sain** : la demande reçoit un lien de téléchargement signé (sel
  `contact.pack-maturite`) valable **30 jours** ;
- **sinon** : elle reste en attente (« Le Pack Maturité 2027 vous sera envoyé par
  courriel dès sa publication »), et la tâche horaire
  `contact.tasks.dispatch_pack_maturity` l'envoie dès que le PDF a passé l'analyse
  antivirale.

### Anti-abus

| Mesure | Mise en œuvre |
|---|---|
| Preuve de travail ALTCHA | `core.altcha.verify_solution` sur chaque dépôt (§4.4) ; défi `GET /anti-robot/defi` |
| Champ piège | `website`, invisible pour un humain ; s'il est rempli, la réponse simule un succès (référence factice) sans rien enregistrer ni envoyer |
| Limite par route | 5 dépôts / 600 s par IP (`contact/api.PUBLIC_SUBMIT_LIMIT`) |
| Limite globale | 20 dépôts / heure / IP, tous formulaires confondus (`contact/services.GLOBAL_SUBMIT_LIMIT`, clé `contact-forms:<ip>`) |
| Liens signés (confirmation, désinscription) | 20 / 600 s par IP (`PUBLIC_TOKEN_LIMIT`) ; téléchargement du Pack 30 / 60 s ; lecture d'un événement 60 / 60 s |
| Adresse IP | jamais conservée : `ip_hash` = HMAC-SHA256 (`SECRET_KEY`, `contact-ip:<ip>`) |

### Conservation et purge

Fiche B11, section 6 : « 2 ans après le dernier échange ». `last_activity_at` porte
la date du dernier échange. La tâche Celery beat `contact.tasks.retention_purge`
(toutes les 24 h, `config/celery.py`, entrée `contact-purges-conservation`) :
- **anonymise**, sans les supprimer, les messages, demandes et demandes d'invitation
  plus anciens que `RETENTION_DAYS` (730 jours) : nom, coordonnées, message,
  `payload`, notes et `ip_hash` sont vidés, `anonymized_at` est renseigné, et
  l'objet, le statut et les dates restent pour les statistiques ;
- supprime les inscriptions jamais confirmées ou désinscrites depuis plus de 30 jours
  (`UNCONFIRMED_SUBSCRIPTION_DAYS`).

Les deux tâches sont idempotentes : un passage manqué est rattrapé au suivant.

### Administration (`contact:manage`, rôle `ADMIN`)

| Écran | Routes | Ce qu'il permet |
|---|---|---|
| `/admin/messages` | `GET /admin/messages[?subject=&status=&q=]`, `GET`/`PATCH /admin/messages/{id}`, `GET /admin/messages/attributaires` | Lire, attribuer, annoter et clore les messages de contact (`NEW`, `IN_PROGRESS`, `CLOSED`) |
| `/admin/formulaires` | `GET /admin/formulaires[?kind=&status=]`, `PATCH /admin/formulaires/{id}`, `GET /admin/formulaires/export` (CSV) | Suivi des demandes des autres formulaires |
| `/admin/formulaires/pack-maturite` | `GET`/`POST /admin/pack-maturite` | État et publication du PDF du Pack Maturité 2027 |
| `/admin/abonnements` | `GET /admin/abonnements[?list=&status=]`, `GET /admin/abonnements/export` (CSV) | Abonnés par liste et par état |
| `/admin/invitations` | `GET /admin/invitations/evenements`, `GET /admin/invitations[?eventId=&status=]`, `POST /admin/invitations/{id}/decision` | Demandes par événement, décision |
| `/admin/routage` | `GET`/`PUT /admin/routage` | Table de routage |

Les listes renvoient au plus 500 lignes (1 000 pour les abonnements), les plus
récentes d'abord. Les exports CSV (séparateur point-virgule, UTF-8 avec BOM)
neutralisent les cellules qui commencent par `=`, `+`, `-`, `@`, une tabulation ou un
retour chariot (`_csv_cell`). Un enregistrement anonymisé ne se modifie plus (409).

Tests :
- `backend/contact/tests/test_public.py` : routage, confidentialité, validation
  stricte, consentement, champ piège, ALTCHA, limites par route et globale ;
- `test_newsletter_invitations.py` : double consentement, non-énumération, jetons,
  invitations, Pack Maturité ;
- `test_admin.py` : permission, messages, CSV, invitations, routage, purge à deux
  ans, tâches beat déclarées ;
- `tests/e2e/formulaires-publics.spec.ts` : signalement d'abus, double consentement,
  demande d'invitation, suivi par l'administration.

### Fiches Contributeur santé et Partenaire/Sponsor (octobre 2026)

Détail complet (modèle, règles, routes, conservation) au [chapitre 16](./16-soutiens-contributeurs-partenaires.md).

Deux fiches d'enregistrement publiques, en plusieurs étapes (progression, brouillon dans `sessionStorage`
de l'onglet, jamais les coordonnées bancaires ni les déclarations) :

| Fiche | Page | Route | N° de dossier |
|---|---|---|---|
| FE-GCL-CONTRIBUTEUR-SANTE-2026 (« Soutenir la Santé ») | `/formulaires/contribution-sante` | `POST /formulaires/contribution-sante` | `FE-SANTE-AAAA-NNNNNN` |
| FE-GCL-PARTENAIRE-2026 (Collège des Parrains et soutiens) | `/formulaires/partenaire-sponsor` | `POST /formulaires/partenaire-sponsor` | `FE-PART-AAAA-NNNNNN` |

Mêmes protections que les autres formulaires (ALTCHA, limites, champ piège, consentement, clés inconnues
refusées). Modèles `HealthContribution`, `PartnerApplication`, `SupportAttachment`, `SupportSettings`,
`SupportDossierCounter` (`backend/contact/models.py`) ; logique dans `contact/soutiens_*.py`.

- **Contributeur sans paiement** (décision du client) : la section 8 « Mode de versement » n'existe pas ;
  aucune donnée de paiement n'est collectée ni acceptée (clé inconnue → 400).
- **Seuil des sections 4 et 5** : « à confirmer » par GCL. Il se règle par devise dans
  `/admin/contributeurs-sante` (`PUT /admin/contributeurs-sante/parametres`, journalisé). **Aucun seuil
  par défaut** : tant qu'aucun seuil n'est fixé pour la devise, les sections 4 et 5 sont facultatives
  (« Peut être demandé par GCL »). Un montant **égal ou supérieur** au seuil rend l'origine des fonds
  obligatoire ; le seuil appliqué et le palier sont figés à l'enregistrement (`threshold_applied`,
  `enhanced_required`). Le montant comparé est celui déclaré (par versement pour un engagement récurrent).
- **Partenaire, section 9** : collectée seulement pour un soutien financier (ou une combinaison qui
  l'inclut) ; numéro de compte et banque chiffrés AES-256-GCM (`core.crypto.encrypt_text`), seuls les 4
  derniers caractères sont en clair. Lecture déchiffrée : `GET /admin/partenaires-sponsors/{id}/coordonnees-versement`,
  permission `soutiens:bank-details`, chaque lecture journalisée. Jamais dans les courriels ni les exports.
  L'encadré de vérification (structure juridique destinataire) n'est jamais publié.
- **Pièces** (section 5 Contributeur, section 10 Partenaire) : aucun téléversement public libre.
  L'administration clique « Demander les pièces » ; le déposant reçoit un lien signé de 14 jours vers
  `/formulaires/pieces` (une nouvelle demande invalide l'ancien lien, 10 pièces au plus). Les fichiers
  passent par `documents.services.upload_document` (type réel, neutralisation, chiffrement, antivirus),
  confidentialité `CONFIDENTIAL`, propriétaire technique : l'administrateur demandeur.
- **Cadre réservé à GCL** : `POST /admin/contributeurs-sante/{id}/decision` et
  `/admin/partenaires-sponsors/{id}/decision`, champs exacts des fiches, journalisés ; le déposant est
  prévenu par courriel quand la recevabilité change (sans le contenu du cadre interne).
- **Attestation de don** : document officiel de type `ATTESTATION_DON` (dossier recevable, une seule
  par dossier). La page publique `/verifier` n'affiche jamais le montant (objet sans montant ; montant dans
  les données scellées et sur le PDF). Titulaire : le compte de même adresse s'il existe, sinon
  l'administrateur émetteur ; le contributeur reçoit le code et un lien signé (30 jours) vers le PDF.
- **Liste publique des contributeurs** : `GET /formulaires/contribution-sante/contributeurs` (consentement
  de la section 7 et dossier recevable ; nom et année seulement). Non affichée sur le site tant qu'aucune
  page n'est décidée.
- **Conservation** (`contact.tasks.support_retention_purge`, quotidienne) : anonymisation 2 ans après le
  dernier échange, 10 ans pour un dossier recevable (durées à confirmer) ; pièces supprimées, coordonnées
  bancaires effacées.
- Permissions : `soutiens:manage` (examen) et `soutiens:bank-details`, toutes deux au rôle `ADMIN`.

## 11.4 Paramètres

L'application `contact` n'ajoute aucune variable d'environnement. Elle utilise :
- `APP_URL` pour les liens des courriels ;
- `SECRET_KEY` pour les signatures et les empreintes d'IP ;
- `ALTCHA_ENABLED`, `ALTCHA_HMAC_KEY` ;
- la configuration SMTP.

Les adresses internes sont en base (`/admin/routage`). Les versions des textes
légaux acceptés à l'inscription (§11.8) sont lues dans `LEGAL_TERMS_VERSION` et
`LEGAL_PRIVACY_VERSION` (`getattr(settings, …)`), qui ne sont **pas** définies dans
`backend/config/settings.py` : la valeur appliquée est `1.0` (`accounts/consent.py`).
Publier une nouvelle version des pages légales exige d'ajouter ces réglages.

## 11.5 Agenda des événements (fiche B10)

Le modèle existant `projects.Event` (table `events`) devient l'agenda public
(migration `projects/0002_event_public_agenda`). `start_date` devient nullable : il
reste vide tant que la date n'est pas confirmée. Champs ajoutés :
- `city` ;
- `audiences` (liste parmi `ETUDIANTS`, `PME`, `ENTREPRISES`) ;
- `audience_label` (colonne « Public », par exemple « Sur invitation ») ;
- `programme` ;
- `speakers` (`[{name, role, confirmed}]`) ;
- `report` (compte rendu) ;
- `is_published`.

Les événements existants restent non publiés.

Types (`projects/events.EVENT_TYPES`) : `LANCEMENT`, `CAMPUS_TOUR`,
`JOURNEE_FOURNISSEURS`, `JURY_SPECIAL`, `BOOTCAMP`, `ATELIER`, `CONFERENCE_SANTE`,
`LOCAL_CONTENT_SHARE_AWARD`, `CAP_CONTENU_LOCAL`, `AUTRE` (anciens `FORUM_SANTE` et `LOCAL_CONTENT_AWARDS` renommés
le 13 novembre 2026, migration `projects/0003`, §23.4). Statuts : `PLANNED`, `ONGOING`, `COMPLETED`,
`CANCELLED`.

| Route | Accès | Règle |
|---|---|---|
| `GET /evenements?periode=a-venir\|passes&public=&ville=` | public, 120 / 60 s par IP | Liste `{events, cities}` ; `a-venir` par défaut ; tri croissant (à venir) ou décroissant (passés) |
| `GET /evenements/{id}` | public | 404 si non publié, non daté ou annulé |
| `GET`, `POST /admin/evenements` ; `PATCH /admin/evenements/{id}` | `event:manage` (ADMIN) | Audits `event.create`, `event.update` |

Règles de publication (`projects/events.py`, source unique) :
- l'agenda public ne contient que les événements `is_published`, datés et non
  annulés ;
- un événement bascule dans les « passés » dès sa fin, ou dès son début s'il n'a pas
  de date de fin ;
- seuls les intervenants `confirmed` sont publiés, avec leur nom et leur rôle ;
- le compte rendu n'est publié qu'une fois l'événement passé ;
- aucun chiffre de participation n'est exposé ;
- la publication sans date et une fin antérieure au début sont refusées.

Front : `/agenda` (filtres public et ville, archives
`/agenda?periode=passes#evenements-passes`), `/agenda/<id>`,
`src/components/public/event-list.tsx`, `src/lib/events.ts` (fuseau
`Africa/Kinshasa`). Administration : `/admin/evenements`. Tests :
`backend/projects/tests/test_events.py`.

![Figure : Agenda public /agenda : événements publiés, filtres par public et par ville (événements de démonstration)](images/agenda-public.png)

## 11.6 Guichet international : détenteurs de technologies (`backend/technologies`)

Les binômes Co-Research (détenteur et jeune chercheur congolais), construits à partir d'une technologie appariée,
font l'objet du [chapitre 17](./17-co-research.md).

### Rôle et espace

Rôle `TECH_HOLDER`, auto-inscriptible (`SELF_REGISTRABLE_ROLES`).
- **Inscription** : `POST /auth/register` avec `organization`, `holderType`
  (`INDUSTRIAL_COMPANY`, `INVENTOR`, `FOREIGN_RESEARCH`, `TRANSFER_AGENCY`) et
  `country`, qui crée le `TechHolderProfile`.
- **Permissions** : `_BASE_READ`, `problem:read-published`, `technology:submit-own`,
  `document:upload-own`, `document:read-own`, `tco:use-do`.
- **Administration** : `technology:review`, permission du rôle `ADMIN`.

| Page (`src/app/(dashboard)/detenteur/`) | Contenu |
|---|---|
| `/detenteur` | Vue d'ensemble (`GET /detenteur/vue-ensemble`), message de bienvenue (chapitre 10) |
| `/detenteur/profil` | Profil d'organisation (`GET`/`PATCH /detenteur/profil`) |
| `/detenteur/accord-confidentialite` | Lecture et signature de l'accord en vigueur |
| `/detenteur/technologie`, `/detenteur/technologie/<id>`, `…/<id>/rapport` | Fiches FE-GCL-BREVET-2026, pièces, conditions de licence, rapport d'appariement |
| `/detenteur/verrous`, `/detenteur/verrous/<id>` | Verrous rapprochés de ses technologies (`GET /detenteur/verrous-compatibles`) |
| `/detenteur/tco`, `/detenteur/tco/<id>` | Calculateur TCO du donneur d'ordre (`tco:use-do`) pour simuler une production locale |
| `/detenteur/documents` | « Mes documents » (chapitre 10) |

### Accord de confidentialité préalable

- `NdaVersion` (table `technology_nda_versions`) : version numérotée, une seule en
  vigueur (`uniq_current_nda_version`). Le déclencheur
  `technology_nda_versions_immutable` interdit la suppression et toute modification
  autre que l'état en vigueur.
- Texte initial : `backend/technologies/nda_projet_v1.txt`, intitulé « projet, à
  valider par la direction ». Une nouvelle version se publie depuis
  `/admin/accords-confidentialite` (`GET`/`POST /admin/accords-confidentialite`).
- `NdaAcceptance` (table `technology_nda_acceptances`, **ajout seul** par déclencheur,
  unicité (`user`, `nda_version`)) : signature électronique simple, avec le nom
  saisi, l'organisation, la date, `ip_hash` (HMAC de l'IP) et l'agent utilisateur.
  Elle se fait par `POST /detenteur/accord-confidentialite/accepter {version,
  signatureName, accept: true}`, qui répond 409 si une version plus récente a été publiée
  entre-temps. Audit `technology.nda_accept`.
- Sans acceptation de la version **en vigueur**, aucune fiche ne peut être créée,
  modifiée ou soumise, ni recevoir de pièces ou de conditions de licence : 403
  « Signez d'abord l'accord de confidentialité en vigueur… » (`_require_nda`). La
  publication d'une nouvelle version bloque donc tous les détenteurs jusqu'à leur
  nouvelle signature.

### Fiche FE-GCL-BREVET-2026

`Technology` (table `technologies`) est la fiche du détenteur. Ses rubriques :
- titre, description, TRL (1 à 9), preuves de maturité, applications ;
- filières, parmi six `Sector` : mines et métallurgie, agro-industrie, pêche et
  aquaculture, énergie et environnement, chimie et procédés, électronique et
  automatisation ;
- références industrielles ;
- situation du brevet (`GRANTED`, `PENDING`, `NONE`), titre, numéro et pays ;
- conditions de licence, accompagnement du transfert.

**Statuts** : `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `MATCHED`, `REJECTED`.

**Cycle de vie** :
- **Brouillon** : enregistrement automatique (`POST /technologies`,
  `PATCH /technologies/{id}`).
- **Soumission** : `POST /technologies/{id}/soumettre` exige les rubriques
  obligatoires (`missing_for_submission`, 400 avec la liste sinon). Elle attribue la
  référence `BREVET-<année>-<nnnn>`, rattache l'acceptation de l'accord (audit
  `technology.submit`) et notifie le détenteur.
- **Après soumission** : la fiche n'est plus modifiable par le détenteur, sauf
  retour en brouillon demandé par l'administration.
- **Pièces** : 15 au plus (`POST`/`DELETE /technologies/{id}/pieces[/{lien}]`, table
  `technology_documents`), de type `PATENT`, `TECHNICAL_SHEET`, `LICENCE_TERMS`,
  `COMPANY` ou `OTHER`.
- **Proposition de conditions de licence** : `PUT /technologies/{id}/licence`, table
  `technology_licence_proposals`, une par technologie. Type `EXCLUSIVE`,
  `NON_EXCLUSIVE`, `ASSIGNMENT` ou `TO_DISCUSS`, territoire, durée, redevances,
  assistance, formation.

Un détenteur ne voit que ses propres fiches (404 sinon).

### Revue et appariement (administration)

- **Revue** (`/admin/technologies`, `/admin/technologies/<id>` ;
  `POST /admin/technologies/{id}/revue {decision, comment}`) :
  - `UNDER_REVIEW` met la fiche en examen ;
  - `CHANGES_REQUESTED` la renvoie en brouillon ;
  - `REJECTED` la rend « non retenue » ;
  - `COMMENT` ajoute un commentaire.

  Un commentaire est obligatoire sauf pour la mise en examen. Chaque décision est
  conservée (`technology_reviews`), tracée (`technology.review`) et notifiée par
  e-mail au détenteur.
- **Appariement manuel** : l'administration choisit des verrous publiés
  (`GET /admin/technologies/{id}/verrous-candidats`, avec le nom réel des
  entreprises). Elle justifie chaque rapprochement en 10 caractères au moins
  (`POST`/`DELETE /admin/technologies/{id}/appariements[/{id}]`, table
  `technology_matches`, unicité (technologie, verrou), audits `technology.match_add`
  et `technology.match_remove`). Aucun calcul automatique de score n'intervient.
- **Rapport d'appariement** : `POST /admin/technologies/{id}/rapport {summary}`
  (synthèse de 20 caractères au moins, un rapprochement au moins). Il passe la fiche
  à `MATCHED`, horodate la publication (audit `technology.match_report_publish`) et
  notifie le détenteur. Celui-ci voit alors le rapport et les verrous rapprochés.
  Le nom d'une entreprise ayant choisi l'anonymat y reste « Entreprise
  confidentielle » (§11.7).

Tests :
- `backend/technologies/tests/test_technologies.py` : accord exigé avant tout
  échange, nouvelle version à signer de nouveau, brouillon, soumission, revue,
  appariement et licence, retour en brouillon, profil et permissions ;
- `tests/e2e/detenteur-technologie.spec.ts`.

Démonstration (`backend/core/demo/technology_seed.py`) : le détenteur
`detenteur@technologie.demo.cd` a sa fiche soumise, examinée et rapprochée du verrou
de Nzuri Cuivre, avec un rapport publié et une proposition de licence.

```mermaid
%% Figure : Parcours d'une fiche technologie, de l'accord de confidentialité au rapport d'appariement
stateDiagram-v2
    state "Accord signé" as ACCORD
    [*] --> ACCORD: POST /detenteur/accord-confidentialite/accepter
    ACCORD --> DRAFT: POST /technologies
    DRAFT --> SUBMITTED: POST /technologies/{id}/soumettre
    SUBMITTED --> UNDER_REVIEW: revue UNDER_REVIEW
    SUBMITTED --> DRAFT: revue CHANGES_REQUESTED
    UNDER_REVIEW --> DRAFT: revue CHANGES_REQUESTED
    SUBMITTED --> REJECTED: revue REJECTED
    UNDER_REVIEW --> REJECTED: revue REJECTED
    UNDER_REVIEW --> MATCHED: appariements + rapport publié
    SUBMITTED --> MATCHED: appariements + rapport publié
```

![Figure : Écran /admin/technologies/<id> : examen, appariement manuel avec un verrou publié et rapport d'appariement](images/admin-technologie-appariement.png)

## 11.7 Verrou anonyme et accès à l'identité

Une entreprise ou un donneur d'ordre peut publier un verrou **sans le nom de
l'entreprise** :
- le champ `problems.is_anonymous` est ajouté par la migration
  `problems/0003_anonymous_problems_identity_access` ;
- il est choisi à la création ou à tout moment par
  `PATCH /problematiques/{id} {isAnonymous}`, réservé au propriétaire (403 sinon) ;
- le choix est journalisé ;
- interface : `src/components/problems/anonymity.tsx`.

**Masquage** (`backend/problems/anonymity.py`). Toute sortie destinée au public, aux
candidats, à l'encadrement, aux détenteurs et aux laboratoires passe par ce module :
- l'entreprise y apparaît comme « Entreprise confidentielle »
  (`CONFIDENTIAL_COMPANY_NAME`), sans identifiant ni nom ;
- les champs des pièces jointes qui désignent le déposant (`owner_id`,
  `storage_key`) sont retirés.

Ne voient le nom (`sees_identity`) que :
- le propriétaire ;
- l'administration ;
- les référents habilités du guichet.

Le test `test_no_serializer_path_leaks_the_identity_of_an_anonymous_company` passe en
revue les chemins de sortie.

**Accès à l'identité** (`backend/problems/identity.py`, interface
`src/components/problems/identity-access.tsx`). Seuls y ont droit l'encadreur et le
centre de recherche qui ont **accepté** d'accompagner un candidat **retenu**
(candidature `VALIDATED`) sur ce verrou. La qualité de l'appelant est `SUPERVISOR`
ou `RESEARCH_CENTER` (`capacity_for`). Les étapes :
1. `GET /problematiques/{id}/acces-identite` : état et texte de l'engagement
   (version `UNDERTAKING_VERSION` 1.0, projet à valider par la direction) ;
2. `POST /problematiques/{id}/acces-identite/engagement {signatureName, accept: true}` :
   signature de l'engagement de confidentialité (table
   `problem_identity_undertakings`, unicité (utilisateur, verrou, version)). La
   réponse est 403 pour une personne non habilitée et 409 si le verrou n'est pas
   anonyme ;
3. `POST /problematiques/{id}/acces-identite/consulter` : renvoie l'identité
   (nom, RCCM, secteur, adresse, site). La réponse est 403 sans engagement signé. Chaque
   consultation est enregistrée nominativement (table `problem_identity_accesses` :
   qualité, date, empreinte de l'IP) et journalisée (`problem.identity_access`) ;
4. `GET /problematiques/{id}/acces-identite/journal` : qui a consulté, quand, en
   quelle qualité. Réservé au propriétaire et à `problem:review-all`.

Il n'y a pas de demande à approuver : le droit découle de l'accord d'encadrement sur
une candidature retenue, et l'engagement en est la condition. Les deux tables sont
en **ajout seul** (déclencheurs) et ne portent pas de clé étrangère vers le verrou :
elles survivent à sa suppression.

Tests :
- `backend/problems/tests/test_anonymity.py` : aucune fuite, verrou non anonyme
  inchangé, bascule par le propriétaire, engagement exigé puis consultation
  journalisée, 409 sur un verrou non anonyme, ajout seul ;
- `tests/e2e/verrou-anonyme.spec.ts`.

## 11.8 Consentement à l'inscription

Dossier v1.8, mode d'emploi §4 : la case « J'accepte les Conditions d'utilisation
et la Politique de confidentialité » est obligatoire et non pré-cochée sur tout
formulaire d'inscription. Elle est vérifiée côté serveur.

- **API** : `acceptTerms` (`accounts.consent.AcceptTermsField`) est exigé à vrai sur
  `POST /auth/register` (standard et par invitation) et sur `POST /kyu/inscription`.
  Sinon, la réponse est 400 (« Vous devez accepter les Conditions d'utilisation et la
  Politique de confidentialité pour créer un compte. ») et aucun compte n'est créé.
- **Journal** : `UserConsent` (table `user_consents`, migration
  `accounts/0008_user_consents`), une ligne par acceptation, en **ajout seul**
  (déclencheur `user_consents_append_only`). Chaque ligne porte la version des
  conditions et de la politique, le contexte (`REGISTER`, `REGISTER_INVITATION`,
  `REGISTER_KYU`), la date, `ip_hash` (HMAC par `AUDIT_LOG_SIGNING_KEY`, jamais
  l'adresse) et l'agent utilisateur.
- **Front** : `src/components/auth/terms-consent.tsx` (`TermsConsent`, liens vers
  `/conditions-utilisation` et `/confidentialite` dans un nouvel onglet), utilisé par
  `src/app/(auth)/inscription/page.tsx` et `src/components/kyu/kyu-register-form.tsx`.
  Le schéma `src/modules/auth/schemas.ts` porte `acceptTerms: z.literal(true)`.
- **Même commit** : `RESEARCH_CENTER` devient auto-inscriptible. Un laboratoire qui
  s'inscrit de lui-même indique `organization` (obligatoire sans invitation) et
  `organizationAcronym`. Un centre `PENDING` est alors créé, à vérifier par
  l'administration, et le compte en devient responsable
  (`research.services.register_center_for`).
- **Tests** : `backend/accounts/tests/test_consent.py`.

## 11.9 Bandeau cookies

Le site ne dépose que des cookies strictement nécessaires (session, sécurité,
langue). Aucun cookie de mesure d'audience n'est déposé, quel que soit le choix.

- `src/lib/cookie-consent.ts` : cookie `gcl_cookie_consent` (`accepted` ou
  `refused`), durée de **six mois** (`COOKIE_CONSENT_MAX_AGE_SECONDS`), `Path=/`,
  `SameSite=Lax`, `Secure` en HTTPS. Il ne stocke que le choix.
  `audienceAllowed()` ne renvoie vrai qu'après « Accepter » : c'est la condition à
  respecter si un outil d'audience est ajouté un jour. `openCookiePreferences()`
  rouvre le bandeau (événement `gcl:cookie-preferences`), mais aucun lien du site ne
  l'appelle encore.
- `src/components/cookies/cookie-banner.tsx` : région non modale en bas de page,
  boutons « Accepter » et « Refuser » de même apparence, lien « En savoir plus » vers
  `/confidentialite#cookies`. Il est rendu côté serveur par `src/app/layout.tsx`,
  ouvert seulement si le cookie de choix est absent : la mise en page ne saute pas.
- Tests :
  - `tests/e2e/cookie-banner.spec.ts` : même visibilité des deux choix, refus et
    acceptation mémorisés, aucun cookie `_ga`, `_gid`, `_fbp`, `matomo` ou `_pk_` ;
  - les autres suites Playwright partent avec un choix déjà enregistré
    (`tests/support/cookie-consent.ts`, `cookieConsentStorageState`, branché dans
    `playwright.config.ts` et `playwright.visual.config.ts`), pour que le bandeau ne
    masque pas les pages testées.

## 11.10 Points ouverts

- **Hébergeur des pages légales.** `src/lib/legal.ts` déclare DigitalOcean (New
  York) comme hébergeur et lieu des serveurs. Le reste de la documentation décrit
  l'infrastructure cible OVHcloud. La valeur doit être mise à jour au passage en
  production.
- **Textes à valider par la direction.** Plusieurs éléments sont marqués « projet » :
  - l'accord de confidentialité des détenteurs (`nda_projet_v1.txt`) ;
  - l'engagement d'accès à l'identité d'un verrou anonyme ;
  - la durée de confidentialité de la Charte (`CONFIDENTIALITY_DURATION`, « 5 ans ») ;
  - les adresses de routage.
- **Fichiers attendus.** Les fichiers à télécharger (`DOWNLOADS`) et le PDF du Pack
  Maturité 2027 n'ont pas encore été fournis.
- **Versions des textes légaux.** `LEGAL_TERMS_VERSION` et `LEGAL_PRIVACY_VERSION`
  ne sont pas configurables par variable d'environnement (§11.4).
- **Préférences cookies.** Aucun lien « Gérer les cookies » n'est encore exposé dans
  le pied de page.

## 11.11 Dossier v7.5 (30 octobre 2026) : ce qui change

Le dossier complet développeur v7.5 (`docs/contenus/dossier-v7.5.txt`) fait foi pour les textes publics ; chaque page
cite sa fiche dans sa docstring.

- **Terminologie MPME** : « PME » devient « MPME » (micro, petites et moyennes entreprises) dans les textes publics
  (`src/app/(public)/**`, rubrique « 4. MPME et start-up » des Ressources), sauf citations de lois, codes et noms de
  fichiers (`FE-GCL-PME-2026`, rôle `SME`, URL `/pme`).
- **À propos** (fiche B2, `src/app/(public)/a-propos/page.tsx`) : textes mot pour mot et dans l'ordre de la fiche ; la
  section « Notre histoire » est le seul endroit du site où YouthConnekt RDC et le PNUD sont cités (aucun logo) ; « Debout
  Jeunes Congolais » sans logo ni identité visuelle. Les « Notes pour l'intégration web » ne sont pas publiées.
- **Ressources à télécharger** (fiche B21, `src/app/(public)/ressources/page.tsx`) : huit rubriques (1. Textes de
  référence, 2. Étudiants et chercheurs, 3. Encadreurs, universités et laboratoires, 4. MPME et start-up, 5. Entreprises
  donneuses d'ordre, 6. Détenteurs de technologies, 7. Partenaires et transparence, 8. Le Programme), chaque ligne avec
  « Pour qui » et « Accès » mot pour mot. Les documents validés (rubriques 01 à 08 de l'index du 29 octobre 2026) sont
  publiés en PDF sous `public/telechargements/` (`VALIDATED_DOCS`, `src/lib/public-downloads.ts`) ; un document absent
  reste grisé « à paraître ». La rubrique 09 « Sur demande et tableau de bord » n'est jamais publiée ici (chapitre 10,
  « Documents validés réservés aux tableaux de bord »).
- **Cash-Flow Direct** (fiche B17, `src/app/(public)/cash-flow-direct/page.tsx`) : aucun délai ni taux publié, aucune liste
  des donneurs d'ordre signataires ; ouverture du service le **31 décembre 2027** (note GCL-SITE-2026-11-TRA, message
  `CFD_CLOSED_MESSAGE`) ; seul le formulaire d'adhésion des donneurs d'ordre CFD-DO-2026 reste publié pour information
  sous `/telechargements/` (le formulaire de demande CFD-PME-2026, qui annonçait l'ancienne date, est retiré). Les boutons de la section « 10. Accéder au service »
  (`src/components/public/cash-flow-direct-actions.tsx`) : « Soumettre une facture » reste **désactivé**
  (`aria-disabled`) tant que `Date.now() < CFD_OPENING` (2027-12-31) **ou** que
  `CREDIT_PARTNER_READY` vaut `false` (constante du code, à passer à `true` quand l'établissement de crédit partenaire est
  en place) ; ensuite il ouvre l'espace MPME (connexion exigée). Les autres boutons ouvrent l'espace ou l'inscription MPME
  (Attestation GCL, Registre de la propriété réelle, chapitre 19), le contact objet « Donneur d'ordre : convention
  Cash-Flow Direct » (`CFD_CONVENTION`) et `/investisseurs#cash-flow-direct`. Côté tableau de bord, le dépôt de la pièce
  Cash-Flow Direct MPME est fermé avant la même date (409, chapitre 10).
- **Investisseurs** (fiche B8, `src/app/(public)/investisseurs/page.tsx`) : section `#cash-flow-direct` « Faire fructifier
  son argent dans Cash-Flow Direct », aucun taux de rendement publié. Le bouton « Être informé de l'ouverture aux
  investisseurs de Cash-Flow Direct » ouvre le formulaire `/formulaires/cash-flow-direct-investisseurs`
  (`src/components/public-forms/configured-form.tsx` : nom, courriel, téléphone, type d'investisseur, montant envisagé
  facultatif), simple inscription sans engagement ni collecte d'argent. API `POST /formulaires/cash-flow-direct-investisseurs`
  (`FormKind.CFD_INVESTISSEUR`, `backend/contact/catalog.py`), routée vers partenariats@generationcontenulocal.cd.
- **Migration `backend/contact/migrations/0005_dossier_v75_cash_flow_direct.py`** : objet de contact `CFD_CONVENTION`
  (routé vers contact@), type de formulaire `CFD_INVESTISSEUR` (routé vers partenariats@) ; lignes de routage créées sans
  modifier les lignes existantes.
- **Contact « Besoin de parler ? »** (fiche B12, `src/app/(public)/contact/page.tsx`, section `#besoin-de-parler`) :
  cellule d'écoute, depuis le 13 novembre 2026 sur son numéro dédié (WhatsApp 24 h/24, `CELLULE_ECOUTE`, chapitre 22)
  et ecoute@generationcontenulocal.cd, rappel des services d'urgence. Le formulaire de
  contact ne propose aucun objet « écoute » : le soutien passe uniquement par la ligne et ecoute@ (chapitre 18).
- **Pied de page** (`src/components/layout/footer.tsx`) : numéro général +243 82 999 0005 et, depuis le 13 novembre 2026,
  ligne « Cellule d'écoute, WhatsApp 24 h/24 » avec le numéro dédié, sur toutes les pages ; lien « Foi et Prospérité ».
- **Foi et Prospérité** : menu « Foi et Prospérité » et ses trois sous-entrées (`src/components/layout/navbar.tsx`), page
  d'entrée, pages Dimanche, Vendredi et Sabbat du Contenu Local avec inscription du fidèle et de la communauté, projets
  publics et page de transparence (`src/app/(public)/foi-et-prosperite/`, chapitre 20).

Mises à jour des 12 et 13 novembre 2026 (chapitres 22 et 23) : page Transparence et équité sans aucun montant et
signalement des sollicitations suspectes ; Protocole de transparence, Note technique et Synthèse du Plan stratégique
retirés de `/telechargements` et de `/ressources` (espace partenaire, comptes validés) ; À propos limité au Manifeste et
nouveau texte « Notre histoire » ; Cash-Flow Direct au 31 décembre 2027 ; grands rendez-vous de l'agenda et pages
`/agenda/*` ; pages `/ressources/<code>` ; index LSO et vérification d'une attestation ; page Santé mentale (masquée en
production) ; candidature Elle Fournit 2027 ; corrections de la note COR v2 (Gouvernance, Étudiants et chercheurs).

Mise à jour du 14 novembre 2026 (chapitre 24) : rubrique « Baromètre citoyen de l'acceptabilité » à la place de
l'ancienne page des doléances, page « Appels d'offres » à la place d'« Actualités », redirections 301 des anciennes adresses.
