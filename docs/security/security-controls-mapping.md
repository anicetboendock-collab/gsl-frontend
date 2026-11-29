# Matrice de conformité sécurité

Correspondance entre les exigences de sécurité et leur réalisation dans le
code de la plateforme GCL (API Django `backend/`, front Next.js `src/`,
application Flutter `mobile/`), au **30 septembre 2026**, mise à jour le
**11 octobre 2026** (calculateurs TCO, encadrement des mémoires, rôles
`RESEARCHER`, `RESEARCH_CENTER` et `JURY`, retrait des appels d'offres). Trois
référentiels :

1. le **catalogue de 64 contrôles** fourni en début de projet (§1) ;
2. les **mesures de sécurité et de conformité du MoU, tableau 14** (§2) ;
3. les **engagements de consolidation du MoU, tableau 15** (§3).

Règle de ce document : un statut « réalisé » est adossé à un fichier ou à un
test vérifiable ; un manque est écrit comme tel. Les mesures qui relèvent de
l'infrastructure sont renvoyées à `infra/` (Ansible et Docker pour OVHcloud),
**en cours de rédaction** : leur preuve est à constater dans
[`infra/README.md`](../../infra/README.md) et non affirmée ici.

Légende : ✅ réalisé · ⚠️ partiel · ❌ non réalisé · ⏳ relève de `infra/`,
à constater · 🔧 hors code (organisation, fournisseur).

Explications détaillées : [chapitre Sécurité du guide technique](../technical-guide/04-securite.md).

---

## 1. Catalogue de contrôles

### GEN — Contrôles transverses

| ID | Titre | Statut | Réalisation (fichiers) | Remarques |
|---|---|---|---|---|
| GEN-01 | Hébergement territorial | 🔧 | Le code ne dépend que d'interfaces ouvertes (PostgreSQL, Redis, API S3 configurable par `STORAGE_ENDPOINT`, SMTP), sans service propriétaire d'un fournisseur | Le lieu d'hébergement est une décision contractuelle (MoU §34, dossier d'hébergement : OVHcloud) |
| GEN-02 | Validation stricte côté serveur | ✅ | Sérialiseur DRF dédié par route, `core/validators.validate()` ; politique de mot de passe `core/validators.PasswordField` ; formulaires de guichet validés contre leur schéma (`applications/dynamic_form.py`) | Les clés inconnues sont ignorées (pas rejetées) ; le détail des erreurs n'est jamais renvoyé |
| GEN-03 | Identifiants non prévisibles | ✅ | UUID v4 comme clé primaire de tous les modèles exposés (`backend/*/models.py`) | `audit_logs.sequence` (entier) n'est lisible que par `audit:read` |
| GEN-04 | Neutralisation des fichiers téléversés | ✅ | `core/storage._neutralize` : images ré-encodées (Pillow), PDF reconstruits (pypdf) ; analyse ClamAV `documents/tasks.scan_document` | DOCX et ZIP ne sont pas neutralisés, seulement analysés |
| GEN-05 | Authentification systématique | ✅ | `core/views.ApiView` : session exigée par défaut ; opt-out explicite `public = True` ; `REST_FRAMEWORK.DEFAULT_PERMISSION_CLASSES` | Inventaire : `grep -rn "public = True\|AllowAny()" backend/*/api.py` |
| GEN-06 | Cartographie rôles / permissions | ✅ | `core/permissions.ROLE_PERMISSIONS`, 17 rôles, sans héritage ; permissions des calculateurs TCO (`tco:use-do`, `tco:use-pme`, `tco:use-etu`, `tco:read-supervised`, `tco:review`, `tco:read-all`, `tco:configure`), de l'encadrement (`supervision:respond`) des centres de recherche (`research-center:manage`) et des invitations des comptes « Institutions » (`institution:invite`, ADMIN seulement : pas d'inscription libre) ; tests de matrice `backend/tco/tests/test_api.py`, `backend/applications/tests/test_endorsements.py`, `backend/research/tests/test_research.py`, `backend/research/tests/test_institutions.py` | Permissions déclarées sans usage : `arbitrage:evaluation-own`, `arbitrage:decision-read-own`, `project:read-scoped`, `document:read-scoped` (`arbitrage:tender-own` et `arbitrage:bid-own` ont disparu avec les appels d'offres) ; permissions utilisées mais attribuées à aucun rôle : `application:review-scoped`, `problem:review-scoped` |
| GEN-07 | Propriétés de sécurité en revue de code | ⚠️ | `.github/pull_request_template.md` (liste de contrôle) | Application effective non vérifiable depuis le code ; le modèle cite encore des chemins de l'ancienne pile |
| GEN-08 | Journal d'audit | ✅ | `core/audit.py` : ajout sérialisé par verrou consultatif, chaînage `HMAC-SHA256(clé, prev_hash ‖ JSON canonique)` ; vérification `GET /api/v1/admin/audit/verify` ; test `core/tests/test_audit_integrity.py` | Détection, pas prévention : pas de restriction d'écriture en base ; troncature de fin de chaîne indétectable sans ancre externe (guide, §6.4) |
| GEN-09 | Format des journaux | ✅ | `core/logging.JsonFormatter` (JSON, `correlationId`, `userId`) ; `core/middleware.RequestContextMiddleware` | Les attributs `extra=` ne sont pas repris par le formateur |
| GEN-10 | Dépôt de code unique | 🔧 | — | Gouvernance du dépôt |

### WEB — Front

| ID | Titre | Statut | Réalisation | Remarques |
|---|---|---|---|---|
| WEB-01 | Auto-hébergement des ressources | ✅ | Polices `next/font` auto-hébergées au build (`src/app/layout.tsx`) ; e-mails sans ressource distante (`notifications/tasks.email_layout`) | — |
| WEB-02 | Échappement systématique | ✅ | Aucun `dangerouslySetInnerHTML` dans `src/` ; rendu React échappé | — |
| WEB-03 | CSP stricte | ✅ | `src/middleware.ts` : nonce par requête, `strict-dynamic`, sans `unsafe-inline`/`unsafe-eval` pour les scripts en production | `style-src 'unsafe-inline'` conservé |
| WEB-04 | Chiffrement applicatif du contenu | ❌ | — | TLS seul (décision) |
| WEB-05 | Clés de chiffrement côté client | ❌ | — | Dépend de WEB-04 |
| WEB-06 | Cookies de session sécurisés | ✅ | `core/cookies.py` : `HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` et préfixe `__Host-` si `COOKIE_SECURE=true` | Préfixe absent en développement HTTP |

### MOB — Application mobile

L'application Flutter des brigades existe désormais (`mobile/`). Le catalogue
regroupe neuf contrôles MOB-01 à MOB-09 ; ils sont évalués ici par thème
(correspondance exacte thème ↔ identifiant à confirmer sur le catalogue).

| Thème | Statut | Réalisation (`mobile/README.md`, section « Sécurité ») |
|---|---|---|
| Stockage sécurisé | ✅ | Base SQLCipher par enquêteur, clé 256 bits dans `flutter_secure_storage` (Keystore / Keychain), photos en BLOB chiffré, cookies dans le stockage sécurisé, effacement après accusé de réception |
| Sauvegardes de l'appareil | ✅ | `android:allowBackup="false"`, règles d'extraction de données |
| Chiffrement du contenu au-delà de TLS | ❌ | TLS seul ; HTTP clair refusé en release |
| Épinglage de certificat (SSL pinning) | ❌ | Documenté comme étape de production non faite |
| Attestation d'appareil | ❌ | — |
| Détection root / jailbreak / émulateur | ❌ | Seule la position simulée (`isMocked`) est refusée |
| Désactivation des anciennes versions | ❌ | Aucun contrôle de version du client côté API |
| Obfuscation | ❌ | Build release sans `--obfuscate` ; signature release non configurée |

### API — Backend

| ID | Titre | Statut | Réalisation | Remarques |
|---|---|---|---|---|
| API-01 | Documentation et schéma | ✅ | drf-spectacular, `GET /api/docs/openapi.json` (`config/urls.py`), schémas par application (`backend/*/schemas.py`), test `core/tests/test_openapi.py` ; page `/api-docs` | — |
| API-02 | Réponses au moindre privilège | ⚠️ | Sérialisations par rôle ; données publiques minimales (index public, suivi de doléance, vérification d'un dossier TCO sans hypothèses ni résultats, invitation à adresse masquée) ; la recherche d'encadreurs ne renvoie jamais d'adresse e-mail (`research/services.supervisor_summary`) et l'encadreur ne reçoit pas les coordonnées du candidat (`applications/endorsements._candidate_summary`) ; pagination sur `/notifications` (50) et `/admin/audit` (100) ; plafonds de 500 lignes (moteur, doléances) et 200 (utilisateurs) | `/candidatures`, `/problematiques`, `/guichets` sans pagination |
| API-03 | Limitation de débit par consommateur | ✅ | `core/ratelimit.py`, `core/views.ApiView` : 50/min par utilisateur, limites par IP et chemin sur les routes publiques, 600/min sur la synchronisation | Compteur partagé entre 50/min et 600/min pour un même utilisateur ; couche Nginx : ⏳ |
| API-04 | Délai maximal des requêtes | ⏳ | `infra/docker/gunicorn.conf.py` (`GUNICORN_TIMEOUT`, 60 s par défaut) ; délai de 30 s sur clamd (`core/antivirus.py`) | Pas de délai par requête dans Django |
| API-05 | Désérialisation stricte | ⚠️ | Parseurs JSON et multipart uniquement (aucun XML) ; taille des corps bornée à 51 Mo (`DATA_UPLOAD_MAX_MEMORY_SIZE`) | Pas de limite de profondeur JSON ; un corps JSON peut atteindre 51 Mo |
| API-06 | Cycle de vie des jetons | ✅ | `core/tokens.py`, `accounts/services.refresh_session` : accès 15 min, rafraîchissement 7 j à rotation, révocation de la famille en cas de réutilisation, verrou de ligne. Jetons d'invitation (encadreur, centre de recherche, `research/services.py`) : opaques, seule l'empreinte SHA-256 stockée (`platform_invitations.token_hash`), usage unique, révoqués au remplacement, expiration à 30 jours, liés à l'adresse invitée ; test `backend/applications/tests/test_endorsements.py::test_replaced_or_expired_invitations_no_longer_work` | — |
| API-07 | Protection BOLA | ✅ | Contrôles d'objet dans les services (`assert_ownership`, `can_access_guichet`, `arbitrage/services.can_read_entity`, `applications/endorsements._responder_filter` pour les demandes d'encadrement, `tco/access.can_view` pour les dossiers TCO) ; 404 hors périmètre ; tests `tests/e2e/rbac.spec.ts`, `backend/arbitrage/tests/test_api.py`, `backend/applications/tests/test_endorsements.py::test_requests_are_only_visible_to_their_recipient`, `backend/tco/tests/test_api.py`, `backend/problems/tests/test_principal_problems.py` | — |
| API-08 | Contrôles des téléversements | ✅ | `core/storage.py` : 50 Mo, MIME réel, liste blanche ; photos 8 Mo JPEG/PNG ; lien de téléchargement signé 15 min revérifié en base (`documents/services.resolve_download`) ; quarantaine jusqu'au verdict antivirus | Jeton de téléchargement dans la chaîne de requête (visible dans les journaux d'accès) |
| API-09 | Chiffrement au repos des fichiers | ✅ | `core/crypto.encrypt_bytes` : AES-256-GCM, IV aléatoire par objet | Pas de versionnement de clé (rotation : guide, §6.5) |
| API-10 | Gestion des clés serveur | ✅ | `config/settings.secret()` : toute variable secrète lisible par fichier `<NOM>_FILE` ; clé privée JWT confinée à Django | Distribution des secrets : ⏳ |
| API-11 | TLS interne | ⏳ | — | Maillage WireGuard / vRack prévu par le dossier d'hébergement |

