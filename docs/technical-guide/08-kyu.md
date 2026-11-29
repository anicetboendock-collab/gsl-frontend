# 8. KYU Étudiant : vérification d'identité et de légitimité

Source fonctionnelle : *GCL, Spécification fonctionnelle du KYU (Know Your
User), Profil Étudiant* (6 octobre 2026). Implémentation : application Django
`backend/kyu/`, écrans `src/app/(dashboard)/kyu`, `src/app/(dashboard)/kyu-revue`,
`src/app/(dashboard)/admin/kyu` et `src/components/kyu/`. Deux documents du dépôt
complètent ce chapitre :

- [`docs/kyu/contrat-api.md`](../kyu/contrat-api.md) : contrat d'API (routes,
  corps, codes d'erreur, protocole de téléversement, WebAuthn) ;
- [`docs/kyu/conformite.md`](../kyu/conformite.md) : tableau de conformité
  exigence par exigence (où, comment, quel test).

Principe : un compte étudiant créé depuis la mise en service du KYU n'accède à
la plateforme qu'une fois son dossier **validé par un humain** (vérificateur,
et superviseur pour une contre-validation), au plus tard 72 h après la
soumission. Les étudiants inscrits avant le KYU (sans dossier) gardent leur
accès. Le parcours utilisateur, écran par écran, est aux chapitres 7 et 22 à 24
du guide utilisateur.

## 8.1 Architecture de l'application `kyu`

| Module | Rôle |
|---|---|
| `models.py` | `KyuDossier` (identité saisie et normalisée, parcours, statut, SLA, verrou, proposition, déclaration signée), `KyuPiece`, `KyuVideoChallenge`, `KyuAlert`, `KyuGridEntry`, `KyuConflict`, `KyuExclusionEntry`, `KyuAppeal`, `KyuRoleApproval`, `WebAuthnCredential`, `KyuParameter`, `AdminDivision` |
| `enums.py` | États internes, vocabulaire montré au demandeur (`ApplicantStatus`), natures de pièce, codes d'alerte, points de grille, motifs de rejet |
| `services.py` | Inscription, étapes 1 à 6, soumission (T1/T6), déclaration, transitions (`set_status`), chronomètre SLA, activation à la validation |
| `otp.py` | Code SMS de vérification du téléphone (HMAC, 10 min, 5 essais, renvoi 60 s, 5/h) ; adaptateur `ussd.sms` |
| `uploads.py`, `media.py`, `validation.py` | Téléversement résumable, type réel, antivirus, métadonnées (EXIF, PDF, vidéo), indices de retouche, empreinte perceptuelle, neutralisation, chiffrement |
| `controls.py` | Contrôles bloquants AUTO-01 à 03 et contrôles d'alerte AUTO-04 à 10 |
| `review.py` | File, prise, verrou, grille, alertes, décisions (T3 à T12), contre-validation, révocation (T13), recours (T14), détail du dossier, tableau de bord |
| `system.py`, `tasks.py` | Tâches planifiées : verrous, SLA, compléments, brouillons, purges |
| `agents.py`, `webauthn_auth.py` | Contrôles d'accès des agents (rôle, non-administrateur, approbation, clé de sécurité) |
| `gate.py` | Porte d'accès du compte étudiant (`KYU_PENDING`) |
| `exclusions.py`, `universities.py`, `params.py`, `notify.py`, `admin_services.py` | Liste d'exclusion, référentiel des universités, paramètres, notifications, administration |
| `api_applicant.py`, `api_review.py`, `urls.py`, `schemas.py` | Routes `/api/v1/kyu/…` (tags OpenAPI `KYU - …`) |
| `management/commands/` | `kyu_bootstrap_supervisor`, `kyu_load_referentials`, `kyu_create_validated_student` |
| `data/` | Domaines d'e-mail jetables, nationalités ISO 3166 (noms français), découpage administratif initial de la RDC |
| `testing.py`, `tests/` | Fabriques de dossiers et tests (`test_registration`, `test_uploads`, `test_review`, `test_webauthn`, `test_admin_and_tasks`) |

