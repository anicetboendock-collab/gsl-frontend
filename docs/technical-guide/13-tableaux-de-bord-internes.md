# 13. Tableaux de bord internes de l'Incubateur

Référence : *Dossier complet développeur v3.1*, fin de la Partie C (« Tableaux de bord internes de l'Incubateur »,
sections 1 à 3 et règles communes) et Partie E (circuit de la dépense). Trois espaces, chacun réservé à une fonction :

| Rôle | Espace | Module |
|---|---|---|
| `FOLLOWUP_OFFICER` : Responsable du suivi du Mémoire-projet d'entreprise | `/suivi-memoire` | `backend/followup` (étendu) |
| `PME_OFFICER` : Responsable du suivi-évaluation du Parcours MPME | `/suivi-pme` | `backend/pme_followup` |
| `JURY_OFFICER` : Responsable du suivi-évaluation et de l'organisation des jurys | `/suivi-jurys` (+ `/espace-jury` pour les membres) | `backend/juries` |

L'administration (`ADMIN`) garde un accès complet aux trois espaces (liens dans la navigation de `/admin`).

## 13.1 Règles communes (appliquées par le code)

- **Double authentification obligatoire** : `core/internal_access.py`. Toute vue des modules internes hérite de
  `InternalApiView` ; un titulaire d'un rôle interne dont `User.mfa_enabled` est faux reçoit `403 MFA_REQUIRED`
  (état lu en base à chaque appel : une MFA activée en cours de session compte aussitôt). Côté interface,
  `src/components/internal/mfa-gate.tsx` (`InternalMfaGate`) remplace l'espace par l'écran d'activation
  (`POST /auth/mfa/setup` puis `/auth/mfa/verify`). Les routes de session, de MFA et de notifications restent ouvertes.
  L'administration n'y est pas soumise (à confirmer, § 13.6).