### AUTH — Espaces utilisateurs et back-office

| ID | Titre | Statut | Réalisation | Remarques |
|---|---|---|---|---|
| AUTH-01 | Authentification centralisée | ⚠️ | Service d'identité unique dans Django (`accounts/`), jetons RS256 vérifiés par le front avec la clé publique seule | Pas de fournisseur OAuth2/OIDC externe ; architecture conforme au MoU tableau 14 |
| AUTH-02 | MFA obligatoire | ⚠️ | TOTP complet (`/auth/mfa/setup`, `/auth/mfa/verify`, secret chiffré) | Facultative pour tous les rôles, y compris ADMIN et REGULATOR |
| AUTH-03 | Verrouillage de compte | ✅ | 5 échecs → 30 min, e-mail, audit (`accounts/services._handle_failed_login`) | — |
| AUTH-04 | Réinitialisation du mot de passe | ✅ | Jeton opaque à usage unique 15 min, hash seul stocké, réponse identique, ALTCHA, 5/min/IP | — |
| AUTH-05 | Alerte de nouvelle connexion | ✅ | Empreinte IP + user-agent mémorisée 90 j dans Redis, e-mail sinon (`accounts/services._record_device`) | — |
| AUTH-06 | RBAC à chaque requête | ✅ | `required_permission` vérifiée avant la logique métier (`core/permissions.IsAuthenticated`) | — |
| AUTH-07 | Limitation des exports | ✅ | Aucune route d'export de masse ; listes plafonnées ; l'export de réversibilité (`manage.py export_data`) n'est accessible qu'à l'exploitant en ligne de commande | — |
| AUTH-08 | Limitation de débit des espaces | ✅ | Voir API-03 | — |
| AUTH-09 | Invalidation à la déconnexion | ⚠️ | Jeton de rafraîchissement révoqué, cookies expirés (`accounts/services.logout_user`) | Le jeton d'accès reste valable jusqu'à 15 min |
| AUTH-10 | Invalidation au changement de mot de passe | ⚠️ | Tous les jetons de rafraîchissement révoqués (`change_password`, `confirm_password_reset`) | Idem AUTH-09 |
| AUTH-11 | Accès administrateur *just-in-time* | ❌ | Modèle `accounts.AdminElevation` sans route | — |
| AUTH-12 | Session administrateur limitée | ⚠️ | Même politique pour tous (accès 15 min, rafraîchissement 7 j) | Pas de règle propre au back-office |
| AUTH-13 | Durée de vie des comptes | ⚠️ | `users.expires_at` (365 j par défaut) vérifié à la connexion | Aucune tâche planifiée de désactivation |

