# 22. Index public LSO, contrôle des classeurs, écoute et vocabulaire

Lot du 13 novembre 2026, matin (commit `bf9de3d`). Sources : spécification de la page Index LSO
(`GCL-LSO-2026-01-DEV`), spécification du contrôle des classeurs (`GCL-CLS-2026-01-DEV`), note de contenu de la page
Santé mentale (`GCL-SITE-2026-11-SM`) et précisions du client du 12 novembre 2026, toutes rangées dans
`docs/contenus/mises-a-jour-2026-11-12/`. Ce lot ajoute :

- l'**index public des Licences Sociales d'Opérer** (LSO) et le **Comité d'évaluation LSO** du Programme (rôle
  `LSO_COMMITTEE`, espace `/comite-lso`), avec des attestations numérotées `GCL-LSO-AAAA-NNNNN` ;
- le **contrôle des classeurs** du Programme (application `backend/classeurs`, exemplaires numérotés `GCL-CLS-…`) ;
- la page publique **« Santé mentale et bien-être »** et le bouton **« Parler à quelqu'un »** des espaces des bénéficiaires ;
- le vocabulaire **MPME** et **attestation** dans tous les libellés (migrations de libellés), la date d'ouverture de
  **Cash-Flow Direct** au **31 décembre 2027**, et une garde d'énumération qui ignore les modules fermés.

> [!ATTENTION]
> État en production (`infra/vps-mono/release.sh`) : l'index LSO ne peut pas être ouvert avant le **30 juin 2028**
> (constante du code) ; le contrôle des classeurs est **fermé** (`CLASSEURS_ENABLED` absent, donc faux hors
> développement) ; la page Santé mentale est **publiée** à `/ecoute` (19 novembre 2026) ; aucun courriel ni
> SMS ne part réellement (envoi des courriels refusé par la messagerie LWS depuis le serveur, §25.9 ; pas d'agrégateur
> SMS : `ussd.sms.send_sms` écrit seulement une ligne de journal).

## 22.1 Index public des Licences Sociales d'Opérer

### Principe

La Licence Sociale d'Opérer est un outil méthodologique propre au Programme. Elle n'est **ni une autorisation
administrative, ni une certification**, et ne remplace aucune décision de l'ARSP ni d'une autre autorité publique
(`lso.FOOTER_MENTION`, imprimée sur chaque synthèse et affichée sur les pages publiques). Le Programme n'est pas une
autorité de l'État : les décisions LSO sont rendues par le **Comité d'évaluation LSO du Programme**, jamais par le rôle
`REGULATOR`, qui perd la publication dans ce lot (`core/permissions.py`).

Toutes les règles sont dans `backend/arbitrage/lso.py` et s'appliquent à l'interface comme à l'API :

- l'index (`PlatformSetting` `index_lso_publie`) n'est **jamais activé automatiquement**. Il est dévoilé pendant la
  cérémonie du Local Content Share Award (30 juin 2028, Kinshasa) par une activation manuelle à **double validation** :
  deux comptes distincts de la Coordination Générale ;
- l'activation est **impossible avant le 30 juin 2028 à 00 h 00, heure de Kinshasa** : `INDEX_OPENING_AT` est une
  constante du code, jamais une variable d'environnement. `index_published()` exige à la fois le paramètre activé et la
  date atteinte ;
- une **répétition** (la veille de la cérémonie) rejoue le même geste à double validation, à toute date, mais ne publie
  rien : l'index public reste « avant publication », aucun numéro n'est attribué, aucun courriel ne part. Seuls les
  comptes internes voient l'aperçu ;
- aucune décision n'est publiée avant la fin de la **contradiction de 30 jours**, ni sans décision motivée **validée**
  par le Comité, ni si la somme des piliers diffère de la note totale ;
- les décisions des classes **C et D** (clause éliminatoire comprise) ne sont **jamais publiées** et ne reçoivent jamais
  de numéro ;
