# 4. Sécurité

Ce chapitre décrit comment chaque mesure est réalisée dans le code. La
correspondance contrôle par contrôle (catalogue de 64 contrôles, MoU
tableaux 14 et 15) est dans la
[matrice de conformité](../security/security-controls-mapping.md) ; les
mesures d'infrastructure (TLS, pare-feu applicatif, réseau privé, sauvegardes)
relèvent de `infra/` (voir [`infra/README.md`](../../infra/README.md)).

## 4.1 Identité et sessions

### Jetons

`backend/core/tokens.py` : JWT signés **RS256** (PyJWT). La clé privée
(`JWT_PRIVATE_KEY`, fichier `backend/keys/jwt_private.pem` en développement)
n'existe que dans l'API Django ; le front Next.js ne détient que la clé
publique (`JWT_PUBLIC_KEY`) et ne peut donc pas émettre de jeton (MoU
tableau 14 : « clé privée confinée au service d'identité »).

| Jeton | Audience | Durée | Contenu |
|---|---|---|---|
| Accès | `gcl-platform-api` | 15 min (`JWT_ACCESS_TTL_MINUTES`) | `sub`, `roles`, `guichetScopes`, `mfaVerified`, `clientType` |
| Rafraîchissement | `gcl-platform-refresh` | 7 jours (`JWT_REFRESH_TTL_DAYS`) | `sub`, `family`, `jti` |
| Téléchargement | `gcl-platform-download` | 15 min | `sub`, `documentId`, `jti` |

Émetteur `gcl-platform` ; audience, émetteur, algorithme et expiration sont
vérifiés à chaque décodage. Les jetons ne portent pas d'identifiant de clé
(`kid`) : une seule paire est valide à la fois (conséquences au §6.5).

### Transport du jeton

- Les jetons ne sont **renvoyés que sous forme de cookies** (`core/cookies.py`) :
  `HttpOnly`, `SameSite=Strict`, `Path=/`, et en production (`COOKIE_SECURE=true`)
  `Secure` avec préfixe `__Host-` (`__Host-gcl_access_token`,
  `__Host-gcl_refresh_token`). Aucune réponse ne contient le jeton dans son corps.
- L'authentification (`core/authentication.py`) lit le cookie d'accès, et
  **seulement en son absence** l'en-tête `Authorization: Bearer`.
- `POST /auth/refresh` et `POST /auth/logout` ne lisent le jeton de
  rafraîchissement **que dans le cookie** : un client natif doit donc tenir un
  magasin de cookies (c'est ce que fait l'application Flutter).

### Connexion

`accounts/services.login_user` :

- mot de passe haché **argon2id** (19 Mio, t=2, p=1, `core/crypto.py`) ;
  politique : 12 à 128 caractères, minuscule, majuscule, chiffre, caractère
  spécial (`core/validators.PasswordField`) ;
- anti-énumération : pour un e-mail inconnu, vérification d'un hachage factice
  (temps de réponse constant) et même message « Identifiants invalides » ;
- **5 échecs consécutifs → compte verrouillé** 30 min
  (`ACCOUNT_LOCKOUT_MINUTES`), réponse 423, e-mail d'alerte, audit
  `user.locked` ; le compteur est écrit hors de la transaction de la requête
  pour survivre à la réponse 401 ;
- comptes `DISABLED` ou expirés (`expires_at`, 365 jours par défaut à
  l'inscription, `ACCOUNT_DEFAULT_EXPIRY_DAYS`) refusés ;
- **MFA TOTP** (PyOTP, fenêtre ±1 pas) si activée : sans `mfaCode`, réponse 401
  `MFA_REQUIRED` ; un code faux compte comme un échec ; secret stocké chiffré
  AES-256-GCM. La MFA est **obligatoire** pour les rôles internes de l'Incubateur
  (`FOLLOWUP_OFFICER`, `PME_OFFICER`, `JURY_OFFICER`) et pour toute route du module
  `finance` (rôles financiers, coordination, auditeur, partenaires) depuis le dossier
  v3.1 : un titulaire sans MFA activée reçoit 403 `MFA_REQUIRED` à chaque appel
  (`core/internal_access.py`, `finance/access.py`, état relu en base) et l'écran
  d'activation remplace l'espace (`InternalMfaGate`, `FinanceMfaGate`) ; le KYU l'impose
  aux étudiants ; elle reste **facultative** pour les autres rôles, y compris ADMIN ;
- nouvel appareil (empreinte IP + user-agent inconnue sur 90 jours, Redis) →
  e-mail d'alerte ;
- limite de débit : **5 requêtes/min par IP** sur `POST /auth/login`.

**Pas de preuve de travail sur la connexion** (décision) : la connexion est
protégée par la limite par IP et le verrouillage de compte, et doit rester
utilisable par l'application mobile sans friction. La preuve de travail ALTCHA
protège les formulaires publics qui créent des données ou envoient des
e-mails (§4.4).

### Rafraîchissement et révocation

`accounts/services.refresh_session` : chaque jeton de rafraîchissement est
enregistré (`refresh_tokens`, hash SHA-256) ; un rafraîchissement le révoque et
en émet un nouveau dans la même `family` (rotation obligatoire). La
**réutilisation d'un jeton déjà consommé révoque toute la famille** (vol de
session présumé, audit `auth.refresh_token_reuse_detected`). Un verrou de ligne
empêche deux rafraîchissements concurrents du même jeton de réussir tous deux.
Le compte doit être `ACTIVE`.

Déconnexion : révocation du jeton de rafraîchissement courant et expiration
des cookies. Changement ou réinitialisation de mot de passe : révocation de
tous les jetons de rafraîchissement de l'utilisateur. **Le jeton d'accès, sans
état, reste valable jusqu'à son expiration (15 min au plus)** ; de même, un
changement de rôle ou un passage à `DISABLED` ne prend effet sur les jetons
d'accès déjà émis qu'à leur expiration.

### Inscription et mot de passe oublié

- `POST /auth/register` : rôles auto-inscriptibles seulement, compte
  `PENDING_VERIFICATION` jusqu'à la vérification de l'e-mail (jeton opaque
  24 h, seul son hash est stocké), ALTCHA exigé, 10 requêtes/min/IP.
  **La connexion n'exige pas la vérification** : une connexion réussie fait
  passer le compte `ACTIVE` (`accounts/services._on_successful_login`),
  **sauf pour les étudiants KYU** : 403 `EMAIL_NOT_VERIFIED` tant que l'e-mail
  n'est pas confirmé, et la connexion n'active jamais leur compte (§8.3).
- `POST /kyu/inscription` (étudiants) : même contrôle de mot de passe, ALTCHA,
  acceptation de la politique de données, téléphone obligatoire, 10
  requêtes/min/IP, et au plus `SEUIL_INSCRIPTIONS` (3) comptes par heure et par
  IP **et** par appareil (`X-Device-Id`). Les **domaines d'e-mail jetables**
  sont refusés dès la saisie (`GET /kyu/verification-email`) et à
  l'inscription (400 `DISPOSABLE_EMAIL`), d'après la liste locale
  `backend/kyu/data/disposable_email_domains.txt` (sous-domaines compris).
- **Mots de passe compromis** : pour **toutes** les inscriptions et tous les
  changements ou réinitialisations de mot de passe, `core.validators.PasswordField`
  refuse, en plus de la règle des 12 caractères et 4 classes, tout mot de passe
  présent (sans tenir compte de la casse) dans la liste locale
  `backend/core/data/compromised_passwords.txt.gz` (100 000 mots de passe les
  plus répandus, liste NCSC) ; aucun service externe n'est interrogé.
- **Consentement** : toute inscription (`POST /auth/register`, y compris par
  invitation, et `POST /kyu/inscription`) exige `acceptTerms: true` (case non
  pré-cochée) ; sinon 400 et aucun compte n'est créé. Chaque acceptation est
  journalisée en ajout seul dans `user_consents` avec la version des textes, la date
  et une empreinte HMAC de l'IP (§11.8).
- `POST /auth/password-reset/request` : réponse identique que le compte existe
  ou non, jeton opaque à usage unique de 15 min, ALTCHA exigé, 5 requêtes/min/IP.
- **Invitations à rejoindre la plateforme** (encadreur, responsable de centre
  de recherche ; `backend/research/services.py`) : jeton opaque
  (`core.crypto.generate_opaque_token`) dont **seule l'empreinte SHA-256** est
  stockée (`platform_invitations.token_hash`, unique), **usage unique**
  (acceptée ou révoquée, l'invitation ne sert plus ; remplacer un choix dans le
  brouillon la révoque), **expiration à 30 jours**. Le jeton brut ne part que
  par e-mail. `GET /invitations/{token}` (public, 20 requêtes/min/IP) ne
  renvoie qu'une adresse masquée (`j***@domaine`) et répond 404 de façon
  identique pour un jeton inconnu, expiré, révoqué ou déjà utilisé.
  L'inscription par invitation (`POST /auth/register` avec `invitationToken`)
  impose le rôle de l'invitation et exige l'adresse invitée (400 sinon) ; le
  compte est actif d'emblée, la possession du lien valant vérification de
  l'adresse. Un compte existant n'accepte qu'une invitation adressée à son
  propre e-mail (403 sinon).

## 4.2 Protection contre la falsification de requête (CSRF)

Aucun middleware CSRF Django n'est actif (pas de session Django). La
protection repose sur : cookies `SameSite=Strict` (jamais envoyés par une
navigation ou un formulaire initié depuis un autre site), API servie sur la
même origine que le front, corps JSON (`application/json` n'est pas un type
qu'un formulaire HTML peut émettre). Les seules routes acceptant un corps de
formulaire sont le callback USSD (authentifié par signature, sans cookie) et
les téléversements multipart, qui exigent le cookie `SameSite=Strict`.

## 4.3 Contrôle d'accès

- **RBAC en refus par défaut** (audit du 9 novembre 2026, §4.12) :
  `core/permissions.ROLE_PERMISSIONS`, matrice unique, sans héritage. Chaque
  vue **déclare** son accès (`public = True` ou `required_permission`) ; une
  méthode non déclarée est refusée à tous par `DeclaredAccess`, classe de
  permission par défaut de DRF. La déclaration est vérifiée avant toute logique
  métier ; le test `core/tests/test_access_policy.py` échoue si une route n'en a
  pas. Inventaire : `core/access_registry.py`.
- **Contrôle d'objet (anti-BOLA)** dans les services : propriété
  (`assert_ownership`), autorité sur le guichet (`can_access_guichet`),
  périmètre du moteur (`arbitrage/services.can_read_entity` : lecteur global,
  propriétaire, ou auditeur sous invitation active). Une entité, évaluation,
  décision ou campagne hors périmètre répond **404**.
- **Encadrement des mémoires** (`applications/endorsements._responder_filter`) :
  un professeur ne voit que les demandes qui le désignent comme encadreur, un
  membre de centre que celles adressées à ses centres ; toute autre demande
  répond **404**, y compris pour la décision. Le résumé de candidature transmis
  exclut les coordonnées du candidat. La recherche d'encadreurs
  (`GET /encadreurs`) ne renvoie **jamais d'adresse e-mail** (nom, titre,
  organisation, département seulement) et celle des centres ne liste que les
  centres vérifiés ; les e-mails des membres d'un centre ne sont renvoyés qu'à
  l'administration.
- **Calculateurs TCO** (`tco/access.can_view`) : le porteur voit ses dossiers ;
  le Jury et l'administration ne voient que les dossiers soumis, en correction
  ou acceptés ; l'encadrement, ceux rattachés à une candidature qu'il a
  acceptée. Hors périmètre : **404**. Les versions, signatures, commentaires et
  décisions sont en ajout seul imposé par déclencheur PostgreSQL (§9.3) ; la
  vérification publique par empreinte ne révèle ni hypothèses ni résultats.
- **Suivi des boursiers** (`followup/access.py`, chapitre 12) : un professeur ne voit
  que les dossiers dont il est l'encadreur retenu, un centre ceux qu'il accueille, une
  entreprise ceux qu'elle finance ou dont son compte est le tuteur ; un dossier en
  préparation n'est visible que du Programme ; hors périmètre : **404**. Les montants
  de la bourse sont **retirés de la réponse** (pas seulement masqués) pour l'encadreur,
  le centre et un tuteur non financeur ; la convention et les preuves de versement ne
  leur sont pas téléchargeables. Versions, avis, décisions, versements et historique
  sont en ajout seul imposé par déclencheur PostgreSQL (`followup/0002_append_only`) ;
  une erreur de versement se corrige par une contre-passation motivée.
- **Tableaux de bord internes** (chapitre 13) : vues héritant de
  `InternalApiView` (MFA obligatoire) ; un responsable du suivi attitré à un projet
  (`FollowUp.officer`) est seul, avec l'administration, à en valider les tranches ;
  personne ne valide ce qu'il a déposé ou préparé (clôtures d'étapes et dossiers
  d'Attestation GCL : 403 `SEPARATION_DES_TACHES` ; préparateur d'un PV de jury non
  signataire) ; un membre de jury n'accède aux dossiers qu'après accusé de réception,
  engagement de confidentialité et déclaration de conflits (403 sinon), un conflit
  déclaré le retire du dossier ; annuaire et fiches réservés aux fonctions du suivi,
  indicateurs agrégés.
