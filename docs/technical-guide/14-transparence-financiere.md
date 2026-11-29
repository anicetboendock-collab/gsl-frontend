# 14. Transparence financière : Espace partenaire « Réseau de transparence » (lot 1 « Socle »)

Références : *Dossier complet développeur v3.1*, Partie E (sections 1 à 9) et fin de la Partie C (tableaux de bord
internes) ; **Protocole de transparence financière PTF-GCL-2026**, qui fait foi en cas de doute.

Lot 1 livré : couche d'intégration du logiciel comptable, tableaux de bord internes, E1 Référentiels, E2 Budget,
E3 Recettes, E4 Circuit de la dépense, E6 tableau de bord du partenaire niveaux 1 et 2, E11 journal d'audit
infalsifiable. Hors lot 1 (modèles prévus pour les accueillir) : E5 rapprochement (base : `StatementLine`),
E6 niveau 3 (servi comme le niveau 2, avec une mention), E7 rapports, E8 alertes notifiées, E9 comité, anglais,
E10 alimentation automatique, connexions Mobile Money et bancaires.

## 14.1 Rôles, espaces et permissions

| Rôle | Espace | Permissions `finance:*` (extrait de `core/permissions.py`) |
|---|---|---|
| `FINANCE_MANAGER` : gestionnaire financier | `/finances` | `read-all`, `entry`, `commit`, `pay`, `budget-manage`, `reallocate`, `sync` |
| `PROJECT_MANAGER` : chef de projet | `/chef-projet` | `read-own-project`, `commit-own-project` (périmètre : `ProjectAssignment`) |
| `FINANCE_VALIDATOR` : validateur | `/validation-depenses` | `read-all`, `validate` |
| `COORDINATOR` : coordonnateur | `/coordination` | `read-all`, `validate`, `validate-final`, `configure`, `budget-*`, `reallocate`, `sync`, `journal-*`, `access-manage` |
| `FINANCE_AUDITOR` : auditeur | `/audit-financier` | `read-all`, `journal-read`, `journal-verify`, seulement pendant sa fenêtre `AuditorAccess` |
| `PARTNER` : partenaire financier | `/partenaire/transparence` | `transparency-read` (périmètre : `PartnerMember`) |
| `ADMIN` : administrateur technique | `/admin/acces-financiers` | `access-manage` seulement : **aucun** droit de saisie, validation ou paiement |
| `FOLLOWUP_OFFICER`, `PME_OFFICER`, `JURY_OFFICER` | (pages du module de suivi) | lecture `GET /finances/execution` de leur dispositif (règle par rôle, `finance.access.OFFICER_DISPOSITIFS`) |

Contrôles (tous côté serveur, `finance/access.py`) : permission du rôle **puis** périmètre objet par objet (chef de
projet : ses projets ; partenaire : les conventions de son organisation ; responsables du suivi : leur dispositif),
**puis double authentification** : un utilisateur sans MFA reçoit `403 MFA_REQUIRED` (état `User.mfa_enabled` relu
à chaque appel, même règle que `core/internal_access.py`). L'écran affiche alors l'activation
(`FinanceMfaGate`, `src/components/finance/common.tsx`). Révocation immédiate : affectations, adhésions et fenêtres
d'audit sont relues à chaque requête. L'administrateur est refusé sur toute écriture financière, même s'il cumule un
rôle financier (`access.has`).

## 14.2 Modèle de données (`backend/finance/models.py`, migrations `0001`, `0002`)

