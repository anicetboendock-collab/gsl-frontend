# 2. Architecture technique

## 2.1 Composants

```mermaid
flowchart TB
    subgraph Clients
        B[Navigateur]
        M[Application Flutter des brigades<br/>mobile/]
        AGG[Agrégateur USSD / SMS<br/>de l'opérateur]
    end

    subgraph Entree["Point d'entrée (production)"]
        NGX[Nginx<br/>TLS, en-têtes, limites de débit]
    end

    subgraph Front["Front Next.js 15 (src/)"]
        MW[middleware.ts<br/>vérif. RS256 clé publique, CSP à nonce]
        RSC[Server Components<br/>lib/server-api.ts]
        CC[Client Components<br/>fetch /api/v1]
    end

    subgraph Back["API Django 5.2 + DRF (backend/)"]
        API[Gunicorn / runserver<br/>/api/v1, /api/docs/openapi.json]
        WK[Worker Celery<br/>notifications, antivirus, documents de décision,<br/>rappels, synchronisation comptable]
    end

    subgraph Donnees["Données"]
        PG[(PostgreSQL 17)]
        RD[(Redis<br/>limites de débit, ALTCHA,<br/>appareils connus, broker Celery)]
        S3[(Stockage objet S3<br/>MinIO en dev, OVH Object Storage)]
        AV[ClamAV clamd]
    end

    B -->|pages| NGX --> MW --> RSC
    B -->|/api/v1 même origine| NGX
    NGX -->|/api/*| API
    RSC -->|API_INTERNAL_URL + cookie relayé| API
    CC -.->|/api/v1| NGX
    M -->|HTTPS /api/v1| NGX
    AGG -->|POST /api/v1/ussd/callback signé| NGX
    API --> PG
    API --> RD
    API --> S3
    API -->|tâches after-commit| RD
    RD --> WK
    WK --> PG
    WK --> S3
    WK --> AV
    WK -->|SMTP| MAIL[Serveur de courriel]
    WK -.->|import / export de fichiers<br/>en attendant l'API| ACH[Logiciel comptable<br/>d'Achile]
    API -.->|optionnel| SEN[Sentry]
    WK -.->|optionnel| SEN
```

En développement, il n'y a pas de Nginx : `next dev` relaie lui-même
`/api/v1/*` et `/api/docs/openapi.json` vers `API_INTERNAL_URL`
(`rewrites()` de `next.config.ts`). En production, Nginx route `/api/` vers
Django et le reste vers Next.js ; le navigateur n'appelle donc jamais qu'une
seule origine, ce qui permet des cookies `SameSite=Strict` et évite tout CORS.

## 2.2 Pile et versions

| Couche | Technologie | Version (fichier de référence) |
|---|---|---|
| API | Python, Django, Django REST Framework | Python 3.13 (`backend/pyproject.toml`), Django 5.2.17, DRF 3.18.1 (`backend/requirements.txt`) |
| Contrat d'API | drf-spectacular (OpenAPI 3), djangorestframework-camel-case | 0.30.0, 1.4.2 |
| Base de données | PostgreSQL (pilote psycopg 3) | PostgreSQL 17 (image `postgres:17.11` dans `infra/docker/compose.yml`) ; psycopg 3.3.6 |
| Tâches asynchrones | Celery + Redis (broker) | Celery 5.6.3, redis-py 6.4.0 |
| Stockage objet | boto3, API S3 | MinIO en développement ; OVH Object Storage en production |
| Antivirus | ClamAV, protocole `INSTREAM` de clamd | client maison sans dépendance (`backend/core/antivirus.py`) |
| Identité | PyJWT RS256, argon2-cffi, PyOTP | 2.15.1, 25.1.0, 2.10.0 |
| Chiffrement | cryptography (AES-256-GCM) | 50.0.1 |
| PDF, images | ReportLab (documents de décision, attestations), pypdf et Pillow (neutralisation), qrcode | voir `requirements.txt` |
| Géométrie | Shapely (point dans polygone) | 2.1.2 |
| Supervision | sentry-sdk (optionnel) | 2.40.0 |
| Front | Next.js (App Router), React, TypeScript, Tailwind, jose | Next 15.5, React 19.2 (`package.json`) |
| Mobile | Flutter, Dio, SQLCipher | voir `mobile/pubspec.yaml` et `mobile/README.md` |