Point relevé hors catalogue : la **vérification de l'e-mail n'est pas exigée
à la connexion** — une connexion réussie fait passer un compte
`PENDING_VERIFICATION` à `ACTIVE` (`accounts/services._on_successful_login`).

### INFRA — Infrastructure

| ID | Titre | Statut | Contribution du code | À constater dans `infra/` |
|---|---|---|---|---|
| INFRA-01 | Point de sortie unique | ⏳ | — | Seul Nginx exposé |
| INFRA-02 | Restriction d'origine du trafic | ⏳ | — | Filtrage en amont |
| INFRA-03 | mTLS back-office | ⏳ | — | — |
| INFRA-04 | Authentification renforcée mobile → API | ❌ | L'application utilise la même authentification que le web ; ni attestation ni certificat client | — |
| INFRA-05 | Micro-segmentation | ⏳ | — | Réseaux séparés, données non joignables depuis l'entrée |
| INFRA-06 | En-têtes de sécurité HTTP | ⏳ | `next.config.ts` (pages) ; Django n'en pose pas | En-têtes posés par Nginx sur `/api/` |
| INFRA-07 | HTTPS exclusif | ⏳ | `COOKIE_SECURE=true` impose des cookies `Secure` | Redirection, HSTS |
| INFRA-08 | En-têtes des réponses API | ⏳ | `Cache-Control: no-store` via `next.config.ts` pour ce qui passe par Next.js ; en-tête `x-correlation-id` | `no-store` et masquage de version sur `/api/` servi par Django |
| INFRA-09 | DNSSEC | 🔧 | — | Registrar |
| INFRA-10 | DMARC / DKIM | 🔧 | — | Fournisseur de courriel |
| INFRA-11 | Haute disponibilité | ⏳ | Sonde `GET /api/v1/health` (base et Redis) | Deux nœuds, témoin, bascule |
| INFRA-12 | Sauvegarde et restauration | ⏳ | Liste de vérifications applicatives après restauration (guide, §6.2) | pgBackRest, procès-verbal de restauration |

