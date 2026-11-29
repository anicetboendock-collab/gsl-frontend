# 20. Foi et Prospérité et assistant plan d'affaires

Dossier complet développeur v7.5 (30 octobre 2026, `docs/contenus/dossier-v7.5.txt`, p. 24-25 « Foi et Prospérité : la foi
au service de l'entrepreneuriat ») et pack du module (`docs/contenus/pack-v7.5/foi-rar/Module_Foi_et_Prosperite/` :
`01_Specification_fonctionnelle.md`, `02_Modele_de_donnees.sql`, `03_API_DCL.yaml`, `04_Ecrans_et_tableaux_de_bord.md`,
`05_Contenus_page_site_DCL.md`, `06_Tests_acceptation.md`, `07_Kit_Foi_et_Prosperite.md`). L'assistant plan d'affaires suit
son document de conception (`docs/contenus/pack-v7.5/Assistant_Plan_Affaires_Foi_et_Prosperite.pdf`, version 2 du
29 octobre 2026). Les codes cités entre parenthèses dans le code (J7, J13, K7, G5…) renvoient aux tests d'acceptation du pack.

Deux applications Django :

| Application | Rôle | Routes |
|---|---|---|
| `backend/dcl` | Module « Foi et Prospérité » : communautés de foi partenaires, fidèles, projets, levée de fonds, tranches, kit, Prix | `/api/v1/dcl/*` |
| `backend/dcl_assistant` | Assistant plan d'affaires du fidèle (questionnaire, calculettes, plan et fiche financière en PDF) | `/api/v1/plans-affaires*`, `/api/v1/admin/plans-affaires*` |

Les deux sont montées dans `backend/config/api_urls.py` (`include("dcl.urls")`, `include("dcl_assistant.urls")`) et
déclarées dans `INSTALLED_APPS` (`backend/config/settings.py`).

**Principe financier** (`dcl/models.py`, docstring ; `dcl/services/collecte.py`) : GCL ne détient jamais les fonds. La
plateforme **enregistre et publie** les flux (PV de comptage, dons Mobile Money ou virements déclarés par le trésorier) ;
l'argent est versé sur le compte « Fonds des Bâtisseurs » de la communauté et décaissé par tranches. Aucune table ne décrit
un paiement à GCL, aucun prestataire de paiement n'est appelé. L'étude du projet est gratuite et l'accès au dépôt ne dépend
jamais des dons du fidèle (`dcl/services/projets.py`, docstring).

## 20.1 Trois sous-entrées

`dcl/enums.py`, `Tradition` : une communauté appartient à une tradition, qui fixe le jour de culte, les libellés et l'URL
publique.

| `Tradition` | Libellé | Jour ISO (`JOUR_CULTE`) | Code (`CODE_SOUS_ENTREE`) | Slug public |
|---|---|---|---|---|
| `CHRETIEN_DIMANCHE` | Dimanche du Contenu Local | 7 (dimanche) | `DIM` | `dimanche-du-contenu-local` |
| `MUSULMAN_VENDREDI` | Vendredi du Contenu Local | 5 (vendredi) | `VEN` | `vendredi-du-contenu-local` |
| `ADVENTISTE_SABBAT` | Sabbat du Contenu Local | 6 (samedi) | `SAB` | `sabbat-du-contenu-local` |