Côté front, `src/lib/kyu/` porte les types et appels, `src/components/kyu/journey/`
les sept étapes du demandeur, `document-camera.tsx` et `presence-video.tsx` la
capture, `review/` l'espace des agents (porte WebAuthn `agent-gate.tsx`, médias
protégés `protected-media.tsx`, dossier `dossier-view.tsx`), `admin/` l'onglet
d'administration.

## 8.2 Cycle de vie du dossier

Neuf états internes, quatorze transitions : les treize de la spécification et
T14 (réouverture sur recours), ajoutée. Chaque transition passe par
`services.set_status`, qui écrit `kyu.transition` au journal d'audit (acteur,
motif, état) et invalide le cache de la porte d'accès.

```mermaid
stateDiagram-v2
    [*] --> DRAFT : inscription
    DRAFT --> SUBMITTED : T1 soumission (demandeur)
    DRAFT --> CLOSED : T2 brouillon expiré (système)
    SUBMITTED --> IN_REVIEW : T3 prise ou réaffectation
    IN_REVIEW --> SUBMITTED : T4 verrou expiré, conflit, rendu
    IN_REVIEW --> COMPLEMENT_REQUESTED : T5 complément demandé
    COMPLEMENT_REQUESTED --> SUBMITTED : T6 complément reçu
    COMPLEMENT_REQUESTED --> CLOSED : T7 délai dépassé (système)
    IN_REVIEW --> VALIDATED : T8 validation sans alerte
    IN_REVIEW --> PENDING_COUNTER_VALIDATION : T9 rejet proposé ou alerte levée
    PENDING_COUNTER_VALIDATION --> VALIDATED : T10 confirmée (autre superviseur)
    PENDING_COUNTER_VALIDATION --> REJECTED : T11 rejet confirmé
    PENDING_COUNTER_VALIDATION --> IN_REVIEW : T12 renvoi pour nouvel examen
    VALIDATED --> REVOKED : T13 fraude découverte
    REJECTED --> IN_REVIEW : T14 recours, réouverture
    VALIDATED --> [*]
    REJECTED --> [*]
    CLOSED --> [*]
    REVOKED --> [*]
```

Règles structurantes :

- **Seuls T8 et T10 mènent à `VALIDATED`** ; aucune tâche système ne valide
  (KYU-ETA-01). Seule exception, hors production : la commande de test
  `kyu_create_validated_student` (§8.9).
- Un agent ne contre-valide jamais ce qu'il a instruit (`KYU_SAME_AGENT`), et un
  superviseur qui instruit ne valide jamais seul (proposition
  `VALIDATE_BY_SUPERVISOR`, contre-validation obligatoire).
- Le demandeur ne voit que sept statuts (`ApplicantStatus`) : `SUBMITTED`,
  `IN_REVIEW` et `PENDING_COUNTER_VALIDATION` s'affichent tous « Dossier soumis,
  en cours de traitement », et un rejet affiche toujours le même message.
- Un nouveau dossier (`POST /kyu/demandeur/nouveau-dossier`) est possible après
  `CLOSED`, après `VALIDATED` (pour modifier l'identité ; l'ancien dossier est
  marqué remplacé à la validation du nouveau) ou `DELAI_RESOUMISSION` après un
  rejet, jamais pour un demandeur exclu.

## 8.3 Porte d'accès du compte étudiant

`kyu/gate.py` classe chaque utilisateur : `OPEN` (aucun dossier, ou un dossier
`VALIDATED`), `PENDING` (dossier en cours, rejeté ou clos), `REVOKED`. L'état
est mis en cache dans Redis (`kyu:gate:<user_id>`, 5 min) et invalidé à chaque
transition : une lecture Redis par requête, sinon une requête indexée.

- `core/views.ApiView.check_permissions` appelle `enforce_gate` pour tout
  étudiant : hors des vues marquées `kyu_gate_exempt` (session, MFA,
  notifications, `/kyu/demandeur/*`, routes publiques), la réponse est
  **403 `KYU_PENDING`** ; le front redirige alors vers `/kyu`
  (`GET /auth/me` porte `kyu: {required, status, dossierId, approvedAgentRoles}`).