- le numéro `GCL-LSO-AAAA-NNNNN` est attribué par le système à la publication (année de la décision du Comité, séquence
  annuelle sur cinq chiffres, `AttestationCounter`), jamais saisi. L'attestation vaut **2 ans** (`VALIDITY_YEARS`).

### Notation et classes

Cinq piliers notés sur 20, chacun la somme de quatre indicateurs notés sur 5 (`PILLARS`, `INDICATORS_PER_PILLAR`,
`INDICATOR_MAX`) :

| Code | Pilier |
|---|---|
| P1 | Retombées locales |
| P2 | Dialogue et équité |
| P3 | Respect des engagements |
| P4 | Plaintes et impacts |
| P5 | Confiance des parties prenantes |

`lso_class(total, piliers, clause)` : une clause éliminatoire donne **D** ; sinon **A** si la note est d'au moins 85 et
qu'aucun pilier n'est sous 10 ; **B** si la note est d'au moins 60 et qu'aucun pilier n'est sous 6 ; **C** à partir de
35 ; **D** en dessous. Règle d'équilibre : aucun pilier ne compense un autre. Degrés affichés (`DEGREES`) : A
« Confiance et approbation », B « Acceptation », C « Acceptation fragile », D « Rejet ». A et B donnent
« LSO attestée », C et D « LSO non attestée ».

Un lien déclaré avec GCL Group SAS (`gcl_group_link`) est affiché avec la mention « évaluation confiée à une équipe
distincte » (`GCL_GROUP_MENTION`).

### Modèle de données (migration `arbitrage/0008_lso_index.py`)

Champs ajoutés à `Decision` (`arb_decisions`) :

| Champ | Contenu |
|---|---|
| `site`, `province`, `lso_sector` | Site évalué, province (liste des 26 provinces), secteur (`LsoSector` : mines et carrières, hydrocarbures, énergie, agro-industrie, forêts, infrastructures, industrie, autre) |
| `eliminatory_clause`, `total_note`, `pillar_notes`, `indicator_notes` | Clause éliminatoire, note sur 100, cinq notes de piliers, vingt notes d'indicateurs |
| `gcl_group_link` | Lien déclaré avec GCL Group SAS |
| `stage` | `LsoStage` : `DRAFT` brouillon, `NOTIFIED` projet notifié, `DECIDED` décision rendue, `PUBLISHED` publiée |
| `project_notified_on` | Date de notification du projet : ouvre la contradiction de 30 jours |
| `committee_decided_on`, `committee_reasons`, `committee_validated_by`, `committee_validated_at` | Décision motivée du Comité et sa validation |
| `supersedes` | Attestation publiée que la décision remplace (réévaluation) |
| `attestation_number` (unique), `valid_until`, `attestation_status` | Numéro, fin de validité, statut (`AttestationStatus` : en vigueur, expirée, en réévaluation, retirée, remplacée) |
| `withdrawn_at`, `withdrawal_reason` | Retrait |