Exigence applicative à vérifier dans la configuration Nginx : l'API retient
la **première** adresse de `X-Forwarded-For` (`core/middleware.extract_client_ip`)
pour les limites par IP et le journal d'audit ; Nginx doit donc **remplacer**
cet en-tête et non le compléter (`$proxy_add_x_forwarded_for` conserve la
valeur fournie par le client).

### SUPPLY — Chaîne logicielle

| ID | Titre | Statut | Réalisation | Remarques |
|---|---|---|---|---|
| SUPPLY-01 | SBOM | ⚠️ | `npm run sbom` (CycloneDX) pour le front | Aucune SBOM Python ni Flutter ; intégration continue en cours de réécriture (guide, §5.4) |
| SUPPLY-02 | Analyse de composition (SCA) | ⚠️ | `npm audit` ; analyse Trivy des images prévue dans la CI en cours de réécriture | Pas d'audit des dépendances Python ni Dart |
| SUPPLY-03 | Recherche de secrets | ✅ | `scripts/scan-secrets.sh` ; tâche `secret-scan` (gitleaks) dans `.github/workflows/ci.yml` ; `.gitignore` exclut `.env*`, `backend/.env`, `backend/keys/` | — |

### Synthèse du catalogue

| Statut | Nombre |
|---|---|
| ✅ Réalisé | 25 |
| ⚠️ Partiel | 11 |
| ❌ Non réalisé | 4 |
| ⏳ Relève de `infra/` | 11 |
| 🔧 Hors code | 4 |
| **Total hors MOB** | **55** |