Ces choix sont ceux du MoU §11.2, tableau 11 (« Python, Django, Django REST
Framework […] documentation OpenAPI », « PostgreSQL 15 ou plus », « Redis,
Celery », « stockage objet compatible S3 », « Flutter, SQLite chiffré »). Seul
écart : le tableau 11 cite « React, Vite » pour le portail ; le portail est
écrit en React avec Next.js, conservé de la phase précédente pour le rendu
serveur des pages publiques et la CSP à nonce.

## 2.3 Organisation du code

```
backend/
  config/          settings.py, urls.py (/api/v1, /api/docs/openapi.json), api_urls.py, celery.py
  core/            socle : authentification, permissions, erreurs, limites de débit, audit chaîné,
                   chiffrement, stockage, antivirus, ALTCHA, journaux JSON, OpenAPI, jeu de démonstration
  accounts/        comptes, rôles, jetons de rafraîchissement, MFA, administration des comptes et du journal
  guichets/        guichets, sous-guichets, ressources, universités, hubs, statistiques publiques
  applications/    candidatures, formulaires dynamiques, accords d'encadrement (endorsements.py)
  research/        centres de recherche, recherche d'encadreurs, invitations à rejoindre la plateforme
  problems/        problématiques industrielles (entreprises et donneurs d'ordre), verrou anonyme et accès à l'identité
  projects/        modèles du parcours projet → MPME (sans API) ; agenda public des événements (events.py, events_api.py)
  articles/        articles (administration ; lecture publique à /actualites/<slug>, liste redirigée) et modération
  appels_offres/   page « Appels d'offres » : offres d'emploi, de stage et de volontariat, achats du Programme, dossiers
                   PDF publics, questions et réponses, attribution, alerte aux MPME (chapitre 24) ; entité, service et
                   zone des offres (chapitre 26)
  carrieres/       page « Carrières et engagement » : candidatures publiques (CV, lettre), espace de recrutement,
                   purge à douze mois (chapitre 26)
  equipe/          fiches « Le Conseil d'Administration » et « Rencontrer notre équipe » de la page Gouvernance,
                   accord écrit daté avant tout nom ou photo (chapitre 26)
  canaux/          compteur agrégé des visites arrivées par ?canal= (QR codes du Guichet Brevets et de la Réserve des
                   ingénieurs), statistiques par canal (chapitre 27)
  reserve_ingenieurs/ Réserve des ingénieurs du transfert technologique : fiche FE-GCL-INGENIEUR-2026, pièces chiffrées,
                   recommandation et fiche PME unique par RCCM, PME exclues, numéros RIT, écran de l'administration
                   (chapitre 27)
  gestion_documentaire/ module « Documents » : fiches et versions, cycle de vie, droits par niveau et par espace,
                   copies filigranées et QR code de vérification, accusés de lecture, journal, chargement initial
                   (charger_documents_gcl) (chapitre 27)
  documents/       pièces chiffrées, liens de téléchargement signés, tâche antivirus ; bibliothèque du Programme,
                   documents officiels numérotés et vérifiables, modèles Word D1 et D2 ; lettres d'accompagnement du
                   Pack Bienvenue (chapitre 27)
  dashboards/      tableaux de bord : messages de bienvenue, pièces à déposer, espace « Mes documents » (chapitre 10)
  contact/         formulaires publics : contact routé par objet, demandes, lettre d'information, invitations (chapitre 11)
  technologies/    Guichet international : détenteurs de technologies, accord de confidentialité, fiches, appariement
  notifications/   notifications e-mail / in-app / SMS (tâche Celery)
  reporting/       indicateurs agrégés
  arbitrage/       moteur (engine.py pur), grilles, seuils, entités, évaluations, décisions, auditeurs
  tco/             calculateurs TCO (engine/ pur), dossiers versionnés en ajout seul, Jury Spécial, CSV et PDF
  followup/        suivi des boursiers : dossier, convention, livrables et tranches, avis, décisions, versements (chapitre 12) ;
                   tableau de bord du responsable du suivi du Mémoire-projet (officer.py, outcomes.py, finance_bridge.py)
  pme_followup/    suivi-évaluation du Parcours MPME : étapes, clôtures sur pièces, mise à niveau, Attestation GCL (§13.3)
  juries/          organisation des jurys : sessions, composition, convocations, notes, PV signés, suivi-évaluation (§13.4)
  finance/         transparence financière (Partie E, lot 1) : référentiels, budget, recettes, circuit de la dépense,
                   espace partenaire, connecteur comptable (accounting/), journal infalsifiable (chapitre 14)
  collecte/        campagnes IAC, synchronisation des brigades, calcul de l'IAC (engine.py pur)
  ussd/            sondage *404# : callback signé, simulateur, adaptateur SMS
  doleances/       signalements du Baromètre citoyen de l'acceptabilité (anciennes doléances, chapitre 24) ;
                   registre unique des plaintes « Signaler » (rup.py, chapitre 18)
src/               front Next.js (app/, components/, lib/, hooks/, middleware.ts)
mobile/            application Flutter des brigades
infra/             Ansible et Docker pour OVHcloud (voir infra/README.md)
tests/             Playwright (e2e, visual) du front
```