- **Transparence financière** (chapitre 14, `finance/access.py`) : permission du
  rôle, puis périmètre objet par objet (chef de projet : ses projets ; partenaire :
  les conventions de son organisation ; auditeur : sa fenêtre d'accès), puis MFA ;
  affectations, adhésions et fenêtres relues à chaque requête (révocation immédiate).
  **Séparation des tâches** imposée par `finance/services.py` : un même utilisateur
  n'engage, ne valide et ne paie jamais la même dépense (403 `SEPARATION_OF_DUTIES`) ;
  pièce justificative, double signature avec celle de la direction au-delà du seuil,
  mise en concurrence, plafond d'espèces, disponibilité budgétaire et déclaration de
  conflit d'intérêts sont des contrôles **bloquants**, chaque refus étant journalisé
  après l'annulation de la transaction. L'administrateur technique n'a aucun droit de
  saisie, de validation ou de paiement (`finance:access-manage` seulement). L'espace
  partenaire ne contient aucune donnée personnelle. Journal financier chaîné par HMAC
  et vérifiable (`verify_finance_journal`) ; tables financières en ajout seul.
- **Séparation des pouvoirs du moteur** : une entité ne note jamais sa propre
  IIAC ; l'IAC n'est jamais saisi ; seule l'administration ou l'ARSP invite un
  auditeur, qui ne peut auditer sa propre entité ; seul l'ADMIN active l'index
  public (chapitre 7).
- **Guichet à dispositions particulières** (`is_sensitive`, GCL-DSEC) : depuis le
  18 octobre 2026, il est présenté publiquement (`guichets.services.visible_guichets`
  ne filtre plus que le statut `ACTIVE`), mais aucune candidature ni problématique
  n'y est créée en ligne (404), ses problématiques sont exclues du catalogue public
  (`problems.services.published_problems_queryset`) et ses compteurs publics valent
  zéro (`_public_counts`). Tout nouveau point de lecture de guichets doit partir de
  `visible_guichets`, et tout catalogue de problématiques de
  `published_problems_queryset`.
- **Verrou anonyme** (`problems/anonymity.py`) : toute sortie destinée au public,
  aux candidats, à l'encadrement, aux détenteurs et aux laboratoires affiche
  « Entreprise confidentielle » sans identifiant de l'entreprise ni du déposant des
  pièces ; seuls le propriétaire, l'administration et les référents du guichet voient
  le nom. L'encadreur et le centre d'un candidat retenu y accèdent après un engagement
  signé, chaque consultation étant enregistrée nominativement (ajout seul, §11.7).
- **Guichet international** (`technologies/services.py`) : un détenteur ne voit que
  ses fiches (404 sinon) ; aucun échange détaillé (fiche, pièces, licence) sans
  signature de la version **en vigueur** de l'accord de confidentialité (403) ; les
  accords sont immuables et leurs signatures en ajout seul (§11.6).
- **Formulaires publics** : administration réservée à `contact:manage` ; les
  accusés de réception ne reprennent jamais le texte saisi (pas de relais de
  courriels) ; l'inscription à la lettre d'information répond de la même façon
  quel que soit l'état de l'adresse (pas d'énumération) ; les liens de confirmation
  et de téléchargement sont signés et datés (§11.3).
- **Pièces** : accès au propriétaire, à l'ADMIN, aux documents `PUBLIC`, et,
  par délégation (`arbitrage/services.can_read_arbitrage_document`), à
  quiconque peut lire l'entité à laquelle la pièce est rattachée (document de décision,
  justificatif de note, preuve RSE, rapport d'audit).
- **KYU** : un étudiant au dossier non validé n'atteint que le parcours KYU
  (403 `KYU_PENDING` ailleurs, état mis en cache dans Redis) ; un compte révoqué
  perd immédiatement toutes ses sessions. Les pièces KYU ne sont visibles que
  du détenteur du verrou du dossier et des superviseurs, jamais de
  l'administrateur ; un agent ne traite pas son propre dossier ni un dossier
  pour lequel il a déclaré un conflit d'intérêts (§8.6, §8.7).

### Clé de sécurité des agents KYU (WebAuthn)

Les vérificateurs et superviseurs KYU (KYU-SEC-05) s'authentifient en deux
temps : mot de passe (et TOTP s'il est activé) puis **clé de sécurité
physique** présentée à chaque session (`kyu/webauthn_auth.py`, py_webauthn
3.0.1). Le défi est lié à la session (famille du jeton de rafraîchissement) et
la vérification vaut 12 h (`KYU_WEBAUTHN_SESSION_HOURS`) ; `rpId` et origine
sont fixés par `KYU_WEBAUTHN_RP_ID` et `KYU_WEBAUTHN_ORIGIN`. Par défaut, seuls
les authentificateurs « cross-platform » sont demandés et un authentificateur
« platform » est refusé (`KYU_WEBAUTHN_CROSS_PLATFORM_ONLY`) ; l'attestation
« none » rend ce contrôle déclaratif. Ajouter une clé exige une session déjà
vérifiée ; une clé perdue est retirée par l'administrateur. Le rôle lui-même
n'est actif qu'une fois approuvé par un autre superviseur (`KyuRoleApproval`),
de sorte qu'un administrateur ne peut pas s'ouvrir seul l'accès aux pièces.
Les étudiants KYU enrôlent obligatoirement une application TOTP avant
l'étape 2 et la ressaisissent à la soumission ; le SMS ne sert jamais de
second facteur.

## 4.4 Anti-robot et limites de débit

### ALTCHA

`backend/core/altcha.py` : preuve de travail auto-hébergée (MoU tableau 15 :
« protection anti-robot ») : défi signé HMAC-SHA256 (`ALTCHA_HMAC_KEY`),
`maxnumber` 50 000, validité 10 min, **usage unique** (empreinte gardée dans
Redis). Aucun service tiers, aucun cookie. Défi : `GET /api/v1/anti-robot/defi`
(60/min/IP). Exigé sur :

| Route | Condition |
|---|---|
| `POST /auth/register` | toujours (si `ALTCHA_ENABLED`) |
| `POST /auth/password-reset/request` | toujours |
| `POST /doleances` (Baromètre citoyen, « Faire entendre votre voix ») | dépôt anonyme ; pas pour une brigade authentifiée |
| `POST /kyu/inscription` | toujours |
| `POST /contact/messages`, `POST /formulaires/<slug>`, `POST /formulaires/newsletter`, `POST /formulaires/evenements/<id>/invitation` | toujours ; s'ajoutent un champ piège (`website` : s'il est rempli, succès simulé sans enregistrement ni envoi) et la limite globale de 20 dépôts par heure et par IP (§11.3) |

`ALTCHA_ENABLED=false` désactive la vérification (tests, recette interne) ;
à ne jamais faire en production.

### Limites de débit

`backend/core/ratelimit.py` : fenêtre fixe dans Redis, clé
`ratelimit:user:<id>` pour une session, `ratelimit:anon:<ip>:<chemin>` sinon ;
réponse 429 `RATE_LIMITED`.

| Portée | Limite | Où |
|---|---|---|
| Utilisateur authentifié, toute route, **refus 401/403 compris** | 50 / 60 s (réglable par `RATE_LIMIT_USER_PER_MINUTE` ; ne la relever que pour une recette automatisée) | `core/throttling.UserRateThrottle` (`DEFAULT_THROTTLE_RATES["user"]`) |
| Tout le trafic anonyme d'une IP, toute route | 240 / 60 s (1000 en développement ; `RATE_LIMIT_ANON_PER_MINUTE`), en plus des limites par route ci-dessous | `core/throttling.AnonRateThrottle` (`DEFAULT_THROTTLE_RATES["anon"]`) |
| Détection d'énumération (401/403/404 de l'API) | au-delà de 150 refus par compte ou 400 par IP en 10 min : événement `security.enumeration_suspected` et blocage 15 min (429) | `core/throttling.EnumerationGuardMiddleware` |
| Reverse proxy Nginx, par IP | API 20 req/s (rafale 60), front 30 req/s (rafale 120), 40 connexions simultanées | `infra/vps-mono/provision.sh` (`/etc/nginx/conf.d/gcl-limits.conf`) |
| `POST /collecte/photos`, `POST /collecte/synchronisation` | 600 / 60 s par utilisateur, compteur distinct de la limite générale | `collecte/api.SYNC_RATE_LIMIT` |
| `POST /auth/login` | 5 / 60 s par IP | `accounts/api.py` |
| `POST /auth/register` | 10 / 60 s par IP | idem |
| `POST /auth/password-reset/request` | 5 / 60 s par IP | idem |
| `POST /auth/refresh` | 30 / 60 s par IP | idem |
| `POST /doleances` anonyme (signalement du Baromètre citoyen) | 5 / 600 s par IP ; corps de plus de 10 Mo refusé (413) avant lecture | `doleances/api.PUBLIC_SUBMIT_LIMIT` |
| `GET /appels-d-offres/<id>/dossier` | 30 / 60 s par IP | `appels_offres/api.PublicDossierView` |
| Lectures publiques (guichets, index, vérification, suivi d'un signalement du Baromètre, publications de la page Appels d'offres…) | 60 à 120 / 60 s par IP | vues concernées |
| `GET /documents/download` (jeton signé) | 30 / 60 s par IP | `documents/api.py` |
| `GET /guichets/<id>/ressources/<id>/telechargement` (ressource PUBLIC) | 30 / 60 s par IP et par ressource | `guichets/api.GuichetResourceDownloadView` |
| `POST /auth/verify-email`, `POST /auth/password-reset/confirm` | 10 / 60 s par IP | `accounts/api.py` |
| `POST /ussd/callback` | 600 / 60 s par IP | `ussd/api.CALLBACK_LIMIT` |
| `GET /encadreurs`, `GET /centres-recherche` (recherche) | 40 / 60 s par utilisateur | `research/api.SEARCH_RATE_LIMIT` |
| `GET /invitations/<jeton>` | 20 / 60 s par IP | `research/api.InvitationView` |
| Formulaires publics (contact, demandes, abonnement, demande d'invitation ; depuis le 19 novembre 2026, demandes partenaires et acheteurs Elle Fournit et candidatures de la page Carrières, qui passent par `guard_public_submission`) | 5 / 600 s par IP et par route, plus 20 / 3 600 s par IP tous formulaires confondus (clé `contact-forms:<ip>`, y compris pour une session) | `contact/api.PUBLIC_SUBMIT_LIMIT`, `contact/services.GLOBAL_SUBMIT_LIMIT` |
| Confirmation et désinscription de la lettre d'information | 20 / 600 s par IP | `contact/api.PUBLIC_TOKEN_LIMIT` |
| Téléchargement du Pack Maturité (lien signé) ; lecture d'un événement ouvert aux invitations | 30 / 60 s ; 60 / 60 s par IP | `contact/api.py` |
| `GET /evenements`, `GET /evenements/<id>` | 120 / 60 s par IP | `projects/events_api.PUBLIC_READ_LIMIT` |
| `POST /tco/calcul` (aperçu) | 120 / 60 s par utilisateur | `tco/api.CALC_LIMIT` |
| `GET /tco/verification/<empreinte>` | 60 / 60 s par IP | `tco/api.PUBLIC_LIMIT` |
| `GET /arbitrage/verification/<numero>` et sa synthèse | 30 / 60 s par IP | `arbitrage/api.VERIFY_LIMIT` |
| `GET /classeurs/verification/<id>` | 30 / 60 s par IP (`CLASSEURS_VERIFICATIONS_PAR_MINUTE`) | `classeurs/api.VerificationView` |
| `POST /formulaires/sollicitation-suspecte` | Limites des formulaires publics ci-dessus | `contact/sollicitations_api.py` |
| `POST /kyu/inscription` | 10 / 60 s par IP, plus `SEUIL_INSCRIPTIONS` (3) comptes par heure par IP et par appareil | `kyu/api_applicant.py`, `kyu.services` |
| `POST /kyu/inscription/renvoi-lien` | 5 / 60 s par IP | idem |
| Référentiels publics du KYU, contrôle d'e-mail jetable | 60 à 120 / 60 s par IP | idem |
| Téléversement KYU (ouverture, morceaux, état, finalisation) | 600 / 60 s par utilisateur, un compteur par route, distinct de la limite générale | `kyu/api_applicant.UPLOAD_RATE_LIMIT` |
| Code SMS du KYU | 1 envoi / 60 s, 5 / heure, 5 essais par code | `kyu/otp.py` |

Particularités à connaître :

- une vue qui déclare sa propre limite authentifiée (synchronisation de la
  collecte, téléversement KYU) a son propre compteur
  (`ratelimit:user:<id>:<vue>`, `core/views.py`) : elle n'épuise pas la limite
  générale de 50/min de l'utilisateur ;
- la clé anonyme inclut le chemin complet : pour les routes dont l'URL porte
  un paramètre (`/doleances/suivi/<code>`, `/arbitrage/verification/<hash>`),
  la limite s'applique par valeur et non globalement ; l'espace des codes de
  suivi (31⁸) rend l'énumération impraticable, mais une limite Nginx globale
  reste recommandée ;
- l'IP retenue est la première de `X-Forwarded-For` (`core/middleware.py`) :
  Nginx **doit** réécrire cet en-tête, sinon la limite par IP est contournable.

## 4.5 Pièces justificatives et photos

Chaîne de `core/storage.store_encrypted_document`, puis
`documents/tasks.scan_document` (MoU tableau 15 : « entité Document adossée au
stockage objet, adresses signées, contrôle du type réel, analyse antivirale,
accusé de réception ») :

1. taille ≤ 50 Mo (8 Mo pour une photo de collecte) ;
2. **type MIME détecté sur le contenu** (`filetype`), jamais sur l'extension ;
   liste blanche : PDF, JPEG, PNG, DOCX, ZIP (JPEG/PNG seuls pour la collecte) ;
3. **neutralisation** : images ré-encodées par Pillow (métadonnées EXIF
   supprimées), PDF reconstruits page par page par pypdf (scripts, pièces
   jointes et métadonnées écartés) ; DOCX et ZIP ne sont pas neutralisés ;
4. empreinte SHA-256 du contenu neutralisé ;
5. **chiffrement AES-256-GCM** (IV aléatoire de 96 bits par objet) puis envoi
   au stockage objet sous une clé `<propriétaire>/<uuid>` ; le nom d'origine
   n'est qu'une métadonnée ;
6. après validation de la transaction, **analyse ClamAV** (tâche Celery) ;
   tant que le verdict n'est pas rendu (`PENDING`), la pièce ne peut être ni
   téléchargée ni rattachée à un dossier ; `INFECTED` → objet supprimé.

Téléchargement : `GET /documents/<id>/download-link` vérifie l'accès et rend
une URL `/api/v1/documents/download?token=…` valable 15 min, liée au document
et à l'utilisateur ; au téléchargement, l'accès est **revérifié en base** avant
déchiffrement, et l'événement est journalisé.

Exception unique au jeton signé : une **ressource de guichet** dont le
document est PUBLIC et sain se télécharge sans session par
`GET /guichets/<id>/ressources/<id>/telechargement` (guichet ACTIVE non
sensible, 404 dans tous les autres cas ; `Content-Disposition: attachment`
avec le nom d'origine, `X-Content-Type-Options: nosniff`). Seul un appelant
`guichet:manage` peut téléverser un document en confidentialité PUBLIC
(`documents/api.DocumentUploadView`).

`ANTIVIRUS_BACKEND=disabled` (développement) marque les pièces `NOT_SCANNED`,
jamais `CLEAN`, et `NOT_SCANNED` est téléchargeable : cette valeur ne doit
jamais être utilisée en production. Les documents de décision LSO générés par le serveur
sont marqués `NOT_SCANNED`.

Les pièces du KYU suivent une chaîne propre, plus stricte (§8.4) : antivirus
**avant** tout stockage (quarantaine chiffrée sinon), type réel comparé au type
annoncé, métadonnées et indices de retouche extraits avant neutralisation ;
elles ne sont jamais téléchargeables : les agents les voient re-rendues en JPEG
filigrané à leur nom (PDF par `pdftoppm`), sans cache, chaque consultation
étant journalisée.

## 4.6 Données sensibles au repos

| Donnée | Protection | Clé |
|---|---|---|
| Contenu des pièces et photos | AES-256-GCM, objet S3 | `FILE_ENCRYPTION_KEY` |
| Secret TOTP (`users.mfa_secret_encrypted`) | AES-256-GCM | `FILE_ENCRYPTION_KEY` |
| Contact d'un signalement du Baromètre citoyen (`grievances.contact_encrypted`) | AES-256-GCM, jamais renvoyé par l'API | `FILE_ENCRYPTION_KEY` |
| Photo d'un signalement du Baromètre citoyen (`grievances.photo`) | pièce chiffrée ; téléchargement réservé à `grievance:manage-all` (`ADMIN` seul), jamais à l'entreprise visée, journalisé | `FILE_ENCRYPTION_KEY` |
| Numéro de téléphone USSD | jamais stocké ; HMAC-SHA256 | `USSD_MSISDN_HASH_KEY` |
| Mots de passe | argon2id | - |
| Jetons de rafraîchissement, de vérification, de réinitialisation | SHA-256 seul en base | - |

Les secrets de configuration peuvent tous être fournis par fichier
(`<NOM>_FILE`, `config/settings.secret`), pour les secrets Docker / Ansible.

## 4.7 En-têtes et politique de contenu (front)

- `src/middleware.ts` : **CSP à nonce par requête**, `script-src 'self'
  'nonce-…' 'strict-dynamic'` sans `unsafe-inline` ni `unsafe-eval` en
  production ; `style-src` garde `'unsafe-inline'` (styles manipulés à
  l'exécution par des bibliothèques UI) ; `frame-src 'self' blob:` depuis le
  23 novembre 2026 (lecture à l'écran d'un PDF filigrané du module Documents,
  chargé en mémoire puis affiché par une adresse `blob:` locale, chapitre 27) ;
  `frame-ancestors 'none'`,
  `object-src 'none'`, `form-action 'self'`, `upgrade-insecure-requests`.
  Pré-requis : le nonce est écrit sur les en-têtes de requête et de réponse,
  et le layout racine est `force-dynamic`.
- `next.config.ts` : `X-Content-Type-Options`, `X-Frame-Options: DENY`,
  `Referrer-Policy`, `Permissions-Policy`, HSTS 2 ans avec `preload`,
  `Cache-Control: no-store` sur `/api/*`, `poweredByHeader: false`.
- Django n'ajoute pas d'en-têtes de sécurité (`SecurityMiddleware` n'est pas
  installé) : pour les réponses `/api/*` routées directement vers Django par
  Nginx, ces en-têtes doivent être posés par Nginx.

## 4.8 Traçabilité

- **Journal d'audit chaîné** (`core/audit.py`, table `audit_logs`, §3.7) :
  écriture sérialisée par `pg_advisory_xact_lock`, `entry_hash =
  HMAC-SHA256(AUDIT_LOG_SIGNING_KEY, prev_hash ‖ JSON canonique)`. Vérification :
  `GET /api/v1/admin/audit/verify` (§6.4). Actions journalisées : connexion,
  déconnexion, verrouillage, changement de mot de passe, MFA, rôles et statuts,
  pièces (dépôt, téléchargement, infection), candidatures, problématiques,
  articles, publications de la page Appels d'offres (`appel_offre.*`, alerte aux MPME comprise),
  et toutes les opérations du moteur, de la collecte et des signalements du Baromètre citoyen
  (dont chaque téléchargement de photo, `grievance.photo`).
- **Ajout seul imposé par la base** : un déclencheur PostgreSQL
  (`audit_logs_no_update_delete`, migration `core/0003`) rejette tout `UPDATE`
  ou `DELETE` sur `audit_logs`, y compris depuis l'application. La référence à
  l'utilisateur n'a pas de contrainte de clé étrangère : supprimer un compte ne
  modifie jamais une ligne du journal.
- **Journaux applicatifs** JSON (`core/logging.JsonFormatter`) : niveau,
  logger, message, horodatage, `correlationId`, `userId`. Les attributs passés
  en `extra=` ne sont **pas** repris par ce formateur.
- **Sentry** (optionnel, `SENTRY_DSN`) : `send_default_pii=False`, aucun corps
  de requête, pas de traces par défaut (`SENTRY_TRACES_SAMPLE_RATE=0`).
- Erreurs : enveloppe uniforme sans trace ni détail de validation
  (`core/errors.py`) ; chaque réponse porte `x-correlation-id`.

## 4.9 Callback USSD

Authentifié par signature, sans session : `HMAC-SHA256(USSD_CALLBACK_SECRET,
"<X-Ussd-Timestamp>.<corps brut>")`, comparaison en temps constant, fenêtre de
±300 s contre le rejeu, refus si le secret n'est pas configuré. Détails au
§7.8.1. La fenêtre de 5 minutes n'empêche pas le rejeu d'une requête capturée
à l'intérieur de cette fenêtre ; l'effet est borné par l'unicité du vote par
numéro et par campagne.

## 4.10 Application mobile

Base locale SQLCipher par enquêteur (clé de 256 bits dans le Keystore/Keychain),
cookies de session dans le stockage sécurisé, photos en BLOB chiffré, pas
d'import depuis la galerie, sauvegardes Android désactivées, position simulée
refusée, HTTP clair refusé en release. **Non faits** : épinglage de
certificat, obfuscation, détection root/jailbreak, attestation d'appareil,
signature release. Détail : `mobile/README.md`, section « Sécurité ».

## 4.11 Limites connues

| Limite | Conséquence | Piste |
|---|---|---|
| MFA facultative pour ADMIN, REGULATOR et les profils externes (obligatoire depuis le dossier v3.1 pour les rôles internes, financiers et les partenaires de la transparence) | Un mot de passe compromis suffit pour ces comptes | Imposer la MFA aux rôles d'administration et de décision (question ouverte pour l'administration sur les espaces internes, §13.6) |
| Vérification de l'e-mail non exigée à la connexion (hors étudiants KYU) | Un compte non étudiant peut être utilisé avec une adresse non vérifiée | Étendre la règle du KYU (`EMAIL_NOT_VERIFIED`) aux autres rôles |
| Élévation administrateur *just-in-time* non implémentée (`AdminElevation` sans route) | Le rôle ADMIN est permanent | Construire la double validation |
| Retrait de rôle non répercuté sur les jetons d'accès déjà émis (la déconnexion, le changement de mot de passe et la désactivation le sont, §4.12) | Jusqu'à 15 min avec l'ancien rôle | Appeler `core.revocation.revoke_user_tokens` au retrait d'un rôle |
| Journal d'audit signé : IP et agent utilisateur couverts par l'empreinte chaînée, donc hors purge de conservation (§4.12) | Conservation non bornée de ces deux colonnes | Archiver des segments scellés de la chaîne |
| Pas de rotation de clé à chaud (pas de `kid`, pas d'identifiant de clé de chiffrement) | Rotation = coupure des sessions ou re-chiffrement complet (§6.5) | Versionner les clés |
| Journal d'audit : un administrateur de base peut désactiver le déclencheur d'ajout seul | La troncature de la fin de chaîne n'est pas détectable sans ancre externe (§6.4) | Rôle PostgreSQL applicatif non propriétaire de la table, ancrage périodique externe de la dernière empreinte |
| Aucune tâche planifiée de désactivation des comptes expirés (les tâches existantes couvrent le KYU, le taux BCC, les formulaires publics, les rappels du suivi, du Parcours MPME et des jurys, la synchronisation comptable) | Comptes expirés non désactivés proactivement | Ajouter cette tâche au `beat_schedule` existant |
| Textes « projet » non validés : accord de confidentialité des détenteurs, engagement d'accès à l'identité d'un verrou anonyme | Leur valeur juridique dépend de leur validation par la direction | Publier la version validée (nouvelle version de l'accord depuis `/admin/accords-confidentialite` ; constante `UNDERTAKING_VERSION` de `problems/identity.py`) |
| DOCX/ZIP non neutralisés | Reposent sur ClamAV seul | Restreindre ou convertir |
| Permissions de modération par guichet (`*-review-scoped`) attribuées à aucun rôle | Pas de référent sectoriel possible | Ajouter un rôle ou les permissions |
| `ANTIVIRUS_BACKEND=disabled` rend les pièces utilisables sans analyse | Acceptable en développement seulement | Contrôle `manage.py check --deploy` (erreur `gcl.E001`) à exécuter à chaque déploiement |

## 4.12 Audit de sécurité du 9 novembre 2026 : mesures

Rapport : `docs/contenus/audits-2026-11-09/securite.txt` (findings F1 à F7).

### Politique d'accès déclarative en refus par défaut (F1)

`REST_FRAMEWORK["DEFAULT_PERMISSION_CLASSES"] = ["core.permissions.DeclaredAccess"]`.
Toute vue de l'API déclare qui peut l'appeler ; une méthode HTTP non déclarée
est refusée (401 sans session, 403 avec, même pour l'administration). Syntaxe,
documentée en tête de `backend/core/permissions.py` :

```python
public = True                                     # toutes les méthodes, sans session
required_permission = PUBLIC                      # idem
required_permission = AUTHENTICATED               # toute session (données propres : /auth/me, notifications)
required_permission = "finance:pay"               # une permission de ROLE_PERMISSIONS
required_permission = ("finance:read-all", "finance:read-own-project")  # l'une OU l'autre
required_permission = "role:ADMIN"                # un rôle (à éviter : préférer une permission)
required_permission = {"GET": PUBLIC, "POST": "problem:create-own"}     # par méthode ; une méthode absente est REFUSÉE
```

HEAD et OPTIONS suivent GET. La déclaration fixe le **plafond** (quels rôles
peuvent atteindre la fonction) ; les services gardent les contrôles fins
(propriété de l'objet, portées de guichet, fenêtres d'accès), avec une réponse
404 quand l'existence de l'objet ne doit pas être révélée. `AUTHENTICATED` est
réservé aux routes dont l'accès dépend d'une relation relue en base (membre d'un
jury, participant d'une conversation, rôle dans une communauté) : un commentaire
sur la vue indique où se fait le contrôle d'objet.

Contrôles automatiques :

- `core/tests/test_access_policy.py` : aucune route sans déclaration ; aucune
  permission déclarée inconnue de `ROLE_PERMISSIONS` ; sémantique du refus par
  défaut. Le contrôle de démarrage `gcl.W010` (`manage.py check`) liste aussi
  les routes non déclarées.
- `core/tests/test_authorization_matrix.py` : matrice générée depuis la
  configuration d'URL, un cas par route ; pour chaque méthode : anonyme → 401
  sur toute route non publique ; chaque rôle de `core.enums.RoleName` non admis
  par la déclaration → 403/404, jamais 2xx (tous les rôles rejoués sur les
  méthodes d'écriture, un échantillon tournant sur les lectures).
- `core/tests/test_authorization_effects.py` : refus inter-rôles des fonctions
  critiques avec corps valide, et relecture en base montrant l'objet inchangé.

**Portées de guichet (`guichetScopes`)** : `reporting:read-scoped` est recoupé
avec les guichets du jeton pour le détail d'un guichet (`GET /reporting/kpi?guichetId=`,
403 hors périmètre) ; `problem:review-scoped` et `application:review-scoped`
l'étaient déjà (`can_access_guichet`).

### Garde de rôle du front (F2) et redirections (F6)

`src/middleware.ts` vérifie la signature RS256 du cookie d'accès avec la clé
publique (`JWT_PUBLIC_KEY`) et lit les rôles **uniquement** dans le jeton ;
chaque espace protégé a ses rôles dans `src/lib/role-routes.ts` (`SPACE_ACCESS`),
un espace protégé sans entrée est refusé. Les rôles lus dans `/auth/me` ne
servent qu'au confort d'affichage. Les redirections partent de l'origine
publique (`APP_URL`, `src/lib/public-origin.ts`) ; Nginx ajoute
`absolute_redirect off` et ramène toute `Location` interne à un chemin relatif.

### Révocation des jetons d'accès (F3)

`core/revocation.py`, clés Redis expirant avec le dernier jeton visé :
`revoked:sid:<session>` (déconnexion, réutilisation d'un jeton de
rafraîchissement), `revoked:jti:<jeton>` (jeton sans session),
`revoked:user:<id>` (changement ou réinitialisation du mot de passe, compte
désactivé ou verrouillé par l'administration : tous les jetons émis avant sont
refusés). Vérifiées à chaque requête par `core.authentication`. Les jetons
d'accès portent désormais `jti` et `iatMs`.

### Limitation de débit (F4)

Voir §4.4 : limites par compte et par IP évaluées **avant** le contrôle d'accès
(les refus consomment le quota), détection d'énumération, limites Nginx.
`X-Forwarded-For` n'est lu que si la connexion vient d'un proxy de confiance
(`TRUSTED_PROXY_IPS`, par défaut la boucle locale : Nginx et le rendu serveur Next).

### robots.txt et spécification OpenAPI (F5)

`src/app/robots.ts` ne liste plus aucun chemin (seulement le plan du site).
`/api/docs/openapi.json` n'est public que si `API_DOCS_PUBLIC` est vrai (défaut :
`DJANGO_DEBUG`) ; sinon réservé au rôle ADMIN, comme la page `/api-docs`.

### Conservation des journaux de sécurité (F7)

`SECURITY_LOG_RETENTION_DAYS` (90 jours par défaut) ; tâche quotidienne
`accounts.tasks.purge_security_logs` : notifications de sécurité supprimées,
jetons de rafraîchissement expirés ou révoqués supprimés (IP et agent effacés
sur ceux encore valides), dernière IP de connexion effacée. Agent utilisateur
et IP nettoyés à l'entrée (`core/client_info.py` : longueur bornée, caractères
de contrôle retirés, IP validée) ; l'alerte « nouvelle connexion » n'affiche
plus qu'un résumé « système / navigateur ». Le journal d'audit signé n'est pas
purgé (§4.11).

### Isolation du back-office (F1, second rempart)

Décision du client : sous-domaine dédié et liste d'adresses autorisées.
**Désactivée par défaut** ; activée par trois couches indépendantes :

1. **Nginx** : bloc `server` du sous-domaine (`infra/vps-mono/nginx-admin.conf.template`)
   avec `allow <adresse>; … deny all;` ; le site public répond 404 sur `/admin`
   et `/api/v1/admin/`.
2. **Django** (`core/admin_isolation.py`) : `ADMIN_HOSTS`, `ADMIN_ALLOWED_IPS`
   (adresses ou réseaux CIDR). Hors de cette origine : `/api/v1/admin/*` répond
   404 et le rôle ADMIN d'un jeton est ignoré (un jeton administrateur volé ne
   donne rien sur le site public).
3. **Next** (`src/lib/admin-access.ts`) : `/admin` servi seulement sur
   `ADMIN_HOSTS`, depuis `ADMIN_ALLOWED_IPS`.

Procédure d'activation :

1. Créer l'enregistrement DNS du sous-domaine (ex. `admin.gcl.cd`) vers le serveur.
2. Obtenir la liste des adresses publiques autorisées (bureaux, VPN), au format
   `41.243.0.10,196.0.0.0/24`.
3. Déployer avec les deux variables :
   `GCL_ADMIN_DOMAIN=admin.gcl.cd GCL_ADMIN_ALLOWED_IPS='41.243.0.10,196.0.0.0/24' SSHPASS=… infra/vps-mono/deploy.sh <ip>`.
   `provision.sh` installe le bloc Nginx et son certificat, et ferme `/admin`
   sur le domaine public ; `release.sh` écrit `ADMIN_HOSTS`, `ADMIN_ALLOWED_IPS`
   et `DJANGO_ALLOWED_HOSTS` pour l'API et le front (relu à la construction).
4. Vérifier : depuis une adresse non listée, `https://admin.gcl.cd/admin` → 403
   (Nginx) ; depuis le domaine public, `/admin` et `/api/v1/admin/users` → 404 ;
   depuis une adresse listée, connexion administrateur sur le sous-domaine
   (les cookies `__Host-` sont propres à chaque hôte : se reconnecter).
5. Désactiver : redéployer sans les deux variables.

Les pages `/admin/sujets/suivi` utilisées par le responsable du suivi, le
coordonnateur et le comité technique passent aussi par le sous-domaine une fois
l'isolation active.

## 4.13 Lots des 12 et 13 novembre 2026

- **Index LSO** (chapitre 22) : activation, désactivation et répétition à **double validation** par deux comptes
  distincts portant `arbitrage:index-activate` et la double authentification ; demande valable 2 heures ; date
  plancher du 30 juin 2028 codée en dur (`INDEX_OPENING_AT`), sans variable d'environnement qui permettrait de
  l'avancer ; chaque demande, confirmation et annulation est journalisée. Le Comité d'évaluation LSO
  (`LSO_COMMITTEE`) est un rôle interne à double authentification ; `/comite-lso` est réservé à ce rôle dans la garde
  du front.
- **Classeurs** (chapitre 22) : fichiers déposés traités comme des données non fiables (aucune formule exécutée, aucune
  macro ni lien externe admis, archive bornée), analyse dans un processus Python isolé avec limites de mémoire, de temps
  et délai ; contrôle de propriété en 404 (anti-BOLA) ; exports CSV neutralisés contre l'injection de formules ;
  vérification publique sans nom complet, sans contenu ni montant. L'isolement réseau du processus d'analyse reste à
  configurer au déploiement.
- **Elle Fournit** (chapitre 23) : pièces chiffrées et analysées comme toute pièce ; comité à double authentification
  (`InternalApiView`) ; chaque lecture de pièce et chaque export journalisés ; numéros d'entreprise normalisés pour
  refuser les doublons.
- **Sollicitations suspectes** (chapitre 23) : ALTCHA, champ piège, limites des formulaires publics ; nom et
  coordonnées facultatifs et chiffrés ; empreinte de l'IP seulement ; aucun accusé de réception (pas de relais de
  courriels) ; pièce jointe vérifiée, chiffrée et analysée.
- **Budget du Programme** (chapitre 23) : montants servis par l'API aux seuls comptes validés
  (`documents.partner_access`), jamais présents dans le code du site ni sous `public/`.
- **Désignation du responsable religieux** (chapitre 23) : réponses chiffrées, lues par le seul Comité du Prix
  (`DCL_JURY`), ni par `DCL_OFFICER` ni par l'administration.
- **Garde d'énumération** : les 404 des modules fermés (`SUJETS_DISABLED`, `CLASSEURS_DISABLED`, `REGISTRY_DISABLED`)
  ne sont plus comptés (§22.3).

## 4.14 Envoi du 23 novembre 2026

- **Réserve des ingénieurs** (chapitre 27) : pièces PDF seulement (type réel vérifié), 10 Mo au plus, chiffrées et
  analysées par `upload_document` ; chaque lecture de pièce, par l'ingénieur comme par l'administration, est
  journalisée ; dossiers et pièces réservés à l'`ADMIN` (`reserve-ingenieurs:review`, `InternalApiView`), jamais aux
  entreprises ni aux détenteurs ; cases d'engagement et de consentement horodatées par le serveur ; corrections
  journalisées par nom de champ, jamais par valeur ; export des données et demande de suppression pour l'ingénieur.
- **Compteur des canaux** : agrégé par canal, page et jour, sans adresse IP ni donnée personnelle ; 30 appels / 10 min
  par IP (`canaux/api.CanalVisitView`).
- **Lettres du Pack Bienvenue** : servies chiffrées par la bibliothèque protégée (`guichet-brevets:letters`), jamais
  sous `public/`.
- **Module Documents** (chapitre 27) : décision d'accès unique (`gestion_documentaire.access.decide`) pour toutes les
  routes, recherche comprise ; double authentification obligatoire pour le confidentiel et le strictement confidentiel
  et pour les cinq rôles internes du module ; F4 (`IT_ADMIN`) sans aucun accès au contenu strictement confidentiel ;
  strictement confidentiel lisible à l'écran seulement, copie chiffrée sans impression ni copie ; mention nominative
  (nom, date, heure) sur les copies confidentielles ; fichiers du module refusés par les routes génériques
  `/documents/*` ; fiches, versions et accusés de lecture protégés par des déclencheurs PostgreSQL (migration
  `gestion_documentaire/0002`) ; refus d'accès journalisés ; alertes à F4 et au Référent (strictement confidentiel
  ouvert hors des heures de travail, plus de 30 téléchargements non publics en une heure) ; vérification publique par
  QR code sans contenu, 30 / min par IP.