Les 9 contrôles MOB sont évalués en 8 thèmes : 2 réalisés, 6 non réalisés.

---

## 2. MoU, tableau 14 — mesures de sécurité et de conformité

| Domaine | Mesure du MoU | Statut | Preuve |
|---|---|---|---|
| Authentification | Jetons signés RS256, clé privée confinée au service d'identité, mots de passe Argon2, jetons d'accès courts et renouvelables | ✅ | `backend/core/tokens.py` (RS256, 15 min / 7 j) ; clé privée lue par `config/settings.py` seulement, front limité à `JWT_PUBLIC_KEY` (`src/middleware.ts`) ; argon2id `core/crypto.py` ; rotation `accounts/services.refresh_session` |
| Autorisation | Contrôle d'accès par rôle et au niveau de l'objet ; moindre privilège | ✅ | `core/permissions.py` ; contrôles d'objet des services ; périmètre des auditeurs par invitation (`arbitrage/services.active_invitation`) ; demandes d'encadrement réservées à leurs destinataires ; dossiers TCO limités au porteur, au Jury (dossiers soumis) et à l'encadrement accepté (`tco/access.py`) ; tests `backend/arbitrage/tests/test_api.py`, `backend/tco/tests/test_api.py`, `backend/applications/tests/test_endorsements.py`, `tests/e2e/rbac.spec.ts`, `tests/e2e/moteur-arbitrage.spec.ts` |
| Transport | TLS obligatoire, en-têtes de sécurité, HSTS | ⏳ | HSTS et en-têtes des pages dans `next.config.ts` ; cookies `Secure` ; terminaison TLS et en-têtes `/api/` dans `infra/` |
| Données au repos | Chiffrement des volumes ; chiffrement applicatif des champs sensibles ; clés séparées des données | ⚠️ | Applicatif : pièces et photos, secrets TOTP, contacts des doléances en AES-256-GCM (`core/crypto.py`) ; numéros USSD hachés HMAC (`ussd/services.hash_msisdn`) ; clés hors base, lisibles par fichier (`<NOM>_FILE`). Volumes : ⏳ `infra/` |
| Traçabilité | Journal d'audit en ajout seul, empreintes chaînées, horodatage serveur | ✅ | `core/audit.py`, `core/models.AuditLog` ; `GET /api/v1/admin/audit/verify` ; horodatage serveur ; heure serveur retenue pour la collecte (`collecte/services._sync_one`) ; versions, signatures, commentaires et décisions des dossiers TCO en ajout seul imposé par déclencheurs PostgreSQL (`tco/migrations/0002_append_only.py`), empreinte SHA-256 recalculée à la soumission. journal d'audit également protégé en base : déclencheur PostgreSQL `audit_logs_no_update_delete` (`core/migrations/0003_audit_log_append_only.py`) refusant toute modification ou suppression |
| Code et dépendances | Revue obligatoire, analyse statique, veille sur les dépendances | ⚠️ | `ruff` avec règles de sécurité `S` (`backend/pyproject.toml`), ESLint, modèle de revue ; veille : `npm audit`, Trivy (CI en cours de réécriture) ; pas d'audit des dépendances Python |
| Sauvegardes | Quotidienne, chiffrée, externalisée ; restauration testée chaque trimestre ; perte max. 24 h, reprise en 8 h | ⏳ | `infra/` (pgBackRest, réplique des objets) ; vérifications applicatives après restauration : guide §6.2 ; export de réversibilité complémentaire `manage.py export_data` |
| Tests d'intrusion | Test indépendant avant la production, puis chaque année | 🔧 | À commander ; aucun rapport dans le dépôt |
| Données personnelles | Minimisation, information et consentement, droits d'accès et de rectification, durée de conservation documentée | ⚠️ | Minimisation : numéro USSD jamais stocké, contact des doléances chiffré et jamais renvoyé, index public réduit (`arbitrage/api.public_decision_json`), suivi de doléance sans description, Sentry sans données personnelles, journal des doléances sans IP ni contact. Consentement : `informedConsent` obligatoire pour chaque formulaire de collecte (`collecte/engine.check_submission`, MoU ch. 26). Accès : `GET /auth/me`. **Manquent** : rectification du profil par l'utilisateur, politique de conservation et purge automatique |
| Signalement | Canal indépendant, anonymat, chiffrement de bout en bout, protection contre les représailles | ⏳ | Hors de ce code : instance GlobaLeaks isolée (MoU §14.1, rôle `globaleaks` dans `infra/`) ; les doléances de `backend/doleances/` sont un mécanisme distinct, non destiné aux signalements de corruption |

