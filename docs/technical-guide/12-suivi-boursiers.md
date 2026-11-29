# 12. Suivi des boursiers et versements par livrable

Réponse à la demande du client : « Je n'ai pas vu dans le tableau de bord administratif la partie suivi et
évaluation du candidat, car l'obtention de la bourse se fait par livrables. » Avant ce module, le parcours de
l'étudiant-chercheur s'arrêtait à la candidature retenue (`VALIDATED`).

Sources (dossier des contenus v1.8, `docs/contenus/dossier-v1.8.txt`) :

- B5 p. 34-35 : bourse d'amorçage « pendant la durée du projet », montant « pas fixe », « précisé dans votre
  convention » ; projet « financé par une entreprise ou par le Programme » ; engagement sur « un objectif technique
  mesurable et des livrables : un rapport à mi-parcours, votre mémoire, et un livrable pour l'entreprise » ; double
  encadrement (directeur de mémoire, tuteur industriel) ; note d'intégration : « N'afficher aucun montant de bourse » ;
- modèle D1 §7-8 et §13 : six mois renouvelables une fois ; « Livrables minimaux : rapport à mi-parcours ; mémoire ou
  chapitre de thèse ; livrable technique pour l'entreprise » ; plan validé par les trois signataires avant la convention ;
- B8 : l'entreprise « désigne un tuteur industriel » et suit les travaux à chaque étape ;
- Partie C : « Mes documents officiels » (convention tripartite signée), messages de bienvenue (étape actuelle, prochaine action).

## 12.1 Modèle de données (`backend/followup`)

| Table | Modèle | Rôle | Ajout seul |
|---|---|---|---|
| `followups` | `FollowUp` | Dossier de suivi d'un boursier : candidature (unique), boursier, guichet, verrou, financeur (`COMPANY` + profil entreprise, ou `PROGRAMME`), encadreur et centre (accords acceptés), tuteur industriel (compte ou nom + e-mail), convention (référence, PDF, date), dates, montant et devise (USD/CDF), visibilité des montants pour l'encadrement, statut, version de grille | non |
| `followup_deliverables` | `Deliverable` | Livrable du plan : ordre, type, intitulé, contenu attendu, échéance, **tranche** (montant), statut, motif de correction | non |
| `followup_versions` | `DeliverableVersion` | Version déposée (fichier `documents.Document`, note aux évaluateurs) | **oui** |
| `followup_opinions` | `DeliverableOpinion` | Avis d'un évaluateur sur une version : rôle (`ENCADREUR`, `TUTEUR`, `CENTRE`), notes de la grille, commentaire, recommandation ; un avis par rôle et par version | **oui** |
| `followup_decisions` | `DeliverableDecision` | Décision du Programme sur une version (finale) : `VALIDE`, `A_CORRIGER` (motif, nouvelle échéance facultative), `REJETE` | **oui** |
| `followup_payments` | `Payment` | Versement d'une tranche, ou contre-passation (montant négatif, motif, `reverses`) | **oui** |
| `followup_events` | `FollowUpEvent` | Historique : ouverture, transitions, avenants au plan, ajustements de la fiche, nouvelles échéances | **oui** |
| `followup_grids` | `EvaluationGrid` | Grille d'évaluation versionnée (`criteria` = `[{code, label, max}]`) ; seul `is_active` change | critères figés |
| `followup_reminders` | `ReminderLog` | Rappels déjà envoyés (idempotence de la tâche) | non |

Migrations : `0001_initial`, `0002_append_only` (déclencheurs PostgreSQL, sur le modèle de `tco/0002`),
`0003_default_grid` (grille par défaut). Un dossier ne se supprime jamais (son historique le protège).
Ajouts dans les autres applications : types de notification (`core/enums.py`, `notifications/0005`) et deux types de
documents officiels, `ATTESTATION_LIVRABLE` et `ATTESTATION_FIN_PARCOURS` (`documents/0004`), rangés dans la
rubrique « Mes documents officiels » du profil candidat (`dashboards/catalog.py`).

## 12.2 Cycle de vie

```
Candidature VALIDATED ──(admin : ouvrir)──> EN_PREPARATION ──(convention signée)──> CONVENTION_SIGNEE
   ──(premier dépôt ou « Démarrer »)──> EN_COURS ──> TERMINE
                                         │  ▲
                              (motif) SUSPENDU ─(motif)─┘      EN_PREPARATION / CONVENTION_SIGNEE / EN_COURS / SUSPENDU ──(motif)──> ABANDONNE
```