`LIBELLES` adapte le vocabulaire (Église / Mosquée / Église adventiste, Pasteur / Imam / Pasteur-ancien, « Kit Pasteur » /
« Kit de l'Imam », « Don » / « Aumône volontaire (sadaqa) »). « Église » (`eglise`) désigne dans le code toute communauté
de foi partenaire, « Dimanche » (`Dimanche`, `dimanche`) tout rendez-vous.

## 20.2 Modèle de données (`backend/dcl/models.py`)

Identifiants UUID, tables préfixées `dcl_`, comptes `accounts.User`, pièces `documents.Document`, Attestation GCL
`documents.OfficialDocument` (adaptation du `02_Modele_de_donnees.sql` du pack).

| Domaine | Modèles (tables) |
|---|---|
| Paramètres | `DclParameter` (`dcl_parametres`), `PrixEdition` (`dcl_prix_editions`) |
| Communautés | `Eglise` (`dcl_eglises` ; coordonnées du Fonds et contacts chiffrés AES-256-GCM ; `code_eglise` unique), `EgliseRole` (`dcl_eglise_roles` ; un rôle actif par personne et par rôle, un Ambassadeur par rang), `DepartementRef` (`dcl_departements`), `JournalEglise` (`dcl_journal_eglise`) |
| Fidèles | `FideleProfil` (`dcl_fideles` ; empreinte unique du téléphone, identité vérifiée « palier 2 », jeton QR), `DeclarationCommunaute` (`dcl_declarations` ; une active, consentement obligatoire par contrainte), `DemandeAdhesion` (`dcl_demandes_adhesion` ; une seule en attente par fidèle et communauté, jamais décidée par le demandeur lui-même), `FideleEglise` (`dcl_membres` ; un rattachement actif), `DemandeRetrait` (`dcl_retraits`), `CodeTentative` (`dcl_code_tentatives`) |
| Projets | `Projet` (`dcl_projets` ; `reference_collecte` unique, `business_plan_id` vers l'assistant), `ProjetPiece`, `ProjetStatutHistorique` (`dcl_projet_historique`), `ProjetAvisGcl` (`dcl_projet_avis`), `ProjetPosteBudget`, `ProjetMessage`, `ProjetMaturite` |
| Collecte | `Dimanche` (`dcl_dimanches` ; contrainte `dcl_dimanche_jour_culte` : la date respecte le jour de culte, ou le dimanche pour un Sabbat reporté), `PresenceSession`, `PvComptage`, `PvLigne`, `PvSignature`, `Don` (`dcl_dons` ; montant > 0, référence opérateur unique par projet) |
| Accompagnement | `Jalon` (`dcl_jalons`, M3 à M24), `Tranche` (`dcl_tranches` ; contrainte `dcl_tranche_double_signature` : VERSEE exige les deux signatures), `EmploiDeclare`, `RapportTrimestriel` |
| Prix et abus | `SondagePrix` (`dcl_prix_sondages`), `Signalement` (`dcl_signalements` ; description et contact chiffrés) |
| Kit | `RessourceKit` (`dcl_ressources` ; une version VALIDE par code, guide du Vendredi validé seulement avec validation religieuse ; contrainte `dcl_ressource_validation_religieuse`), `CycleCalendrier`, `RessourceUsage` |

### Migrations

- `dcl/migrations/0001_initial.py` : tables et contraintes.
- `dcl/migrations/0002_append_only_referentiels.py` : fonction PostgreSQL `dcl_append_only()` et déclencheurs `BEFORE UPDATE
  OR DELETE` sur `dcl_journal_eglise`, `dcl_projet_historique`, `dcl_projet_avis`, `dcl_pv_lignes`, `dcl_pv_signatures`
  (**ajout seul**, même pour l'application : un PV signé se corrige par un PV rectificatif motivé). Elle charge aussi les
  départements par défaut des trois traditions et les règles du Prix 2027 (`FIDELES_INSCRITS`) et 2028
  (`ENTREPRISES_CREEES`), date d'arrêt le 30 juin à 23 h 59 (Africa/Kinshasa), seuil de sondage 0,10.
- `dcl/migrations/0003_append_only_tentatives_usages.py` : même déclencheur (`dcl_append_only()`) sur `dcl_code_tentatives`
  et `dcl_ressource_usages`, que l'application ne fait qu'insérer (`fideles.check_church_code`, `kit.record_usage`). Le compte
  cité y passe de `SET_NULL` à `PROTECT` : la mise à NULL à la suppression d'un compte serait une modification refusée par
  le déclencheur ; un compte cité est donc désactivé, pas supprimé (comme pour les autres historiques, `core/demo/reset.py`).

## 20.3 Rôles et permissions

### Rôles globaux (`core/enums.py`, `core/permissions.py`)

| Rôle | Création | Permissions | Double authentification | Espace front (`src/lib/role-routes.ts`) |
|---|---|---|---|---|
| `FIDELE` | inscription libre (`POST /dcl/inscription`) | `dcl:fidele`, `document:upload-own`, `document:read-own`, `rup:report`, `rup:bilan` | non | `/foi-et-prosperite/espace` |
| `DCL_COMMUNITY` | inscription d'une communauté (`POST /dcl/communautes/inscription`) ou attribution par le pasteur (`ensure_global_role`) | `dcl:communaute`, documents, RUP | non | `/foi-et-prosperite/communaute` |
| `DCL_OFFICER` : équipe GCL du module | administration | `dcl:gcl`, `dcl:kit-read`, `dcl:prix-read`, `dcl-assistant:review` | **oui** (`core/internal_access.py`, `INTERNAL_ROLES`) | `/foi-et-prosperite/gcl` |
| `DCL_RELIGIOUS_VALIDATOR` : validateur religieux | administration | `dcl:kit-read`, `dcl:validation-religieuse` | **oui** | `/foi-et-prosperite/gcl` |
| `DCL_JURY` : jury indépendant de la conférence | administration | `dcl:prix-read` (lecture seule du classement) | **oui** (`INTERNAL_ROLES`, back et front `src/components/internal/mfa-gate.tsx`) | `/foi-et-prosperite/jury` |

`ADMIN` reçoit en plus `dcl:gcl`, `dcl:kit-read`, `dcl:prix-read`, `dcl:configure`, `dcl-assistant:review` et
`dcl-assistant:configure`. `PARTICULIER` reçoit `dcl:fidele` (usage « Foi et Prospérité » de la fiche Particulier,
chapitre 18). Les espaces `/foi-et-prosperite/gcl` (DCL_OFFICER, DCL_RELIGIOUS_VALIDATOR, ADMIN) et
`/foi-et-prosperite/jury` (DCL_JURY, DCL_OFFICER, ADMIN) sont réservés par `RESTRICTED_SPACES`.

Constantes de `dcl/access.py` : `GCL = "dcl:gcl"`, `KIT_READ = "dcl:kit-read"`, `RELIGIOUS = "dcl:validation-religieuse"`,
`CONFIGURE = "dcl:configure"`, `PRIX_READ = "dcl:prix-read"`.

### Rôles dans une communauté (`dcl/enums.py`, `RoleEglise` ; `dcl/access.py`)

| Rôle | Libellé | Peut |
|---|---|---|
| `PASTEUR` | Responsable religieux | tout le compte de la communauté ; seul à attribuer les rôles (`PUT …/roles`) et à désigner ou révoquer les Ambassadeurs (`PUT …/ambassadeurs`), à confirmer l'affichage du rapport ; signe tranches et PV |
| `AMBASSADEUR` (titulaire, suppléant ; `RangAmbassadeur`) | Ambassadeur GCL | décide des demandes d'adhésion, renouvelle le code, voit membres et journal, **seulement après acceptation de la charte** (`effective_roles`) ; ne signe **ni tranche ni PV** (J8) |
| `REFERENT` | Référent local | voit membres, projets, rapports ; signe les PV |
| `TRESORIER` | Trésorier | crée les PV, enregistre et importe les dons, signe tranches et PV |
| `COMPTEUR_EXTERNE` | Membre extérieur du comité de comptage | signe les PV ; ne voit que les PV qu'il doit signer (H2) ; ne peut pas être Ambassadeur |

Contrôle anti-BOLA : `get_eglise_for` relit les rôles en base à chaque appel (un rôle révoqué est retiré aussitôt) ;
une communauté où l'appelant n'a aucun rôle répond **404** (son existence n'est pas révélée), un rôle insuffisant **403**.
Désignation d'un Ambassadeur (`dcl/services/communautes.py`, `set_ambassadors`) : membre validé de la communauté, identité
vérifiée par GCL, distinct du suppléant, au plus `ambassadeurs_max` (2).

Toutes les vues héritent de `DclView`, celles de l'assistant plan d'affaires (`dcl_assistant/api.py`) comprises : **404
« Module indisponible. »** quand `DCL_ENABLED=false`. Le back-office hérite
de `DclInternalView` (double authentification des rôles internes, `enforce_internal_mfa`).

## 20.4 Fidèle : inscription, communauté déclarée, code de l'Église

`dcl/services/fideles.py` :

- Inscription libre et gratuite (`POST /dcl/inscription`, ALTCHA) : compte actif dès la confirmation du téléphone par code SMS à
  6 chiffres (empreinte HMAC dans Redis, 10 minutes, 5 essais ; `POST /dcl/inscription/telephone`) ; un numéro, un compte
  (`telephone_empreinte` unique, 409). La communauté est **déclarée** (partenaire ou non), sans code ni validation (J1) ;
  consentement explicite au traitement d'une donnée religieuse sensible, journalisé (`accounts.consent.record_consent`).
  Comme `POST /auth/register`, `acceptTerms` et `acceptPolicies` (Politique anticorruption GCL-POL-COR-2026-05 et Politique
  de tolérance zéro GCL-POL-ETH-2026-02, case `PoliciesConsent` du front) sont obligatoires (400 sinon) ; l'acceptation est
  horodatée par `politiques.services.record` (contexte `REGISTER_DCL`, `REGISTER_DCL_COMMUNITY` pour
  `POST /dcl/communautes/inscription`).
- Vérification d'identité « palier 2 » par GCL (`POST /dcl/gcl/fideles/{id}/identite`), exigée avant le dépôt d'un projet.
- Code de l'Église (`check_church_code`) : communauté ACTIVE de la même tradition que la déclaration ; chaque saisie est
  écrite dans `dcl_code_tentatives` (empreinte IP, appareil) ; blocage après `code_essais_max` (5) erreurs pendant
  `code_blocage_minutes` (30). Format : `FP-<DIM|VEN|SAB>-<3 lettres de la ville>-<numéro sur 4 chiffres>` attribué à
  l'activation (`communautes._next_code`) ; un renouvellement (`POST /dcl/eglises/{id}/code`) ajoute un suffixe aléatoire de
  4 caractères sans toucher aux membres ni aux demandes en cours.
- Export des données personnelles par GCL (`GET /dcl/gcl/fideles/{id}/export`).

## 20.5 Cycle de vie d'un projet

`dcl/enums.py`, `StatutProjet` : `BROUILLON`, `ATTENTE_COMMUNAUTE`, `SOUMIS`, `EN_ETUDE`, `EN_STRUCTURATION`, `VALIDE`,
`A_RETRAVAILLER`, `ENVOYE_EGLISE`, `EN_COLLECTE`, `FINANCE`, `PARTIELLEMENT_FINANCE`, `EN_ACCOMPAGNEMENT`, `MATURE`,
`ABANDONNE`. Chaque changement passe par `services.common.change_status` et écrit une ligne dans l'historique en ajout seul.

| Étape | De → vers | Déclencheur (`dcl/services/projets.py` sauf mention) |
|---|---|---|
| Création, modification | `BROUILLON` ; modifiable en `BROUILLON` ou `A_RETRAVAILLER` (`EDITABLE`) | `POST /dcl/projets`, `PATCH /dcl/projets/{id}` |
| Dépôt avec le code | → `ATTENTE_COMMUNAUTE` (demande d'adhésion, échéance `delai_recommandation_jours`) ou → `SOUMIS` si déjà membre validé (J7) | `deposit`, `POST /dcl/projets/{id}/depot` |
| Décision de la communauté | → `SOUMIS` (membre validé, `FideleEglise` créé) ou → `BROUILLON` (refus motivé) | `decide` (pasteur ou Ambassadeur) |
| Étude GCL | `SOUMIS` → `EN_ETUDE` ↔ `EN_STRUCTURATION` | `gcl_transition` (`TRANSITIONS`), ou automatiquement au premier avis |
| Avis GCL | → `VALIDE` ou → `A_RETRAVAILLER` | `give_opinion`, `POST /dcl/projets/{id}/avis` |
| Envoi de la fiche-projet | `VALIDE` → `ENVOYE_EGLISE` (référence `DCL-<VIL>-<INI>-<trimestre>-<nnn>`) | `send_to_church`, `POST …/envoi-eglise` |
| Présentation à la levée de fonds | `ENVOYE_EGLISE` / `PARTIELLEMENT_FINANCE` → `EN_COLLECTE` | création du PV (`collecte.create_pv`) |
| Financement | → `FINANCE` (montant cible atteint, tranche 1 DEBLOCABLE) ; → `PARTIELLEMENT_FINANCE` à J+7 sous la cible | `collecte.check_financing` ; tâche `watch_publication` |
| Accompagnement | `FINANCE` → `EN_ACCOMPAGNEMENT` au versement de la tranche 1 ; échéances des jalons M3 à M24 calculées | `pay_tranche` |
| Maturité | `EN_ACCOMPAGNEMENT` → `MATURE` si toutes les `conditions_maturite` sont cochées | `gcl_transition`, `PUT …/maturite` |
| Abandon | depuis tout statut de `TRANSITIONS`, motif obligatoire | `gcl_transition` |

`TRANSITIONS` (transitions manuelles autorisées à GCL par `POST /dcl/projets/{id}/statut`) :
`SOUMIS → {EN_ETUDE, ABANDONNE}`, `EN_ETUDE → {EN_STRUCTURATION, ABANDONNE}`, `EN_STRUCTURATION → {EN_ETUDE, ABANDONNE}`,
`VALIDE → {ABANDONNE}`, `ENVOYE_EGLISE → {EN_COLLECTE, ABANDONNE}`, `EN_COLLECTE → {FINANCE, PARTIELLEMENT_FINANCE,
ABANDONNE}`, `PARTIELLEMENT_FINANCE → {ENVOYE_EGLISE, FINANCE, ABANDONNE}`, `FINANCE → {ABANDONNE}`,
`EN_ACCOMPAGNEMENT → {MATURE, ABANDONNE}`. Un retour en `ENVOYE_EGLISE` représente le projet au trimestre suivant.

### Dépôt (`deposit`)

Conditions bloquantes, dans l'ordre : porteur du projet (sinon 404), statut modifiable, projet complet, identité vérifiée
(422 `IDENTITE_NON_VERIFIEE`), communauté déclarée (422 `COMMUNAUTE_REQUISE`), code valide ou rattachement actif (422
`CODE_EGLISE_REQUIS`). Un code désignant une autre communauté que celle déclarée exige `confirm_change` (409 sinon) et crée
une nouvelle déclaration. Une activité exclue par la communauté (`activites_exclues`) bloque (422 `ACTIVITE_EXCLUE`). Si un
plan d'affaires est joint (`business_plan_id`), il est lié au projet (`dcl_assistant.integration.link_to_project`).

### Demandes d'adhésion

Le pasteur et les Ambassadeurs sont notifiés (cloche et SMS). Routes : `GET /dcl/eglises/{id}/demandes`,
`POST …/demandes/{demande_id}/decision` (`RECOMMANDER` / `REFUSER`, `motif_refus` obligatoire au refus), `POST …/abstention` (conflit
d'intérêts : l'auteur ne peut plus décider, la demande va au pasteur ou au suppléant), `GET …/lettre.pdf` (lettre de
recommandation, après validation). Interdit de décider sa propre demande (403, et contrainte `dcl_demande_pas_soi_meme`).
Relance à J+3, `ESCALADE` à J+5 (tâche `watch_requests`) : **une demande n'est jamais validée automatiquement**. Retrait d'un
membre : `POST /dcl/eglises/{id}/adherents/{utilisateur_id}/retrait` ; soumis à GCL (`SOUMIS_GCL`,
`POST /dcl/gcl/retraits/{id}/decision`) s'il porte un projet en cours, appliqué sinon.

### Avis de GCL et tranches

`give_opinion` (avis en ajout seul) : un avis `VALIDE` exige le constat d'absence de prête-nom (422 `PRETE_NOM`), le montant
cible (422 `MONTANT_CIBLE_REQUIS`) et au moins une tranche (422 `TRANCHES_REQUISES`) numérotées 1, 2, 3… ; la tranche 1
n'a pas de jalon, chaque tranche suivante est liée à un jalon. Il crée les postes du budget, les jalons M3, M6, M12, M18,
M24 (`CodeJalon`) et les tranches. Un avis `A_RETRAVAILLER` exige un commentaire et le renvoie au plan d'affaires joint
(`integration.request_rework`).

- Attestation d'un jalon (`POST /dcl/jalons/{id}/attestation`, GCL, pendant l'accompagnement) : M12 exige une
  **Attestation GCL valide** du porteur (`OfficialDocumentKind.ATTESTATION_GCL`, 422 `ATTESTATION_GCL_REQUISE`) ; les
  tranches liées passent `DEBLOCABLE` et le pasteur et le trésorier sont notifiés.
- Signature (`POST /dcl/tranches/{id}/signature`) : pasteur et trésorier, **deux personnes différentes**.
- Versement (`POST /dcl/tranches/{id}/versement`) : tranche déblocable et doublement signée ; la tranche 1 au financement,
  les suivantes pendant l'accompagnement seulement.
- Pièces attendues par jalon (`PIECES_PAR_JALON`) : statuts, RCCM et attestation bancaire (M3) ; factures et registre des
  ventes (M6) ; Attestation GCL à QR code (M12) ; bon de commande ou contrat (M18) ; rapport de maturité (M24).

## 20.6 Collecte, PV de comptage, dons et transparence

`dcl/services/collecte.py` :

- **Présences** : `POST /dcl/dimanches/{id}/presences` (scan du QR du fidèle, inscription sur place possible).
- **PV de comptage** : créé par le trésorier (`POST /dcl/pv-comptage`), rattaché à une levée de fonds de la tradition, une
  ligne par projet et par devise (USD, CDF). Saisi « le jour même » (spécification §6.2) : jamais avant la date de la levée
  (§4.2, report du sabbat compris), au jour de Kinshasa (`calendar.today()`), sinon **409 `PV_AVANT_LEVEE`**
  (`collecte.check_pv_date`) ; le formulaire ne propose que les levées passées ou du jour. Un seul PV par rendez-vous et par communauté ; correction par rectificatif
  motivé d'un PV verrouillé (`POST /dcl/pv-comptage/{id}/rectification`). Signatures (`POST …/signatures`) : pasteur,
  trésorier, référent, membre extérieur (`SIGNING_ROLES`) ; le PV se **verrouille** à `signataires_pv_min` (3) signatures
  dont au moins un membre extérieur, puis le financement des projets est recalculé. Alerte à H+48 sans co-signature.
- **Dons** hors espèces enregistrés par le trésorier : saisie (`POST /dcl/projets/{id}/dons`) ou relevé CSV de l'opérateur
  (`POST …/dons/import`, colonnes `date;reference_collecte;reference_operateur;montant;devise;nom;contact;affichage_nom`).
  Nom et contact du donateur chiffrés. Reçu PDF (`GET /dcl/dons/{id}/recu.pdf`) : donateur, pasteur ou trésorier.
- **Montant réuni** (`amounts`) : PV verrouillés non remplacés et dons, publiés à J+`delai_publication_jours` (7) ;
  équivalent USD au dernier taux BCC enregistré par les calculateurs TCO (`tco.models.ExchangeRate`).
- **Transparence publique** : `GET /dcl/projets-publics` et `GET /dcl/projets/{id}/transparence` (statuts
  `STATUTS_PUBLICS`, communauté active) : montant cible, montant publié, progression, référence de collecte, référence
  Mobile Money du Fonds, tranches, jalons attestés, noms des seuls donateurs ayant accepté l'affichage et une fois leur don
  publié (E6), mention « GCL ne reçoit pas cet argent… » et règle de l'excédent.

## 20.7 Calendrier (`dcl/calendar.py`)

- Rendez-vous mensuel : dernier jour de culte du mois de la tradition. Levée de fonds : dernier jour de culte de mars, juin,
  septembre et décembre, **le même jour pour toutes les communautés de la tradition** (`collecte.ensure_levees`).
  Pour 2027, les dates arrêtées par la note GCL-SITE-2026-11-COR (`LEVEES_FIXEES`) priment sur cette règle (levée de
  décembre avancée au 19, 17 ou 18 décembre selon le volet, §23.6).
- Clôture des soumissions : `delai_cloture_jours` (21) avant la levée ; `trimestre_eligible` choisit le premier trimestre
  dont la clôture n'est pas passée (appréciée au passage en `SOUMIS` et à l'envoi, J13).
- Sabbat : avec `sabbat_horaire = DIMANCHE`, session et collecte reportées au lendemain ; `pendant_sabbat` (vendredi
  18 h 00 → samedi 18 h 45, Africa/Kinshasa) suspend les notifications J-7 aux communautés adventistes.
- Fuseau : Africa/Kinshasa (champ `fuseau_horaire` pour les communautés de l'Est).
- Back-office : `POST /dcl/gcl/dimanches` (planification, communauté hôte, thème) ; public : `GET /dcl/dimanches`.

## 20.8 Paramètres (`dcl/params.py`)

Valeurs par défaut du pack, remplacées par une ligne de `dcl_parametres` ; lecture `GET /dcl/parametres` (`dcl:gcl`),
écriture `PUT /dcl/parametres` (`dcl:configure`, ADMIN) journalisée (`dcl.parameters_update`).

| Clé | Défaut | Clé | Défaut |
|---|---|---|---|
| `delai_cloture_jours` | 21 | `code_essais_max` | 5 |
| `delai_publication_jours` | 7 | `code_blocage_minutes` | 30 |
| `delai_signature_pv_heures` | 48 | `signataires_pv_min` | 3 |
| `delai_envoi_fiches_jours` | 7 | `age_max_jeune` | 35 |
| `delai_recommandation_jours` | 5 | `option_participation_capital` | false (en attente de revue juridique) |
| `relance_recommandation_jours` | 3 | `option_abondement` | false |
| `ambassadeurs_max` | 2 | `sabbat_horaire` | `APRES_COUCHER_SOLEIL` |
| `nom_prix` | « Prix du Bon Berger du Contenu Local » | `devise_affichee` | `USD` |
| `conditions_maturite` | 4 conditions (entreprise active, Attestation GCL valide, client régulier, charges couvertes 3 mois) | | |

Règles du Prix par édition : `GET|PUT /dcl/prix-editions` (`dcl_prix_editions`).

## 20.9 Tâches planifiées et notifications

- `dcl/tasks.py`, `daily_watch` (Celery beat `dcl-veille`, `backend/config/celery.py`, **toutes les heures**,
  `schedule: 3600.0`, malgré son nom), idempotente : relance des demandes à J+3 et escalade à J+5 (`watch_requests`), PV non
  co-signé à H+48 (`watch_pv`), SMS J-7 avant un rendez-vous à la communauté hôte (mensuel) ou à toutes les communautés de
  la tradition (levée de fonds), jamais pendant le sabbat (`watch_meetings`), publication à J+7 et passage en
  `PARTIELLEMENT_FINANCE` (`watch_publication`), jalon à 15 jours d'échéance (`watch_milestones`).
- `dcl/notify.py` : notifications de l'application `notifications` (cloche, courriel, SMS selon le tableau §10 de la
  spécification), types `STATUS_CHANGED` ou `DEADLINE_REMINDER`, `metadata.module = "dcl"` et `metadata.event` (par exemple
  `DEMANDE_VALIDATION`, `AVIS_GCL`, `FICHE_ENVOYEE`, `PROJET_FINANCE`, `TRANCHE_DEBLOCABLE`). Les référents GCL sont les
  comptes `DCL_OFFICER` actifs.

## 20.10 PDF (`dcl/pdf.py`)

Document A4 sobre (reportlab), pied de page « Génération Contenu Local est une initiative portée par l'Incubateur
Génération Contenu Local. Tél. +243 82 999 0005 » :

- fiche-projet (`GET /dcl/projets/{id}/fiche-projet.pdf`, à partir de `VALIDE`) avec QR code vers
  `/foi-et-prosperite/projets/{id}` ;
- lettre de recommandation (`GET /dcl/eglises/{id}/demandes/{demande_id}/lettre.pdf`) ;
- reçu de contribution (« Don » ou « Aumône volontaire (sadaqa) ») ;
- modèles pré-remplis du kit (`GET /dcl/ressources/{id}/modele.pdf`) : seuls `MOD-PV` et `MOD-RT` portent le code de la
  communauté, jamais l'affiche ni le message WhatsApp (K7, `dcl/services/kit.py`, `CODE_ALLOWED`).

## 20.11 Kit, rapports, Prix et signalements

- **Kit** (`dcl/services/kit.py`) : contenu chargé par l'équipe éditoriale depuis le back-office (jamais codé en dur),
  catégories `KIT_COMMUN`, `MODELE`, `GUIDE_MENSUEL` ; cycle `BROUILLON → A_VALIDER → VALIDE → ARCHIVE` ; une nouvelle version
  validée archive l'ancienne (K8) ; un guide du Vendredi exige la validation religieuse (`DCL_RELIGIOUS_VALIDATOR`, 422
  `VALIDATION_RELIGIEUSE_REQUISE`). Guide du mois selon `CycleCalendrier` (`PUT /dcl/cycle-calendrier`), version fidèle
  (`visible_fidele`, K5), statistiques d'usage (consultation, téléchargement, partage WhatsApp).
- **Rapports trimestriels** de la communauté : `GET|POST /dcl/eglises/{id}/rapports`, confirmation d'affichage par le
  pasteur. Indicateurs nationaux GCL : `GET /dcl/gcl/indicateurs` (CSV possible).
- **Prix du Bon Berger** (`dcl/services/prix.py`) : classement calculé **uniquement** à partir des données de la plateforme,
  un par sous-entrée. Édition 2027 : membres validés encore rattachés à la date d'arrêt (départage : projets validés,
  financés, date d'atteinte). Édition 2028 : entreprises créées (projet financé, M3 attesté, toujours actif ; départage :
  emplois déclarés, entreprises attestées M12, part de femmes). Une communauté dont le sondage dépasse `seuil_sondage` est
  retirée (G5). Routes : `GET /dcl/prix-bon-berger/{edition}/classement` (`dcl:prix-read`),
  `POST …/sondages` (GCL).
- **Désignation du responsable religieux** (13 novembre 2026, §23.6) : chaque fidèle confirmé désigne une fois le
  responsable de sa communauté et répond à trois questions (réponses chiffrées, lues par le seul Comité du Prix) ;
  clôture le 30 juillet 2027 à 23 h 59, heure de Kinshasa. La page publique annonce pour 2027 une note fondée à 80 % sur
  les fidèles inscrits et confirmés et à 20 % sur la désignation : le classement calculé ci-dessus n'intègre pas encore
  la désignation (à aligner).
- **Signaler un abus** (public, ALTCHA pour un anonyme) : `POST /dcl/signalements` (pression sur les fidèles, faux agent GCL,
  détournement), traité dans `GET|PATCH /dcl/gcl/signalements*`. Distinct du RUP du chapitre 18.

## 20.12 Routes de l'API (`dcl/urls.py`, préfixe `/api/v1`)

| Groupe | Routes |
|---|---|
| Public | `/dcl/configuration`, `/dcl/eglises`, `/dcl/departements`, `/dcl/dimanches`, `/dcl/dimanches/{id}`, `/dcl/projets-publics`, `/dcl/projets/{id}/transparence`, `/dcl/signalements`, `/dcl/inscription/telephone`, `/dcl/inscription`, `/dcl/communautes/inscription` |
| Fidèle | `/dcl/moi/tableau-de-bord`, `/dcl/moi/communaute`, `/dcl/moi/rejoindre`, `/dcl/adhesion/verification-code`, `/dcl/projets`, `/dcl/projets/{id}`, `…/pieces`, `…/depot`, `…/messages`, `…/fiche-projet.pdf`, `/dcl/dons/{id}/recu.pdf`, `/dcl/dimanches/{id}/presences` |
| Communauté | `/dcl/communautes`, `/dcl/mes-communautes`, `/dcl/eglises/{id}` et `…/tableau-de-bord`, `…/roles`, `…/ambassadeurs`, `…/charte-ambassadeur`, `…/code`, `…/demandes`, `…/demandes/{demande_id}/decision|abstention|lettre.pdf`, `…/membres`, `…/adherents/{utilisateur_id}/retrait`, `…/projets`, `…/journal`, `…/guide-du-mois`, `…/pv-comptage`, `…/dons`, `…/rapports`, `…/rapports/{rapport_id}/affichage`, `/dcl/pv-comptage`, `/dcl/pv-comptage/{id}/signatures|rectification`, `/dcl/projets/{id}/dons` et `…/dons/import`, `/dcl/tranches/{id}/signature|versement` |
| Kit | `/dcl/ressources`, `/dcl/ressources/{id}`, `…/usages`, `…/modele.pdf`, `…/validation`, `/dcl/cycle-calendrier` |
| Back-office GCL | `/dcl/gcl/eglises`, `/dcl/gcl/eglises/{id}`, `/dcl/eglises/{id}/activation`, `/dcl/gcl/projets`, `/dcl/projets/{id}/statut|avis|envoi-eglise|mentor|maturite|emplois`, `/dcl/gcl/accompagnement`, `/dcl/jalons/{id}/attestation`, `/dcl/gcl/fideles`, `…/{utilisateur_id}/identite|export`, `/dcl/gcl/retraits`, `…/{id}/decision`, `/dcl/gcl/signalements`, `…/{id}`, `/dcl/gcl/indicateurs`, `/dcl/gcl/dimanches`, `/dcl/gcl/departements`, `/dcl/gcl/ressources`, `…/statistiques`, `…/{id}`, `/dcl/parametres`, `/dcl/prix-editions`, `/dcl/prix-bon-berger/{edition}/classement|sondages` |

Identifiants en `<str:…>` : un identifiant mal formé répond 404. Contrat détaillé : `GET /api/docs/openapi.json` (énumérations
`Dcl*Enum`, `SPECTACULAR_SETTINGS` de `config/settings.py`).

## 20.13 Front

- Public (`src/app/(public)/foi-et-prosperite/`) : page d'entrée (textes de `05_Contenus_page_site_DCL.md`), une page par
  sous-entrée (`dimanche-du-contenu-local`, `vendredi-du-contenu-local`, `sabbat-du-contenu-local`), chacune avec
  `inscription` (fidèle) et `inscrire-ma-communaute` ; `projets` et `projets/[id]` (transparence). Menu « Foi et
  Prospérité » et ses trois sous-entrées (`src/components/layout/navbar.tsx`), lien du pied de page (`footer.tsx`).
- Tableaux de bord (`src/app/(dashboard)/foi-et-prosperite/`) :
  - `espace/` (fidèle) : accueil, `profil`, `projet/nouveau`, `projet/[id]`, `plan-affaires` (assistant) ;
  - `communaute/` et `communaute/[egliseId]/` : accueil, `membres`, `projets`, `collectes`, `ressources`, `compte` ;
  - `gcl/` : accueil, `eglises`, `projets`, `projets/[id]`, `accompagnement`, `fideles`, `calendrier`, `kit`, `prix`,
    `signalements`, `parametres` ;
  - `jury/` : classement du Prix en lecture seule.
- Client API : `src/lib/dcl.ts`. Particuliers : rubriques « Mon projet » et « Ma communauté » vers `/foi-et-prosperite/espace`
  (`src/lib/particuliers.ts`).

## 20.14 Assistant plan d'affaires (`backend/dcl_assistant`)

### Modèle (`dcl_assistant/models.py`)

| Modèle (table) | Rôle |
|---|---|
| `MetierFamily`, `Metier` (`dcl_assistant_metier_families`, `dcl_assistant_metiers`) | 27 métiers en 7 familles et leurs listes types (matériel, stock, charges, unités, points de vigilance), **jamais de prix** |
| `BusinessPlan` (`dcl_assistant_plans`) | plan du fidèle : `DRAFT`, `FINALISE`, `A_RETRAVAILLER`, `REMPLACE` (`PlanStatus`) ; réponses chiffrées AES-256-GCM (`answers_sealed`), chiffres calculés en clair (`computed`) ; plan finalisé figé, UUID stable, empreinte `content_hash` |
| `PlanRevision` (`dcl_assistant_revisions`) | historique des modifications, **ajout seul imposé par la base** (`dcl_assistant/migrations/0003_append_only_revisions.py`, clés étrangères en `PROTECT`), rattaché à la séance d'accompagnement |
| `Accompaniment` | mode accompagné : Ambassadeur GCL ou volontaire formé (`AccompanistQuality`) ; nom dans le dossier, jamais sur le plan ; le fidèle approuve la séance avant de la clore |
| `PlanAttachment` | promesse ou bon de commande (étape 2), devis ou photos du matériel (étape 5) (`AttachmentSlot`) |
| `Rewording` | propositions de reformulation (`PROPOSEE`, `ACCEPTEE`, `REFUSEE`) |
| `PlanReview` | retour « à retravailler » de l'analyste, section par section |
| `AssistantParameter` | paramètres fixés par GCL |

Migrations : `0001_initial.py` ; `0002_load_metiers.py` charge `data/metiers.json` (7 familles, 27 métiers, entrée
`autre_activite` ; via `dcl_assistant/catalog.py`, `seed`), modifiables ensuite par l'administration
(`/admin/plans-affaires/metiers`). `data/exemple_couture.json` : exemple de l'atelier de couture (section 6), fixture des tests.

### Questionnaire (`dcl_assistant/questionnaire.py`)

Huit étapes (`STEPS = 8`) puis une étape 9 de relecture, engagements et dépôt (`FINAL_STEP`). Une question à la fois ; le
front rend la définition servie par l'API (`GET /plans-affaires/questionnaire`), sans dupliquer les textes.

| Étape | Titre (`locales/fr.py`) | Questions principales |
|---|---|---|
| 1 | Moi et mon projet | nom du projet, métier actuel, phrase du projet*, apprentissages, motivation |
| 2 | Mes clients et mon marché | types de clients*, clients par mois, promesses de commande, pôle ou zone |
| 3 | Mes concurrents et ma différence | concurrents, prix des concurrents, « pourquoi chez vous »* |
| 4 | Ce que je vends et mes prix | devise (USD, CDF), produits* (5 au plus), coût de revient, prix de vente*, ventes par mois* |
| 5 | Ce dont j'ai besoin pour démarrer | matériel (devis joint), stock, frais, fonds de roulement, apport |
| 6 | Mes charges et mes ventes chaque mois | charges, rémunération du porteur, saisonnalité |
| 7 | Mon organisation et mon équipe | emplois, équipe, forme juridique, fournisseurs |
| 8 | Mes risques et mon calendrier | risques* et solutions*, date de démarrage, jalons M3 à M24 |

(* obligatoire.) Validation stricte (`clean_value`), contrôles automatiques et alertes (`missing`, `warnings` : montant hors
fourchette, taux du jour manquant, pièce de commande, détail des emplois), progression, pré-remplissage par métier
(`prefill_from_metier`). Engagements de l'étape 9 (`ENGAGEMENTS`) : sincérité, nom propre, étude, redevabilité.

### Calculettes et parité Python / TypeScript

- `dcl_assistant/formulas.py` est la **source de vérité** (sections 3.1 à 3.4 : coût de revient et marge, besoin total et
  montant demandé, fonds de roulement proposé, charges fixes et seuil, trésorerie sur 24 mois ; choix d'application
  documentés dans la docstring). Le serveur recalcule toujours ; seul son résultat est enregistré, imprimé et transmis.
- `src/lib/plan-affaires/formulas.ts` : miroir ligne à ligne pour le retour instantané à l'écran ; toute modification se fait
  dans les deux fichiers.
- `scripts/plan-affaires-calculs.ts` exécute la version TypeScript sur des cas lus en JSON ; `tests/test_formulas_parity.py`
  le lance avec tsx sur l'exemple de la couture et 40 cas aléatoires (graine fixe) et compare chiffres et phrases. Le test est
  **ignoré** si `node_modules/.bin/tsx` ou `node` est absent : lancer `npm install` avant `pytest` pour qu'il s'exécute.

### Langues, plan et PDF

- `dcl_assistant/locales/` : français seul (`fr.py`) ; codes prévus lingala, swahili, kikongo, tshiluba (`PLANNED_LANGUAGES`),
  servis seulement si leur module existe ; une clé absente retombe sur le français.
- `dcl_assistant/plan.py` : plan simplifié (section 4) et fiche financière (section 5), même structure pour l'aperçu et le
  PDF ; texte du fidèle ou reformulation qu'il a approuvée tant que sa réponse n'a pas changé (empreinte `source_hash`) ;
  « à compléter » pour toute information absente.
- `dcl_assistant/pdf.py` : plan (2 pages), fiche financière, plan de trésorerie sur 24 mois en annexe ; police DejaVu Sans
  des calculateurs TCO ; régénéré à la demande depuis l'enregistrement figé, empreinte en pied de page ; jamais le nom de
  l'accompagnateur. En-tête « Plan XXXXXXXX » : `plan.reference(plan_id)` (8 premiers caractères de l'UUID, en majuscules),
  la même référence que le champ `reference` de l'API et l'écran du plan finalisé.