---

## 3. MoU, tableau 15 — engagements de consolidation

| Constat des audits | Engagement | Statut | Preuve de levée disponible |
|---|---|---|---|
| Vulnérabilités exploitables sans authentification côté serveur | Correction des quatre points, tests de non-régression, fermeture du canal d'envoi défectueux | ⚠️ | Réécriture de l'API en Django avec authentification par défaut (`core/views.ApiView`) et routes publiques explicites ; tests d'API par application (`backend/*/tests/`). Le **contre-audit technique** prévu comme preuve n'est pas dans le dépôt |
| Données non persistantes, absence de sauvegarde | Volumes persistants, sauvegarde quotidienne chiffrée et externalisée, test de restauration | ⏳ | `infra/` ; procès-verbal de restauration à produire (guide §6.2) |
| Couche de démonstration active, repli administrateur | Désactivation et suppression ; indicateurs d'impact codés en dur retirés ou branchés sur l'API | ✅ | Données de démonstration isolées dans une commande explicite (`manage.py seed_demo`) et réversible (`--reset-demo`) ; aucun compte ni repli codé en dur dans l'API ; indicateurs publics calculés en base (`guichets/services.get_public_home_stats`), indicateurs du MoU calculés (`arbitrage/services.dashboard`) |
| Intégration interface / services non engagée | Contrat OpenAPI unique ; référentiels communs des guichets et des rôles ; passerelle API | ✅ | `GET /api/docs/openapi.json` (test `core/tests/test_openapi.py`) consommé par le front et l'application ; rôles uniques `core/enums.RoleName` ; passerelle : `/api/v1` même origine (`next.config.ts`, Nginx) ; parcours de bout en bout : `tests/e2e/*.spec.ts`, `mobile/integration_live/live_sync_test.dart` |
| Travaux dispersés sur des branches longues | Branche principale protégée, fusion hebdomadaire, revue obligatoire | 🔧 | Paramétrage du dépôt distant |
| Chaîne documentaire incomplète | Entité Document adossée au stockage objet, adresses signées, contrôle du type réel, analyse antivirale, accusé de réception | ✅ | `documents/models.Document`, `core/storage.py`, liens signés 15 min, `documents/tasks.scan_document` (ClamAV), réponse 201 avec métadonnées et statut d'analyse ; tests `backend/documents/tests/test_documents.py`, `tests/e2e/document-security.spec.ts` |
| Rôles absents du service d'identité | Référentiel des rôles aligné sur la section 3.1 du Cahier | ✅ | `SME`, `PRINCIPAL`, `REGULATOR`, `AUDITOR`, `FIELD_SURVEYOR` dans `core/enums.RoleName` et `core/permissions.ROLE_PERMISSIONS` ; espaces du MoU tableau 13 (`src/lib/role-routes.ts`) ; matrice testée par `backend/arbitrage/tests/test_api.py` |
| Formulaires sans protection anti-robot | Protection anti-robot et limitation de débit | ✅ | ALTCHA (`core/altcha.py`) sur inscription, mot de passe oublié et doléances anonymes ; limites par IP (`core/ratelimit.py`) ; test automatisé `backend/doleances/tests/test_api.py` |
| Couverture de tests d'environ 60 % | Portée à 80 % au moins sur les composants critiques | ⚠️ | `pytest-cov` configuré (`backend/pyproject.toml`) ; **aucun rapport de couverture produit** dans le dépôt ni dans la CI |
| Livrables de conception non formalisés | Système de conception et maquettes de référence | 🔧 | Hors de ce dépôt |