- **Droits par fonction et par projet** : permissions dans `core/permissions.py` ; un responsable du suivi peut être
  *attitré* à un projet (`FollowUp.officer`) : lui seul (avec l'administration) en valide alors les tranches.
- **Séparation des tâches** : personne ne valide un élément qu'il a déposé ou déjà validé (contrôles serveur, 403) ;
  le responsable du suivi ne fixe aucun montant (pas de `followup:manage`) et ne paie pas (aucune route de
  versement ; `followup:pay` reste à l'administration pour la seule contre-passation).
- **Données personnelles** : l'annuaire et les fiches ne sont servis qu'aux fonctions du suivi ; les indicateurs sont
  agrégés.
- **Journal d'audit** : chaque écriture et chaque consultation sensible (vue d'ensemble, annuaire, fil d'échanges,
  fichiers) passe par `write_audit_log`.

## 13.2 Suivi du Mémoire-projet (`/suivi-memoire`)

**Étapes** (`followup/outcomes.py`, dernier jalon franchi) : `CANDIDATURE` (candidature retenue sans dossier),
`MISE_EN_RELATION` (dossier ouvert), `CONVENTION_SIGNEE`, `PLAN_RECHERCHE`, `MI_PARCOURS`, `LIVRABLE_FINAL`,
`JURY_SPECIAL` (dossier inscrit à une session par le module des jurys), `ISSUE` (création d'entreprise, embauche,
Bootcamp de renforcement).

**Pages** : vue d'ensemble (alertes, projets par étape, filtres guichet / université / entreprise / laboratoire /
promotion / étape, retards, tranches à valider, candidatures en attente), fiche du projet (acteurs, calendrier,
livrables, validations de la supervision, contrôle de conformité, demande de paiement, fil d'échanges, historique),
indicateurs, annuaire.

**Nouveaux champs** (migrations `followup/0004`, `0005`) : `FollowUp.tutor_validation_required` (figé à la
signature ; rempli à vrai pour les projets existants financés par une entreprise), `promotion` (année de début),
`officer`, `jury_session_ref`, `jury_scheduled_at`, `outcome`, `outcome_at`, `outcome_ref` ; `Deliverable.payment_request_*` ;
`DeliverableDecision.corrections`, `payment_request_id` ; `Payment.source` (`MANUEL` historique / `FINANCE`),
`payment_request_id` (unique par versement), `recorded_by` facultatif ; nouvelle table `followup_messages`
(`ProjectMessage`, en ajout seul : messages, comptes rendus de réunion avec pièce jointe, relances automatiques).

![Figure : Fiche d'un projet dans /suivi-memoire : acteurs, livrables, validations attendues et contrôle de conformité (refus avec corrections attendues)](images/suivi-memoire-projet.png)

### Paiement des tranches : avant / après

| | Avant (v1.8) | Après (dossier v3.1) |
|---|---|---|
| Condition | décision « valider » du Programme, avis facultatifs | dépôt **et** validation du directeur de mémoire **et**, si la convention le prévoit, du tuteur industriel |
| Qui valide | administrateur (`followup:decide`) | responsable du suivi (attitré le cas échéant) ou administration, après contrôle de conformité |
| Effet | tranche « à verser » | `finance.services.create_payment_request(...)` dans la même transaction (409 et rien de validé si le module financier est absent ou refuse) |
| Paiement | saisi par l'administrateur (`POST …/versements`) | exécuté dans le circuit de la dépense ; enregistré à réception du signal `finance.signals.payment_executed` |
| Montant | modifiable au versement | tranche prévue au plan, jamais saisie au moment de la validation |
| Refus | décision « à corriger » | motif **et corrections attendues** obligatoires, notifiés à l'étudiant et au directeur de mémoire |

Contrat avec `finance` (`followup/finance_bridge.py`) : appel
`create_payment_request(origin="FOLLOWUP_TRANCHE", origin_id=<livrable>, amount, currency, beneficiary_user_id,
project_ref=<dossier>, label="Bourse : <livrable> · <boursier>", requested_by=<User>)` ; récepteurs
`on_payment_executed` (versement en ajout seul, idempotent par `payment_request_id`, écarts de devise ou de montant
signalés au suivi) et `on_payment_reversed` (contre-passation), branchés dans `FollowupConfig.ready()`. Le module
financier doit figurer dans `INSTALLED_APPS` : sinon la validation répond 409 « circuit de la dépense indisponible ».

### Routes

| Route | Droit | Objet |
|---|---|---|
| `GET /suivi-memoire/projets` | `followup:officer` | vue d'ensemble filtrable (`guichet`, `universite`, `entreprise`, `laboratoire`, `promotion`, `etape`, `officer`, `late`, `toValidate`, `search`) |
| `GET /suivi-memoire/candidatures` | `followup:officer` | candidatures retenues sans dossier |
| `GET /suivi-memoire/indicateurs` | `followup:officer` | indicateurs agrégés et facettes |
| `GET /suivi-memoire/annuaire?type=` | `followup:officer` | interlocuteurs par université, entreprise, centre et projets communs |
| `POST /suivi-memoire/livrables/{id}/validation` | `followup:decide` | contrôle de conformité (identique à `POST /admin/suivis/livrables/{id}/decision`) |
| `GET, POST /suivis/{id}/messages` | relation au projet (suivi : `followup:message`) | fil d'échanges |
| `GET /suivis/messages/{id}/piece-jointe` | relation au projet | pièce jointe, lecture journalisée |

Liens avec les jurys (`followup/outcomes.py`) : `jury_ready_follow_ups()`, `mark_jury_scheduled()`,
`record_outcome()` (notifie l'étudiant, le directeur, l'entreprise partenaire et le suivi ; l'issue s'affiche dans
leurs tableaux de bord). Indicateurs réutilisables : `followup.indicators.memoire_indicators()`.

Rappels : la tâche existante `followup.tasks.send_due_reminders` prévient aussi le tuteur et le responsable du
suivi d'un retard et ajoute une **relance automatique** au fil d'échanges.

## 13.3 Suivi-évaluation du Parcours MPME (`/suivi-pme`)

Référence : *Dossier complet développeur v3.1*, Partie C, « Tableaux de bord internes de l'Incubateur », section 2 et « Règles communes » ; Partie E pour les données financières.

### Rôle et accès

| Fonction | Rôle | Permissions |
| --- | --- | --- |
| Responsable du suivi-évaluation du Parcours MPME | `PME_OFFICER` | `pme-followup:read`, `pme-followup:manage`, `document:upload-own`, `document:read-own` |
| Incubateur (décision sur les dossiers d'Attestation GCL) | `ADMIN` | `pme-followup:read`, `pme-followup:manage`, `pme-followup:decide` |

- Double authentification obligatoire : toutes les vues héritent de `core.internal_access.InternalApiView` (403 `MFA_REQUIRED` tant que la MFA du responsable n'est pas activée) ; côté web, la mise en page est enveloppée par `<InternalMfaGate>`.
- Espace web : `/suivi-pme` (vue d'ensemble), `/suivi-pme/pme` (liste), `/suivi-pme/pme/[id]` (fiche), `/suivi-pme/attestations` (dossiers d'Attestation GCL).
- Données personnelles du dirigeant (nom, e-mail, téléphone) : seulement pour `pme-followup:manage`. Les bénéficiaires effectifs ne sont jamais exposés par ce module.

### Modèle (`backend/pme_followup`)

- `PmeJourney` : un parcours par MPME (entité `arbitrage.EvaluatedEntity` de type SME), ouvert automatiquement (`services.sync_journeys`) ; l'inscription date de l'enregistrement de l'entité. Dates de clôture du diagnostic, de la mise à niveau et des formations, date de première attestation, dernière activité.
- Les diagnostics IVP-MPME restent dans le moteur d'arbitrage (`Evaluation`, grille `IVP`, statut `VALIDATED`) : lus, jamais modifiés.
- `StepPiece` et `StepClosure` (ajout seul) : pièces versées au dossier d'une étape et décision de clôture (validée ou refusée, motivée), avec un instantané de ce qui a été vérifié.
- `UpgradePlan` / `UpgradeAction` (domaines : documents légaux, obligations fiscales et sociales, gouvernance, qualité, sécurité, tenue des comptes), `TrainingAttendance`, `AnnualReview`, `Referral` (donneur d'ordre `PRINCIPAL`), `DeclaredContract`, `DeclaredJobs`.
- `AttestationDossier` (PREPARE → SOUMIS → ACCORDEE ou REFUSEE), `AttestationPiece` et `AttestationDecision` (ajout seul).
- `JourneyEvent` (historique, ajout seul) et `AlertLog` (idempotence des alertes).
- Déclencheurs PostgreSQL d'ajout seul (migration `0002_append_only`) sur les pièces, clôtures, pièces de clôture, pièces et décisions d'attestation et l'historique. Ces tables ne pointent ni vers l'entité ni vers une évaluation : la suppression d'une entité détache le parcours (`entity` à NULL, `entity_name` conservé).

### Étapes

Inscription, diagnostic IVP-MPME, plan de mise à niveau, formations suivies, Attestation GCL, suivi annuel, référencement auprès des donneurs d'ordre, contrats obtenus. L'« étape atteinte » d'une MPME est la plus avancée dont la date est connue ; la « prochaine étape » est la première non franchie.

Clôtures validées sur pièces :

| Étape | Préalables |
| --- | --- |
| Diagnostic | au moins une pièce, un diagnostic IVP-MPME validé |
| Mise à niveau | diagnostic clôturé, plan avec au moins une action, aucune action à faire ou en cours, au moins une action réalisée |
| Formations | au moins une formation suivie |

La validation du diagnostic délivre le « Rapport de diagnostic IVP-MPME », celle de la mise à niveau le « Plan de mise à niveau » ; le suivi annuel délivre un « Rapport de suivi annuel » et le référencement un « Dossier de référencement fournisseur » (tous dans « Mes documents officiels » de la MPME, par `documents.official.issue`).

### Séparation des tâches (règle commune)

- Une clôture n'est jamais validée ni refusée par la personne qui a téléversé l'une de ses pièces : 403 `SEPARATION_DES_TACHES`. Le responsable verse au dossier les pièces déposées par la MPME et statue ; s'il a lui-même téléversé une pièce, un autre responsable statue.
- Un dossier d'Attestation GCL n'est jamais décidé par la personne qui l'a préparé, soumis ou y a versé (ou téléversé) une pièce : 403 `SEPARATION_DES_TACHES`. Le responsable du suivi n'a pas `pme-followup:decide` : 403 `FORBIDDEN`.

### Attestation GCL

- Préparation : diagnostic, mise à niveau et formations clôturés ; dernier diagnostic d'une classe requise ; compte non bloqué par le disjoncteur d'intégrité (IIAC) ; aucun dossier en cours ; une attestation encore valable ne peut être renouvelée qu'à l'intérieur de la fenêtre de renouvellement.
- Soumission : au moins une pièce ; l'administration est notifiée.
- Décision motivée de l'Incubateur ; accordée : `official.issue(kind=ATTESTATION_GCL, valid_until=+2 ans)` au dirigeant de la MPME (nom imprimé : la MPME), dans la même transaction que la décision.
- L'échéance affichée est celle de la dernière Attestation GCL non révoquée du dirigeant (délivrée par ce module ou manuellement).

### Alertes et tâche périodique

| Alerte | Condition (défaut) | Destinataires |
| --- | --- | --- |
| Attestation à renouveler | échéance dans 90 jours ou dépassée | responsables du suivi et MPME |
| MPME inactive | aucune activité depuis 180 jours (actions du suivi, diagnostics, pièces déposées par la MPME) | responsables du suivi |
| Plan de mise à niveau en retard | action à faire ou en cours après son échéance | responsables du suivi et MPME |

`pme_followup.tasks.send_alerts` (quotidienne) : une alerte n'est notifiée qu'une fois par parcours, type et clé (`AlertLog` : attestation, date de dernière activité, action et échéance) ; un report d'échéance ou une nouvelle période d'inactivité en déclenche une nouvelle. Type de notification : `DEADLINE_REMINDER` (alertes) et `STATUS_CHANGED` (clôtures, soumissions, décisions).

### Indicateurs

`pme_followup.indicators.pme_indicators()` (agrégés, sans donnée personnelle, aussi lus par le suivi-évaluation consolidé) : MPME par étape atteinte et par classe, progression moyenne de classe (A = 4 … D = 1, entre le premier et le dernier diagnostic validé), délais moyens par étape (jours depuis l'étape franchie précédente), MPME attestées (attestation valide) et référencées, contrats de sous-traitance signés (et montants par devise), emplois déclarés, coût moyen d'accompagnement par MPME.

Coût moyen : dépenses du dispositif `PARCOURS_PME` lues par `finance.services.dispositif_spending(dispositif=...)` (Partie E) divisées par le nombre de MPME suivies. Tant que le module financier ne fournit pas cette fonction (ImportError ou AttributeError), l'indicateur renvoie `{"available": false, "message": "Données financières non encore disponibles"}`.

### API (`/api/v1/suivi-pme/...`)

| Méthode et chemin | Permission |
| --- | --- |
| `GET pme` (filtres `step`, `classification`, `sector`, `territory`, `alert`, `search`) | read |
| `GET pme/{id}` | read |
| `GET indicateurs`, `GET alertes` | read |
| `GET attestations` (filtre `status`) | read |
| `GET documents/{id}/fichier` (pièce du suivi, lecture journalisée) | read |
| `GET donneurs-ordre` | manage |
| `POST pme/{id}/pieces`, `POST pme/{id}/clotures` | manage |
| `PUT pme/{id}/plan`, `POST pme/{id}/plan/actions`, `PATCH actions/{id}` | manage |
| `POST pme/{id}/formations`, `PATCH formations/{id}` | manage |
| `POST pme/{id}/suivis-annuels`, `POST pme/{id}/referencements`, `PATCH referencements/{id}` | manage |
| `POST pme/{id}/contrats`, `PUT pme/{id}/emplois` | manage |
| `POST pme/{id}/attestations`, `POST attestations/{id}/pieces`, `POST attestations/{id}/soumission` | manage |
| `POST attestations/{id}/decision` | decide |

Chaque écriture est horodatée dans l'historique du parcours et dans le journal d'audit chaîné (`pme_followup.*`).

### Règles par défaut à valider par la direction

Réglables par `settings` sans modifier le code (`pme_followup/rules.py`) :

| Réglage | Défaut |
| --- | --- |
| `PME_FOLLOWUP_RENEWAL_WINDOW_DAYS` | 90 jours avant l'échéance |
| `PME_FOLLOWUP_INACTIVITY_DAYS` | 180 jours |
| `PME_FOLLOWUP_UPGRADE_GRACE_DAYS` | 0 (retard dès le lendemain de l'échéance) |
| `PME_FOLLOWUP_ATTESTATION_CLASSES` | A et B (« niveau requis ») |
| `PME_FOLLOWUP_FINANCE_DISPOSITIF` | `PARCOURS_PME` |

Fixé par le dossier : barème A ≥ 85, B 60 à 84, C 35 à 59, D < 35 ; Attestation GCL valable deux ans avec un suivi annuel.

### Démonstration

`core/demo/pme_followup_seed.py` : `seed_pme_followup(admin, log)` (idempotent) s'appuie sur les MPME du moteur d'arbitrage. Tshikala (classe A) : étapes clôturées sur pièces, dossier d'Attestation GCL soumis (ou suivi annuel si une attestation est déjà valable), référencement retenu, contrat, emplois. Kayembe (classe C) : plan en cours. Mbuyu (classe B, compte bloqué) : action du plan en retard. Compte : `suivi.pme@gcl.demo.cd` (secret TOTP au § 13.5). `reset_pme_followup(users)` conserve les parcours ayant un historique en ajout seul et renvoie les pièces à conserver.

## 13.4 Organisation des jurys et suivi-évaluation consolidé (`/suivi-jurys`, `/espace-jury`)

Référence : *Dossier complet développeur v3.1*, Partie C, « Tableaux de bord internes de l'Incubateur », section 3
et « Règles communes » ; Partie E (sections 5 et E7) pour le coût par résultat et les rapports.

### Rôles et accès

| Fonction | Rôle | Accès |
|---|---|---|
| Responsable du suivi-évaluation et de l'organisation des jurys | `JURY_OFFICER` | `/suivi-jurys` ; API `/api/v1/suivi-jurys/*` (`juries:manage`, `juries:read`, `me:read`) ; double authentification obligatoire (`InternalApiView`, 403 `MFA_REQUIRED`) |
| Administration | `ADMIN` | Tout ce qui précède, plus la modification des cibles (`me:configure`) |
| Membre d'un jury | tout compte invité à une session (rôle `JURY` ou autre) | `/espace-jury` ; API `/api/v1/jurys/*` ; **aucune permission** : l'accès découle de l'appartenance active à la session et d'une convocation reçue (404 sinon) |

Le rôle `JURY` et ses pages `/jury` (revue des TCO) sont inchangés.

### Module `backend/juries`

| Fichier | Rôle |
|---|---|
| `models.py` | Sessions, membres, dossiers, convocations, accusés, engagements, déclarations, retraits, évaluations et notes, décisions, PV et signatures, revue externe des résultats (`certification`), cibles, rapports, journal des rappels |
| `rules.py` | Composition attendue par type de jury, voix délibérative, quorum, texte de l'engagement de confidentialité, réglages |
| `access.py` | Contrôle objet par objet (anti-BOLA) et préalables d'accès d'un membre à un dossier |
| `services.py` | Règles métier (transactions, audit, notifications) |
| `indicators.py` | Cadre de résultats, coût par résultat (gardes MPME et finance) |
| `pdf.py`, `reports.py` | PV en PDF (rendu à la demande du contenu figé) ; rapports d'activité périodiques |
| `tasks.py` | `juries.tasks.send_reminders` (tâche périodique idempotente) |
| `api.py`, `schemas.py`, `presenters.py`, `urls.py` | Routes documentées (OpenAPI) et mise en forme |

#### Parcours d'une session

`PLANIFIEE` → `CONVOQUEE` (composition complète, au moins un dossier, lieu ou lien renseigné) → `EN_EVALUATION`
(ouverture de la grille) → `PV_EN_SIGNATURE` (chaque dossier décidé) → `PV_SIGNE` (toutes les signatures requises ;
la revue externe des résultats est ouverte « à transmettre », échéance par défaut J+30) → `PUBLIEE`. `ANNULEE` (motif) possible
avant la préparation du PV ; une replanification (date, modalité, lieu, lien) après convocation envoie une nouvelle
convocation numérotée et exige un nouvel accusé.

Types : `JURY_SPECIAL` (dossiers `followup.FollowUp` prêts : livrable final validé ; FK `PROTECT`),
`SELECTION_CANDIDATURES` (candidatures soumises ; FK `SET_NULL`, libellé et nom figés), `BOOTCAMP_NMVF`
(participant : compte et/ou libellé libre). Référence `JS-`, `SC-` ou `BC-AAAA-NNN`.

#### Composition (`rules.py`)

| Type | Minimum par collège |
|---|---|
| Jury Spécial | référent scientifique 1, entreprise partenaire 1, investisseur 1, régulateur 1, Programme 1 (anciens collèges, voir l'encadré) |
| Sélection des candidatures | référent scientifique 1, entreprise partenaire 1, Programme 1 |
| Bootcamp NMVF | référent scientifique 1, entreprise partenaire 1, Programme 1 |

> [!ATTENTION]
> Composition validée du Jury Spécial (page publique Gouvernance, note GCL-SITE-2026-11-COR) : un représentant de
> l'Incubateur, qui le préside ; un représentant de l'entreprise ou de l'institution qui a validé le sujet ; un
> universitaire indépendant de la discipline, extérieur à l'université du candidat ; un expert sectoriel du guichet
> concerné ; pour le jury de sortie, un expert financier. L'encadreur assiste au jury sans voix délibérative. Les
> minimums par collège de `rules.py` ci-dessus datent de l'ancienne composition et n'ont pas encore été alignés : en
> attendant, ils sont surchargeables par `settings.JURY_COMPOSITION`.

Toujours : au moins 3 membres votants (`JURY_MIN_VOTING_MEMBERS`) ; l'entreprise partenaire a toujours voix
délibérative (refus 400 sinon). Voix par défaut : tous les collèges votent sauf le régulateur (voix consultative,
modifiable). Les minimums sont surchargeables par `settings.JURY_COMPOSITION`.

#### Règles communes appliquées

- **Préalables d'accès aux dossiers**, dans l'ordre : accusé de réception de la dernière convocation, engagement de
  confidentialité (texte, version et empreinte figés), déclaration de conflit d'intérêts couvrant le dossier
  (déclaration d'ensemble postérieure à l'inscription du dossier, ou déclaration propre au dossier). Codes 403 :
  `ACKNOWLEDGEMENT_REQUIRED`, `CONFIDENTIALITY_REQUIRED`, `COI_DECLARATION_REQUIRED`, `RECUSED`. La liste des dossiers
  n'est montrée qu'après l'engagement de confidentialité.
- **Retrait automatique** : un conflit déclaré crée un `Recusal` (ajout seul) ; le membre ne voit plus le dossier, ses
  notes sont refusées (403 `RECUSED`) et une note donnée avant la déclaration est exclue de la moyenne. Un lien direct
  (candidat, directeur de mémoire, tuteur, participant) entraîne aussi un retrait automatique.
- **Notes** : membres votants seulement, une note par critère (0 à max), définitive ; total ramené sur 20. Moyenne et
  quorum (la moitié, arrondie au supérieur, des votants non retirés) calculés sur les seuls votants non retirés.
- **Personne ne valide ce qu'il a préparé** : la personne qui prépare le PV n'est pas signataire (403 si elle tente).
- **PV** : contenu JSON canonique figé, empreinte SHA-256 (`content_hash`) ; chaque signature porte le signataire,
  l'horodatage et l'empreinte signée, qui doit être celle du PV (409 sinon).
- **Ajout seul** (déclencheurs PostgreSQL, migration `0002_append_only`) : convocations, accusés, engagements,
  déclarations, retraits, évaluations, notes, décisions, PV, signatures, historique de la revue externe, rapports.
  Les grilles ne changent que d'état actif.
- **Données personnelles** : un membre ne voit des autres que leur nom et leur collège, jamais leurs notes ; le lien de
  visioconférence n'apparaît qu'après l'accusé de réception.
- **Audit** : chaque écriture et chaque consultation de dossier, pièce, PV ou rapport passe par `write_audit_log`.

![Figure : Session de jury au procès-verbal signé : composition vérifiée, préalables des membres, PV figé (empreinte SHA-256) et signatures, revue externe des résultats (« Certification » dans l'écran)](images/jurys-pv-signe.png)

#### Publication

`POST /suivi-jurys/sessions/{id}/publication` (PV signé) : pour le Jury Spécial,
`followup.outcomes.record_outcome(...)` inscrit l'issue (création d'entreprise, embauche, Bootcamp de renforcement)
dans le suivi du Mémoire-projet (tableaux de bord et notifications de l'étudiant, de l'encadreur, de l'entreprise
partenaire et des responsables du suivi) et la décision est rangée dans « Mes documents officiels » de l'étudiant
(`DECISION_JURY`, idempotent, après validation de la transaction). L'inscription d'un dossier appelle
`mark_jury_scheduled`. Autres jurys : le candidat ou le participant est notifié.

#### Suivi-évaluation consolidé

`GET /suivi-jurys/suivi-evaluation?period=AAAA` : indicateurs `MP_*` (`followup.indicators.memoire_indicators`),
`PME_*` (`pme_followup.indicators.pme_indicators`, sinon « Indicateurs du Parcours MPME non encore disponibles »),
`BC_*` (sessions du Bootcamp NMVF) et `JURY_*`, comparés aux cibles `ResultTarget` de l'année
(`PUT …/cibles`, `me:configure`). Coût par résultat : `finance.services.dispositif_spending(dispositif=…)`
(`MEMOIRE_PROJET`, `PARCOURS_PME`, `BOOTCAMP`) ; en son absence (`ImportError`, `AttributeError`) ou en cas
d'erreur, « Données financières non encore disponibles ». Rapports d'activité : `POST /suivi-jurys/rapports`
(PDF reportlab chiffré dans le stockage, empreinte du fichier et des données figées).

#### Rappels (`juries.tasks.send_reminders`, toutes les heures)

Convocation non accusée après 48 h (`JURY_ACK_REMINDER_HOURS`) ; déclaration de conflits incomplète à 3 jours
(`JURY_COI_REMINDER_DAYS`) de la session ; revue externe en retard (aux responsables des jurys). Idempotent
(`ReminderLog`).

### Routes

| Méthode | Chemin | Droit |
|---|---|---|
| GET | `/suivi-jurys/apercu` | `juries:read` |
| GET, POST | `/suivi-jurys/sessions` | `juries:read`, `juries:manage` |
| GET, PATCH | `/suivi-jurys/sessions/{id}` | `juries:read`, `juries:manage` |
| POST | `/suivi-jurys/sessions/{id}/statut` (`OUVRIR_EVALUATION`, `ANNULER`) | `juries:manage` |
| POST | `/suivi-jurys/sessions/{id}/membres` ; PATCH `/suivi-jurys/membres/{id}` ; POST `/suivi-jurys/membres/{id}/retrait` | `juries:manage` |
| GET | `/suivi-jurys/candidats-membres?search=` | `juries:manage` |
| GET | `/suivi-jurys/sessions/{id}/dossiers-disponibles` ; POST `/suivi-jurys/sessions/{id}/dossiers` ; DELETE `/suivi-jurys/dossiers/{id}` | `juries:manage` |
| GET | `/suivi-jurys/dossiers/{id}/fichier` | `juries:read` |
| POST | `/suivi-jurys/sessions/{id}/convocations` | `juries:manage` |
| POST | `/suivi-jurys/dossiers/{id}/deliberation` | `juries:manage` |
| POST | `/suivi-jurys/sessions/{id}/pv` ; GET `…/pv/fichier` | `juries:manage` ; `juries:read` |
| POST | `/suivi-jurys/sessions/{id}/publication` | `juries:manage` |
| PUT | `/suivi-jurys/sessions/{id}/certification` ; GET `…/certification/rapport` | `juries:manage` ; `juries:read` |
| GET, POST | `/suivi-jurys/grilles` | `juries:read`, `juries:manage` |
| GET | `/suivi-jurys/suivi-evaluation` | `me:read` |
| PUT | `/suivi-jurys/suivi-evaluation/cibles` | `me:configure` |
| POST | `/suivi-jurys/rapports` ; GET `/suivi-jurys/rapports/{id}/fichier` | `juries:manage` ; `me:read` |
| GET | `/jurys/sessions`, `/jurys/sessions/{id}` | membre convoqué |
| POST | `/jurys/sessions/{id}/accuse-reception`, `/confidentialite`, `/conflits` | membre convoqué |
| GET | `/jurys/dossiers/{id}`, `/jurys/dossiers/{id}/fichier` | membre, préalables remplis, non retiré |
| POST | `/jurys/dossiers/{id}/notes` | membre votant, préalables remplis, non retiré, évaluation ouverte |
| POST | `/jurys/sessions/{id}/pv/signature` ; GET `/jurys/sessions/{id}/pv/fichier` | signataire (pas le préparateur) ; membre |

### Interface

- `/suivi-jurys` (vue d'ensemble : indicateurs, alertes, calendrier), `/suivi-jurys/sessions` (planification,
  calendrier filtrable), `/suivi-jurys/sessions/[id]` (composition et vérification, dossiers, convocations et
  préalables, notes individuelles et délibération, PV et signatures, publication, revue externe),
  `/suivi-jurys/suivi-evaluation` (cadre de résultats et cibles, coût par résultat, rapports). Gabarit sous
  `InternalMfaGate`.
- `/espace-jury` (mes sessions), `/espace-jury/sessions/[id]` (étapes, dossiers, composition, PV et signature),
  `/espace-jury/dossiers/[id]` (dossier et grille d'évaluation en ligne).
- Composants : `src/components/juries/*` ; types : `src/lib/juries.ts`.

### Démonstration

`core/demo/juries_seed.py` : `seed_juries(admin, log)` crée (idempotent) une session du Jury Spécial planifiée à
J+21 avec cinq membres de démonstration (convoquée si des dossiers du Mémoire-projet sont prêts) et une session passée
(sélection, à défaut Bootcamp NMVF) notée, délibérée, au PV signé et à la revue externe transmise.
`reset_juries(users)` supprime les sessions sans ligne en ajout seul et renvoie les pièces protégées.
Compte du responsable : `suivi.jurys@gcl.demo.cd` (secret TOTP au § 13.5). Membre : `jury@gcl.demo.cd`.

## 13.5 Comptes de démonstration

Créés par `seed_demo` (`core/demo/internal_accounts.py`), mot de passe de démonstration (`SEED_DEMO_PASSWORD`,
par défaut celui de `core/demo/runtime.py`), **MFA activée avec un secret TOTP connu** (comptes fictifs, jamais en
production) :

| Compte | Rôle | Secret TOTP (base32) |
|---|---|---|
| `suivi.memoire@gcl.demo.cd` | `FOLLOWUP_OFFICER` | `GCLDEMOSUIVIMEMOIREPROJETAAAAAAA` |
| `suivi.pme@gcl.demo.cd` | `PME_OFFICER` | `GCLDEMOSUIVIPARCOURSPMEAAAAAAAAA` |
| `suivi.jurys@gcl.demo.cd` | `JURY_OFFICER` | `GCLDEMOSUIVIJURYSAAAAAAAAAAAAAAA` |
| `secretariat.general@gcl.demo.cd` | `SECRETARIAT_GENERAL` (module Documents) | `GCLDEMOSECRETARIATGENERALAAAAAAA` |
| `administrateur.conseil@gcl.demo.cd` | `BOARD_MEMBER` (module Documents) | `GCLDEMOADMINISTRATEURCONSEILAAAA` |
| `f4.technique@gcl.demo.cd` | `IT_ADMIN` (module Documents) | `GCLDEMOFQUATREADMINTECHNIQUEAAAA` |
| `referent.donnees@gcl.demo.cd` | `DATA_PROTECTION_OFFICER` (module Documents) | `GCLDEMOREFERENTDONNEESAAAAAAAAAA` |
| `audit.interne@gcl.demo.cd` | `INTERNAL_AUDITOR` (module Documents) | `GCLDEMOAUDITINTERNEAAAAAAAAAAAAA` |

Membre de jury (sans double authentification : ce n'est pas un rôle interne) : `jury@gcl.demo.cd`, convoqué aux
sessions de démonstration (`/espace-jury`). Les comptes financiers (MFA, secrets connus) sont au § 14.9.

Code du moment : ajouter le secret dans une application d'authentification, ou
`python -c "import pyotp; print(pyotp.TOTP('<secret>').now())"`. Les tests E2E utilisent `tests/support/internal.ts`.

Le dossier de démonstration du suivi (Chantal Ilunga) est attitré à `suivi.memoire@gcl.demo.cd` et porte un compte
rendu de réunion ; sa tranche « plan de recherche » est validée et transmise au circuit de la dépense si le module
financier est installé (sinon elle reste « à valider »). Les bases seedées avant la v3.1 gardent leur versement saisi
à la main, en historique.

## 13.6 Points à confirmer avec la direction

- Double authentification de l'administration sur les espaces internes : aujourd'hui non exigée (§ 13.1), alors
  qu'elle l'est sur toute route `finance` (§ 14.11).
- Parcours MPME : fenêtre de renouvellement, délai d'inactivité, classes exigées pour l'Attestation GCL (§ 13.3,
  « Règles par défaut à valider par la direction »).
- Composition minimale de la sélection et du Bootcamp NMVF ; voix consultative par défaut du régulateur.
- Quorum (moitié des votants non retirés) ; signature du PV par tous les membres (ou seulement le président et les votants).
- Échéance de la revue externe par défaut (30 jours) et nom du cabinet (`JURY_CERTIFICATION_FIRM`). La page publique
  Gouvernance confie désormais la vérification de la réalité et de la qualité des résultats au Comité technique de
  maturité, avec des experts indépendants, selon la grille GCL-TRL-2026-01 : l'écran « Certification des résultats »
  et ce réglage restent à aligner sur ce circuit.
- Effet de la décision de sélection sur la candidature (aujourd'hui : notification, statut de la candidature inchangé).
- Grilles d'évaluation par défaut (version 1) et texte de l'engagement de confidentialité.
