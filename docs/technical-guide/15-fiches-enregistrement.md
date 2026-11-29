# 15. Fiches d'enregistrement des profils

Depuis le 28 octobre 2026 (commit `dbe462d`), l'inscription reste légère (identité, e-mail, mot de passe,
consentement, §11.8) et chaque profil complète, dans son espace, la fiche d'enregistrement officielle du
Programme. Sources : fiches Word du client (`docs/contenus/fiches-octobre-2026/12` à `15`, version texte à côté
de chaque `.docx`) et note d'architecture du portail (`17_Note_Architecture_Portail.txt`).

| Fiche | Type (`FicheKind`) | Rôles qui la remplissent | Page | Préfixe du N° de dossier |
|---|---|---|---|---|
| FE-GCL-ETUDIANT-2026 (étudiant-chercheur ou chercheur indépendant) | `ETUDIANT` | `STUDENT`, `RESEARCHER` | `/etudiant/fiche-enregistrement`, `/chercheur/fiche-enregistrement` | `FE-ETU` |
| FE-GCL-ENCADREUR-2026 | `ENCADREUR` | `PROFESSOR` | `/professeur/fiche-enregistrement` | `FE-ENC` |
| FE-GCL-LABORATOIRE-2026 | `LABORATOIRE` | `RESEARCH_CENTER` | `/centre-recherche/fiche-enregistrement` | `FE-LAB` |
| FE-GCL-DONNEUR-ORDRES-2026 | `DONNEUR_ORDRES` | `COMPANY`, `PRINCIPAL` (et `INSTITUTION`, sans page à ce jour, §15.8) | `/entreprise/fiche-enregistrement`, `/tableau-de-bord/donneur-ordre/fiche-enregistrement` | `FE-DO` |

Code : `backend/registration/` (application Django ajoutée à `INSTALLED_APPS`), front
`src/components/registration/` (`fiche-page.tsx`, `fiche-fields.tsx`, `fiche-summary.tsx`, `fiche-callout.tsx`,
`admin-fiches.tsx`) et `src/lib/registration.ts`.

## 15.1 Définitions versionnées (`registration/definitions/`)

Chaque fiche est décrite **une seule fois**, en Python, par sections et champs (`definitions/base.py` :
`FicheDefinition`, `Section`, `Field`, `Option`, `Row`, `Column`, `DocumentSlot`, `Declaration`, `Note`,
`When`). Le même objet sert à :

- construire le serializer DRF strict de la version (`registration/validation.py`, `answers_serializer`) : types,
  listes de valeurs, longueurs, grilles ; **toute clé inconnue est refusée** ;
- calculer les rubriques obligatoires dans l'état courant des réponses (`requirements`, conditions
  « Obligatoire si » `When` comprises), la progression (`progress_of`) et la liste des manques à la soumission ;
- rendre le formulaire : l'API sert la définition telle quelle (`definition_dict`), le front n'a aucune liste de
  champs codée en dur.

Types de champs : `text`, `textarea`, `date`, `email`, `phone`, `number`, `choice`, `multi`, `checkbox`, `matrix`
(grille à cocher), `table` (grille à saisir). Une option `precision=True` (« Autre : ___ », « Oui, préciser »)
ouvre la réponse `<champ>_precision`. Les textes sont repris à l'identique des fiches du client ; les encadrés
« ENCADRÉ DE VÉRIFICATION » et les mentions « [à confirmer] » sont des notes internes, **jamais publiées**.