Tables ajoutées : `DecisionObservation` (observations de l'entreprise pendant la contradiction), `DecisionHistory`
(publication, correction, retrait, réévaluation, remplacement, expiration, avec l'état avant et après),
`AttestationCounter` (séquence annuelle) et `IndexActivation` (demandes d'activation, de désactivation et de
répétition : demandeur, confirmateur, statut `PENDING`, `CONFIRMED`, `CANCELLED` ou `EXPIRED`, expiration à 2 heures).

La migration `0007_decision_document_rename.py` renomme `Decision.certificate` en `decision_document` et supprime
l'ancien drapeau `public_index_enabled` (`drop_legacy_index_flag`) : l'ancien interrupteur simple de l'index
(`POST /arbitrage/index/activation {"enabled": true}`) n'existe plus. `0009_libelles_mpme.py` ne change que des
libellés (« MPME / sous-traitant », « Indice de Valeur Partagée (MPME) »).

### Cycle d'une décision

```mermaid
%% Figure : Cycle d'une décision LSO jusqu'à l'index public
stateDiagram-v2
    [*] --> DRAFT : décision du moteur (§7.3)
    DRAFT --> DRAFT : dossier LSO (site, province, secteur, notes)
    DRAFT --> NOTIFIED : notification du projet (courriel à l'entreprise)
    NOTIFIED --> NOTIFIED : observations de l'entreprise (30 jours)
    NOTIFIED --> DECIDED : décision motivée (après 30 jours)
    DECIDED --> DECIDED : validation par le président du Comité
    DECIDED --> PUBLISHED : publication par la Coordination Générale (A ou B, index ouvert)
    NOTIFIED --> DRAFT : retour à l'étape précédente (motif)
    DECIDED --> NOTIFIED : retour à l'étape précédente (motif)
    PUBLISHED --> [*]
```

| Étape | Fonction (`lso.py`) | Qui | Contrôles |
|---|---|---|---|
| Dossier | `save_dossier` | Comité (`arbitrage:lso-committee`) | Brouillon seulement ; chaque pilier égal à la somme de ses quatre indicateurs ; somme des piliers égale à la note totale ; une réévaluation ne vise qu'une attestation publiée de la même entreprise ; la classe est recalculée |
| Notification du projet | `notify_project` | Comité | Dossier complet ; date non future ; courriel `LSO_DECISION` au propriétaire de l'entité avec la fin de la contradiction |
| Observations | `add_observation` | Entreprise propriétaire ou Comité | État `NOTIFIED` ; l'entreprise ne dépose plus après 30 jours |
| Décision motivée | `record_committee_decision` | Comité | Contradiction écoulée ; date de décision postérieure à la fin de la contradiction et non future |
| Validation | `validate_committee_decision` | Comité (président) | Une seule validation ; une réévaluation en classe C ou D retire l'ancienne attestation (« LSO non attestée à la suite d'une réévaluation » ou « Clause éliminatoire ») |
| Retour arrière | `step_back` | Comité | Motif obligatoire |
| Publication | `publish` | Coordination Générale (`arbitrage:index-publish`) | `publication_blockers` : classe A ou B, index ouvert, contradiction écoulée, décision validée, piliers cohérents, site, province et secteur renseignés |
| Retrait, correction, réévaluation | `withdraw`, `correct`, `start_reevaluation` | Coordination Générale | Motif ; chaque changement entre dans `DecisionHistory` |
| Expiration | `expire_attestations` | Tâche Celery `arbitrage.tasks.expire_attestations` toutes les 6 heures (`lso-expiration-attestations`) | Passe « expirée » à la date de fin de validité |

Chaque action est journalisée (`arbitrage.lso_*`, `arbitrage.decision_published`…) dans le journal d'audit chaîné.

### Activation de l'index (double validation)

```mermaid
%% Figure : Activation de l'index public LSO à double validation
sequenceDiagram
    participant A as Compte 1 (Coordination Générale)
    participant API as API /arbitrage/index/activation
    participant B as Compte 2 (Coordination Générale)
    A->>API: POST {action: ACTIVATE}
    API-->>A: 409 avant le 30 juin 2028 00 h 00 (Kinshasa)
    API-->>A: demande PENDING (expire après 2 h)
    B->>API: POST /activation/{id}/confirmer
    API-->>B: 403 si même compte que le demandeur
    API->>API: index_lso_publie = vrai, journal d'audit
    API->>API: tâche send_index_open_alerts (courriel unique aux inscrits)
```

- `request_index_action` (première validation) : `ACTIVATE`, `DEACTIVATE` (motif d'au moins 10 caractères),
  `REHEARSAL_START`, `REHEARSAL_END`. La fin de répétition, sans effet public, s'exécute aussitôt. Une seule demande en
  attente à la fois.
- `confirm_index_action` (seconde validation) : refusée si le confirmateur est le demandeur ; les contrôles d'état sont
  rejoués (date, index déjà ouvert, répétition en cours).
- `cancel_index_action` : annulation d'une demande en attente.
- Les deux comptes doivent porter `arbitrage:index-activate` (accordée au seul rôle `ADMIN`) **et** avoir activé la
  double authentification (sinon 403 `MFA_REQUIRED`).
- À la première ouverture, `arbitrage.tasks.send_index_open_alerts` envoie **un seul** courriel aux inscrits confirmés
  de la liste `INDEX_LSO` (migration `contact/0008_index_lso_alerts.py` ; formulaire `src/components/arbitrage/index-alert-form.tsx`
  sur `/index-lso`), jamais pendant une répétition. En l'absence de serveur de messagerie, ce courriel n'est
  aujourd'hui qu'écrit dans le journal.

### Routes (`backend/arbitrage/urls.py`, préfixe `/api/v1`)

| Route | Accès | Rôle |
|---|---|---|
| `GET /arbitrage/decisions`, `GET /arbitrage/decisions/<id>` | `arbitrage:read-all` ou propriétaire | Liste et détail |
| `GET /arbitrage/decisions/<id>/document` | idem | Document de décision (PDF non public, ancien « certificat ») |
| `PATCH /arbitrage/decisions/<id>/dossier-lso` | Comité | Dossier LSO |
| `POST …/notifier-projet`, `…/decision-comite`, `…/valider-comite`, `…/retour-arriere` | Comité | Étapes du cycle |
| `POST …/observations` | Entreprise ou Comité | Observations pendant la contradiction |
| `POST …/publier`, `…/retirer`, `…/corriger`, `…/reevaluer` | Coordination Générale | Index |
| `GET /arbitrage/index`, `GET /arbitrage/index/export` | Public (60 / min / IP) | Index et export CSV ; vide avant publication |
| `GET /arbitrage/index/apercu` | Coordination Générale ou Comité | Aperçu pendant la répétition |
| `POST /arbitrage/index/activation`, `…/<id>/confirmer`, `…/<id>/annuler` | Coordination Générale, MFA | Double validation |
| `GET /arbitrage/verification/<numero>`, `…/<numero>/synthese` | Public (30 / min / IP) | Vérification d'une attestation et synthèse PDF |
| `POST /arbitrage/evaluations/<id>/avis-audit` | Auditeur invité | Avis d'audit (ancienne route `/certifier`) |

La synthèse publique (`arbitrage.tasks.build_synthesis_pdf`) est produite à la demande pour une attestation publiée,
avec QR code et code-barres vers `/lso/verifier/<numero>`. Le document de décision interne
(`generate_decision_document`, ancien `generate_certificate`) porte la mention « Document non public. Seule une
attestation LSO inscrite à l'index public du Programme fait foi ».

### Rôle `LSO_COMMITTEE` et espace `/comite-lso`

Migration `accounts/0017_role_lso_committee.py`. Permissions : `notification:read-own`, `arbitrage:read-all`,
`arbitrage:decide`, `arbitrage:lso-committee`, `document:read-scoped`. Rôle interne : attribué par l'administration,
**double authentification obligatoire** (`InternalMfaGate` dans `src/app/(dashboard)/comite-lso/layout.tsx`), espace
réservé à ce seul rôle dans `src/lib/role-routes.ts` (garde du front sur jeton signé, chapitre 4). Pages :
`/comite-lso` (file des dossiers), `/comite-lso/decisions/[id]` (dossier, notification, observations, décision
motivée, validation) et le lien « Entités évaluées » vers les écrans partagés du moteur. Aucun compte de démonstration
n'existe pour ce rôle.

### Pages publiques et administration

| Page | Fichier | Contenu |
|---|---|---|
| `/index-lso` | `src/app/(public)/index-lso/page.tsx` | Avant publication : page d'attente « Premier index : 30 juin 2028 » et inscription à l'alerte. Après : filtres (recherche, province, secteur, classe, statut, historique, tri), pagination, export CSV |
| `/lso/verifier` et `/lso/verifier/[numero]` | `src/app/(public)/lso/verifier/` | Vérification d'une attestation par son numéro (cible du QR code). Remplace `/lso/verification/[hash]`, supprimée |
| `/verifier` | `src/app/(public)/verifier/page.tsx` | Liste « Documents vérifiables » ; un numéro `GCL-LSO-…` saisi mène à `/lso/verifier/<numero>` |
| `/admin/arbitrage/index-lso` | `src/app/(dashboard)/admin/arbitrage/index-lso/page.tsx` | Coordination Générale : état de l'index, demandes, confirmation par un second compte, répétition, journal des actions |

![Figure : Page publique /index-lso avant la publication : « Premier index : 30 juin 2028 » et inscription à l'alerte « Être averti de la publication »](images/index-lso-attente.png)

![Figure : Administration, index public LSO (/admin/arbitrage/index-lso) : état « Avant publication », bouton d'ouverture grisé jusqu'au 30 juin 2028, demande de répétition, décisions publiables et journal des actions](images/admin-index-lso.png)

La note méthodologique LSO (`GCL-LSO-2026-01`) est retirée de la page Ressources en attendant sa validation : sa page
`/ressources/GCL-LSO-2026-01` la présente « en attente de validation », sans fichier (chapitre 23).

Tests : `backend/arbitrage/tests/test_lso_index.py` (date plancher, double validation par deux comptes, répétition sans
publication, classes C et D jamais publiées, numérotation, expiration) et `tests/e2e/moteur-arbitrage.spec.ts`.

## 22.2 Contrôle des classeurs (`backend/classeurs`)

### Objet

Les classeurs Excel du Programme (premier outil : classeur du Dossier technique d'industrialisation,
`GCL-DTI-2026-01-CLS`) sont délivrés **en exemplaires numérotés** à chaque titulaire. Au dépôt, la plateforme vérifie
que la structure n'a pas été modifiée, enregistre les données saisies en ajout seul, recalcule elle-même les résultats
et publie une vérification d'authenticité sans aucun contenu.

> [!ATTENTION]
> Module **fermé en production** : `CLASSEURS_ENABLED` vaut `DJANGO_DEBUG` par défaut et n'est pas positionné par
> `release.sh`. Fermé, chaque route répond 404 `CLASSEURS_DISABLED` après le contrôle d'accès, la carte « Mes
> classeurs » et la page d'administration sont masquées, et `/verifier/classeur/<id>` ne vérifie rien.

### Modèle de données (migrations `classeurs/0001_initial.py`, `0002_ajout_seul_outil_dti.py`)

| Modèle | Contenu |
|---|---|
| `Outil` | Code (`DTI-2026-01`), référence (`GCL-DTI-2026-01-CLS`), libellé, rôles admis, dernier numéro délivré. Créé par la migration `0002` pour `STUDENT`, `RESEARCHER`, `PROFESSOR`, `EXPERT`, `RESEARCH_CENTER` |
| `VersionModele` | Version du modèle : empreintes de structure et de données de référence, feuilles, cellules, cellules déverrouillées, maquette, fichier chiffré ; statut en vigueur, remplacée ou retirée (motif) |
| `Exemplaire` | Identifiant `GCL-CLS-<outil>-<numéro sur 6 chiffres>` (ou `-MODELE`), type (`TRAVAIL` ou `RESULTAT`), titulaire et nom inscrit, empreintes à la délivrance, mot de passe de protection chiffré, statut (`DELIVRE`, `DEPOSE`, `CONFORME`, `NON_CONFORME`, `REVOQUE`) |
| `VersionExemplaire` | Chaque version déposée : empreintes, cellules, saisies, valeurs affichées, rapport |
| `Depot` | Chaque dépôt : fichier chiffré, analyse antivirale, issue (`IssueDepot`), conformité de structure, identité des données, rapport d'écarts |
| `Recalcul` | Résultats recalculés par la plateforme et écarts « Résultat affiché différent du résultat recalculé » |
| `Delegation` | Délégataire d'un exemplaire (une délégation active au plus par personne ; aucune route ne la crée encore) |

La migration `0002` impose l'**ajout seul** en base (déclencheurs `BEFORE UPDATE OR DELETE` sur
`classeurs_versions_exemplaire`, `classeurs_depots`, `classeurs_recalculs`).

### Empreintes (`gcl_emp.py`, algorithme `GCL-EMP-1`)

Module autonome, sans Django, qui reproduit à l'identique le code de référence de l'annexe A de la spécification
(`gcl_empreinte.py`). Deux empreintes SHA-256 : **structure** (feuilles, formules normalisées, cellules verrouillées)
et **données** (valeurs saisies). Les feuilles « Contrôle » et « _identite » sont exclues. Le test
`classeurs/tests/test_empreintes.py` vérifie les empreintes attendues du classeur pilote. Aucune règle de normalisation
ne se modifie sans une nouvelle version de l'algorithme.

### Délivrance, dépôt, recalcul

- **Délivrance** (`services.delivrer`, `generation.py`) : le fichier n'est pas réécrit par une bibliothèque (les valeurs
  calculées seraient perdues) ; seules les parties XML utiles sont modifiées : feuille « _identite » très masquée,
  feuille « Contrôle » (identifiant, outil, version, type, date, titulaire, empreintes, adresse de vérification), QR
  code et code-barres Code 128, protection de chaque feuille et de la structure par un mot de passe aléatoire propre à
  l'exemplaire.
- **Dépôt** (`services.deposer`, contrôles 1 à 6 de la section 7.1, `analyse.py`) : format `.xlsx`, taille au plus
  `CLASSEURS_TAILLE_MAX_MO` (10 Mo), archive saine, aucune macro, aucun lien externe, antivirus ; analyse dans un
  processus Python isolé (`python -I classeurs/gcl_emp.py --analyse`, limites de mémoire, de temps processeur et délai) ;
  identifiant connu ; exemplaire ni révoqué ni d'une version retirée (ou remplacée depuis plus de
  `CLASSEURS_DELAI_VERSION_PRECEDENTE_JOURS`, 90 jours). Issues : nouvelle version, sans modification, refusé
  (structure modifiée), conforme ou non conforme (résultat officiel).