- **Ouverture** (`followup:manage`) depuis `/admin/suivi` (« Candidatures retenues sans dossier ») ou depuis la fiche
  `/admin/candidatures/{id}`. Préremplissage : boursier, guichet, verrou, financeur (entreprise du verrou, sinon le
  Programme), encadreur et centre (accords `ACCEPTED`), durée de six mois, plan par défaut (§12.6).
- **Signature de la convention** : exige référence, PDF, date de signature, dates du projet, montant > 0, au moins un
  livrable et **somme des tranches = montant total** (`services._check_signature`). La convention téléversée est
  rangée telle quelle (pièce jointe, non régénérée) dans « Mes documents officiels » du boursier
  (`CONVENTION_TRIPARTITE`, numéro, QR, `/verifier`). Après signature, montant, devise, financeur et convention ne
  changent que par **avenant** au plan (motif obligatoire, somme toujours égale au total, historisé).
- **Livrable** : `A_VENIR` → (dépôt) `DEPOSE` → (premier avis) `EN_EVALUATION` → décision `VALIDE` / `A_CORRIGER` /
  `REJETE`. Plusieurs versions tant que l'évaluation n'a pas commencé ; une correction rouvre le dépôt. `EN_RETARD` est
  calculé : échéance dépassée, livrable `A_VENIR` ou `A_CORRIGER`, dossier ouvert.
- **Clôture** `TERMINE` : tous les livrables validés ou rejetés ; délivre l'« Attestation de fin de parcours ».

## 12.3 Tranches et versements (dossier v3.1)

> Révisé par le dossier complet développeur v3.1 (Partie C, section 1, et Partie E) : le paiement des tranches passe
> par le circuit de la dépense. Détail au chapitre 13.