Chaque application Django suit le même découpage : `models.py` (tables),
`services.py` (règles métier, transactions, audit), `api.py` (vues DRF minces :
validation d'entrée, appel du service, sérialisation), `schemas.py`
(documentation OpenAPI uniquement), `urls.py`, `tests/`. Les règles de calcul
du moteur sont isolées dans des modules **sans accès à la base**
(`arbitrage/engine.py`, `collecte/engine.py`, `tco/engine/`) et testées
unitairement.

Django est utilisé sans `django.contrib.auth`, sans sessions ni admin Django :
l'identité est portée par les jetons RS256 (`accounts.User` est un modèle
autonome). `INSTALLED_APPS` ne contient que `contenttypes`, DRF,
drf-spectacular et les applications du projet.

## 2.4 Conventions de l'API

- Préfixe unique `/api/v1` ; contrat OpenAPI servi publiquement sur
  `/api/docs/openapi.json` (`config/urls.py`), rendu par la page `/api-docs`.
- Clés JSON en **camelCase** dans les deux sens
  (`djangorestframework-camel-case`), sauf à l'intérieur des champs JSON libres
  listés dans `JSON_UNDERSCOREIZE.ignore_fields` (`formData`, `metadata`,
  `answers`, `polygon`, `changes`…), dont les clés appartiennent à l'utilisateur.
- Réponse de succès : `{"data": …}` (plus `page`, `pageSize`, `total` pour les
  listes paginées) ou `{"message": …}`.
- Erreur : `{"error": {"code", "message"}, "correlationId"}`
  (`core/errors.py`) ; aucune trace ni détail de validation n'est renvoyé.
- Décimaux (scores, montants) sérialisés en **chaînes** pour ne perdre aucune
  précision.
- Tout identifiant exposé est un UUID.

Routes du parcours Mémoire-Projet à connaître (détail dans le contrat OpenAPI) :

| Route | Accès | Remarque |
|---|---|---|
| `GET /problematiques?scope=public[&guichetId=]`, `GET /problematiques/{id}` | public | Catalogue PUBLISHED + PUBLIC hors guichet sensible ; le détail porte `candidatures` (candidats retenus) pour l'entreprise propriétaire seulement |
| `POST /candidatures` `{guichetId?, problemId?, motivation, formData, supervisorId?, supervisorInvite?, researchCenterId?, researchCenterInvite?}` | `application:create` | `problemId` : problématique visée (404 si invisible, 400 si autre guichet, 409 si doublon actif) ; choix de l'encadreur et du centre de recherche, inscrits ou invités (§1.4 ter) |
| `PATCH /candidatures/{id}` `{problemId: uuid \| null, supervisorId…}` | propriétaire, brouillon | Rattache ou détache la problématique (les accords en cours sont alors redemandés) ; change ou retire l'encadreur et le centre |
| `GET /candidatures`, `GET /candidatures/{id}` | propriétaire ou évaluateur | Chaque candidature porte `problem {id, title, company {name}}` ou `null` et `applicantProfile` ; le détail ajoute `formSchema` (champs du profil), `endorsements` et `endorsementRequirements` |
| `POST /candidatures/{id}/submit` | propriétaire | 409 `ENDORSEMENT_REQUIRED` tant que les accords exigés par le profil manquent |
| `GET /encadreurs?q=`, `GET /centres-recherche?q=` | `application:create` ; 40/min | Recherche d'un professeur (sans e-mail) ou d'un centre vérifié, 20 résultats au plus |
| `GET /encadrements[?status=]`, `GET /encadrements/{id}`, `POST /encadrements/{id}/decision` | `supervision:respond`, destinataire seulement (404 sinon) | Demandes reçues par l'encadreur ou le centre ; réponse `ACCEPTED` ou `DECLINED` |
| `GET /invitations/{token}` · `POST /invitations/{token}/accepter` | public, 20/min/IP · authentifié, même adresse | Lecture d'une invitation valide (adresse masquée) ; acceptation par un compte existant (encadreur, centre de recherche ou institution) |
| `GET /centres-recherche/mes-centres`, `PATCH /centres-recherche/{id}` | `supervision:respond`, membre du centre | Fiche du centre par son responsable |
| `GET/POST /admin/centres-recherche`, `PATCH /admin/centres-recherche/{id}` | `research-center:manage` | Administration des centres, vérification, responsables |
| `GET/POST /admin/institutions/invitations`, `POST /admin/institutions/invitations/{id}/renvoyer`, `POST /admin/institutions/invitations/{id}/revoquer`, `GET /admin/institutions/comptes` | `institution:invite` (ADMIN) | Comptes « Institutions » : ouverts uniquement sur invitation de l'administration (pas d'inscription libre) ; 409 si une invitation est déjà en attente pour l'adresse ou si le compte est déjà une institution |
| `GET/PATCH /auth/profil-chercheur` | rôle `RESEARCHER` (403 sinon) | Profil d'affiliation du chercheur |