- **Recalcul** (`recalcul.py`, tâche `classeurs.tasks.recalculer_version`) : la plateforme ne lit jamais les résultats
  du fichier déposé ; elle recopie seulement les cellules déverrouillées dans le modèle enregistré et recalcule avec son
  propre moteur. `CLASSEURS_MOTEUR_RECALCUL=aucun` (défaut) : aucun moteur installé, recalcul consigné « Moteur de
  recalcul non installé », aucun résultat officiel ; `libreoffice` : LibreOffice sans interface
  (`CLASSEURS_SOFFICE`, délai `CLASSEURS_RECALCUL_DELAI_S`).
- **Rapports** : PDF (`rapport_pdf.py`) et CSV ; toute valeur exportée commençant par `=`, `+`, `-` ou `@` est
  neutralisée (injection de formules).
- **Vérification publique** (`verification_publique`) : authenticité, outil, version, type, date de délivrance,
  statut et **initiales** du titulaire, jamais de nom complet, de contenu ni de montant ;
  `CLASSEURS_VERIFICATIONS_PAR_MINUTE` (30) par IP.

### Permissions et routes

`classeur:use` (étudiant, chercheur, professeur, expert, centre de recherche) : obtenir **ses** exemplaires, les
déposer, consulter leur historique. `classeur:read-all` (responsables du suivi `FOLLOWUP_OFFICER`, `PME_OFFICER`,
administration) : historique, rapports, comparaison d'un fichier. `classeur:manage` (administration) : versions de
modèle, révocation, retrait. Un exemplaire n'est lisible que par son titulaire, un délégataire actif ou un compte
`classeur:read-all` ; sinon 404, comme un identifiant inconnu.

