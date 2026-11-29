# 17. Guichet Co-Research & Tech Transfer (binômes du Guichet international)

Ajouté le 28 octobre 2026 (commit `dbe462d`) d'après la note de présentation du client
(`docs/contenus/fiches-octobre-2026/13_GUICHET_CO_RESEARCH_TECH_TRANSFER.txt`) : le « Binôme d'Innovation &
Co-Création de PME Technologiques » associe un détenteur de technologie étranger (rôle `TECH_HOLDER`, chapitre
11.6) à un jeune chercheur ou diplômé congolais (compte `STUDENT` ou `RESEARCHER`) pour fonder une MPME de droit
congolais qualifiée pour la sous-traitance. Ce n'est pas un guichet sectoriel : il fait partie du Guichet
international.

Code : `backend/technologies/coresearch.py` (règles), `coresearch_api.py`, `coresearch_schemas.py`, modèles dans
`technologies/models.py` (migration `technologies/0002_coresearch`) ; front `src/components/technologies/coresearch-admin.tsx`,
`coresearch-member.tsx`, `coresearch-shared.tsx`, `src/lib/coresearch.ts` ; section publique dans
`src/components/public/international-desk.tsx` (ancre `#co-research`, FR et EN).

## 17.1 Modèle de données

| Table | Modèle | Contenu |
|---|---|---|
| `coresearch_binomes` | `Binome` | Référence `COR-AAAA-NNNN`, technologie appariée et verrou d'origine (détachés si supprimés), détenteur et membre congolais, étape (`BinomeStep`), état (`ACTIVE`, `COMPLETED`, `ABANDONED`), engagement de confidentialité du membre (date, nom), dates d'étapes ; immersion et mémoire d'entreprise appliqué ; capital et gouvernance (parts du membre, du copropriétaire congolais éventuel `INCUBATOR` ou `FONDS_RD`, part étrangère ; gouvernance ; apport : licence exclusive ou apport en industrie, valorisation) ; plan de compagnonnage (durée, début, objectifs) ; MPME (dénomination, forme, RCCM, NIF, ARSP, date) ; bourse de R&D (état, montant, référence, dates) ; contrat de sous-traitance (donneur d'ordres, référence, objet, date, montant, orientation Cash-Flow Direct) ; `welcome_package` (JSON : `MOBILITY`, `VISA`, `FINANCING` → état, note, date) |
| `coresearch_milestones` | `BinomeMilestone` | Jalons du plan de compagnonnage : mois, intitulé, état (`PLANNED`, `IN_PROGRESS`, `DONE`, `CANCELLED`) ; 30 au plus |
| `coresearch_events` | `BinomeEvent` | Historique visible des deux membres, **en ajout seul** (déclencheur PostgreSQL `coresearch_events_append_only`) |
| `coresearch_config` | `CoResearchConfig` | Ligne unique : bornes de la bourse de R&D (2 500 à 10 000 USD par défaut, d'après la note), `bourse_bounds_confirmed` (faux tant que la direction ne les a pas confirmées) |

Contraintes de base de données (en plus des contrôles du service) : `uniq_active_binome_per_candidate` (un membre
congolais ne mène qu'un binôme `ACTIVE` à la fois), `binome_foreign_share_max_49`, `binome_congolese_share_min_51`
(part du membre + part du copropriétaire >= 51), `binome_capital_total_100`.

## 17.2 Règles (`technologies/coresearch.py`)

- **Constitution** (`admin_create`, étape 1 → 2) : technologie **appariée** (rapport publié), détenteur ayant signé
  l'accord de confidentialité **en vigueur**, verrou choisi parmi les verrous rapprochés, membre congolais `STUDENT`
  ou `RESEARCHER` actif, distinct du détenteur, sans autre binôme en cours. Le binôme naît à l'étape `MATCHING`.
- **Confidentialité** : le membre congolais signe un engagement (texte projet, à valider par la direction) avant de
  voir la technologie ou le détenteur ; il ne voit jamais que le résumé de la technologie (titre, maturité, filières,
  situation du brevet), jamais la description, les pièces ni les conditions de licence. Un verrou anonyme reste
  « Entreprise confidentielle » pour les deux membres (`problems.anonymity`).
- **Règle des 51 / 49** (`capital_errors`, Loi n° 26/018 citée par la note) : part congolaise (membre + copropriétaire)
  de 51 % au moins, part étrangère de 49 % au plus, total de 100 %, part du membre strictement positive, part du
  copropriétaire nulle sans copropriétaire, apport en industrie seulement avec une part étrangère. Le front applique
  la même règle pendant la saisie et désactive « Enregistrer la répartition ».

![Figure : Écran /admin/technologies/binomes/{id} : répartition non conforme (40 % + 10 % face à 50 %) refusée pendant la saisie](images/coresearch-capital-51-49.png)
- **Étapes** (`missing_for_next_step`, `admin_transition` `ADVANCE`) : passage seulement si les conditions de l'étape
  sont remplies (engagement de confidentialité et immersion programmée ; mémoire remis, capital validé, gouvernance,
  apport, plan de 12 à 24 mois et au moins un jalon ; MPME immatriculée et bourse octroyée ; contrat signé, qui achève
  le parcours). `ABANDON` et `COMMENT` exigent un commentaire.
- **Bourse de R&D** : montant dans les bornes de `CoResearchConfig` ; simple enregistrement (le paiement suit le
  circuit financier du Programme). **Contrat de sous-traitance** : enregistrement seul ; l'escompte du bon à payer
  n'est qu'une orientation vers Cash-Flow Direct.
- **Traçabilité** : chaque écriture ajoute un `BinomeEvent`, une entrée au journal d'audit chaîné
  (`coresearch.*`) et notifie les deux membres (e-mail pour les passages d'étape et l'arrêt).

## 17.3 Routes (`/api/v1`) et permissions

| Route | Permission | Rôle |
|---|---|---|
| `GET /co-research/binomes`, `GET /co-research/binomes/{id}` | `corech:read-own` | Binômes dont l'appelant est membre (404 pour un tiers) ; vue « membre » ou « détenteur » |
| `POST /co-research/binomes/{id}/confidentialite` | `corech:read-own` | Engagement de confidentialité du membre congolais (nom saisi) |
| `GET`, `POST /admin/co-research/binomes` | `technology:review` | Liste (filtres état, étape) ; constitution |
| `GET /admin/co-research/candidats?q=` | `technology:review` | Recherche des membres possibles (2 caractères au moins) |
| `GET`, `PUT /admin/co-research/parametres` | `technology:review` | Bornes de la bourse |
| `GET`, `PATCH /admin/co-research/binomes/{id}` | `technology:review` | Fiche et mise à jour par bloc (`immersion`, `capital`, `plan`, `pme`, `grant`, `contract`, `welcome_package`) |
| `POST /admin/co-research/binomes/{id}/jalons`, `PATCH .../jalons/{jalon}` | `technology:review` | Jalons du plan |
| `POST /admin/co-research/binomes/{id}/transition` | `technology:review` | `ADVANCE`, `ABANDON`, `COMMENT` |

`corech:read-own` est accordée à `STUDENT`, `RESEARCHER` et `TECH_HOLDER` ; l'administration réutilise
`technology:review` (rôle `ADMIN`). Pages : `/admin/technologies/binomes` et `/admin/technologies/binomes/{id}` ;
`/detenteur/binome`, `/etudiant/binome`, `/chercheur/binome` (lecture seule).

## 17.4 Démonstration et tests

`core/demo/coresearch_seed.py` (appelé par `seed_demo` après le jeu des technologies) : binôme fictif `COR-2026-0001`
entre `detenteur@technologie.demo.cd` (Laser Andes SAC, technologie appariée au verrou de Nzuri Cuivre) et
`binome.chercheur@recherche.demo.cd` (Grâce Mbuyi, `RESEARCHER`), à l'étape 3 : engagement signé, immersion
programmée, capital 41 % + 10 % (Fonds R&D) / 49 %, plan de 18 mois et ses jalons, Welcoming Package en cours.
Idempotent ; après `--reset-demo`, le binôme et son historique (ajout seul) sont conservés et rattachés à la
technologie recréée par le seed suivant.

Tests : `backend/technologies/tests/test_coresearch.py` (règle des 51 / 49 en service, en API et en base,
conditions de constitution, technologie non appariée ou accord périmé, isolement et confidentialité, passages
d'étape, arrêt, historique et audit, recherche des candidats) ; `tests/e2e/co-research-binome.spec.ts`.

## 17.5 Points ouverts

Bornes de la bourse et texte de l'engagement de confidentialité du membre « à confirmer par la direction » ; aucun
échange avec des services externes pour le Welcoming Package (visas, mobilité) ni pour la bourse.