- `REVOKED` : toute requête suivante est traitée comme non authentifiée (401),
  rafraîchissement compris (KYU-ETA-02) ; la révocation révoque aussi les
  jetons de rafraîchissement (`kyu.sessions_closed`).
- Connexion d'un étudiant KYU dont l'e-mail n'est pas confirmé : **403
  `EMAIL_NOT_VERIFIED`** après vérification du mot de passe
  (`accounts/services.login_user`) ; la connexion n'active jamais le compte.

## 8.4 Parcours du demandeur et téléversement

Machine à étapes exposée par `GET /kyu/demandeur/dossier` (`steps[]`) : l'étape
1 (e-mail, téléphone, TOTP, politique de données) est imposée dans cet ordre ;
toute écriture des étapes 2 à 6 répond 409 `KYU_STEP_LOCKED` tant qu'elle n'est
pas complète ; les étapes 2 à 6 se remplissent ensuite dans n'importe quel ordre.

![Figure : Étape 1 sur un serveur de démonstration (SMS_DEMO_ECHO=true) : le code SMS est renvoyé par l'API et affiché dans l'encadré « Mode démonstration »](images/kyu-etape1-code-demo.png)

**Protocole de téléversement résumable** (`kyu/uploads.py`, KYU-CAP-06 à 10) :

1. `POST /kyu/demandeur/televersements` : nature, emplacement, taille, SHA-256
   du fichier complet, type annoncé (et `challengeId` pour la vidéo) → session
   `uploadId`, morceaux de 512 Kio ;
2. `PUT …/morceaux/{index}` : corps binaire brut ; un morceau renvoyé remplace
   le précédent ; les morceaux vivent dans Redis 24 h (prolongées à chaque envoi) ;
3. `GET …/{uploadId}` : morceaux reçus, pour reprendre après une coupure ;
4. `POST …/finalisation`, dans cet ordre : réassemblage, SHA-256 comparé à
   l'annonce, taille (`TAILLE_MAX_FICHIER`, 413), type réel par signature
   binaire comparé au type annoncé et aux types admis, **antivirus avant tout
   stockage** (quarantaine chiffrée `kyu-quarantine/`, 422), métadonnées et
   indices de retouche **avant** neutralisation, empreinte perceptuelle (dHash
   64 bits), résolution minimale des pièces caméra (400
   `KYU_RESOLUTION_TOO_LOW`), contrôle de la vidéo (durée lue 5 s ± 1/1,5 s,
   aucune piste audio, défi frais et à usage unique), neutralisation,
   chiffrement AES-256-GCM (`core.storage.put_encrypted_object`).

Une nouvelle pièce sur la même nature et le même emplacement remplace la
précédente (historique conservé). Après soumission, seules les pièces listées
dans une demande de complément sont modifiables (`assert_piece_editable`).

Contrôles laissés au front, non vérifiables par le serveur : capture par la
caméra seulement (aucun `<input type="file">` pour la pièce, la carte et la
vidéo), cadre aux proportions de la pièce, netteté (variance du laplacien),
luminosité et reflets mesurés sur l'appareil (`src/lib/kyu/image-quality.ts`), JPEG
qualité 0,85, vidéo 720p sans audio arrêtée à 5 s.

## 8.5 Contrôles automatiques

`services.submit` exécute les contrôles bloquants (400
`KYU_SUBMISSION_BLOCKED`, `details.issues[]`), puis les contrôles d'alerte ;
chaque contrôle est inscrit au journal (`kyu.control`, dix par soumission).