### Aide à la rédaction et drapeaux (`config/settings.py`)

| Variable | Défaut | Effet |
|---|---|---|
| `DCL_ENABLED` | `true` | `false` : toutes les routes `/dcl/*`, `/plans-affaires*` et `/admin/plans-affaires*` répondent 404 (`DclView`) |
| `DCL_ASSISTANT_REWORDING_ENABLED` | `false` | aide automatique à la rédaction (section 8.1), en attente de décision |
| `DCL_ASSISTANT_REWORDING_BACKEND` | vide | chemin d'une classe `dcl_assistant.rewording.RewordingBackend` ; **aucune implémentation fournie** |
| `DCL_ASSISTANT_COMMUNITY_RESOLVER` | `dcl.services.fideles.community_name` | fonction `(user_id) -> str | None` : communauté déclarée en en-tête du plan |

`rewording.enabled()` exige les deux premiers réglages ; sinon `POST /plans-affaires/brouillon/reformulations` répond 409
« L'aide automatique à la rédaction n'est pas encore activée sur la plateforme. ». Garde-fou quel que soit le service :
une proposition qui introduit un nombre absent de la réponse est écartée (`invents_numbers`).


### Paramètres (`dcl_assistant/params.py`)

`montant_min_usd` 10 000 et `montant_max_usd` 25 000 (décision GCL, section 1.5), `taux_cdf_usd` (saisi par GCL, jamais lu
auprès d'un service extérieur ; vide par défaut), `fourchette_bloquante` (true), `ecart_prix_pct` (30), `arrondi_fonds_roulement_usd`
(100) et `_cdf` (100 000), `seuil_similarite` (0,7), `poles_zones` (vide : réponse libre), `formes_juridiques` (formes OHADA
usuelles, à confirmer). Lecture et écriture : `GET|PUT /admin/plans-affaires/parametres` (`dcl-assistant:configure`),
journalisées.

### Intégration avec `dcl` et contrôle anti-copie

- `dcl_assistant/integration.py` n'importe rien de `dcl` ; c'est `dcl` qui l'appelle : `plan_for_submission`,
  `link_to_project` (au dépôt, un plan finalisé ne se joint qu'à un seul projet), `study_payload` (étude GCL),
  `request_rework` (avis « à retravailler »). Route du fidèle : `/foi-et-prosperite/espace/plan-affaires`
  (`dcl.services.projets.plan_affaires_path`).
- `dcl_assistant/similarity.py` (section 8.2) : signature MinHash de 64 valeurs des suites de trois mots du texte libre, empreinte
  à clé BLAKE2b dérivée de `AUDIT_LOG_SIGNING_KEY` (non réversible, comparable sans déchiffrer). À la finalisation
  (`services.finalize`), les plans d'autres porteurs au-delà de `seuil_similarite` sont signalés des deux côtés
  (`similar_plans`).

### Routes (`dcl_assistant/urls.py`, préfixe `/api/v1`)

| Fidèle (session) | Administration |
|---|---|
| `GET /plans-affaires`, `GET /plans-affaires/questionnaire`, `GET|PATCH /plans-affaires/brouillon`, `POST …/brouillon/finaliser`, `POST …/brouillon/accompagnement` et `…/accompagnement/fin`, `POST …/brouillon/pieces`, `DELETE …/pieces/{link_id}`, `POST …/brouillon/reformulations`, `POST …/reformulations/{id}/decision`, `GET /plans-affaires/{id}`, `GET …/{id}/pdf`, `POST …/{id}/nouvelle-version` | `dcl-assistant:review` (ADMIN, DCL_OFFICER) : `GET /admin/plans-affaires`, `GET /admin/plans-affaires/{id}`, `GET …/{id}/pdf`, `POST …/{id}/a-retravailler` ; `dcl-assistant:configure` (ADMIN) : `GET|PUT /admin/plans-affaires/parametres`, `GET|POST /admin/plans-affaires/metiers`, `PUT /admin/plans-affaires/metiers/{code}` |

Front : `src/components/plan-affaires/` (`assistant.tsx`, `question-fields.tsx`, `plan-preview.tsx`, `voice-input.tsx`),
`src/lib/plan-affaires/` (`api.ts`, `formulas.ts`, `texts.fr.ts`). Aucune page d'administration front n'appelle encore
`/admin/plans-affaires*` (API seulement).

## 20.15 Démonstration (`backend/core/demo/dcl_seed.py`)

Appelé par `manage.py seed_demo` (`core/management/commands/seed_demo.py`), idempotent ; réinitialisation (`core/demo/reset.py`,
`reset_dcl`) : les communautés de démonstration sont **retirées**, pas supprimées (historiques en ajout seul). Mot de passe :
celui de tous les comptes de démonstration (`SEED_DEMO_PASSWORD`, voir `core/demo/runtime.py`).

| Compte | Rôle global | Rôle dans la communauté | Secret TOTP |
|---|---|---|---|
| `pasteur.dcl@gcl.demo.cd` | DCL_COMMUNITY | PASTEUR : Paroisse de démonstration Saint-Paul (Dimanche, Kinshasa) | - |
| `imam.dcl@gcl.demo.cd` | DCL_COMMUNITY | PASTEUR : Mosquée de démonstration Al-Nour (Vendredi, Kinshasa) | - |
| `ancien.dcl@gcl.demo.cd` | DCL_COMMUNITY | PASTEUR : Église adventiste de démonstration (Sabbat, Lubumbashi) | - |
| `tresorier.dcl@gcl.demo.cd` | DCL_COMMUNITY | TRESORIER : Paroisse Saint-Paul | - |
| `compteur.dcl@gcl.demo.cd` | DCL_COMMUNITY | COMPTEUR_EXTERNE : Paroisse Saint-Paul | - |
| `fidele.dcl@gcl.demo.cd` | FIDELE | membre validé : Paroisse Saint-Paul | - |
| `equipe.dcl@gcl.demo.cd` | DCL_OFFICER | - | `GCLDEMOFOIETPROSPERITEAAAAAAAAAA` |
| `validateur.dcl@gcl.demo.cd` | DCL_RELIGIOUS_VALIDATOR | - | `GCLDEMOVALIDATEURRELIGIEUXAAAAAA` |
| `jury.dcl@gcl.demo.cd` | DCL_JURY | - | `GCLDEMOJURYFOIPROSPERITEAAAAAAAA` |

Les trois communautés sont activées par le compte administrateur (code `FP-…` attribué). La fidèle « Grâce Mbuyi
(démonstration) » a son identité vérifiée et porte le projet « Atelier de couture de tenues scolaires (démonstration) », en
`EN_ETUDE`. La dernière levée de fonds **passée** du Dimanche du Contenu Local est créée au calendrier (`past_levee`,
`collecte.ensure_levees`) : le PV de comptage du parcours de démonstration s'y rattache, un PV ne se saisissant pas avant la
date de la levée. Aucun contenu du kit n'est chargé (il l'est par l'équipe éditoriale). Ces secrets TOTP ne protègent que des
comptes **fictifs** : jamais en production.

## 20.16 Écarts entre le code et le dossier v7.5

- Ordre des étapes : le dossier (p. 24) écrit « GCL l'étudie, le structure et le valide, puis le transmet à sa communauté, qui
  confirme l'inscription ». Le code suit la spécification du pack (§2 bis) : la communauté confirme la **qualité de membre au
  dépôt** (`ATTENTE_COMMUNAUTE` → `SOUMIS`) avant l'étude par GCL, puis reçoit la fiche-projet validée (`ENVOYE_EGLISE`).
- Tables en ajout seul : toutes celles que la docstring de `dcl/models.py` annonce ont leur déclencheur (migrations 0002 et
  0003, §20.2), de même que l'historique du plan d'affaires (`dcl_assistant_revisions`).
- La tâche `daily_watch` tourne toutes les heures (`config/celery.py`), pas une fois par jour.
