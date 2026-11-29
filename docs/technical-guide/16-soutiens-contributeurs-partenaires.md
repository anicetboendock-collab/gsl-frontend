# 16. Contributeurs santé et partenaires/sponsors

Deux fiches d'enregistrement **publiques** (sans compte), ajoutées le 28 octobre 2026 (commit `dbe462d`) à
l'application `contact` : la fiche Contributeur santé (FE-GCL-CONTRIBUTEUR-SANTE-2026, campagne « Soutenir la
Santé », source `docs/contenus/fiches-octobre-2026/16_Fiche_Enregistrement_Contributeur_Sante.txt`) et la fiche
Partenaire et Sponsor (FE-GCL-PARTENAIRE-2026, Collège des Parrains Institutionnels et soutiens, source
`19_Fiche_Enregistrement_Partenaire_Sponsor.txt`). Le résumé côté formulaires publics figure au §11.3 ; ce chapitre
détaille le modèle, les règles et l'exploitation.

| Fiche | Page | Route publique | N° de dossier | Administration |
|---|---|---|---|---|
| Contributeur santé | `/formulaires/contribution-sante` (bouton « Je contribue » de `/is-sante`) | `POST /formulaires/contribution-sante` | `FE-SANTE-AAAA-NNNNNN` | `/admin/contributeurs-sante` |
| Partenaire et Sponsor | `/formulaires/partenaire-sponsor` (« Devenir partenaire » de `/a-propos` et `/transparence`) | `POST /formulaires/partenaire-sponsor` | `FE-PART-AAAA-NNNNNN` | `/admin/partenaires-sponsors` |

Code : `backend/contact/soutiens_catalog.py` (référentiels : devises `CDF`, `USD`, `EUR`, `XAF`, `ZAR`, `GBP`,
`CHF`, `CAD`, types, natures, niveaux, décisions), `soutiens_inputs.py` (serializers stricts, clés inconnues
refusées), `soutiens_services.py`, `soutiens_api.py`, `soutiens_schemas.py` ; front `src/components/soutiens/`
(`contribution-form.tsx`, `partner-form.tsx`, `fiche-kit.tsx`, `pieces-upload.tsx`, `admin-shared.tsx`) et
`src/lib/soutiens.ts`.

## 16.1 Modèle de données (`contact/models.py`, migration `contact/0004_fiches_contributeur_partenaire`)

| Table | Modèle | Contenu |
|---|---|---|
| `contact_health_contributions` | `HealthContribution` | Colonnes des champs clés (type, identité, montant déclaré et devise, nature ponctuelle ou récurrente, périodicité, affectation, choix de transparence), palier figé à l'enregistrement (`threshold_applied`, `enhanced_required`), `details` (JSON validé : origine des fonds...), déclarations, validation électronique, consentement ; Cadre réservé (`admissibility`, `review_tier`, `funds_check`, `attestation_issued`, `allocation_confirmed`, suite donnée, notes) ; attestation (`documents.OfficialDocument`) ; demande de pièces (`pieces_requested_at`, `pieces_nonce`) ; `routed_to`, `last_activity_at`, `anonymized_at` |
| `contact_partner_applications` | `PartnerApplication` | Type de partenaire, identité, nature du soutien (`is_financial`), niveau et durée d'engagement, valeur du soutien, conflits d'intérêts, `details` (JSON validé), **coordonnées de versement chiffrées** (`payment_details_encrypted`, `account_last4` seul en clair), déclarations ; Cadre réservé (`engagement_confirmed`, `reputation_check`, `reputation_reserves`, `conflict_blocking`, suite, notes) |
| `contact_support_attachments` | `SupportAttachment` | Pièce d'un dossier (un seul parent, contrainte `contact_support_attachment_one_parent`) : `documents.Document`, catégorie, canal (lien signé ou ajout par l'administration) |
| `contact_support_settings` | `SupportSettings` | Ligne unique : seuils par devise des sections 4 et 5 de la fiche Contributeur |
| `contact_support_counters` | `SupportDossierCounter` | Numérotation par préfixe et par année, sous verrou de ligne |

Migration `documents/0005` : type de document officiel `ATTESTATION_DON`.

## 16.2 Règles

- **Aucun paiement** (décision du client) : la fiche Contributeur n'a pas de section « Mode de versement » ;
  aucune donnée de paiement n'est acceptée (clé inconnue : 400). Le montant est **déclaré**.
- **Seuil des sections 4 (origine des fonds) et 5 (pièce justificative)** : « à confirmer » par GCL, réglé par
  devise (`GET`/`PUT /admin/contributeurs-sante/parametres`, journalisé). **Aucun seuil par défaut** : sans seuil
  pour la devise, les sections restent facultatives (« Peut être demandé par GCL »). Un montant **égal ou
  supérieur** au seuil les rend obligatoires (par versement pour un engagement récurrent). Le seuil appliqué et le
  palier sont figés sur la fiche ; un changement ultérieur du seuil ne la modifie pas. La page publique lit le seuil
  en vigueur (`GET /formulaires/contribution-sante/parametres`).