| Contrôle | Effet | Implémentation |
|---|---|---|
| AUTO-01 complétude et formats | Bloquant | champs, hiérarchie administrative, étape 1, pièces, nombre de relevés |
| AUTO-02 âge ≥ `AGE_MIN` | Bloquant | à la date de soumission |
| AUTO-03 expiration ≥ soumission + `MARGE_EXPIRATION` | Bloquant | pièces à date d'expiration |
| AUTO-04 doublon | Alerte, dossier lié | numéro de pièce, e-mail, téléphone, matricule par établissement |
| AUTO-05 exclusion | Alerte, file du superviseur | empreintes HMAC de la liste d'exclusion |
| AUTO-06 multi-comptes | Alerte | même appareil (`X-Device-Id`) ou même IP au-delà de `SEUIL_COMPTES_APPAREIL` sur `FENETRE_DETECTION` |
| AUTO-07 document suspect | Alerte | logiciel de retouche, segments Photoshop/XMP, révisions incrémentales de PDF |
| AUTO-08 pièce réutilisée | Alerte | dHash à distance ≤ `SEUIL_SIMILARITE_IMAGE`, ou fichier identique |
| AUTO-09 université à vérifier | Alerte | fiche non vérifiée, avec fiches proches |
| AUTO-10 parcours incohérent | Alerte | années des relevés en double, non consécutives, mal placées |