| Route (préfixe `/api/v1`) | Permission |
|---|---|
| `GET /classeurs/outils`, `POST /classeurs/outils/<code>/exemplaires`, `GET /classeurs/exemplaires`, `POST /classeurs/depots` | `classeur:use` |
| `GET /classeurs/exemplaires/<id>`, `…/fichier`, `…/comparaison`, `…/depots/<depot>/rapport.pdf`, `…/rapport.csv` | Titulaire, délégataire ou `read-all` |
| `GET /classeurs/verification/<id>` | Public |
| `GET /admin/classeurs/outils`, `GET /admin/classeurs/exemplaires` | `manage` ou `read-all` |
| `POST /admin/classeurs/versions`, `…/versions/<id>/retrait`, `…/exemplaires/<id>/revocation` | `manage` |

Une version de modèle s'enregistre aussi en ligne de commande, opération journalisée :

```bash
cd backend
.venv/bin/python manage.py enregistrer_modele_classeur --outil DTI-2026-01 --version 1.0 \
    --libelle "1.0, novembre 2026" chemin/Classeur_DTI_GCL-DTI-2026-01-CLS.xlsx
```

Front : carte « Mes classeurs » de la page « Vos outils » (`src/components/classeurs/mes-classeurs.tsx`,
`exemplaire-prive.tsx`, `ecarts.tsx`), administration `/admin/classeurs`, vérification publique
`/verifier/classeur/[id]`. Client : `src/lib/classeurs.ts`.