| `GET /guichets`, `GET /guichets/{idOuSlug}` | public | Guichets `ACTIVE` (DSEC compris, compteurs publics à zéro) ; `_count` public (candidatures soumises, problématiques publiées), `tdrDownloadUrl` ; le détail ajoute `problems` et `resources[].downloadUrl` |
| `GET /guichets/{id}/ressources/{resourceId}/telechargement` | public, 30/min/IP | Fichier PUBLIC et sain d'un guichet public, sinon 404 |
| `POST /guichets/{id}/resources` `{title, documentId, kind}`, `PATCH`/`DELETE /guichets/{id}/ressources/{resourceId}` | `guichet:manage` | Ajout (document déjà téléversé en PUBLIC), changement de type (`TDR` ou `OTHER`) et retrait audités |
| `PATCH /problematiques/{id}` `{isAnonymous}`, `/problematiques/{id}/acces-identite/*` | propriétaire ; encadrement d'un candidat retenu | Verrou anonyme et accès à l'identité de l'entreprise (§11.7) |

Les routes du moteur d'arbitrage sont décrites au chapitre 7, celles des
calculateurs TCO (`/tco/…`) au §9.6, celles des tableaux de bord et de « Mes
documents » au chapitre 10, celles des formulaires publics, de l'agenda et du
Guichet international au chapitre 11.

![Figure : Contrat OpenAPI rendu par Swagger UI sur la page publique /api-docs](images/api-docs.png)

## 2.5 Cycle d'une requête

### Depuis le navigateur ou l'application mobile

```mermaid
sequenceDiagram
    participant C as Client
    participant N as Nginx (prod) / next dev (dev)
    participant D as Django
    participant R as Redis
    participant P as PostgreSQL
    C->>N: POST /api/v1/... (cookie ou Bearer)
    N->>D: proxy (X-Forwarded-For réécrit)
    D->>D: RequestContextMiddleware : correlationId, IP, user-agent
    D->>D: CookieJWTAuthentication : vérif. RS256 → AuthContext(roles, guichetScopes)
    D->>D: IsAuthenticated + required_permission (ou public=True)
    D->>R: limite de débit (utilisateur ou IP+chemin)
    D->>P: service métier (transaction, contrôle d'objet)
    D->>P: write_audit_log (verrou consultatif, chaînage HMAC)
    D-->>C: {"data": …} + en-tête x-correlation-id
```

Points d'implémentation :

1. `core.middleware.RequestContextMiddleware` accepte un `X-Correlation-Id`
   entrant s'il s'agit d'un UUID, en génère un sinon, le propage aux journaux
   JSON et au journal d'audit, et le renvoie en en-tête de réponse.
2. `core.authentication.CookieJWTAuthentication` lit le cookie d'accès, sinon
   l'en-tête `Authorization: Bearer`. Un jeton invalide ou expiré donne un
   utilisateur anonyme ; la route protégée répond alors 401.