- **Partenaire, section 9** : collectée seulement pour un soutien financier (ou une combinaison qui l'inclut) ;
  numéro de compte et banque chiffrés AES-256-GCM (`core.crypto.encrypt_text`) ; jamais dans les courriels, les
  exports CSV ni le brouillon du navigateur. Lecture déchiffrée :
  `GET /admin/partenaires-sponsors/{id}/coordonnees-versement`, permission dédiée **`soutiens:bank-details`**,
  chaque lecture journalisée.
- **Brouillon** : dans le `sessionStorage` de l'onglet (`gcl:fiche-contributeur-sante`, `gcl:fiche-partenaire-sponsor`),
  sans les coordonnées bancaires ni les déclarations.
- **Protections** : celles des formulaires publics (§11.3 : ALTCHA, limites de débit, champ piège, consentement
  journalisé, `ip_hash`). Le routage interne (`FORM` `CONTRIBUTION_SANTE` et `PARTENAIRE_SPONSOR`) va par défaut
  à l'adresse partenariats ; un accusé de réception est envoyé au déposant.
- **Pièces** : aucune route publique de téléversement libre. « Demander les pièces »
  (`POST /admin/.../{id}/demande-pieces`) régénère `pieces_nonce` et envoie un lien signé (`django.core.signing`,
  14 jours) vers `/formulaires/pieces` ; une nouvelle demande invalide l'ancien lien ; 10 pièces au plus par
  dossier. Les fichiers passent par `documents.services.upload_document` (type réel, neutralisation, chiffrement,
  antivirus), confidentialité `CONFIDENTIAL`, propriétaire technique : l'administrateur demandeur (le déposant n'a
  pas de compte). L'administration peut aussi ajouter une pièce (`.../pieces`).
- **Cadre réservé à GCL** : `POST /admin/contributeurs-sante/{id}/decision` et
  `/admin/partenaires-sponsors/{id}/decision`, champs exacts des fiches, journalisés ; le déposant est prévenu par
  courriel quand la recevabilité change, sans le contenu du cadre.
- **Attestation de don** (`POST /admin/contributeurs-sante/{id}/attestation`) : dossier recevable, une seule par
  dossier ; document officiel `ATTESTATION_DON` numéroté et vérifiable sur `/verifier`, **sans montant** sur la page
  publique (le montant figure dans les données scellées et sur le PDF, `documents/official_pdf.py`). Titulaire : le
  compte de même adresse s'il existe, sinon l'administrateur émetteur. Le contributeur reçoit le code et un lien
  signé de 30 jours (`GET /formulaires/contribution-sante/attestation?jeton=...`).
- **Liste publique des contributeurs** : `GET /formulaires/contribution-sante/contributeurs` (consentement de la
  section 7 et dossier recevable ; nom et année seulement), non affichée sur le site tant qu'aucune page n'est décidée.

![Figure : Écran /admin/partenaires-sponsors : coordonnées de versement masquées (« compte •••• 0123 », lecture déchiffrée journalisée) et Cadre réservé à GCL](images/soutiens-partenaire-cadre.png)

## 16.3 Routes d'administration et permissions

| Route | Permission |
|---|---|
| `GET /admin/contributeurs-sante` (+ `/export` CSV, filtres recevabilité, type, affectation, palier, recherche) | `soutiens:manage` |
| `GET /admin/contributeurs-sante/{id}`, `POST .../decision`, `.../attestation`, `.../demande-pieces`, `.../pieces` | `soutiens:manage` |
| `GET`, `PUT /admin/contributeurs-sante/parametres` | `soutiens:manage` |
| `GET /admin/partenaires-sponsors` (+ `/export`), `GET .../{id}`, `POST .../decision`, `.../demande-pieces`, `.../pieces` | `soutiens:manage` |
| `GET /admin/partenaires-sponsors/{id}/coordonnees-versement` | `soutiens:bank-details` |

Les deux permissions sont accordées au rôle `ADMIN` ; `soutiens:bank-details` est distincte pour pouvoir être
retirée à l'administration ou confiée à un rôle financier.

## 16.4 Conservation (`contact.tasks.support_retention_purge`)

Tâche Celery beat quotidienne (`contact-soutiens-conservation`, `config/celery.py`) : anonymisation **2 ans** après
le dernier échange (`last_activity_at`), **10 ans** pour un dossier recevable (durées à confirmer par la direction) ;
identité, détails, notes et signature vidés, pièces supprimées (objets S3 compris), coordonnées bancaires
effacées ; `anonymized_at` renseigné. La liste de l'administration affiche alors « Dossier anonymisé ».

## 16.5 Tests

`backend/contact/tests/test_soutiens.py` (enregistrement sans paiement, déclarations obligatoires, seuil absent
par défaut puis obligatoire au-delà, chiffrement au repos, section 9 seulement pour un soutien financier,
permissions dédiées et journalisation des lectures, décisions, filtres et CSV, attestation sans montant public,
liste publique, pièces par lien signé, purge, routage et planification) ; `tests/e2e/fiches-soutiens.spec.ts`.