![Figure : Administration des classeurs (/admin/classeurs) sur le poste de développement (module fermé en production) : réglages, enregistrement d'une version de modèle, outil DTI sans version enregistrée, registre des exemplaires vide](images/admin-classeurs.png)

Tests : `classeurs/tests/test_empreintes.py`, `classeurs/tests/test_api.py` (contrôles du dépôt, propriété des
exemplaires, vérification publique sans nom complet, module fermé).

Réglages (`backend/config/settings.py`) : `CLASSEURS_ENABLED`, `CLASSEURS_VERIFICATION_BASE_URL` (défaut `APP_URL`),
`CLASSEURS_DELAI_VERSION_PRECEDENTE_JOURS` (90), `CLASSEURS_CONSERVATION_ANNEES` (10), `CLASSEURS_TAILLE_MAX_MO` (10),
`CLASSEURS_ANALYSE_ISOLEE` (vrai ; faux dans les tests unitaires), `CLASSEURS_ANALYSE_MEMOIRE_MO` (512),
`CLASSEURS_ANALYSE_DELAI_S` (30), `CLASSEURS_MOTEUR_RECALCUL` (`aucun`), `CLASSEURS_SOFFICE`,
`CLASSEURS_RECALCUL_DELAI_S` (120), `CLASSEURS_VERIFICATIONS_PAR_MINUTE` (30). L'isolement réseau du processus
d'analyse relève du déploiement (`PrivateNetwork=yes` sous systemd ou équivalent) et n'est pas encore en place.

## 22.3 Garde d'énumération et modules fermés

`core/throttling.EnumerationGuardMiddleware` compte les refus 401, 403 et 404 de l'API pour détecter l'énumération
(§4.4). Depuis ce lot, une réponse 404 d'un **module fermé par son drapeau** (codes `SUJETS_DISABLED`,
`CLASSEURS_DISABLED`, `REGISTRY_DISABLED`, `MODULE_CLOSED_CODES`) n'est plus comptée : sinon, les tableaux de bord qui
sondent ces modules bloqueraient une adresse IP partagée (campus, entreprise). Le module répond la même chose à tous,
sans rien révéler d'un objet.