| Tranche | Condition |
|---|---|
| `EN_ATTENTE` | livrable à venir |
| `LIVRABLE_DEPOSE` | version déposée, en attente des validations ou du contrôle de conformité |
| `VALIDE` | conformité validée par le responsable du suivi : demande de paiement créée dans le circuit de la dépense |
| `PAYE` | paiement exécuté par le circuit de la dépense (signal `payment_executed`) |
| `REFUSE` | livrable à corriger ou rejeté (motif et corrections attendues notifiés à l'étudiant et au directeur) |

Une tranche n'est **payable** que si le directeur de mémoire a validé la dernière version (avis « valider ») et, si la
convention le prévoit (`tutor_validation_required`), le tuteur industriel. Le responsable du suivi (ou l'administration)
contrôle alors la conformité et valide : `finance.services.create_payment_request` est appelé dans la même transaction
(montant = tranche prévue, jamais saisi). **Aucun versement ne se saisit sur la plateforme** (l'ancienne route
`POST /admin/suivis/livrables/{id}/versements` est supprimée) ; les versements saisis avant la v3.1 restent en historique
(`source = MANUEL`). La contre-passation d'un enregistrement erroné reste possible (`followup:pay`, administration) et
celle décidée en finance arrive par le signal `payment_reversed`.

## 12.4 Évaluation

- Avis attendus (`rules.expected_opinion_roles`) : encadreur scientifique ; tuteur industriel si le projet est financé
  par une entreprise. L'avis du laboratoire d'accueil est facultatif.
- Le tuteur est un compte `COMPANY`/`PRINCIPAL` désigné par son e-mail, ou, à défaut, l'entreprise qui finance donne
  l'avis « tuteur ». Un tuteur sans compte est prévenu par e-mail (`enqueue_external_email`).
- Notes : chaque critère de la grille du dossier, entier de 0 au maximum (5 ou 20). Le dossier garde la version de
  grille en vigueur à son ouverture ; chaque avis enregistre la version utilisée.
- Décision du Programme (`followup:decide`) : finale, motivée, possible sans attendre tous les avis (l'écran montre
  ceux qui manquent). Le boursier ne voit les avis d'une version qu'après la décision sur cette version.

## 12.5 Confidentialité et contrôle d'accès

Permissions (`backend/core/permissions.py`) : ADMIN `followup:manage`, `followup:decide`, `followup:pay`,
`followup:read-all` ; STUDENT et RESEARCHER `followup:read-own`, `followup:deposit-own` ; PROFESSOR et
RESEARCH_CENTER `followup:review-supervised` ; COMPANY et PRINCIPAL `followup:review-funded`.

Contrôle objet par objet (`backend/followup/access.py`) : un professeur ne voit que les dossiers dont il est
l'encadreur retenu, un centre ceux qu'il accueille, une entreprise ceux qu'elle finance (ou dont son compte est le
tuteur). Un dossier en préparation n'est visible que du Programme. Réponse 404 hors périmètre.

**Montants** : visibles du Programme, du boursier et de l'entreprise qui finance. Pour l'encadreur, le centre et un
tuteur qui n'est pas le financeur, les clés de montant sont **retirées** de la réponse (pas seulement masquées), la
convention (qui mentionne le montant) n'est pas téléchargeable, et les notifications ne contiennent aucun montant ;
le Programme peut décider de les montrer à l'encadrement (`amounts_visible_to_supervision`, faux par défaut). Les
documents officiels vérifiables publiquement ne mentionnent jamais de montant. Verrou anonyme : le nom de l'entreprise
et celui du tuteur restent masqués au boursier, à l'encadreur et au centre (`problems/anonymity.py`), et le document
officiel de convention cite « l'entreprise partenaire ».

Traçabilité : chaque ouverture, ajustement, plan, transition, dépôt, avis, décision, versement, contre-passation et
lecture de fichier est écrit au journal d'audit chaîné (`followup.*`).

## 12.6 Règles par défaut, configurables, à valider par la direction

| Règle | Valeur par défaut | Où la changer |
|---|---|---|
| Plan par défaut | 1. Plan de recherche validé (mois 1) ; 2. Rapport à mi-parcours (mois 3) ; 3. Mémoire ou chapitre de thèse (mois 6) ; 4. Livrable technique pour l'entreprise (mois 6) | `FOLLOWUP_DEFAULT_PLAN` (settings) / `followup/rules.py` ; ajustable dossier par dossier |
| Répartition de la bourse | 25 % / 25 % / 25 % / 25 % (proposition) | idem ; l'écran propose « Répartir à parts égales » et affiche les pourcentages |
| Durée | 6 mois (D1 §7) | `rules.DEFAULT_DURATION_MONTHS` ; dates modifiables |
| Grille | Conformité au plan, qualité scientifique, utilité pour l'entreprise, respect des délais, chacun /5 | `/admin/suivi/grilles` (versions) |
| Avis attendus | encadreur + tuteur (projet d'entreprise) ; laboratoire facultatif | `rules.expected_opinion_roles` |
| Qui décide | depuis la v3.1 : le responsable du suivi du Mémoire-projet (`FOLLOWUP_OFFICER`, attitré au projet le cas échéant) ou l'administration (`followup:decide`), par un contrôle de conformité ; une tranche n'est validable qu'après la validation du directeur de mémoire et, si la convention le prévoit, du tuteur industriel (§12.3) ; un refus exige le motif et les corrections attendues | permissions, `FollowUp.tutor_validation_required` |
| Qui verse | depuis la v3.1 : le circuit de la dépense (`backend/finance`, chapitre 14 : validation financière puis paiement par des personnes distinctes) ; l'administration ne garde que la contre-passation d'un versement enregistré avant la v3.1 (`followup:pay`) | permissions, `PaymentRoute` |
| Rappels | J-14 et J-3 au boursier (encadreur en copie) ; alerte de retard à J+1 au boursier, à l'encadreur et au gestionnaire du dossier | `FOLLOWUP_REMINDER_DAYS`, `FOLLOWUP_LATE_ALERT_DAYS` |
| Visibilité des montants | boursier, Programme, financeur ; jamais l'encadrement sauf décision | case de la fiche du dossier |
| Plan de recherche | traité comme premier livrable (avec tranche), bien que le D1 §13 le fasse valider avant la convention | plan par défaut |
| Tranches après suspension | bloquées tant que le dossier est suspendu ou arrêté | `services.tranche_state` |

## 12.7 Routes

| Méthode et route | Permission | Objet |
|---|---|---|
| `GET /suivis?scope=own\|supervised\|funded` | read-own / review-* | dossiers de l'appelant |
| `GET /suivis/{id}` | relation au dossier | détail adapté à l'appelant |
| `POST /suivis/livrables/{id}/depots` | `followup:deposit-own` | dépôt d'une version |
| `POST /suivis/livrables/{id}/avis` | review-supervised / review-funded | avis (grille) |
| `GET /suivis/versions/{id}/fichier`, `/suivis/{id}/convention`, `/suivis/versements/{id}/preuve` | relation (convention : montants visibles ; preuve : Programme et boursier) | fichiers, lecture journalisée |
| `GET, POST /admin/suivis` | read-all / manage | liste filtrée (`status`, `guichet`, `funder`, `late`, `toPay`, `search`, `application`), ouverture |
| `GET /admin/suivis/indicateurs` | read-all | boursiers en cours, retards, à évaluer, à verser, montants par devise, facettes |
| `GET /admin/suivis/candidatures-eligibles` | manage | candidatures retenues sans dossier |
| `PATCH /admin/suivis/{id}`, `PUT …/plan`, `POST …/statut` | manage | fiche, plan / avenant, transitions |
| `POST /admin/suivis/livrables/{id}/decision` | `followup:decide` | contrôle de conformité et validation de la tranche (demande de paiement) |
| `POST /admin/suivis/versements/{id}/contrepassation` | `followup:pay` | contre-passation d'un versement enregistré |
| `GET, POST /admin/suivis/grilles` | read-all / manage | versions de la grille |

Écrans : `/admin/suivi` (indicateurs, liste, candidatures éligibles), `/admin/suivi/{id}` (frise, décision,
versement, plan, fiche, historique), `/admin/suivi/grilles` ; carte sur `/admin` et sur `/admin/candidatures/{id}` ;
« Mon projet et ma bourse » (`/etudiant/suivi`, `/chercheur/suivi`) ; « Suivi des boursiers » (`/professeur/suivi`,
`/centre-recherche/suivi`) ; « Projets financés » (`/entreprise/suivi`, `/tableau-de-bord/donneur-ordre/suivi`).
Composants partagés : `src/components/followup/`, types `src/lib/followup.ts`.

## 12.8 Notifications, rappels et accueil des tableaux de bord

- Notifications (application + e-mail) : convention signée et changements de statut (boursier, encadreur, tuteur) ;
  dépôt (encadreur, tuteur, gestionnaire) ; avis reçu (gestionnaire) ; décision (boursier, encadreur, tuteur) ;
  versement exécuté par le circuit de la dépense (boursier) ; refus motivé avec corrections attendues (boursier et
  directeur de mémoire) ; depuis la v3.1, le tuteur et le responsable du suivi sont aussi prévenus d'un retard.
- Tâche `followup.tasks.send_due_reminders`, planifiée toutes les heures (`config/celery.py`, entrée
  `suivi-rappels-livrables`), idempotente (`ReminderLog`, fenêtres et non jour exact : un passage manqué est rattrapé).
- Messages de bienvenue (`followup/welcome.py`, appelé par `dashboards/welcome.py`) : boursier « projet en cours,
  1 livrable validé sur 4, livrable 2 en évaluation » / « déposer votre mémoire avant le 7 janvier » (état réel du
  plan, puis prochain dépôt attendu) ; encadreur et centre « 2 livrables
  à évaluer ».

## 12.9 Données de démonstration

`backend/core/demo/followup_seed.py` (appelé par `seed_demo`) : dossier `EN_COURS` de Chantal Ilunga (guichet ATRC,
verrou d'AgroCongo Transformation, Prof. Albert Mbaya, laboratoire LER-UNIKIN), convention `DEMO-CONV-2026-001`,
**4 000 USD fictifs** : plan de recherche validé (avis encadreur et tuteur) et versé, rapport à mi-parcours déposé en
attente d'avis, mémoire à venir, livrable technique plus tard. `--reset-demo` conserve le dossier (historique en
ajout seul) ; le seed suivant le rattache à la candidature recréée. Depuis la v3.1, le dossier est attitré au responsable du
suivi `suivi.memoire@gcl.demo.cd` et sa tranche « plan de recherche » est transmise au circuit de la dépense (§13.5) ;
une base seedée avant la v3.1 garde son versement saisi à la main, en historique.

## 12.10 Tests

`backend/followup/tests/` : parcours complet, somme des tranches, avenants, déclencheurs d'ajout seul, isolation et
fuite de montants (encadreur, centre, autre entreprise, tuteur), verrou anonyme, retards et rappels, versements
bloqués avant validation et pendant une suspension, documents officiels, messages de bienvenue (couverture du module
≥ 90 %). E2E : `tests/e2e/suivi-boursier.spec.ts` ; responsive : dernier test de `tests/e2e/responsive.spec.ts`.