Registre : `definitions/__init__.py` (`CURRENT`, `VERSIONS`, `BY_SLUG`). Une fiche enregistrée garde sa version
(`schema_version`, aujourd'hui `2026.10` pour les quatre) : une nouvelle version de la fiche du client s'ajoute au
registre sans modifier les précédentes, et chaque fiche est relue et validée avec **sa** version.

| Fiche | Sections | Pièces | Déclarations | Champs du Cadre réservé à GCL |
|---|---|---|---|---|
| ETUDIANT | 21 (dont sous-sections 6.x, 7.x) | 7 | 5 | filière confirmée, binôme, encadreur et parrain assignés, verrou rattaché, jalon J0 à J6 (seul champ visible du candidat) |
| ENCADREUR | 10 | 5 | 5 | domaine, formation GCL, statut, historique vérifié, binômes affectés, capacité résiduelle, conflit bloquant, vigilance mineurs |
| LABORATOIRE | 10 | 6 | 4 | domaine, visite de site, historique, capacité confirmée, conformité sécurité, conflit bloquant |
| DONNEUR_ORDRES | 12 | 7 | 5 | secteur, conformité Loi 018, historique, habilitation du signataire, marchés publics, sécurité site, vigilance mineurs, Score d'Engagement GCL initial, conflit bloquant |

### Valeurs liées : rien n'est recopié (`registration/linked.py`)

Un champ dont `source` est renseigné est porté par une colonne existante et **n'est jamais copié dans
`answers`** : `user.*` (nom, téléphone ; e-mail en lecture seule), `kyu.*` (dossier KYU `VALIDATED` de
l'étudiant : identité et parcours en lecture seule ; sans dossier valide, la valeur se saisit), `mentor.*`
(`MentorProfile`), `center.*` (`ResearchCenter` dont le compte est membre ; nom modifiable seulement avant la
vérification du centre), `company.*` (`CompanyProfile`), `fiche.candidate_status` (déduit du rôle :
`ETUDIANT` ou `INDEPENDANT`). L'API renvoie ces valeurs dans `linkedAnswers` avec leur origine. Colonnes ajoutées
pour cela : `CompanyProfile.legal_form`, `ownership` (`PRIVEE`, `PUBLIQUE`, `PARAETATIQUE` ; migration
`accounts/0012`) et `ResearchCenter.address`, `founded_year` (`research/0003`).

Champs `sensitive` (coordonnées de versement : numéro de compte ou de mobile money) : chiffrés au repos dans
`answers` (`core.crypto.encrypt_text`, AES-256-GCM), déchiffrés pour le seul titulaire et l'administration.

## 15.2 Modèle de données (`registration/models.py`, migration `0001_initial`)

| Table | Modèle | Rôle |
|---|---|---|
| `registration_fiches` | `RegistrationFiche` | Une fiche par candidature : type, `form_code`, `schema_version`, statut, N° de dossier (`reference`, unique, attribué à la première soumission), statut du candidat, source et type de candidature (`FIRST` / `RESUBMISSION`, fiche et N° précédents), résumé pour la liste (`display_name`, `domain`, `research_center`), `answers` (JSON), `progress`, signataire, `submitted_at` ; Cadre réservé : `decision`, `review_answers`, `follow_up` (interne), `applicant_message`, `decided_at`, `decided_by`. Contrainte `uniq_open_registration_fiche` : **une seule fiche ouverte** (`DRAFT` ou `SUBMITTED`) par compte et par type |
| `registration_fiche_documents` | `RegistrationFicheDocument` | Pièce jointe (`documents.Document` : type réel vérifié, chiffrement, antivirus) rangée par rubrique (`slot`) ; 30 au plus par fiche |
| `registration_reviews` | `RegistrationReview` | Historique des décisions, une ligne par décision ou mise à jour du cadre, jamais modifiée |
| `registration_counters` | `RegistrationCounter` | Numérotation par préfixe et par année sous verrou de ligne : `FE-ETU-2026-000123` |
| `registration_parameters` | `RegistrationParameter` | Valeurs « à confirmer » arbitrées par la direction (§15.5) |

Payload : les réponses sont un objet `answers` dont les clés sont les **noms de champs de la fiche** (jamais
convertis en camelCase : `answers`, `linked_answers` et `review_answers` figurent dans la liste d'exclusion de
`djangorestframework-camel-case`, `config/settings.py`). Exemple de `PATCH` :

```json
{ "answers": { "date_naissance": "1994-09-12", "majorite": "MAJEUR", "filiere": "Chimie des procédés",
               "statut_academique": "DIPLOME", "statut_academique_precision": "Master en chimie, 2019" },
  "signatoryName": "Sylvie Mujinga" }
```

## 15.3 Cycle de vie (`registration/services.py`)

```
(aucune) ──PATCH──> DRAFT ──soumettre──> SUBMITTED ──décision──> RECEVABLE | AJOURNEE | REJETEE
                                                      AJOURNEE ──resoumettre──> nouvelle fiche DRAFT (RESUBMISSION)
```

- **Brouillon** : créé au premier enregistrement (`registration.create` au journal) ; le front enregistre
  automatiquement à la sortie de chaque champ (`PATCH`, validation stricte des valeurs, pas des obligations).
- **Soumission** (`submit`) : exige toutes les rubriques obligatoires (conditions comprises), les pièces et les
  déclarations (jamais pré-cochées) et le nom du signataire ; sinon 400 avec la liste des manques. Attribue le
  N° de dossier, fige la date de signature, met à jour certaines colonnes de profil (`_sync_profile` : institution
  et domaines du chercheur, filière de l'étudiant, organisation et domaines de l'encadreur, axes du centre,
  secteur de l'entreprise). Une fiche soumise n'est plus modifiable par le candidat.
- **Décision** (`admin_decide`) : recevabilité obligatoire, champs du cadre validés par le serializer de revue
  de la version (`validate_review`), source de la candidature confirmable, suite donnée (interne) et message au
  candidat ; refusée sur un brouillon (409) ou sur une fiche déjà reprise dans une resoumission (409). Chaque
  appel ajoute une ligne `RegistrationReview` et une entrée `registration.decide` (ou `registration.review_update`
  si la recevabilité ne change pas) ; le candidat est notifié (in-app et e-mail) si la recevabilité ou le message
  change.
- **Resoumission** (`resubmit`, fiche `AJOURNEE` seulement) : nouvelle fiche `RESUBMISSION` qui cite le dossier
  précédent (`previous_fiche`, `previous_reference`), reprend réponses (si la version est inchangée) et pièces ;
  les déclarations et la signature sont à renouveler.
- **Ce que voit le candidat** : la recevabilité, sa date, le message et les champs `public_review_fields` (le
  jalon de la fiche étudiant-chercheur). Le reste du Cadre réservé n'est **jamais** exposé.

![Figure : Écran /admin/fiches-enregistrement/{id} : Cadre réservé à GCL d'une fiche FE-GCL-ETUDIANT-2026 (recevabilité, source, champs propres à la fiche, suite donnée, message au candidat)](images/fiches-cadre-reserve.png)

Intégrations : message de bienvenue (`dashboards/welcome.py`, `_registration_next` : « Compléter ma fiche
d'enregistrement » tant que la fiche n'est pas soumise ou si elle est ajournée, pour les espaces candidat,
donneur d'ordre, encadreur et laboratoire) ; « Mes documents » (`dashboards/catalog.py`, `reuse="fiche-enregistrement"` :
les pièces « Fiche d'identification », « Fiche entreprise » et « Fiche laboratoire » sont marquées comme fournies
par la fiche soumise) ; encart `FicheCallout` des pages de profil ; libellés et aide de l'inscription
(`FICHE_BY_ROLE`, profils `?profil=chercheur-independant`, `encadreur`, `donneur-ordres`).

## 15.4 Routes (`/api/v1`) et permissions

| Méthode et route | Permission | Rôle |
|---|---|---|
| `GET /fiches-enregistrement` | `registration:fill-own` | Fiches de l'appelant (statut, progression, lien) |
| `GET`, `PATCH /fiches-enregistrement/{fiche}` | `registration:fill-own` | Définition, réponses, valeurs liées, manques ; enregistrement du brouillon (`fiche` = `etudiant`, `encadreur`, `laboratoire`, `donneur-ordres`) |
| `POST /fiches-enregistrement/{fiche}/soumettre`, `/resoumettre` | `registration:fill-own` | Soumission, resoumission après ajournement |
| `POST /fiches-enregistrement/{fiche}/pieces`, `DELETE .../pieces/{id}` | `registration:fill-own` (+ `document:upload-own` pour le téléversement) | Rattacher un document téléversé à une rubrique, le retirer (brouillon seulement) |
| `GET /admin/fiches-enregistrement` | `registration:review` | Liste filtrable (`kind`, `status`, `q` : N°, nom, e-mail) ; brouillons exclus par défaut |
| `GET /admin/fiches-enregistrement/{id}` | `registration:review` | Fiche complète, pièces, définition du cadre, historique |
| `POST /admin/fiches-enregistrement/{id}/decision` | `registration:review` | Cadre réservé à GCL |
| `GET`, `PUT /admin/fiches-enregistrement/parametres` | `registration:review` | Valeurs à confirmer (§15.5) |

`registration:fill-own` est accordée à `STUDENT`, `RESEARCHER`, `PROFESSOR`, `RESEARCH_CENTER`, `COMPANY`,
`PRINCIPAL` et `INSTITUTION` ; `PROFESSOR` et `RESEARCH_CENTER` reçoivent en plus `document:upload-own` pour
joindre leurs pièces. `registration:review` est accordée au rôle `ADMIN`. Un candidat ne voit que ses propres
fiches (contrôle dans les services, API-07) ; un type de fiche que ses rôles ne permettent pas répond 403.
Un étudiant au dossier KYU non validé reste bloqué par la porte KYU (`KYU_PENDING`, chapitre 8).

## 15.5 Valeurs à confirmer (`registration/params.py`)

Deux textes de section 10 ne sont pas encore arbitrés par la direction : `encadreur_remuneration` (base de
rémunération des encadreurs) et `laboratoire_compensation` (compensation des structures d'accueil). Tant qu'aucune
valeur n'est enregistrée, la fiche affiche le texte par défaut et l'administration le voit signalé « Valeur par
défaut, à confirmer » (`/admin/fiches-enregistrement`, cadre « Valeurs à arrêter par la direction »). Une valeur
vide rétablit le défaut ; chaque modification est journalisée (`registration.parameter_update`).

## 15.6 Données de démonstration (`core/demo/registration_seed.py`)

Appelé en dernier par `seed_demo`, après tous les comptes. Passe par les vrais services (validation, colonnes du
profil, audit, notifications). Comptes vitrines, fiche complète, pièces jointes, soumise puis examinée :
`dr.kalombo@recherche.demo.cd` (chercheur indépendant, recevable), `albert.mbaya@unikin.ac.cd` (encadreur,
recevable), `crh.unilu@recherche.demo.cd` (recevable) et `ler.unikin@recherche.demo.cd` (ajournée), `dg@nzuri-cuivre.demo.cd`
(recevable) ; soumises, en examen : Grace Kalala, l'étudiante au KYU validé et Kivu Mining Services. Les autres
comptes des profils concernés reçoivent un brouillon commencé. Idempotent ; `--reset-demo` supprime les fiches des
comptes de démonstration (`reset_registration`, pièces et décisions en cascade).

## 15.7 Tests

`backend/registration/tests/test_registration.py` (fiche partagée et statut « chercheur indépendant »,
brouillon champ par champ et validation stricte, valeurs liées écrites dans le compte et jamais dans `answers`,
coordonnées chiffrées, soumission et numérotation, obligations conditionnelles, reprise des pièces du KYU,
profils entreprise, laboratoire et encadreur, accès par rôle, décision, notification et resoumission, valeurs à
confirmer, message de bienvenue) ; `backend/dashboards/tests/test_dashboards.py` (pièces fournies par la fiche) ;
`tests/e2e/fiches-enregistrement.spec.ts` (chercheur indépendant : inscription, brouillon automatique, pièces,
déclarations, soumission, décision « Recevable » et ce que voit le candidat).

## 15.8 Points ouverts

- **Institutions** (résolu) : `/institution/fiche-enregistrement` sert la fiche donneur d'ordres
  (`SPACE_BASES["INSTITUTION"]`), avec entrée de menu ; le statut « Entreprise publique » est coché d'office
  (modifiable en « Établissement paraétatique »), le rappel « Compléter ma fiche d'enregistrement » s'affiche
  sur la vue d'ensemble tant que la fiche n'est pas soumise, et la pièce « Fiche entreprise » passe à « Fournie ».
  La fiche n'a pas de case « institution publique » propre : cette case est celle du dépôt de verrou.
- Les deux valeurs de §15.5 et les mentions « à confirmer » des fiches du client restent à arbitrer par la direction.