## 22.4 Page « Santé mentale et bien-être » et bouton « Parler à quelqu'un »

Note `GCL-SITE-2026-11-SM` et décisions du 12 novembre 2026.

- **Coordonnées de la cellule d'écoute** : `backend/core/cellule_ecoute.py` et `src/lib/ecoute.ts` (`CELLULE_ECOUTE`) :
  numéro dédié joignable 24 heures sur 24 sur WhatsApp, distinct du numéro général du Programme, et adresse
  ecoute@generationcontenulocal.cd. La plateforme **n'enregistre aucun recours** à la cellule : ces coordonnées sont
  seulement affichées. Une ligne est ajoutée en bas des courriels de bienvenue et de confirmation d'inscription
  (`with_email_footer`).
- **Bouton « Parler à quelqu'un »** (`src/components/ecoute/talk-to-someone.tsx`, inséré par
  `src/components/layout/dashboard-shell.tsx`) : toujours visible dans les espaces des bénéficiaires listés par
  `BENEFICIARY_SPACE_PREFIXES` (étudiants y compris le parcours KYU, chercheurs, encadreurs, laboratoires, MPME,
  fidèles, Particuliers, détenteurs de technologies). Exclus : espaces internes, jurys, organes, partenaires, donneurs
  d'ordre, institutions, investisseurs et communautés. Le bouton affiche les coordonnées et n'envoie rien.