- **Référentiels (E1)** : `Partner`, `PartnerMember`, `Convention` (fiche de paramétrage : montant, devise,
  niveau d'accès 1/2/3, seuils, taux de frais de gestion, compte dédié, `analytic_code` = axe « source »),
  `ConventionInstalment` (échéancier), `Dispositif`, `FinanceProject` (+ `ProjectAssignment`), `ExpenseNature`
  (axe « nature », drapeau `aggregated_for_partner` pour bourses, indemnités, personnel), `TreasuryAccount`
  (banque, Mobile Money, caisse ; numéro masqué), `AuditorAccess`.
- **Budget (E2)** : `BudgetLine` (stable, axes ligne / dispositif / projet / nature), `BudgetVersion` (projet →
  en vigueur → remplacée ; versions conservées), `BudgetAmount`, `Reallocation`.
- **Recettes (E3)** : `Receipt` (preuve jointe ou ligne de relevé), `StatementImport`, `StatementLine`.
- **Dépense (E4)** : `Expense` (= `PaymentRequest`), `ExpenseSignature` (avec la déclaration de conflit d'intérêts),
  `ExpenseDocument` (empreinte SHA-256 copiée), `ExpensePayment` (paiement / contre-passation), `PaymentRoute`.
- **Logiciel comptable** : `ConnectorState`, `SyncRun`, `AccountingEntry`, `AccountingPush`, `AccountingImportFile`,
  `ConcordanceReport`.
- **Journal (E11)** : `JournalEntry`, `JournalVerification`.

Montants : devise d'origine (USD ou CDF) + taux indicatif BCC **du jour de l'opération** (référentiel
`tco_exchange_rates`, dernier taux connu à cette date, jamais un taux postérieur) conservé avec l'opération
(`rate_value`, `rate_date`, `rate_id`) + contre-valeurs `amount_usd`, `amount_cdf`, `amount_convention`, arrondies au
centime **une fois pour toutes à la saisie**. Tous les totaux sont des sommes de montants enregistrés : ils
concordent au centime. Seuils comparés en contre-valeur USD.

**Ajout seul imposé par la base** (`0002_append_only.py`) : journal, vérifications, lignes et montants de budget,
recettes, relevés, signatures, pièces, paiements, écritures, transmissions, imports, rapports. `finance_expenses` :
plus aucune colonne financière ne change hors de l'état « engagée », jamais de retour à « engagée », une dépense
close ne change plus d'état. Versions de budget et réaffectations : seul l'état évolue. Partenaires, conventions,
projets, comptes : jamais supprimés. **Conservation ≥ 10 ans** : aucune tâche de purge, `on_delete=PROTECT`,
`--reset-demo` conserve les opérations financières (et leurs comptes).

## 14.3 Règles de gestion appliquées par le système (`finance/services.py`)

| Règle (Partie E, protocole art. 4 à 6) | Refus | Tests |
|---|---|---|
| Un même utilisateur n'engage, ne valide et ne paie jamais la même dépense | 403 `SEPARATION_OF_DUTIES` | `test_same_user_can_never_commit_validate_and_pay_the_same_expense`, `test_api_refuses_two_steps_by_the_same_user` |
| Pièce justificative (facture, contrat, état de paiement ; PDF/image analysé, empreinte) avant paiement | 409 `SUPPORTING_DOCUMENT_REQUIRED` | `test_payment_without_supporting_document_is_refused`, `test_supporting_document_must_be_pdf_or_image_owned_by_the_caller` |
| Double signature au-delà du seuil, dont celle de la direction (coordonnateur) | 409 `DOUBLE_SIGNATURE_REQUIRED`, 403 `DIRECTION_SIGNATURE_REQUIRED` | `test_double_signature_above_threshold_needs_direction` |
| Mise en concurrence (≥ 3 offres, preuve jointe) au-delà du seuil d'achat | 409 `COMPETITION_PROOF_REQUIRED` | `test_competition_proof_required_above_purchase_threshold` |
| Espèces bloquées au-delà du plafond (engagement et paiement) | 409 `CASH_CEILING_EXCEEDED` | `test_cash_payment_blocked_above_ceiling` |
| Disponibilité budgétaire de la ligne (engagement et validation) | 409 `BUDGET_INSUFFICIENT` | `test_budget_availability_is_checked_on_the_line` |
| Déclaration de conflit d'intérêts à chaque validation ; un intérêt déclaré exclut | 400 `CONFLICT_DECLARATION_REQUIRED`, 403 `CONFLICT_OF_INTEREST` | `test_conflict_of_interest_declared_excludes_the_validator` |
| Réaffectation au-delà du seuil (10 % par défaut) : accord du partenaire enregistré avant effet | en attente `PENDING_PARTNER` | `test_reallocation_above_threshold_waits_for_partner_agreement`, `test_agreement_recorded_by_finance_needs_written_proof_and_refusal` |
| Révision d'un budget en vigueur : accord écrit du partenaire ; jamais sous le consommé | 409 `PARTNER_AGREEMENT_REQUIRED`, `BUDGET_BELOW_CONSUMPTION` | `test_budget_versions_are_kept_and_revision_needs_partner_agreement` |
| Opération validée immuable : modification refusée **et tracée** ; correction par contre-passation | 409 `IMMUTABLE_ENTRY` | `test_validated_expense_is_immutable_refused_and_traced`, `test_receipt_requires_proof_is_immutable_and_reversible`, `test_correction_by_reversal_only` |
| Administrateur technique sans droit financier | 403 | `test_admin_has_no_financial_entry_rights` |

Chaque refus est journalisé (`refused.<action>`, code et message) **après** l'annulation de la transaction de
l'opération refusée (décorateur `_guarded`), pour que la trace survive au refus.

![Figure : Dépense au-delà du seuil de double signature, vue par le validateur qui l'a déjà approuvée : séparation des tâches affichée, seuils provisoires](images/finance-double-signature.png)

Seuils par défaut **provisoires** (`finance/defaults.py`, `thresholds_provisional=True` affiché partout jusqu'à
confirmation par la direction, Partie E §9) : double signature 5 000 USD, mise en concurrence 2 500 USD, espèces
500 USD par opération, alerte de dépassement 10 %, réaffectation 10 % (protocole art. 4), frais de gestion 7 %.

## 14.4 Une seule formule par chiffre (`finance/figures.py`)

Reçu = recettes + encaissements nés dans le logiciel ; engagé = dépenses **validées** ; décaissé = paiements
(contre-passations comprises) + décaissements nés dans le logiciel ; solde = reçu − décaissé ; disponible = prévu −
engagements en cours ou validés. Les échos des opérations de la plateforme dans le logiciel (`platform_ref`) ne sont
jamais recomptés. La même fonction alimente l'espace partenaire, les quatre tableaux de bord internes et les exports :
`test_partner_and_internal_totals_match_to_the_cent`. Une dépense validée est visible du partenaire **à la requête
suivante** (calcul direct, sans file d'attente) : `test_validated_expense_is_visible_to_the_partner_immediately`.

## 14.5 Espace partenaire (E6)

`GET /partenaire/transparence` (+ `export?fichier=xlsx|pdf`, exports journalisés avec leur empreinte) :
niveau 1 : fonds reçus, engagés, décaissés, solde ; budget prévu / réalisé / taux par rubrique ; avancement
agrégé (projets de recherche, MPME, résultats ; `finance/progress.py`, lecture défensive des modules voisins) ;
niveau 2 : en plus, détail par ligne, par projet, par mois et liste des opérations **sans pièces**, rémunérations
individuelles agrégées par mois, ligne et nature ; filtres période (tous niveaux), projet, ligne, nature (niveau 2) ;
graphiques (évolution mensuelle, budget / réalisé) ; date et heure de dernière mise à jour et de dernière
synchronisation affichées en permanence. Aucun nom, courriel, identifiant de bénéficiaire, fournisseur ni agent :
`test_partner_views_contain_no_personal_data`. Cloisonnement à trois partenaires :
`test_partner_never_sees_another_partners_funds`. Accord du partenaire aux réaffectations depuis son espace.
Consultations tracées au journal (au plus une ligne / 10 min / convention).

![Figure : Espace partenaire de niveau 2 : synthèse, budget prévu et réalisé, réaffectation soumise à l'accord du partenaire, avancement agrégé, détail par ligne et par projet](images/partenaire-transparence.png)

## 14.6 Logiciel comptable d'Achile (`finance/accounting/`)

Interface `AccountingConnector` (`base.py`) : `pull(cursor)` (écritures avec les quatre axes, budgets, comptes),
`push(operation)` (opération validée, dès sa validation si `supports_realtime_push`), `fetch_totals(as_of)` (totaux
calculés par le logiciel, pour la concordance), `health()`. Implémentations :

- `FileImportConnector` (`file`, défaut hors démonstration) : import CSV / Excel du journal (colonnes documentées dans
  `file_import.py` et la note d'intégration), dossier `FINANCE_IMPORT_DIR` lu chaque jour ou téléversement
  (`POST /finances/comptabilite/import`) ; empreinte : jamais deux imports du même fichier. Sens inverse : file
  `AccountingPush` (QUEUED), fichiers écrits dans `FINANCE_EXPORT_DIR`, téléchargement
  `GET /finances/comptabilite/export`.
- `DemoConnector` (`demo`, défaut si `DEMO_FEATURES_ENABLED`) : écho des opérations transmises + écritures fictives
  « EXEMPLE ».

`FINANCE_ACCOUNTING_CONNECTOR` choisit le connecteur. Tâches Celery beat : `finance.tasks.daily_sync` (reprise des
transmissions en échec, puis lecture) et `finance.tasks.daily_concordance` (rapport par convention ; tout écart, même
d'un centime, est une alerte). « Dernière synchronisation » sur chaque écran. Le connecteur API définitif s'ajoutera
comme une troisième implémentation après la note d'intégration commune
(`docs/integration/note-integration-comptable-achile.md`, projet à valider).

## 14.7 Journal infalsifiable (E11, `finance/journal.py`)

Table `finance_journal`, en ajout seul (déclencheur), `entry_hash = HMAC-SHA256(AUDIT_LOG_SIGNING_KEY, prev_hash ||
forme canonique)`, sérialisé par verrou consultatif. Vérification : `POST /finances/journal/verification` (auditeur,
coordination ; résultat lui-même journalisé) ou `manage.py verify_finance_journal` (code retour 1 si altéré).
Tests : `test_integrity_check_detects_a_simulated_alteration` (déclencheur désactivé puis `UPDATE` SQL direct),
`test_integrity_check_detects_a_deleted_row`, `test_database_refuses_to_alter_or_delete_journal_rows`.

![Figure : Journal financier vérifié par l'auditeur : chaîne intacte, refus des contrôles bloquants journalisés avec leur code](images/finance-journal-verifie.png)

## 14.8 Contrat avec le suivi des boursiers

`finance.services.create_payment_request(*, origin, origin_id, amount, currency, beneficiary_user_id, project_ref,
label, requested_by)` → `Expense` (`.id`, `.status`), idempotent sur `(origin, origin_id)` (409 si le montant
diffère). La demande entre à l'étape « engagée » sur la ligne de la table de routage `PaymentRoute`
(coordination > conventions) : règle du projet (`project_ref`, ici l'identifiant du dossier de suivi), sinon règle par
défaut de l'origine (`FOLLOWUP_TRANCHE`) ; la ligne doit relever du dispositif « Mémoire-projet d'entreprise ». Sans
règle : 409 `PAYMENT_ROUTE_MISSING` au message explicite. Le demandeur est l'engageur (il ne valide ni ne paie).
Au paiement : signal `finance.signals.payment_executed(origin, origin_id, amount, currency, paid_at, reference,
payment_request_id)` envoyé au commit ; `payment_reversed` (mêmes clés + `reason`) à la contre-passation.
Tests : `finance/tests/test_contract.py`.

## 14.9 Données de démonstration (EXEMPLE)

`core/demo/finance_seed.py` (appelé par `seed_demo` avant le suivi des boursiers). Mot de passe :
`SEED_DEMO_PASSWORD` (défaut `Decouverte!2026#GCL`). MFA activée, secrets TOTP connus (comptes fictifs, **jamais en
production**) :

| Compte | Rôle | Secret TOTP |
|---|---|---|
| `finances@gcl.demo.cd` | FINANCE_MANAGER | `GCLDEMOFINANCESGESTIONAAAAAAAAAA` |
| `paiements@gcl.demo.cd` | FINANCE_MANAGER (paiements) | `GCLDEMOFINANCESPAIEMENTSAAAAAAAA` |
| `chef.projet1@gcl.demo.cd` | PROJECT_MANAGER (EX-PRJ-01, Mémoire-projet) | `GCLDEMOCHEFPROJETUNAAAAAAAAAAAAA` |
| `chef.projet2@gcl.demo.cd` | PROJECT_MANAGER (EX-PRJ-02, Parcours MPME) | `GCLDEMOCHEFPROJETDEUXAAAAAAAAAAA` |
| `validation@gcl.demo.cd` | FINANCE_VALIDATOR | `GCLDEMOVALIDATIONDEPENSESAAAAAAA` |
| `coordination@gcl.demo.cd` | COORDINATOR | `GCLDEMOCOORDINATIONAAAAAAAAAAAAA` |
| `audit.financier@gcl.demo.cd` | FINANCE_AUDITOR (180 jours) | `GCLDEMOAUDITFINANCIERAAAAAAAAAAA` |
| `partenaire.kivu@gcl.demo.cd` | PARTNER : niveau 1 (EX-CONV-2026-01, USD) | `GCLDEMOPARTENAIREKIVUAAAAAAAAAAA` |
| `partenaire.katanga@gcl.demo.cd` | PARTNER : niveau 2 (EX-CONV-2026-02, USD) | `GCLDEMOPARTENAIREKATANGAAAAAAAAA` |
| `partenaire.lualaba@gcl.demo.cd` | PARTNER : niveau 3 (EX-CONV-2026-03, CDF) | `GCLDEMOPARTENAIRELUALABAAAAAAAAA` |

Contenu : 3 conventions, 2 projets, budgets en vigueur, recettes, dépenses à chaque étape (engagée, à contresigner,
validée, payée, rejetée, contre-passée), une réaffectation appliquée et une en attente de l'accord du partenaire de
niveau 2, le routage des tranches de bourse, une synchronisation et un rapport de concordance (connecteur EXEMPLE).

## 14.10 Tests et vérifications

`cd backend && DB_TEST_NAME=test_gcl_v31_finance TEST_REDIS_DB=15 .venv/bin/python -m pytest -q finance/tests`
(couverture ≥ 90 % de `backend/finance`). E2E (non exécutés automatiquement) :
`tests/e2e/transparence-financiere.spec.ts` et le bloc « transparence financière » de `tests/e2e/responsive.spec.ts`.

## 14.11 Points à fournir ou valider

- Direction : seuils définitifs (double signature, mise en concurrence, espèces, alerte), premier partenaire pilote,
  opérateurs Mobile Money et banques.
- Achile : note d'intégration commune (mode d'échange, formats, sécurité, responsabilités), à valider par le
  coordonnateur avant le développement du connecteur API.
- À confirmer : faut-il exiger la MFA de l'administrateur technique sur la gestion des accès financiers (aujourd'hui
  oui, comme toute route `finance`) ; la contre-valeur d'un paiement reprend le taux de l'engagement (cohérence du
  budget) : à confirmer par l'auditeur.