3. `core.views.ApiView` est la base de toutes les vues : authentification
   exigée par défaut (`public = True` pour l'opt-out), permission déclarative
   `required_permission` (chaîne ou dictionnaire par méthode HTTP), limite de
   débit par utilisateur (50/min) ou par IP et chemin pour l'anonyme.
4. Les services font les contrôles d'objet (propriété, invitation, guichet) et
   renvoient 404 pour une ressource hors périmètre du moteur.
5. `ATOMIC_REQUESTS = False` : certaines écritures doivent survivre à une
   réponse d'erreur (compteur d'échecs de connexion, révocation d'une famille
   de jetons) ; chaque service multi-étapes ouvre sa propre transaction.

### Depuis un Server Component

`src/lib/server-api.ts` appelle directement `API_INTERNAL_URL/api/v1/…` (sans
repasser par Nginx), en relayant l'en-tête `Cookie` et `X-Forwarded-For` de la
requête entrante : les règles d'accès appliquées sont celles de l'API, pour
l'utilisateur réel. Avant cela, `src/middleware.ts` n'a vérifié que la
signature RS256 et l'expiration du cookie d'accès, avec la **clé publique
seule** (`JWT_PUBLIC_KEY`), pour rediriger vers `/connexion` un visiteur sans
session valide sur un espace protégé ; il ne fait aucun contrôle de permission.

## 2.6 Traitements asynchrones

Celery, broker Redis (`CELERY_BROKER_URL`), sans stockage de résultats
(`CELERY_RESULT_BACKEND = None`), `acks_late` : une tâche interrompue est
reprise. Toutes les tâches sont publiées **après validation de la transaction**
(`transaction.on_commit`) : le worker ne traite jamais une donnée non encore
visible, et rien n'est envoyé pour une opération annulée.

