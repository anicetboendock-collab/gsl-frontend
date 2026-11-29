# 3. Modèle de données

Base PostgreSQL unique ; schéma défini par les `models.py` de chaque
application Django et appliqué par `python manage.py migrate`
(`backend/*/migrations/`). Les noms de tables sont explicites (`db_table`) et
préfixés pour le moteur (`arb_`, `col_`, `ussd_`) et pour les calculateurs
TCO (`tco_`).

Conventions communes :

- clé primaire **UUID v4** partout (sauf `arb_platform_settings`, clé texte) ;
  aucun identifiant séquentiel n'est exposé par l'API (la colonne
  `audit_logs.sequence` sert au chaînage et n'est lisible que par
  `audit:read`) ;
- énumérations stockées en texte (`TextChoices`, `backend/core/enums.py` et
  modèles du moteur) ;
- montants et scores en `DECIMAL` (jamais de flottant) ;
- horodatages `timestamptz`, fuseau applicatif `Africa/Kinshasa` (`USE_TZ=True`) ;
- `on_delete=PROTECT` sur toutes les références qui portent une preuve
  (évaluations, décisions, soumissions, pièces justificatives) : une ligne
  référencée par une décision ne peut pas être supprimée.

## 3.1 Identité et comptes (`accounts`)

| Table | Contenu | Points notables |
|---|---|---|
| `users` | E-mail (unique), `password_hash` argon2id, statut (`PENDING_VERIFICATION`, `ACTIVE`, `LOCKED`, `DISABLED`), MFA, compteur d'échecs, `locked_until`, dernière connexion, `expires_at`, `disabled_at` | `mfa_secret_encrypted` : secret TOTP chiffré AES-256-GCM (`FILE_ENCRYPTION_KEY`) |
| `user_role_assignments` | (utilisateur, rôle, guichet facultatif) | Unicité `uniq_user_role_guichet` ; guichet nul = rôle global |
| `refresh_tokens` | Un enregistrement par jeton de rafraîchissement émis : `id` = `jti`, `token_hash` SHA-256, `family`, `revoked_at`, `replaced_by`, IP et user-agent de la connexion | Base de la rotation et de la détection de réutilisation (§4.1) |
| `password_reset_tokens`, `email_verification_tokens` | Hash SHA-256 d'un jeton opaque à usage unique, expiration, `used_at` | Le jeton brut ne part que par e-mail |
| `admin_elevations` | Élévation administrateur à double validation | **Modèle sans route** (contrôle AUTH-11 non réalisé) |
| `student_profiles`, `mentor_profiles`, `company_profiles`, `investor_profiles`, `partner_profiles` | Profils par rôle, 1-1 avec `users` | `company_profiles` est aussi créé pour `SME` et `PRINCIPAL` ; pour eux, raison sociale, RCCM, NIF et secteur sont alignés sur l'entité évaluée déclarée (`arbitrage.services.ensure_company_profile` ; migration de données `problems/0002_company_profiles_for_organizations` pour les comptes qui n'en avaient pas) |
| `user_consents` | Journal des consentements à l'inscription : utilisateur (`PROTECT`), versions des Conditions d'utilisation et de la Politique de confidentialité, contexte (`REGISTER`, `REGISTER_INVITATION`, `REGISTER_KYU`), date, `ip_hash` (HMAC de l'IP, jamais l'adresse), agent utilisateur | **Ajout seul** (déclencheur `user_consents_append_only`, migration `accounts/0008_user_consents`) ; §11.8 |
| `researcher_profiles` | Profil du chercheur (`RESEARCHER`), 1-1 avec `users` : institution, centre de recherche (`research_centers`, `SET_NULL`), grade, diplôme le plus élevé, domaines de recherche (JSON), ORCID, années d'expérience, présentation | Aucune donnée d'inscription universitaire ni de KYU (réservées à l'étudiant) ; migrations `accounts/0005` et `0006` |

## 3.2 Parcours Mémoire-Projet

| Application | Tables |
|---|---|
| `guichets` | `guichets` (dont `is_sensitive`, `application_form_schema` JSON ; présentation publique `english_name`, `imports_text`, `subjects_text`, `disciplines_text`, `special_provisions`, `call_status` `OPEN`/`CLOSED`, `call_period`, migration `guichets/0003`), `sub_guichets`, `guichet_resources` (`kind` `TDR` ou `OTHER`), `guichet_responsibles`, `universities`, `hubs` |
| `applications` | `applications` (`form_data` JSON validé contre le schéma du guichet, `applicant_profile` `STUDENT` ou `RESEARCHER`, statut, décision, `problem_id` facultatif), `application_documents`, `application_endorsements` (accords d'encadrement, §3.2 bis) |
| `research` | `research_centers`, `research_center_members`, `platform_invitations` (§3.2 bis) |
| `problems` | `problems` (entreprise, guichet, confidentialité, statut, `is_anonymous`), `problem_documents`, `problem_identity_undertakings`, `problem_identity_accesses` (§3.2 ter) |
| `projects` | `projects`, `project_mentors`, `project_documents`, `project_evaluations`, `project_status_history`, `smes`, `funding_requests`, `investment_interests`, `donations`, `event_participants` : **tables créées, aucune API** ; `events` sert depuis le 18 octobre 2026 à l'agenda public (`start_date` facultatif, `city`, `audiences`, `audience_label`, `programme`, `speakers` JSON, `report`, `is_published` ; migration `projects/0002_event_public_agenda`, §11.5) |
| `articles` | `article_categories`, `articles` |
| `notifications` | `notifications` (type, canal `EMAIL`/`IN_APP`/`PUSH`/`SMS`, lu/non lu, `sent_at`, `metadata`) |

Une candidature peut répondre à une problématique d'entreprise :

```mermaid
erDiagram
    guichets ||--o{ problems : "publiées dans"
    guichets ||--o{ applications : "reçoit"
    company_profiles ||--o{ problems : "porte"
    problems |o--o{ applications : "problem_id (facultatif)"
    users ||--o{ applications : "étudiant"
    guichets ||--o{ guichet_resources : "ressources"
    guichet_resources }o--o| documents : "fichier PUBLIC"
```

- `applications.problem_id` : clé étrangère facultative vers `problems`
  (`on_delete=PROTECT` : une problématique visée par une candidature ne se
  supprime pas ; `seed_demo --reset-demo` détache d'abord les candidatures
  extérieures au jeu de démonstration). Nulle = « candidature libre » au guichet.
- Contrainte partielle `uniq_active_application_per_problem` : unicité de
  (`user_id`, `problem_id`) quand `problem_id` n'est pas nul et que le statut
  n'est pas `REJECTED` (migration `applications/0002_application_problem`).
- La problématique d'une candidature relève toujours du même guichet que la
  candidature (contrôle applicatif, pas de contrainte en base).
- `guichet_resources.document_id` (`SET_NULL`) : retirer une ressource ne
  supprime pas le document.
- Type de notification ajouté : `PROBLEM_CANDIDATE_RETAINED`
  (migration `notifications/0003_problem_candidate_retained`).
- `applications.applicant_profile` : profil du candidat à la création
  (`RESEARCHER` si le compte porte ce rôle sans `STUDENT`, sinon `STUDENT`) ; il
  choisit les champs du formulaire applicables (clé `profiles` d'un champ du
  schéma, `applications/dynamic_form.fields_for_profile`) et les accords exigés
  à la soumission.
- `problems.company_id` désigne le profil entreprise d'une `COMPANY` **ou**
  d'un donneur d'ordre (`PRINCIPAL`).

## 3.2 bis Encadrement des mémoires (`applications`, `research`)

```mermaid
erDiagram
    applications ||--o{ application_endorsements : "accords"
    users |o--o{ application_endorsements : "encadreur (SUPERVISOR)"
    research_centers |o--o{ application_endorsements : "centre (RESEARCH_CENTER)"
    platform_invitations |o--o{ application_endorsements : "invité sans compte"
    research_centers ||--o{ research_center_members : "responsables"
    users ||--o{ research_center_members : ""
    research_centers |o--o{ platform_invitations : "rejoindre un centre existant"
    applications |o--o{ platform_invitations : "invitation depuis un brouillon"
    research_centers |o--o{ researcher_profiles : "affiliation"
```

| Table | Contenu | Points notables |
|---|---|---|
| `application_endorsements` | Candidature, type (`SUPERVISOR` ou `RESEARCH_CENTER`), encadreur (`user_id`) ou centre (`research_center_id`), invitation, statut (`PENDING`, `ACCEPTED`, `DECLINED`, `CANCELLED`), commentaire, auteur et date de la réponse | Contrainte partielle `uniq_active_endorsement_per_kind` : une seule demande `PENDING` ou `ACCEPTED` par (candidature, type). La demande « courante » est la plus récente non annulée. `user_id` et `research_center_id` restent nuls tant que l'invité n'a pas rejoint la plateforme. Migrations `applications/0003` et `0004` |
| `research_centers` | Nom, sigle, université (`universities`, `SET_NULL`), ville, province, e-mail de contact, description, statut `ACTIVE` (vérifié, visible dans la recherche) ou `PENDING`, `normalized_name` (majuscules sans accents, indexé, pour la recherche), créateur, vérificateur et date de vérification | Créé par l'administration (`ACTIVE`) ou à l'acceptation d'une invitation de centre (`PENDING`) |
| `research_center_members` | (centre, utilisateur), libellé de fonction (« Responsable » par défaut) | Unicité `uniq_research_center_member` ; le membre porte le rôle `RESEARCH_CENTER` et répond au nom du centre |
| `platform_invitations` | Type (`SUPERVISOR`, `RESEARCH_CENTER` ou `INSTITUTION`), e-mail invité (minuscules, indexé), nom, nom et sigle du centre proposé ou centre existant, nom de l'institution (`organization_name`) et fonction du contact (`contact_title`) pour une invitation d'institution (migration `research/0002`, émise par l'administration seulement), `token_hash` (SHA-256, unique), émetteur, candidature d'origine, `expires_at` (30 jours), acceptation (compte, date), révocation | Le jeton brut ne part que par e-mail ; usage unique (acceptée ou révoquée, elle ne sert plus) ; remplacer un choix dans le brouillon révoque l'invitation précédente |

Types de notification ajoutés : `SUPERVISION_REQUESTED`,
`SUPERVISION_ACCEPTED`, `SUPERVISION_DECLINED`.

## 3.2 ter Verrou anonyme (`problems`)

| Table | Contenu | Points notables |
|---|---|---|
| `problems.is_anonymous` | Verrou publié sans le nom de l'entreprise | Choisi et modifiable par le propriétaire ; masquage par `problems/anonymity.py` (§11.7) |
| `problem_identity_undertakings` | Engagement de confidentialité signé avant d'accéder à l'identité : utilisateur, `problem_id`, nom signé, version du texte, date, `ip_hash` | **Ajout seul** ; unicité (utilisateur, verrou, version) ; `problem_id` sans clé étrangère, pour survivre à la suppression du verrou |
| `problem_identity_accesses` | Chaque consultation de l'identité : utilisateur, `problem_id`, qualité (`SUPERVISOR`, `RESEARCH_CENTER`), date, `ip_hash` | **Ajout seul** ; migration `problems/0003_anonymous_problems_identity_access` |

## 3.3 Pièces (`documents`)

`documents` : propriétaire, nom d'origine, type MIME **détecté sur le
contenu**, taille, `storage_key` (objet S3 `<propriétaire>/<uuid>`),
`checksum_sha256` du contenu neutralisé, `encryption_iv_base64`,
confidentialité (`PUBLIC`, `INTERNAL`, `CONFIDENTIAL`, `RESTRICTED`),
`scan_status` (`PENDING`, `CLEAN`, `INFECTED`, `NOT_SCANNED`, `SCAN_ERROR`),
`scan_detail`, `scanned_at`.

Le contenu n'est jamais en base : il est dans le stockage objet, au format
`IV (12 octets) ‖ tag GCM (16 octets) ‖ texte chiffré` (`core/crypto.py`). Une
pièce n'est téléchargeable ou rattachable que si `scan_status` vaut `CLEAN` ou
`NOT_SCANNED` (`Document.is_usable`) ; une pièce `INFECTED` voit son objet
supprimé mais sa ligne conservée pour la traçabilité.

## 3.3 bis Documents du Programme et tableaux de bord (`documents`, `dashboards`)

Détail au [chapitre 10](./10-tableaux-de-bord.md), §10.2 et §10.3.

| Table | Contenu | Points notables |
|---|---|---|
| `library_documents` | Bibliothèque du Programme : code du catalogue, titre, description, espaces destinataires, document, version, publication | Une entrée sans fiche publiée s'affiche « Bientôt disponible » |
| `official_documents` | Document officiel numéroté `GCL-<préfixe>-<année>-<séquence>`, code de vérification, titulaire, objet, dates de délivrance et de validité, données scellées et leur empreinte | **Ajout seul** (migration `documents/0003_official_documents_append_only`) |
| `official_document_revocations` | Révocation motivée d'un document officiel | **Ajout seul** |
| `official_document_counters` | Compteur de numérotation par préfixe et par année | Incrémenté sous verrou |
| `dashboard_welcome_states` | Premier affichage du message de bienvenue, par utilisateur et par espace | Unicité `uniq_welcome_state_per_space` |
| `dashboard_piece_submissions` | Pièce déposée dans « Mes documents » : profil, code de pièce, document (`PROTECT`), statut (`IN_REVIEW`, `VALIDATED`, `CORRECTION`, `REPLACED`), motif, examinateur et date | Un nouveau dépôt fait passer le précédent non examiné à `REPLACED` |

## 3.4 Moteur d'arbitrage (`arbitrage`)

```mermaid
erDiagram
    arb_grid_templates ||--o{ arb_pillars : "piliers"
    arb_grid_templates ||--o{ arb_criteria : "critères"
    arb_pillars ||--o{ arb_criteria : ""
    arb_entities ||--o{ arb_beneficial_owners : "UBO"
    arb_entities ||--o{ arb_evaluations : ""
    arb_grid_templates ||--o{ arb_evaluations : "version utilisée"
    arb_evaluations ||--o{ arb_criterion_scores : "notes"
    arb_criterion_scores }o--o{ documents : "arb_score_evidence"
    arb_evaluations ||--o| arb_evaluations : "revision_of"
    arb_evaluations ||--o{ arb_contestations : ""
    arb_evaluations ||--o{ arb_audit_certifications : ""
    arb_auditor_invitations ||--o{ arb_audit_certifications : ""
    arb_entities ||--o{ arb_rse_dotations : ""
    arb_entities ||--o{ arb_decisions : ""
    arb_threshold_sets ||--o{ arb_decisions : "seuils appliqués"
    arb_decisions }o--|| arb_evaluations : "IIAC, PCL, IAC"
    col_campaigns ||--o{ arb_evaluations : "IAC calculé"
```

| Table | Contenu |
|---|---|
| `arb_grid_templates` | Grille (`code` IVP/PCL/IAC/IIAC/SIC, `version`, statut `DRAFT`/`PUBLISHED`/`RETIRED`, total, `pillar_minimums`, URL et date de la source, note de changement) ; unicité (`code`, `version`) |
| `arb_pillars`, `arb_criteria` | Piliers et critères d'une version ; critère : réf., libellé, barème, maximum, preuve, organe de contrôle, `sheet_row`, `is_lock` ; unicité (grille, réf.) |
| `arb_threshold_sets` | Jeux de seuils versionnés (`version` unique, `is_active`), détail au §7.1.2 |
| `arb_entities` | Entité évaluée : `kind` `SME` ou `PRINCIPAL`, identifiants légaux (RCCM, NIF, n° ARSP), secteur, territoire, propriétaire, `is_blocked` + motif |
| `arb_beneficial_owners` | Bénéficiaires effectifs (nom, nationalité, part, PPE, vérification) |
| `arb_evaluations` | Évaluation d'une entité sur une version de grille et une période : statut, total, classe, disqualification et motifs, notes par pilier, somme de contrôle, `content_hash`, campagne IAC d'origine, `revision_of` + motif, auteur, soumission, validation |
| `arb_criterion_scores` | Note par critère (unicité évaluation/critère), commentaire, pièces justificatives (`arb_score_evidence`) |
| `arb_contestations` | Contestation motivée, statut `OPEN`/`ACCEPTED`/`REJECTED`, résolution |
| `arb_rse_dotations` | Dotation RSE 0,3 % : période, montant dû, échéance, montant payé, date, preuve |
| `arb_decisions` | Décision LSO, détail au §7.3.2 ; `published_at`/`published_by` pour l'index, `decision_document` (document PDF, ancien `certificate`), dossier LSO et attestation (chapitre 22) |
| `arb_auditor_invitations` | Invitation nominative : auditeur, entité, émetteur, mission, début, fin, révocation |
| `arb_audit_certifications` | Opinion et rapport d'un auditeur sur une évaluation, `signed_hash`, `signed_at` |
| `arb_platform_settings` | Paramètres de gouvernance (`public_index_enabled`, `lso_axes`) |

Les tables `arb_tenders` (appels d'offres) et `arb_bids` (offres des MPME),
ainsi que la colonne `arb_threshold_sets.icv_coefficient`, ont été supprimées
le 11 octobre 2026 à la demande du client (migration
`arbitrage/0005_remove_tenders_and_icv`) : la comparaison d'offres relève
désormais des calculateurs TCO (§3.6 bis). Une base restaurée d'avant cette
date les contient encore ; la migration les supprime avec leurs données, qui
doivent être exportées au préalable si elles doivent être conservées.

## 3.5 Collecte citoyenne (`collecte`) et USSD (`ussd`)

| Table | Contenu |
|---|---|
| `col_campaigns` | Campagne IAC sur la concession d'un donneur d'ordre : période, territoire, `polygon` GeoJSON `[lon, lat]`, `chefferies`, règles (`min_households` 100, `min_chefferies` 3, `max_gps_accuracy_m` 10, `max_clock_skew_minutes` 1 440, `min_photos` 2, `duplicate_radius_m` 3), statut `DRAFT`/`OPEN`/`CLOSED`, `ussd_code` (`*404#`), organisme superviseur |
| `col_surveyor_assignments` | Affectation d'un `FIELD_SURVEYOR` à une campagne (unique) |
| `col_submissions` | Formulaire ménage : `client_submission_id` **unique** (idempotence), enquêteur, ménage, chefferie, position, précision, heure du terminal, **heure du serveur**, réponses JSON, `informed_consent` (consentement éclairé du ménage, MoU ch. 26), `content_hash`, `photo_hashes`, statut `ACCEPTED`/`REJECTED`, motifs de rejet ; photos (`col_submission_photos`) |
| `col_survey_photos` | Lien entre la pièce stockée et l'empreinte SHA-256 des **octets reçus** (`original_sha256`) : la neutralisation ré-encode l'image et change son empreinte, l'empreinte d'origine est donc conservée ici |
| `ussd_sessions` | Session de l'agrégateur (`provider_session_id` unique), `msisdn_hash`, campagne, état, réponses |
| `ussd_votes` | Vote : campagne, `msisdn_hash`, `favorable`, réponses complémentaires ; unicité (campagne, `msisdn_hash`) |

Le numéro de téléphone n'est jamais stocké : `msisdn_hash =
HMAC-SHA256(USSD_MSISDN_HASH_KEY, chiffres du numéro)`.

## 3.6 Signalements du Baromètre citoyen (`doleances`)

`grievances` (anciennes doléances, devenues les signalements du Baromètre citoyen de
l'acceptabilité le 14 novembre 2026, chapitre 24) : `tracking_code` unique
(`DOL-XXXX-XXXX`), `client_grievance_id` unique facultatif (renvoi idempotent depuis
l'application), entreprise ou site : `entity` facultative (`arb_entities`) **ou**
`other_entity` (nom libre, contrainte `grievance_entity_or_other`), lieu
(`chefferie`, 200 caractères), catégorie parmi dix (`EMPLOI`, `SALAIRES`,
`SOUS_TRAITANCE`, `PRETE_NOM`, `ENGAGEMENTS`, `ENVIRONNEMENT`, `TERRES`, `SECURITE`,
`BONNE_PRATIQUE`, `AUTRE` ; anciens codes convertis par la migration `0004`),
description, `contact_encrypted` (AES-256-GCM), `photo` facultative (document chiffré,
jamais transmis à l'entreprise visée, lisible avec `grievance:manage-all`, réservé à `ADMIN`), canal `WEB`/`APP`, déposant (nul pour un dépôt anonyme),
statut (`RECEIVED` « Réception », `ACKNOWLEDGED` « Pris en compte par l'entreprise »,
`IN_PROGRESS` « En traitement », `RESOLVED` et `REJECTED` « Clôture »), réponse, dates
d'accusé de réception et de clôture, agent traitant.

## 3.6 bis Calculateurs TCO (`tco`)

| Table | Contenu |
|---|---|
| `tco_parameter_sets` | Jeux de paramètres de référence versionnés (`version` unique, `values` JSON, note, auteur, un seul actif) |
| `tco_exchange_rates` | Taux BCC (CDF pour 1 USD) datés, source `BCC_MANUAL` ou `BCC_AUTO` ; unicité (date, source) |
| `tco_dossiers` | Dossier d'un porteur : outil (`DO`, `PME`, `ETU`), onglet, titre, statut (`DRAFT`, `SUBMITTED`, `CHANGES_REQUESTED`, `ACCEPTED`), candidature rattachée facultative |
| `tco_versions` | Version figée : hypothèses, finances, devise, taux figé, jeu de paramètres, résultats, empreinte SHA-256 (unique), différences avec la précédente, auteur |
| `tco_signatures` | Signature de la version soumise : signataire, organisation, déclaration, empreinte |
| `tco_comments` | Échanges entre porteur, encadrement et Jury Spécial, éventuellement sur une version et un champ |
| `tco_reviews` | Décisions du Jury Spécial (`REQUEST_CHANGES`, `ACCEPT`) et leur motif |
| `tco_shares` | Partage d'un argumentaire MPME avec un donneur d'ordre : dossier, destinataire, auteur, date, révocation ; un seul partage actif par (dossier, destinataire), contrainte `uniq_active_tco_share` (migration `tco/0004_jury_special_tco_shares`) |

`tco_versions`, `tco_signatures`, `tco_comments` et `tco_reviews` sont en
**ajout seul** imposé par la base (déclencheurs `BEFORE UPDATE OR DELETE`,
migration `tco/0002_append_only`) ; dans `tco_parameter_sets`, seul l'état
actif peut changer et aucune ligne ne se supprime. Détail des colonnes, du
cycle de vie et de l'empreinte : [chapitre 9](./09-calculateurs-tco.md), §9.3
à §9.5.

## 3.6 ter Formulaires publics (`contact`)

Détail au [chapitre 11](./11-site-public-formulaires-technologies.md), §11.3. Aucune
adresse IP n'est stockée : `ip_hash` = HMAC-SHA256 (`SECRET_KEY`).

| Table | Contenu | Points notables |
|---|---|---|
| `contact_messages` | Message du formulaire de contact : référence `MSG-…` (unique), « Vous êtes… », objet, nom, organisation, fonction, e-mail, téléphone, message, date de consentement, statut (`NEW`, `IN_PROGRESS`, `CLOSED`), adresse de routage, attributaire, notes, `last_activity_at`, `anonymized_at` | Anonymisé deux ans après le dernier échange |
| `contact_form_submissions` | Demande des autres formulaires : référence `FRM-…`, type (`FormKind`), nom, e-mail, `payload` JSON validé, statut, adresse de routage, notes, envoi du Pack Maturité, `last_activity_at`, `anonymized_at` | Idem |
| `contact_event_invitation_requests` | Demande d'invitation : référence `INV-…`, événement (`events`, `CASCADE`), nom, institution, fonction, motif, e-mail, statut (`PENDING`, `ACCEPTED`, `REFUSED`), décision, envoi de l'invitation, `last_activity_at`, `anonymized_at` | Idem |
| `contact_newsletter_subscriptions` | Liste (`ACTUALITES`, `AGENDA`), e-mail, statut (`PENDING`, `CONFIRMED`, `UNSUBSCRIBED`), dates de consentement, de confirmation, de désinscription et d'envoi de la confirmation | Unicité (liste, e-mail) ; non confirmée ou désinscrite depuis 30 jours : supprimée |
| `contact_routing_rules` | Portée (`SUBJECT`, `FORM`), code, adresse interne, auteur et date de la modification | Unicité (portée, code) ; valeurs initiales par la migration `contact/0002_default_routing` |
| `contact_pack_maturity_releases` | Versions publiées du PDF du Pack Maturité 2027 (document `PROTECT`) | La plus récente fait foi |
| `contact_health_contributions`, `contact_partner_applications` | Fiches Contributeur santé (`FE-SANTE-…`, montant déclaré, sans paiement) et Partenaire/Sponsor (`FE-PART-…`, coordonnées de versement chiffrées, 4 derniers caractères en clair) ; Cadre réservé à GCL ; demande de pièces | Anonymisées 2 ans après le dernier échange, 10 ans si recevables (chapitre 16) |
| `contact_support_attachments`, `contact_support_settings`, `contact_support_counters` | Pièces des deux fiches (un seul parent), seuils par devise des sections 4 et 5, numérotation | - |

## 3.6 quater Guichet international (`technologies`)

Détail au [chapitre 11](./11-site-public-formulaires-technologies.md), §11.6.

| Table | Contenu | Points notables |
|---|---|---|
| `tech_holder_profiles` | Profil du détenteur (1-1 avec `users`) : organisation, type (`INDUSTRIAL_COMPANY`, `INVENTOR`, `FOREIGN_RESEARCH`, `TRANSFER_AGENCY`), pays, site, fonction, présentation | Créé à l'inscription `TECH_HOLDER` |
| `technology_nda_versions` | Versions de l'accord de confidentialité : numéro (unique), titre, texte, note, `is_current` | Une seule version en vigueur (`uniq_current_nda_version`) ; texte immuable, suppression interdite (déclencheur `technology_nda_versions_immutable`) |
| `technology_nda_acceptances` | Signature : utilisateur, version, nom signé, organisation, date, `ip_hash`, agent utilisateur | **Ajout seul** ; unicité (utilisateur, version) |
| `technologies` | Fiche FE-GCL-BREVET-2026 : référence `BREVET-<année>-<nnnn>` (unique), titre, description, TRL, maturité, applications, filières, références industrielles, brevet, conditions de licence, statut (`DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `MATCHED`, `REJECTED`), signature de l'accord retenue, revue, synthèse et publication du rapport d'appariement | Propriétaire en `PROTECT` |
| `technology_documents` | Pièces de la fiche (`PATENT`, `TECHNICAL_SHEET`, `LICENCE_TERMS`, `COMPANY`, `OTHER`) | Unicité (technologie, document) ; 15 au plus |
| `technology_reviews` | Historique des décisions de l'administration et commentaires | - |
| `technology_matches` | Rapprochement justifié d'une technologie et d'un verrou publié | Unicité (technologie, verrou) |
| `technology_licence_proposals` | Proposition de conditions de licence (1-1 avec la fiche) | - |
| `coresearch_binomes` | Binôme Co-Research `COR-…` : technologie, verrou, détenteur, membre congolais, étape, état, immersion, capital et gouvernance, plan de compagnonnage, MPME, bourse de R&D, contrat, Welcoming Package (chapitre 17) | Un binôme actif par membre ; règle des 51 / 49 vérifiée par trois contraintes `CHECK` |
| `coresearch_milestones`, `coresearch_events`, `coresearch_config` | Jalons du plan ; historique ; bornes de la bourse | `coresearch_events` en **ajout seul** (déclencheur) |

## 3.6 quinquies Suivi des boursiers (`followup`)

Détail au [chapitre 12](./12-suivi-boursiers.md), §12.1.

| Table | Contenu | Points notables |
|---|---|---|
| `followups` | Dossier de suivi d'une candidature retenue : boursier, guichet, verrou, financeur (entreprise ou Programme), encadreur, centre, tuteur, convention (référence, PDF, date), dates, montant et devise, visibilité des montants pour l'encadrement, statut, version de grille | Unicité de la candidature ; jamais supprimé |
| `followup_deliverables` | Livrables du plan : ordre, type, intitulé, échéance, tranche, statut | Somme des tranches = montant total à la signature |
| `followup_versions`, `followup_opinions`, `followup_decisions` | Dépôts, avis (rôle, notes de la grille, recommandation), décisions du Programme | **Ajout seul** (déclencheurs `followup/0002_append_only`) ; un avis par rôle et par version |
| `followup_payments` | Versements et contre-passations (montant négatif, motif, `reverses`) | **Ajout seul** ; un versement n'est contre-passé qu'une fois |
| `followup_events` | Historique du dossier (ouverture, transitions, avenants, ajustements) | **Ajout seul** |
| `followup_grids`, `followup_reminders` | Grilles d'évaluation versionnées ; rappels déjà envoyés | Critères figés ; idempotence des rappels |

## 3.6 sexies Fiches d'enregistrement des profils (`registration`)

Détail au [chapitre 15](./15-fiches-enregistrement.md).

| Table | Contenu | Points notables |
|---|---|---|
| `registration_fiches` | Fiche FE-GCL-ETUDIANT / ENCADREUR / LABORATOIRE / DONNEUR-ORDRES-2026 : type, code, version de la définition, statut, N° de dossier, statut du candidat, source et type de candidature, réponses (`answers`, JSON validé par la version), progression, signataire, Cadre réservé à GCL | Une seule fiche ouverte par compte et par type (`uniq_open_registration_fiche`) ; identité jamais recopiée (valeurs liées) |
| `registration_fiche_documents`, `registration_reviews` | Pièces jointes (`documents.Document`) par rubrique ; historique des décisions | Historique jamais modifié |
| `registration_counters`, `registration_parameters` | Numérotation `FE-ETU-2026-…` ; valeurs « à confirmer » de la direction | - |

## 3.6 septies Lots des 12 et 13 novembre 2026

Détail aux chapitres 22 et 23.

| Table | Application | Contenu | Règle |
|---|---|---|---|
| `arb_decisions` (champs ajoutés) | `arbitrage` | Dossier LSO (site, province, secteur, notes des piliers et indicateurs, clause éliminatoire), étape, contradiction, décision motivée du Comité, numéro et statut d'attestation, retrait | Migration `0008_lso_index` ; `certificate` renommé `decision_document` (`0007`) |
| `arb_decision_observations`, `arb_decision_history` | `arbitrage` | Observations pendant la contradiction ; historique (publication, correction, retrait, réévaluation, remplacement, expiration) | Historique avec état avant et après |
| `arb_attestation_counters`, `arb_index_activations` | `arbitrage` | Séquence annuelle des numéros `GCL-LSO` ; demandes d'activation, de désactivation et de répétition de l'index | Double validation, expiration à 2 h |
| `classeurs_outils`, `classeurs_versions_modele`, `classeurs_exemplaires`, `classeurs_delegations` | `classeurs` | Outils, versions de modèle, exemplaires numérotés `GCL-CLS-…`, délégations | Fichiers chiffrés |
| `classeurs_versions_exemplaire`, `classeurs_depots`, `classeurs_recalculs` | `classeurs` | Versions déposées, dépôts et leurs contrôles, recalculs | **Ajout seul imposé par la base** (`0002_ajout_seul_outil_dti`) |
| `elle_fournit_applications`, `elle_fournit_pieces`, `elle_fournit_counters` | `elle_fournit` | Candidatures Elle Fournit, pièces (documents chiffrés), numéros de dossier | Une candidature par compte et par campagne, une candidature validée par entreprise |
| `contact_solicitation_reports` | `contact` | Signalements de sollicitations suspectes (nom et coordonnées facultatifs chiffrés) | Anonymisation à 2 ans |
| `dcl_designations_bon_berger` | `dcl` | Désignation du responsable religieux par un fidèle confirmé, trois réponses chiffrées | Une par fidèle et par édition, jamais soi-même |

Migrations de libellés seulement (listes de choix, aucune donnée modifiée) : `arbitrage/0009`, `contact/0007` et
`0010`, `dcl/0005`, `documents/0008`, `finance/0004`, `pme_followup/0003`, `tco/0007`, `technologies/0003`,
`parrains/0002` ; types d'événements renommés par `projects/0003` (données migrées) ; rôle `LSO_COMMITTEE` par
`accounts/0017` ; liste d'abonnement `INDEX_LSO` par `contact/0008`.

## 3.6 octies Lot du 14 novembre 2026

Détail au chapitre 24.

| Table | Application | Contenu | Règle |
|---|---|---|---|
| `grievances` (champs ajoutés ou modifiés) | `doleances` | `other_entity`, `photo`, `entity` facultative, lieu à 200 caractères, dix catégories, libellés de statut | Migration `0004_barometre_citoyen` (catégories reportées ; retour arrière refusé si un signalement vise une entreprise hors liste) |
| `appels_offres_publications` | `appels_offres` | Publications des rubriques « Jobs, carrières et stages » et « Appels d'offres » : type, dates limites, dossier PDF, domaines visés, attribution, mise en ligne, alerte | Statut calculé, jamais stocké ; alerte envoyée une seule fois |
| `appels_offres_questions` | `appels_offres` | Questions écrites et réponses publiées pour tous les candidats | Suppression en cascade avec la publication |

## 3.6 nonies Envois des 18 et 19 novembre 2026

Détail au chapitre 26.

| Table | Application | Contenu | Règle |
|---|---|---|---|
| `elle_fournit_applications` (champs ajoutés ou modifiés) | `elle_fournit` | Statuts de l'annexe C.4, numéro `EF27-NNNNNN`, clés de doublon téléphone et courriel, profils d'inclusion non sensibles, `sensitive_data` (handicap, peuple autochtone, chiffré AES-256-GCM), motif et date du dernier statut | Migration `0003_formulaire_huit_etapes_statuts` (renumérotation des dossiers de démonstration) ; contraintes partielles de doublon sur les dossiers soumis |
| `elle_fournit_status_changes` | `elle_fournit` | Historique des statuts (avant, après, motif, auteur) | Motif obligatoire |
| `elle_fournit_partner_requests` | `elle_fournit` | Demandes « Je deviens partenaire » et « Je suis acheteur » (`EFP-…`), statuts de l'annexe C.5, convention, supports validés, logo | Logo publiable seulement si convention signée et datée, supports validés, logo joint |
| `elle_fournit_canal_visits`, `elle_fournit_canal_attributions` | `elle_fournit` | Visites agrégées par canal, page et jour ; premier canal rattaché au compte d'une candidate | Aucune donnée personnelle dans les visites |
| `carrieres_candidatures` | `carrieres` | Candidatures de la page Carrières (`CAR-…`) : voie, offre recopiée, identité, zone, domaine, disponibilité, CV, lettre, résumé, statut, notes | Pièces supprimées et données anonymisées douze mois après le dépôt ou le dernier accord renouvelé |
| `appels_offres_publications` (champs ajoutés) | `appels_offres` | `entite`, `service`, `zone` des offres de la rubrique A | Migration `0002_entite_service_zone` |
| `equipe_fiches` | `equipe` | Fiches de la page Gouvernance : section, groupe, fonction, nom, présentation, photo, accord écrit et sa date, visibilité, ordre | Nom, photo et présentation publiés seulement avec l'accord écrit enregistré ; intitulés initiaux chargés une fois par `0002_fonctions_initiales` |

## 3.6 decies Envoi du 23 novembre 2026

Détail au chapitre 27.

| Table | Application | Contenu | Règle |
|---|---|---|---|
| `canal_visits` | `canaux` | Visites agrégées par canal, page (`GUICHET_BREVETS`, `GUICHET_BREVETS_EN`, `RESERVE_INGENIEURS`) et jour | Aucune donnée personnelle ; une ligne par canal, page et jour |
| `rit_engineer_dossiers` | `reserve_ingenieurs` | Fiche FE-GCL-INGENIEUR-2026 d'un compte (réponses JSON horodatées), statut, numéro `RIT-NNNNNN`, premier canal, colonnes de résumé (province, sexe, diplôme, secteurs, fonctions, anglais, situation, passeport, lauréat) | Une fiche par compte ; index GIN sur les secteurs et les fonctions ; dossier complet exigé à la soumission et à chaque correction |
| `rit_status_changes` | `reserve_ingenieurs` | Historique des statuts (avant, après, motif, auteur) | Chaque changement journalisé |
| `rit_pieces` | `reserve_ingenieurs` | Pièces du dossier (lien vers `documents.Document`, rubrique) | PDF seulement, trois fichiers par rubrique |
| `rit_pmes`, `rit_pme_recommendations` | `reserve_ingenieurs` | Fiche PME unique par RCCM normalisé (compteur, dirigeants signataires, exclusion et motif) ; recommandation d'un dossier (champs de la PME, lien, alertes, confirmation) | Une PME exclue bloque toute soumission ou correction qui la désigne |
| `rit_counters`, `rit_data_requests` | `reserve_ingenieurs` | Compteur des numéros ; demandes de suppression des données | Une demande en cours par compte |
| `gd_fiches` | `gestion_documentaire` | Fiche d'un document : référence, titre, famille, rubrique, niveau, espaces, profils, fonction propriétaire et titulaires, instance, révision, lecture obligatoire | Jamais supprimée, référence non modifiable (déclencheur de la migration `0002`) |
| `gd_versions` | `gestion_documentaire` | Versions : numéro, statut, adoption, délibération, PDF, source Word, empreinte SHA-256, pages, taille, texte extrait | Jamais supprimée ; numéro, fichiers et empreinte figés (déclencheur) ; un seul « adopté » par fiche (index unique partiel) |
| `gd_designations` | `gestion_documentaire` | Liste nominative d'une fiche (lecteur, relecteur, exclu) | Une désignation par personne et par fiche |
| `gd_accuses_lecture`, `gd_relances_lecture` | `gestion_documentaire` | Accusés « J'ai lu et j'accepte » ; relances | Accusés en ajout seul (déclencheur) ; une relance par personne et par version |
| `user_role_assignments` (valeurs ajoutées) | `accounts` | Rôles `RESERVE_ENGINEER` (migration `0018`), `SECRETARIAT_GENERAL`, `BOARD_MEMBER`, `IT_ADMIN`, `DATA_PROTECTION_OFFICER`, `INTERNAL_AUDITOR` (migration `0019`) | 50 rôles |

## 3.7 Journal d'audit (`core`)

`audit_logs` :

| Colonne | Rôle |
|---|---|
| `sequence` | Entier unique, croissant sans trou, attribué sous verrou consultatif PostgreSQL |
| `user_id` | Auteur ; **sans contrainte de clé étrangère ni cascade** (`db_constraint=False`, `DO_NOTHING`, migration `core/0002_audit_user_no_cascade.py`) pour qu'aucune suppression de compte ne réécrive une ligne |
| `action`, `resource_type`, `resource_id` | Ce qui a été fait, sur quoi |
| `before_json`, `after_json` | États avant/après utiles (jamais de secret) |
| `ip_address`, `user_agent`, `correlation_id` | Contexte de la requête |
| `prev_hash` | `entry_hash` de la ligne précédente (`0` × 64 pour la première) |
| `entry_hash` | `HMAC-SHA256(AUDIT_LOG_SIGNING_KEY, prev_hash ‖ JSON canonique de la ligne)`, unique |
| `created_at` | Horodatage serveur |

La représentation canonique (`core/audit._canonical`) est un JSON à clés
triées, sans espaces, des champs `sequence`, `userId`, `action`,
`resourceType`, `resourceId`, `before`, `after`, `ip`, `userAgent`,
`correlationId`, `createdAt`.

L'écriture passe exclusivement par `core.audit.write_audit_log`.
L'inaltérabilité repose sur deux protections complémentaires :

- **interdiction** : un déclencheur PostgreSQL (`audit_logs_no_update_delete`,
  migration `core/0003`) rejette tout `UPDATE` ou `DELETE` sur `audit_logs`,
  y compris depuis l'application ; la référence à l'utilisateur n'a pas de
  contrainte de clé étrangère, si bien que supprimer un compte ne modifie
  jamais une ligne ;
- **détection** : le recalcul de la chaîne d'empreintes (§6.4) révèle toute
  altération faite en contournant le déclencheur (administrateur de base qui
  le désactive). La suppression des dernières lignes de la chaîne n'est
  détectable qu'avec une ancre externe de la dernière empreinte (§4.11).

![Figure : Écran /admin/audit : lecture du journal d'audit (GET /api/v1/admin/audit), filtrable par type de ressource](images/admin-journal-audit.png)

## 3.8 Versionnement et non-répudiation

| Objet | Mécanisme | Effet |
|---|---|---|
| Grille | Version immuable, révision = version `N+1` ; ancienne `RETIRED` mais conservée | Une évaluation reste liée à la version sur laquelle elle a été notée |
| Seuils | `ThresholdSet` versionné, un seul actif | Une décision garde les seuils qui l'ont produite |
| Évaluation soumise | Plus aucune écriture sur les notes ; correction = nouvelle évaluation `revision_of`, motivée ; l'originale devient `SUPERSEDED` à la validation de la révision | La note d'origine reste lisible et opposable |
| Évaluation, décision, avis d'audit | Empreintes SHA-256 de leur contenu canonique (`content_hash`, `signed_hash`), consignées dans le journal chaîné | Toute modification ultérieure en base devient détectable par comparaison |
| Formulaire de collecte | `content_hash` de la chaîne canonique + empreintes des photos, dans le journal chaîné | Idem, jusqu'au terrain (MoU tableau 12) |
| Version de dossier TCO | Ajout seul imposé par déclencheur ; empreinte SHA-256 recalculée à la soumission ; signature ; jeu de paramètres et taux figés dans la version | Une hypothèse signée ne peut plus changer ; une correction est une nouvelle version, et l'empreinte se vérifie publiquement (§9.5) |
| Paramètres de référence TCO | `ReferenceParameterSet` versionné, un seul actif, valeurs immuables (déclencheur) | Une version de dossier garde les paramètres qui l'ont calculée |
| Document officiel | Ajout seul imposé par la base ; révocation dans une table distincte ; empreinte des données scellées ; code de vérification public | Un document délivré ne change plus ; sa validité se vérifie sur `/verifier/<code>` |
| Consentements, accords de confidentialité, engagements et accès à l'identité d'un verrou anonyme | Ajout seul imposé par la base ; version du texte accepté enregistrée | Chaque acceptation reste opposable dans la version signée |
| Dossier de suivi d'un boursier | Versions déposées, avis, décisions, versements et historique en ajout seul (déclencheurs) ; correction d'un versement par contre-passation ; grille versionnée, version retenue sur chaque avis ; avenant motivé pour modifier le plan après signature | Le parcours d'un livrable et chaque tranche versée restent opposables (§12.2, §12.3) |
| Toute action sensible | Ligne du journal chaînée par HMAC | Une altération ou une suppression au milieu de la chaîne est détectée |

Les empreintes d'évaluation, de décision et d'avis d'audit sont des SHA-256
simples (pas des signatures) : elles prouvent l'intégrité par rapport au
journal chaîné, qui, lui, est scellé par la clé HMAC.

## 3.9 Données de démonstration

`python manage.py seed_demo` crée ce qui manque (idempotent) : 12 guichets,
catégories, un administrateur, universités, hubs, comptes de démonstration,
candidatures, problématiques, articles, puis les référentiels et le jeu du
moteur (régulateur, auditeur, deux brigades, trois donneurs d'ordre, quatre
MPME, campagnes avec formulaires et votes USSD, décisions, deux problématiques
publiées par le donneur d'ordre Nzuri), puis le jeu de l'encadrement
(`backend/core/demo/research_seed.py` : trois centres de recherche vérifiés et
leurs responsables, un chercheur et sa candidature acceptée par son centre,
accords des encadreurs et des centres sur les candidatures soumises, une
demande d'encadrement en attente), le jeu du Guichet international
(`backend/core/demo/technology_seed.py` : un détenteur de technologie, sa fiche
soumise, examinée, rapprochée d'un verrou de Nzuri Cuivre avec un rapport publié, et
un verrou anonyme) et celui des tableaux de bord
(`backend/core/demo/dashboards_seed.py`, §10.5), enfin le dossier de suivi de
Chantal Ilunga (`backend/core/demo/followup_seed.py`, §12.9). `--reset-demo` retire uniquement ce que le
seed a créé (§6.6).