- **Page publique** `/ecoute` (`src/app/(public)/ecoute/page.tsx`, blocs `src/components/public/ecoute-blocks.tsx`),
  adresse demandée par la note, publiée le 19 novembre 2026 à la demande du client (le drapeau
  `NEXT_PUBLIC_ECOUTE_PAGE_ENABLED` a été supprimé). L'ancienne adresse `/sante-mentale` redirige en 301
  (`next.config.ts`). L'espace connecté de l'équipe d'écoute (`LISTENING_TEAM`) est à `/espace-ecoute`. Liens : menu
  « Participer », pied de page (« Cellule d'écoute »), Contact, À propos, rubriques « Vous n'êtes pas seul », guichet
  GCL-HCRC (`/guichets/gcl-hcrc` et `/guichets`), sitemap. Les encadrés « Point à valider » de la note ne sont pas
  publiés ; le PDF du Guide du bien-être (GCL-GUIDE-BE-2026-01) reste non publié.
- Tests : `tests/e2e/sante-mentale.spec.ts`, `tests/e2e/gouvernance-navigation.spec.ts`,
  `src/components/ecoute/talk-to-someone.test.ts`.

## 22.5 Vocabulaire MPME et attestation, Cash-Flow Direct

- **MPME** : tous les libellés stockés en base passent de « PME » à « MPME » (micro, petites et moyennes entreprises).
  Migrations de libellés seulement (aucune donnée modifiée, seules les listes de choix changent) :
  `arbitrage/0009_libelles_mpme`, `contact/0007_libelles_mpme_attestation`, `dcl/0005_libelles_mpme_attestation`,
  `documents/0008_libelles_mpme_attestation`, `finance/0004_libelles_mpme_attestation`,
  `pme_followup/0003_libelles_mpme_attestation`, `tco/0007_libelles_mpme_attestation`,
  `technologies/0003_libelles_mpme_attestation`. Les identifiants techniques restent : rôle `SME`, application
  `pme_followup`, rôle `PME_OFFICER`, adresse `/tableau-de-bord/pme`, code `CFD-PME-2026`.
- **Attestation** : le Programme délivre des attestations, pas des certifications (« Attestation du Bootcamp »,
  « Rapport de diagnostic IVP-MPME », « Attestation GCL »). Le mot « certification » ne reste que pour les normes ISO
  détenues par les entreprises, la déclaration sur l'honneur (« je certifie ») et les identifiants de code
  (`EvaluationCertifyView`, `juries` : champ `certification`).
- **Cash-Flow Direct** ouvre le **31 décembre 2027** : `dashboards.catalog.CASH_FLOW_DIRECT_OPENING`
  (`2027-12-31`), `src/components/public/cash-flow-direct-actions.tsx` (`CFD_OPENING`), message unique
  `CFD_CLOSED_MESSAGE` (`src/lib/cash-flow-direct.ts`) et `CASH_FLOW_DIRECT_CLOSED` côté API. Le formulaire
  CFD-PME-2026, qui annonçait encore l'ancienne date, n'est plus publié (chapitre 23).