Les alertes sont en tête du détail du dossier (exclusion d'abord) avec leur
explication ; aucune route du demandeur ne les expose (KYU-AUT-02).

> Sur un poste de démonstration ou de recette, toutes les inscriptions partent
> de la même adresse IP : AUTO-06 lève donc une alerte « multi-comptes » sur
> presque chaque dossier, comme on le voit au parcours 4 du guide utilisateur.

## 8.6 Revue humaine, délai de 72 h et tâches planifiées

- **File** (`review.take_next`) : le vérificateur ne voit que des compteurs
  (`GET /kyu/revue/file`) et prend le dossier suivant : escalades d'abord, puis
  échéance SLA la plus proche ; il ne peut pas choisir. Les dossiers en alerte
  « exclusion » vont dans la file du superviseur. Le superviseur réaffecte.
- **Verrou** de `DUREE_VERROU` (30 min), prolongé à chaque action du détenteur,
  expiré par la tâche `expire_locks` et à chaque prise (T4).
- **Conflit d'intérêts** (`declare_conflict`) : retour en file, dossier
  définitivement inaccessible à l'agent (`KyuConflict`).
- **Grille G1 à G8** (`KyuGridEntry`, un tour par examen) : tout point doit être
  renseigné avant une décision (409 `KYU_GRID_INCOMPLETE`), un « non conforme »
  exige un commentaire, G8 exige que chaque alerte soit examinée et commentée
  (409 `KYU_ALERTS_UNREVIEWED`).
- **Décisions** (`review.decide`) : `VALIDATE` exige huit points conformes,
  chaque alerte **levée** et une université vérifiée ; sans alerte et instruit
  par un vérificateur → T8, sinon T9. `REJECT` exige un point non conforme, un
  motif codé (`RejectReason`, 7 codes) et un commentaire → T9 ; fraude implicite
  pour `DOCUMENT_FRAUD` et `EXCLUSION`. `REQUEST_COMPLEMENT` liste les pièces
  attendues, au plus `MAX_COMPLEMENTS` → T5, chronomètre suspendu.
- **Université** (`POST …/universite`) : confirmation ou infirmation d'une fiche
  saisie par le demandeur, avec la source indépendante obligatoire ; une fiche
  infirmée impose le rejet.

![Figure : Détail d'un dossier pour le vérificateur : alertes en tête (multi-comptes à examiner, université levée), puis section G1 avec les champs saisis et normalisés à côté de la pièce filigranée](images/kyu-revue-alertes.png)

![Figure : Section G3 : vidéo de présence filigranée au nom de l'agent, geste demandé et photo de la pièce côte à côte (KYU-REV-05)](images/kyu-revue-presence.png)

**Chronomètre SLA** : `sla_consumed_seconds` + `sla_running_since` ; démarré à
la soumission, suspendu pendant un complément, repris à sa réception, arrêté à
la décision définitive (T8, T10, T11 ; la contre-validation compte dans le
délai). **Tâches planifiées** (`config/celery.py`, `beat_schedule`, une seule
instance de `celery -A config beat` par environnement ; chaque tâche est
idempotente) :

| Tâche | Fréquence | Effet |
|---|---|---|
| `kyu.tasks.expire_locks` | 1 min | T4 sur les verrous expirés |
| `kyu.tasks.watch_sla` | 5 min | à `SEUIL_ESCALADE` (48 h) : `escalated_at`, cloche des superviseurs ; à `SLA_DECISION` (72 h) : affectation d'office au superviseur le moins chargé, incident `kyu.sla_breach` ; jamais de validation |
| `kyu.tasks.watch_complements` | 1 h | rappels à mi-délai et la veille, T7 à l'échéance |
| `kyu.tasks.watch_drafts` | 1 h | rappel 7 jours avant, T2 et purge à `DUREE_BROUILLON` |
| `kyu.tasks.retention_purge` | 6 h | purges de conservation (§8.8) |

**Sans `celery beat`, aucun de ces délais n'est appliqué** : un verrou n'expire
qu'à la prise suivante, les escalades et brouillons ne sont jamais traités.

![Figure : Tableau de bord du délai de 72 h (KYU-SLA-04), écran /kyu-revue/tableau-de-bord](images/kyu-tableau-72h.png)

## 8.7 Agents et WebAuthn

Chaque route de revue vérifie dans l'ordre (`kyu/agents.py`) : permission du
rôle (`kyu:review`, `kyu:supervise` ; 403 `FORBIDDEN`), absence du rôle `ADMIN`
(403 `KYU_ACCESS_DENIED`), rôle **approuvé par un autre superviseur**
(`KyuRoleApproval` ; 403 `KYU_AGENT_NOT_APPROVED`), puis **clé de sécurité
présentée dans la session** (403 `WEBAUTHN_ENROLLMENT_REQUIRED` ou
`WEBAUTHN_REQUIRED`). Un administrateur ne peut pas recevoir de rôle KYU, ni
un agent le rôle `ADMIN` (`assert_role_compatible`, 409).

WebAuthn (`kyu/webauthn_auth.py`, py_webauthn 3.0.1, sans service de
métadonnées externe) : enregistrement par `…/enregistrement/options` puis
`…/enregistrement`, présentation à chaque session par `…/authentification/options`
puis `…/authentification`. La vérification est liée à la famille du jeton de
rafraîchissement (une nouvelle connexion exige une nouvelle présentation) et vaut
`KYU_WEBAUTHN_SESSION_HOURS` (12 h). `KYU_WEBAUTHN_CROSS_PLATFORM_ONLY=true`
(défaut) ne demande que des clés physiques ; l'attestation « none » ne le prouve
pas (contrôle déclaratif). Clé perdue : `DELETE /kyu/admin/agents/{userId}/cles-securite`.

![Figure : Première connexion d'un agent : enregistrement de la clé de sécurité (écran /kyu-revue)](images/kyu-cle-securite.png)

**Pièces** : seuls le détenteur du verrou et les superviseurs les voient ;
images et pages PDF sont re-rendues en JPEG filigrané (nom de l'agent,
horodatage UTC) par `kyu/media.py` ; les PDF par `pdftoppm` (poppler-utils,
503 `KYU_PDF_RENDER_UNAVAILABLE` s'il manque) ; la vidéo est servie par plages
(206) et filigranée par le front ; toujours `Cache-Control: no-store`,
`Content-Disposition: inline` ; chaque consultation est tracée
(`kyu.piece_viewed`).

## 8.8 Paramètres, référentiels, audit et conservation

### Paramètres

Table `KyuParameter` (`kyu/params.py`) : toutes les valeurs du
tableau 12 de la spécification, plus `DELAI_RECOURS`, `VALIDITE_DEFI_VIDEO`,
`SEUIL_SIMILARITE_IMAGE`, `GESTES_VIDEO`, `TYPES_PIECE`, `NIVEAUX_TERMINAUX`.
Modifiables par `PATCH /kyu/admin/parametres/{clé}` sans redéploiement, effet
immédiat, ancienne et nouvelle valeur au journal (`kyu.parameter_changed`).
Unités : heures (SLA, escalade, lien), minutes (verrou), jours (délais,
conservations), octets (taille). « À définir » = `null` (aucune purge).

![Figure : Écran /admin/kyu : paramètres modifiables par l'administrateur](images/kyu-admin-parametres.png)

### Référentiels


- découpage administratif (`AdminDivision` : provinces, villes et territoires,
  communes, secteurs et chefferies), chargé par `kyu_load_referentials`
  (également lancé par `seed_demo`), entrées marquées « à valider »,
  administrables dans `/admin/kyu/divisions` ; quand une ville n'a pas de
  subdivision, le demandeur saisit sa commune en texte libre (`communeText`) ;
- universités : `guichets.University` étendue (sigle, code officiel, année,
  contacts, statut `PENDING` / `VERIFIED` / `REJECTED`, source de vérification) ;
  une fiche proposée par un demandeur est invisible des autres demandeurs et de
  `/universites` jusqu'à sa vérification ; seules les fiches vérifiées sont
  modifiables, par l'administrateur, modification tracée ;
- nationalités ISO 3166-1 en français et domaines d'e-mail jetables
  (`kyu/data/`, source et date en en-tête du fichier).

### Journal d'audit et conservation

Les événements `kyu.*` passent par `core.audit.write_audit_log` (chaîne HMAC,
§3.7) avec `resource_id` = dossier : création, e-mail, téléphone
(`kyu.phone_code_sent`, `kyu.phone_verified`), saisies, pièces
(`kyu.piece_uploaded`, `kyu.upload_rejected`, `kyu.piece_quarantined`),
soumission (`kyu.declaration_signed`, `kyu.control`), revue
(`kyu.dossier_opened`, `kyu.piece_viewed`, `kyu.grid_point`,
`kyu.alert_reviewed`, `kyu.lock_renewed`, `kyu.lock_expired`,
`kyu.conflict_declared`, `kyu.reassigned`, `kyu.counter_validation`),
délais (`kyu.escalated`, `kyu.sla_breach`), `kyu.transition`, exclusions,
recours, notifications (`kyu.notification_sent`), WebAuthn
(`kyu.webauthn_registered`, `kyu.webauthn_verified`, `kyu.webauthn_failed`,
`kyu.webauthn_reset`), agents et paramètres, purges (`kyu.purge`).

Conservation (`system.retention_purge`, toutes les 6 h) : vidéo supprimée
`CONSERVATION_VIDEO` après la décision (dossier validé, ou rejeté sans fraude) ;
pièces et données d'identité d'un dossier rejeté sans fraude (et d'un dossier
clos faute de réponse à un complément) après `CONSERVATION_REJET` (sauf recours
en cours) ; brouillons à `DUREE_BROUILLON`. `CONSERVATION_LEGALE` et
`CONSERVATION_FRAUDE` étant « à définir », rien n'est purgé à ces titres. La
ligne du dossier reste (référence, statut, dates) pour les statistiques. La
propagation aux sauvegardes se fait au cycle de rotation suivant.

## 8.9 Réglages d'environnement et opérations

### Réglages

| Variable | Défaut | Rôle |
|---|---|---|
| `SMS_DEMO_ECHO` | `false` | Renvoie le code OTP dans la réponse de l'API (`demoCode`) pour un serveur de démonstration sans agrégateur SMS. **Jamais en production** |
| `KYU_WEBAUTHN_REQUIRED` | `true` | Exige la clé de sécurité des agents ; `false` réservé aux tests automatisés |
| `KYU_WEBAUTHN_CROSS_PLATFORM_ONLY` | `true` | Clés physiques seulement ; `false` admet Windows Hello, Touch ID, clés d'accès du téléphone |
| `KYU_WEBAUTHN_RP_ID`, `KYU_WEBAUTHN_ORIGIN` | déduits de `APP_URL` | Domaine et origine exacts du front (WebAuthn échoue sinon) |
| `KYU_WEBAUTHN_SESSION_HOURS` | `12` | Durée de la vérification de la clé |
| `KYU_TEST_TOOLS_ENABLED` | `DJANGO_DEBUG` | Autorise `kyu_create_validated_student` ; **`false` en production** |
| `KYU_PDFTOPPM_PATH` | `pdftoppm` | Rendu des PDF pour les vérificateurs (poppler-utils) |

La limite générale `RATE_LIMIT_USER_PER_MINUTE` (50) s'applique aux routes du
parcours ; les quatre routes de téléversement ont leur propre compteur (600 par
minute et par utilisateur, §4.4).

### Opérations

```bash
# Premier superviseur, sur le serveur (refuse s'il en existe déjà un approuvé, sauf --force tracé).
# Le compte reçoit un lien de définition du mot de passe (48 h), puis enregistre sa clé.
python manage.py kyu_bootstrap_supervisor --email chef.verif@gcl.cd --full-name "Prénom NOM"

# Référentiel administratif initial (idempotent, n'écrase jamais une correction).
python manage.py kyu_load_referentials

# Tests et démonstrations uniquement (KYU_TEST_TOOLS_ENABLED=true) : étudiant validé sans revue,
# marqué kyu.test_fixture_validated au journal.
python manage.py kyu_create_validated_student --email etu.e2e@test.cd --password '…'
```

Ensuite, les agents sont créés par l'administrateur (`/admin/kyu/agents`,
compte nominatif et lien de mot de passe) et **approuvés par un superviseur**
(`/kyu-revue/agents`). Les tâches courantes sont décrites au §6.10.

**Tests E2E** (`tests/e2e/kyu.spec.ts`, outils `tests/support/kyu.ts`) : caméra
simulée par Chromium (`--use-fake-device-for-media-stream
--use-file-for-fake-video-capture=<mire.y4m>`, mires générées par ffmpeg),
authentificateur WebAuthn virtuel (CDP `WebAuthn.addVirtualAuthenticator`,
transport USB), code OTP de démonstration, TOTP calculé, comptes fabriqués en
base. Le backend de la suite tourne avec `SMS_DEMO_ECHO=true`,
`KYU_WEBAUTHN_ORIGIN=<URL du front>`, `DJANGO_DEBUG=true`,
`RATE_LIMIT_USER_PER_MINUTE=200` (voir `playwright.config.ts`). Les captures du
guide utilisateur sont produites de la même façon par
`scripts/capture-guide-kyu.ts`.

## 8.10 Points ouverts

Repris de [`conformite.md`](../kyu/conformite.md) §14, à trancher par la
maîtrise d'ouvrage :

| Point | Traitement provisoire |
|---|---|
| Années terminales et nombre de relevés | `NIVEAUX_TERMINAUX` : L3 (2), G3 (2), L2 ancien système (1), M2 (1), à valider |
| Étudiants étrangers sur passeport | type `PASSPORT` et nationalités ISO disponibles ; aucune restriction appliquée |
| Durées légales de conservation | `CONSERVATION_LEGALE` et `CONSERVATION_FRAUDE` vides (aucune purge) ; autres durées à valider juridiquement |
| Source officielle des établissements agréés | champ `verification_source` libre, obligatoire |
| Découpage administratif | 26 provinces, 145 territoires, villes et principales communes, marqués « à valider » ; secteurs et chefferies en saisie libre |
| Formats des numéros de pièce | motifs permissifs, à confirmer (CENI, DGM, ONIP) |
| Année académique « en cours » | admise du 1er septembre AAAA au 31 décembre AAAA+1 |
| Notification à la révocation | non prévue par la spécification : aucune n'est envoyée |
| Agrégateur SMS | `ussd/sms.py` reste un adaptateur console ; à brancher avant la production |
| Hébergement et sauvegardes en RDC | relève de l'exploitation ; aucun service tiers étranger n'est appelé par le code |
| Caméra seule, retouches à l'écran | contrôlés par le front ; une capture d'écran d'une pièce affichée à un agent reste possible |