| Tâche | Publiée par | Rôle | Reprises |
|---|---|---|---|
| `notifications.tasks.send_notification` | `notifications.services.enqueue_notification` | Envoie l'e-mail (gabarit sans ressource distante) ou le SMS, puis crée la ligne `Notification` (in-app) | 5, backoff exponentiel jusqu'à 600 s (e-mail) |
| `documents.tasks.scan_document` | `documents.services.upload_document` | Déchiffre en mémoire, analyse par clamd ; `INFECTED` → objet supprimé du stockage, ligne conservée, audit `document.infected` | 3, délai croissant de 30 s, en cas de `SCAN_ERROR` |
| `arbitrage.tasks.generate_decision_document` | `arbitrage.services.render_decision` | Produit le document de décision LSO en PDF (non public), chiffré et stocké | 3, 30 s |
| `notifications.tasks.send_external_email` | `notifications.services.enqueue_external_email` | E-mail à une adresse sans compte (invitation d'un encadreur ou d'un responsable de centre ; notifications internes, accusés de réception, confirmations d'abonnement et invitations nominatives des formulaires publics), sans notification in-app | 5, backoff exponentiel jusqu'à 600 s |

Les tâches planifiées (`beat_schedule` de `config/celery.py`, exécutées par
**une** instance de `celery -A config beat`) sont celles du KYU (expiration
des verrous (1 min), délai de 72 h et escalades (5 min), compléments et
brouillons (1 h), purges de conservation (6 h), détail au §8.6) et la mise à
jour du taux BCC des calculateurs TCO (`tco.tasks.refresh_bcc_rate`, 6 h),
sans effet tant que `TCO_BCC_RATE_URL` n'est pas renseignée (§9.9), et, depuis le
18 octobre 2026, celles des formulaires publics : anonymisation des messages,
demandes et demandes d'invitation deux ans après le dernier échange et suppression
des abonnements non confirmés après 30 jours (`contact.tasks.retention_purge`,
24 h), envoi du Pack Maturité 2027 aux demandes en attente dès que le PDF est
publié et sain (`contact.tasks.dispatch_pack_maturity`, 1 h) ; §11.3. Depuis le
21 octobre 2026, les rappels d'échéance des livrables des boursiers
(`followup.tasks.send_due_reminders`, 1 h, §12.6) et, depuis le 23 octobre 2026
(dossier v3.1) : alertes du Parcours MPME (`pme_followup.tasks.send_alerts`, 24 h,
§13.3), rappels des jurys (`juries.tasks.send_reminders`, 1 h, §13.4),
synchronisation quotidienne avec le logiciel comptable
(`finance.tasks.daily_sync`, 24 h) et rapport de concordance par convention
(`finance.tasks.daily_concordance`, 24 h), §14.6. Le reste de la plateforme n'en a
pas : aucune désactivation automatique des comptes expirés. Les exports CSV et PDF des dossiers TCO sont
produits de façon synchrone, dans la requête.
Le canal `PUSH` est journalisé comme inactif ; le canal `SMS` passe par
`ussd/sms.py`, adaptateur de journalisation en attendant le contrat avec
l'agrégateur (MoU §18).

En développement sans worker, `CELERY_TASK_ALWAYS_EAGER=true` exécute les
tâches dans le processus de la requête. `seed_demo` détourne les effets
asynchrones (notifications écrites directement, antivirus et document de décision
exécutés sur place, voir `backend/core/demo/runtime.py`).

## 2.7 Front Next.js

- App Router ; groupes `(public)`, `(auth)`, `(dashboard)`.
- Les appels du navigateur passent par `/api/v1` (même origine) ; les Server
  Components par `src/lib/server-api.ts`.
- `src/middleware.ts` : garde d'authentification des préfixes `/etudiant`,
  `/professeur`, `/entreprise`, `/investisseur`, `/partenaire`, `/admin`,
  `/tableau-de-bord`, `/kyu`, `/chercheur`, `/centre-recherche`, `/jury`,
  `/detenteur`, comparés par segment (la page publique `/entreprises` n'est pas
  l'espace `/entreprise`), et CSP à nonce par requête (§4.7). Jeton d'accès
  expiré (15 min) lors d'un chargement complet de page (rechargement, nouvel
  onglet) : le middleware échange le cookie de rafraîchissement auprès de
  `POST /api/v1/auth/refresh` (en retransmettant `X-Forwarded-For` posé par Nginx)
  et recharge la même adresse avec les nouveaux cookies, au lieu de renvoyer vers
  `/connexion`. Les requêtes RSC et les préchargements ne le font jamais : partis en
  parallèle, ils réutiliseraient le même jeton, ce que le backend traite comme un vol.
- Site public : métadonnées par `src/lib/seo.ts` (`pageMetadata`), `sitemap.xml`
  et `robots.txt` (`src/app/sitemap.ts`, `src/app/robots.ts`), redirections 301 dans
  `redirects()` de `next.config.ts`, bandeau cookies rendu côté serveur par
  `src/app/layout.tsx` (§11.1, §11.9).
- En-têtes de sécurité et `Cache-Control: no-store` sur `/api/*` définis dans
  `next.config.ts` ; ils ne s'appliquent qu'aux réponses qui passent par
  Next.js (en production, les réponses `/api/*` servies par Nginx → Django
  doivent recevoir ces en-têtes de Nginx).
- Build `output: "standalone"`.
- Notifications : la cloche (`src/components/notifications/notification-bell.tsx`)
  est la même dans la barre publique et dans les espaces connectés ; elle lit
  `GET /api/v1/notifications` et marque les entrées lues. Il n'existe pas de
  page `/notifications`.
- Espaces du moteur : les pages lisent l'entité de l'utilisateur par
  `useOwnEntity` (`src/components/arbitrage/queries.ts`). Une erreur de
  chargement affiche `EntityLoadError` (`src/components/arbitrage/badges.tsx`, bouton « Réessayer ») ; le formulaire de
  déclaration d'entité n'apparaît que si la requête réussit et ne renvoie rien.
  Ne jamais traiter une erreur réseau comme une absence de données.

### 2.7.1 Conventions responsive

L'application est utilisable sans défilement horizontal de 375 px (téléphone)
à l'écran large. Trois règles suffisent à le garantir ; toute nouvelle page
doit les respecter.

| Règle | Mise en œuvre | Pourquoi |
|---|---|---|
| Un élément de grille ou de flex doit pouvoir rétrécir | `min-w-0` intégré à `Card` (`src/components/ui/card.tsx`) et à `Reveal` / `RevealItem` (`src/components/motion/reveal.tsx`) ; à ajouter à la main sur tout autre conteneur de grille contenant un texte `truncate` | Par défaut un élément de grille ne descend pas sous la largeur de son contenu : un titre tronqué sur une ligne élargit alors toute la page |
| Tout tableau passe en fiches sur téléphone | Classe `table-stack` sur `<table>`, `data-label="…"` sur chaque `<td>` (texte de l'en-tête), `data-primary` sur la cellule titre de la ligne ; règles dans `src/app/globals.css` (`@media (max-width: 639px)`) | Sous 640 px chaque ligne devient une fiche : titre d'abord, puis libellé à gauche et valeur à droite. Au-delà, tableau classique inchangé. Garder le conteneur `overflow-x-auto` |
| Contenu tiers contenu dans son bloc | Règles `.swagger-ui …` dans `globals.css` | Les schémas de la documentation API défilent dans leur bloc |

Les grilles de cartes partent d'une colonne et s'élargissent par paliers
(`sm:`, `lg:`) ; le pied de page public passe à deux colonnes sur téléphone ;
la navigation des espaces connectés se replie dans un tiroir sous `lg`
(`DashboardShell`). Les libellés d'axes longs des graphiques sont découpés sur
plusieurs lignes (`WrappedTick` dans `src/components/arbitrage/charts.tsx`).

![Figure : La même page publique (/guichets) à 375 px et à 1280 px : grille de cartes d'une colonne sur téléphone, de trois colonnes sur grand écran](images/responsive-telephone-bureau.png)

Contrôle automatique : `tests/e2e/responsive.spec.ts` échoue si une page
publique, d'administration ou du donneur d'ordre défile horizontalement à 375
ou 768 px (§5.1, Tests et contrôles).

### 2.7.2 Identité visuelle et système de design

Charte en vigueur depuis le 26 octobre 2026 : uniquement les couleurs du logo officiel GCL
(pack du dossier des contenus v3.1) et leurs teintes, bleu `#0050B8`, rouge `#E80000`, jaune
`#F0C000` et blanc, sur fond blanc chaud. Aucun bleu nuit : le texte courant est un quasi-noir
neutre et les bandeaux sombres sont en bleu du logo. Elle s'applique au site public, aux pages
d'authentification et à tous les espaces connectés. Le logo officiel (`src/components/layout/gcl-logo.tsx`,
version couleur sur fond clair, version blanche sur les bandeaux bleus, proportions 520 × 425
conservées) figure dans la navigation, le pied de page et les pages de connexion ; aucun logo de
partenaire n'est affiché, et aucune photo de personne n'illustre les pages.

**Jetons.** Les couleurs sont des variables CSS HSL déclarées dans `src/app/globals.css`
(`:root`, `.dark`, `.tone-ink`) et exposées par `tailwind.config.ts` (`primary`, `accent`, `ink`,
`heading`, `kicker`, `sun`, `mark`, `line`, `dot`, `cta`, `malachite`, échelles `primary-50…950`,
`flame-50…950`, `malachite-50…950`). Une page n'écrit jamais une couleur en dur : elle utilise un
jeton, ce qui permet de changer la charte sans toucher aux pages.

| Rôle | Jeton | Valeur | Usage et règle de contraste (WCAG 2.1 AA) |
|---|---|---|---|
| Fond | `--background` | blanc chaud `#FFFDF5` | Fond des pages ; sections alternées en bleu pâle `#EEF3FB` (`--surface-muted`) |
| Texte | `--foreground` | quasi-noir neutre `#1C1C1C` | Texte courant (16,7:1) |
| Texte secondaire | `--muted-foreground` | gris neutre `#5C5C5C` | 6,6:1 sur le fond, 6:1 sur le bleu pâle |
| Interactif | `--primary`, `--cta`, `--ring` | bleu logo `#0050B8` | Liens, boutons (7,3:1 sur le fond ; texte blanc sur le bouton 7,4:1), anneau de focus ; survol `#003F92` |
| Titres | `--heading` | bleu logo `#0050B8` | Titres H1/H3 du site public (7,3:1) |
| Sur-titres, numéros | `--kicker` | rouge texte `#B80000` | Petits textes d'accent (6,8:1) |
| Bandeaux | `--ink` | bleu logo `#0050B8` | Bandeaux du site public, pied de page, panneau des pages de connexion |
| Décor | `--sun`, `--mark`, `--accent` | jaune logo `#F0C000` | Formes, bandes, motifs ; texte quasi-noir sur jaune (9,9:1) ; texte jaune seulement en grand sur bleu |
| Décor | `--flame`, `--dot` | rouge logo `#E80000` | Losanges, puces, soulignement du mot mis en relief ; jamais de texte |
| Mise en avant | `--malachite` | or texte `#6E5400`, teinte `#FFF5CC` | Gratuité, mises en avant positives (nom de jeton conservé) |

Règle générale : le rouge `#E80000` et le jaune `#F0C000` ne portent jamais de petit texte sur fond
clair ; ils servent aux formes, filets et motifs. Les graphiques (tableaux de bord, moteur
d'arbitrage, transparence financière) utilisent les mêmes couleurs du logo. Les calculateurs TCO
gardent leurs jetons propres (`--tco-*`, palette des prototypes du rapport). Le mode sombre
(`.dark`) redéfinit les mêmes jetons : surfaces neutres `#121212` / `#1C1C1C` / `#262626`, texte
clair, bleu clair du logo `#7FB0F0` pour les liens, accents jaunes, bandeaux en bleu logo foncé
`#003F92` (texte ≥ 4,5:1).

**Bandeaux bleus `.tone-ink`.** Un bloc portant la classe `tone-ink` (bandeaux du site public,
pied de page, panneau des pages de connexion et d'inscription, variante `tone="ink"` de `Section`
dans `src/components/public/ui.tsx`) redéfinit localement les jetons : fond bleu logo `#0050B8`,
texte blanc (7,4:1), texte atténué `#D6E6FA` (5,8:1), liens jaune clair `#FFE380` (5,8:1),
sur-titres et filets `#FFD84D` (5,35:1), boutons jaunes `#F0C000` à texte quasi-noir (9,9:1),
surfaces internes `#0047A3` / `#003F92`. Le contenu (titres, listes, tableaux, boutons) s'adapte
sans autre classe.

**Typographie.** Polices auto-hébergées par `next/font` (`src/app/layout.tsx`, aucun appel à
Google Fonts à l'exécution) : **Lora** (serif, graisses 600 et 700, sans italique) pour les titres
(`font-display`, échelle fluide `text-display-sm…xl` de `tailwind.config.ts`) et **Public Sans**
pour le texte courant, la navigation, les boutons et les libellés (`font-sans`). Dans les espaces
connectés, le conteneur de `DashboardShell` porte la classe `.dashboard-type`, qui ramène les titres
Lora à la graisse 600 même quand une page demande 700. Les titres sont équilibrés
(`text-wrap: balance`) et coupés en français s'ils sont très longs (`hyphens: auto`), pour ne
jamais déborder sur téléphone.

**Motifs et sections.** Motifs géométriques maison (losanges entrelacés, zigzags, chevrons),
abstraits, dessinés en masques CSS dont la couleur vient de `currentColor` : `.motif-lattice`,
`.motif-zigzag`, `.motif-chevron`, bandeau fin `.pattern-strip` ; illustrations SVG dans
`src/components/public/illustrations.tsx` (`HeroArt`, `PatternStrip`) et `public/images/visuels/`.
Les sections du site public sont numérotées « 01 », « 02 »… par un compteur CSS
(`.gcl-sections` sur le `<main>` public, `.section-kicker::before`) : le numéro n'est jamais dans le
texte. Le mot mis en relief d'un titre est souligné en rouge du logo (`.hl-underline`), les liens du
menu principal par un trait animé (`.nav-underline`).

**Mouvement.** Animations discrètes : apparition de 12 px (`Reveal`, `RevealItem`,
`src/components/motion/reveal.tsx`, `framer-motion` sous `MotionConfig reducedMotion="user"`) ;
défilement lent des 12 guichets sur l'accueil (`src/components/public/guichets-marquee.tsx`, CSS
seul, `.marquee`, 80 s, pause au survol et au focus ; la copie qui assure la boucle est masquée aux
technologies d'assistance) ; trait des étapes « Comment ça marche » qui se dessine au défilement
(`.draw-x`, `.draw-y`, `animation-timeline: view()` si le navigateur le permet). Avec la préférence
**mouvement réduit** (`prefers-reduced-motion: reduce`), toutes les animations et transitions sont
ramenées à 0,01 ms, le défilement doux est coupé et les guichets s'affichent en liste statique sur
plusieurs lignes. Le contenu au-dessus de la ligne de flottaison ne dépend jamais d'un
`IntersectionObserver` pour devenir visible (`Reveal mode="mount"`).

Contrôle : les captures de référence `tests/visual/` (`npm run test:visual`) sont régénérées à
chaque changement de charte ; `tests/e2e/responsive.spec.ts` vérifie l'absence de défilement
horizontal (§2.7.1).

## 2.8 Application mobile

Application Flutter hors ligne des brigades (`mobile/`), documentée dans
`mobile/README.md` : base locale SQLCipher par enquêteur, cookies de session
dans le Keystore/Keychain, photos prises dans l'application avec bandeau
incrusté, synchronisation idempotente. Son contrat avec l'API est décrit dans
le [guide d'intégration mobile](../api/mobile-integration-guide.md).