### Décision : pas de preuve de travail sur la connexion

L'engagement « protection anti-robot » est appliqué aux formulaires publics
qui créent des données ou déclenchent des envois (inscription, mot de passe
oublié, doléance anonyme). La connexion n'exige pas de preuve de travail
(`accounts/api.LoginView`, commentaire dans le code) : elle est protégée par
une **limite de 5 tentatives par minute et par IP** et par le **verrouillage
du compte après 5 échecs** (30 minutes, alerte e-mail), et doit rester
utilisable sans calcul par l'application mobile des brigades. Une preuve de
travail sur la connexion n'apporterait qu'un coût de calcul marginal à un
attaquant déjà limité par ces deux mécanismes.

---

## 4. Priorités recommandées

1. Imposer la MFA aux rôles ADMIN et REGULATOR (AUTH-02).
2. Exiger la vérification de l'e-mail avant la première connexion.
3. Corriger la réécriture de `X-Forwarded-For` dans Nginx (limites par IP et journal d'audit).
4. Ancrer quotidiennement la dernière ligne du journal d'audit hors plateforme, et retirer au rôle PostgreSQL applicatif les droits `UPDATE`/`DELETE` sur `audit_logs`.
5. Produire le rapport de couverture et ajouter l'audit des dépendances Python à la CI.
6. Épinglage de certificat, obfuscation et signature release de l'application mobile.
7. Élévation administrateur *just-in-time* (AUTH-11) et révocation des jetons d'accès.
8. Commander le test d'intrusion indépendant avant la mise en production.
