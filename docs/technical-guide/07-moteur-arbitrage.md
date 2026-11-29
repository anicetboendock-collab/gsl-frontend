# 7. Moteur d'évaluation et d'arbitrage

Ce chapitre décrit **chaque règle** appliquée par le moteur, sa source
contractuelle, ses seuils, l'endroit où elle est configurée et le code qui
l'applique. Il se termine par les écarts constatés entre les sources et les
décisions prises pour les trancher.

Sources citées :

| Abréviation | Document |
|---|---|
| **MoU** | Mémorandum d'Entente GCL / PNUD, v1.0 du 23 septembre 2026 (`MoU_GCL_PNUD 2.pdf`), chapitres 10, 12, 13, 14 et tableaux 7 à 15 |
| **Cahier** | Cahier d'Orientation Technique & Architecture Fonctionnelle (`Cahier_Orientation_Technique_Plateforme_GCL_corrige.pdf`). Le code et le MoU le citent comme « V3.6 » ; l'en-tête du PDF fourni porte « V3.5, corrections appliquées », réf. `GCL-SPEC-TECH-2026-V3.5` (voir §7.9) |
| **Classeurs** | Les quatre classeurs Excel de la Coordination (PCL, IIAC, IAC, IVP), dont le contenu a été extrait dans `backend/arbitrage/fixtures/grids_v1.json` |

Code :

| Fichier | Rôle |
|---|---|
| `backend/arbitrage/engine.py` | Règles pures (sans base de données) : notation d'une grille, sas d'intégrité, décision LSO, histogramme bi-axial |
| `backend/collecte/engine.py` | Règles pures de recevabilité de la collecte citoyenne et calcul de l'IAC |
| `backend/arbitrage/services.py` | Persistance, autorisations propres au module, versionnement, décision, index public |
| `backend/collecte/services.py` | Campagnes, synchronisation de l'application des brigades, calcul de l'IAC |
| `backend/ussd/services.py` | Machine à états du sondage USSD `*404#` et vérification de signature |
| `backend/doleances/services.py` | Signalements du Baromètre citoyen de l'acceptabilité (anciennes doléances citoyennes, chapitre 24) |
| `backend/arbitrage/tests/test_engine.py`, `backend/collecte/tests/test_engine.py` | Tests des règles, dont les cas chiffrés du MoU |

---

## 7.1 Les référentiels : grilles, seuils, paramètres

### 7.1.1 Grilles d'évaluation (`GridTemplate`)

Cinq grilles sont chargées par `python manage.py load_arbitrage_referentials`
(aussi appelé par `seed_demo`) depuis `backend/arbitrage/fixtures/grids_v1.json` :

| Code | Objet | Évalué | Total | Piliers | Critères verrous (`is_lock`) | Minimum par pilier (`pillar_minimums`) |
|---|---|---|---|---|---|---|
| `PCL` | Plan de Conformité au Contenu Local & Diaspora | Donneur d'ordre | 100 | P1 25 · P2 25 · P3 20 · P4 15 · P5 15 | `PCL3.2` (achats locaux 51/49), `PCL5.1` (SMIG / interdiction du cash) | - |
| `IIAC` | Indice d'Intégrité, Transparence & Anti-Corruption (ISO 37001) | MPME et donneur d'ordre | 100 | P1 25 · P2 20 · P3 20 · P4 20 · P5 15 | `AC1.1` (bénéficiaires effectifs), `AC3.2` (paiements de facilitation) | - |
| `IAC` | Baromètre citoyen d'acceptabilité communautaire | Donneur d'ordre (calculé, jamais saisi) | 100 | 5 axes : 25 · 25 · 20 · 20 · 10 | - | - |
| `IVP` | Indice de Valeur Partagée | MPME soumissionnaire | 100 | P1 20 · P2 25 · P3 20 · P4 20 · P5 15 | `P2.1` (couverture CNSS et mutuelle) | `P2 ≥ 12` (« clause de veto social ») |
| `SIC` | Score international complémentaire | MPME et donneur d'ordre (auto-déclaré) | 30 | A 10 · B 10 · C 10 | - | - |

Chaque critère (`Criterion`) porte son libellé, son barème, son maximum, la
pièce justificative attendue, l'organe de contrôle et `sheet_row`, la ligne du
critère dans le classeur source. `sheet_row` sert à la **somme de contrôle**
`SUMPRODUCT(note, ligne)` que les classeurs affichent sous la grille
(« toute modification d'une seule note après signature fait varier cette
empreinte ») : `engine.score_grid` la recalcule (`sumproduct_checksum`) pour
qu'une évaluation de la plateforme puisse être rapprochée d'un classeur signé.

La grille `SIC` est chargée et peut être renseignée, mais **n'entre dans aucune
décision** du moteur : ni le MoU ni le Cahier ne lui attribuent de rôle dans la
LSO.

**Versionnement.** Une grille publiée n'est jamais modifiée
(`arbitrage/models.py`, docstring du module). `POST /api/v1/arbitrage/grilles/<code>/versions`
(permission `arbitrage:configure`, ADMIN seul) appelle
`services.publish_grid_revision` : une nouvelle version `N+1` est créée avec
les modifications de critères demandées (`label`, `scale`, `max_points`,
`proof`, `control_body`, `is_lock`), le maximum de chaque pilier est recalculé,
le total doit rester égal au total de la grille, l'ancienne version passe au
statut `RETIRED` et reste référencée par les évaluations qui l'ont utilisée.
Contrainte en base : `uniq_grid_code_version`. `GET /api/v1/arbitrage/grilles/<code>`
renvoie la version publiée, `?version=N` une version antérieure (pour relire
une évaluation notée sur une grille depuis retirée). Limites actuelles : les
`pillar_minimums` sont recopiés tels quels (pas modifiables par l'API) et
`source_date` n'est pas recopiée dans la nouvelle version.

![Figure : Écran /admin/arbitrage/grilles/IVP : critères, barèmes, preuves, organes de contrôle et critère verrou P2.1 de la version publiée](images/admin-grille-ivp.png)

### 7.1.2 Seuils du moteur (`ThresholdSet`)

Tous les nombres du moteur viennent d'un jeu de seuils versionné
(`arb_threshold_sets`), converti en `engine.Thresholds` : le moteur ne contient
aucun seuil en dur, à deux exceptions près signalées plus bas (seuil de
conformité des axes et barème USSD).

| Champ | v1 (défaut) | Règle | Source |
|---|---|---|---|
| `class_a_min` | 85 | Classe A si LSO ≥ 85 | MoU tableau 7 ; Cahier §1.2 |
| `class_b_min` | 60 | Classe B si LSO ≥ 60 | idem |
| `class_c_min` | 35 | Classe C si LSO ≥ 35, sinon D | idem |
| `iiac_reject_below` | 35 | IIAC < 35 → rejet (disjoncteur) | MoU §10.1 et tableau 8 ; Cahier §1.2 étape 1 et §2.2 |
| `iiac_clear_from` | 60 | 35 ≤ IIAC < 60 → instruction conditionnelle ; ≥ 60 → débloquée | idem |
| `iac_veto_below` | 35 | IAC < 35 → veto communautaire | MoU tableau 8 ; Cahier §1.2 étape 3 et §2.2 |
| `discordance_min_gap` | 30 | PCL − IAC ≥ 30 → discordance majeure | idem |
| `lso_weight_pcl` / `lso_weight_iac` | 0,5 / 0,5 | LSO = 0,5 × PCL + 0,5 × IAC | MoU §10.1 ; Cahier §1.2 |
| `rse_max_delay_months` | 6 | Retard de dotation RSE au-delà duquel le verrou joue | MoU tableau 8 ; Cahier §2.2 |
| `rse_zeroed_pcl_pillar` | `P4` | Pilier PCL ramené à zéro par le verrou RSE | Cahier §2.2 (voir §7.9, écart n° 3) |

Un seul jeu est actif à la fois. `POST /api/v1/arbitrage/seuils`
(`arbitrage:configure`) crée la version suivante, l'active, désactive la
précédente et journalise `arbitrage.thresholds_versioned`. Le sérialiseur
(`arbitrage/api.py`, `ThresholdInput`) impose `C < B < A ≤ 100`,
`iiac_reject_below ≤ iiac_clear_from`, des pondérations LSO de somme 1, un
délai RSE de 1 à 36 mois et une note motivée d'au moins 10 caractères. Le
coefficient ICV (`icv_coefficient`, 0,2), qui ne servait qu'au dépouillement
des appels d'offres, a été supprimé avec eux (§7.6). L'écran
d'administration correspondant est
`src/app/(dashboard)/admin/arbitrage/seuils/page.tsx`.

![Figure : Écran /admin/arbitrage/seuils : formulaire de la version suivante et historique des jeux de seuils](images/admin-seuils.png)

Chaque décision enregistre le jeu de seuils qui l'a produite
(`Decision.threshold_set`, `on_delete=PROTECT`) : une nouvelle version ne
modifie jamais une décision passée.

### 7.1.3 Paramètres de gouvernance (`PlatformSetting`)

Table clé/valeur JSON `arb_platform_settings` :

| Clé | Valeur | Effet | Comment la modifier |
|---|---|---|---|
| `index_lso_publie`, `index_lso_repetition` | `true` / absent | Index public LSO ouvert, répétition en cours (§7.7.3, chapitre 22). L'ancien drapeau `public_index_enabled` est supprimé par la migration `0007` | **Jamais à la main** : activation à double validation par deux comptes de la Coordination Générale (`POST /api/v1/arbitrage/index/activation` puis `…/<id>/confirmer`), impossible avant le 30 juin 2028 à 00 h 00, heure de Kinshasa ; journalisée. `seed_demo` ne l'active jamais. |
| `lso_axes` | liste d'axes `{"label", "pcl": [codes de piliers], "iac": [codes de piliers]}` | Remplace `engine.DEFAULT_AXES` pour l'histogramme bi-axial (§7.4) | **Aucune route d'API.** À écrire depuis `python manage.py shell` (exemple en §7.4.3), en journalisant la modification. |

---

## 7.2 Notation d'une grille

`engine.score_grid` (utilisé pour toutes les grilles) :

1. toute note doit être présente pour chaque critère de la grille, et aucune
   note ne peut viser un critère inconnu (sinon `ScoreError`, restitué en 400) ;
2. chaque note est comprise entre 0 et le maximum du critère ;
3. total = somme des notes, arrondie au centième (`ROUND_HALF_UP`) ;
4. **verrou de grille** : un critère `is_lock` noté 0 disqualifie la grille ;
   un pilier sous son minimum (`pillar_minimums`) aussi ;
5. une grille disqualifiée a pour classe `DISQUALIFIE` ; sinon la classe suit
   les paliers A/B/C/D du jeu de seuils actif ;
6. `zeroed_pillars` (verrou RSE) ramène à zéro la note **retenue** d'un
   pilier ; la note saisie reste conservée.

Sources des verrous de grille : les formules de verdict des classeurs
(`PCL` : `IF(OR(E23=0,E30=0), "DISQUALIFICATION AUTOMATIQUE…")`, lignes 23 et
30 = `PCL3.2` et `PCL5.1` ; `IIAC` : `IF(OR(E12=0,E23=0), …)`, lignes 12 et 23 =
`AC1.1` et `AC3.2`), la mention « Critère Verrou » de `P2.1` et la « Clause de
Veto Social (Pilier 2 ≥ 12 / 25) » du classeur IVP.

### Qui peut noter quoi

`services._can_score` :

| Grille | Qui la renseigne |
|---|---|
| `IAC` | Personne : elle est **calculée** à partir d'une campagne recevable (§7.5). |
| `IIAC` | Un régulateur ou l'administration (`arbitrage:decide`), ou un auditeur (`arbitrage:audit-scoped`) sous invitation active sur l'entité, **jamais l'entité évaluée elle-même**, même si elle a par ailleurs un autre rôle. |
| `PCL`, `SIC` pour un donneur d'ordre ; `IVP`, `SIC` pour une MPME | L'entité propriétaire (auto-déclaration), ou `arbitrage:decide`. |

### Cycle de vie d'une évaluation et non-répudiation

```mermaid
stateDiagram-v2
    [*] --> DRAFT: POST /arbitrage/evaluations
    DRAFT --> DRAFT: PATCH notes (save_scores)
    DRAFT --> SUBMITTED: /soumettre (hash + checksum figés)
    SUBMITTED --> UNDER_AUDIT: /avis-audit (auditeur invité) ou /audit (régulateur)
    VALIDATED --> UNDER_AUDIT: /audit (déclenchement manuel, régulateur)
    SUBMITTED --> VALIDATED: /valider (arbitrage:decide)
    UNDER_AUDIT --> VALIDATED: /valider
    SUBMITTED --> CONTESTED: /contester
    VALIDATED --> CONTESTED: /contester
    CONTESTED --> SUBMITTED: contestation rejetée (jamais validée)
    CONTESTED --> VALIDATED: contestation rejetée (déjà validée)
    CONTESTED --> CONTESTED: contestation acceptée (attend une révision)
    VALIDATED --> SUPERSEDED: validation d'une révision
```

- Une évaluation soumise n'est **jamais modifiée** : `save_scores` refuse tout
  statut autre que `DRAFT` (409). Une correction passe par
  `/reviser` (`services.revise_evaluation`) qui crée une **nouvelle**
  évaluation `revision_of=<originale>`, motivée (10 caractères au moins),
  recopiant notes et pièces ; la validation de la révision passe l'originale
  à `SUPERSEDED`.
- À la soumission, `services._finalize` fige le total, la classe, les motifs
  de verrou, les notes par pilier, la somme de contrôle et une empreinte
  `content_hash = SHA-256(JSON canonique {entité, grille+version, période, notes})`,
  toutes consignées dans le journal d'audit chaîné (`arbitrage.evaluation_submitted`).
- Une évaluation portant une contestation `OPEN` ne peut pas être validée.
- Une contestation rejetée rend l'évaluation à son état antérieur : `VALIDATED`
  si elle avait été validée, sinon `SUBMITTED`.
- **Déclenchement manuel d'audit** (MoU tableau 13) :
  `POST /arbitrage/evaluations/<id>/audit {reason}` (permission
  `arbitrage:audit-trigger`, régulateur) fait passer une évaluation soumise ou
  validée en `UNDER_AUDIT`, notifie l'entité et trace le motif ; elle est ensuite
  revalidée.
- **Sas IIAC pour les MPME** : la validation d'un IIAC sous le seuil de rejet
  (ou disqualifié par un verrou) bloque automatiquement l'entité, MPME comprise
  (journal `arbitrage.entity_blocked`). Le déblocage est une décision motivée du
  régulateur : `POST /arbitrage/entites/<id>/debloquer {reason}`.
- Une entité bloquée (`is_blocked`) ne peut plus ouvrir de nouvelle évaluation
  (`create_evaluation`, 409), mais une révision reste possible.

---

## 7.3 Décision LSO d'un donneur d'ordre

Déclenchée par `POST /api/v1/arbitrage/entites/<id>/decisions` `{"period": "2026"}`
(`arbitrage:decide` : REGULATOR ou ADMIN), implémentée par
`services.render_decision` puis `engine.decide_lso`.

**Préconditions** : l'entité est un donneur d'ordre (`PRINCIPAL`) ; il existe
pour la période une évaluation `IIAC` **et** une évaluation `PCL` au statut
`VALIDATED` (la plus récemment validée est retenue). L'`IAC` validée de la
période est retenue si elle existe.

### 7.3.1 Séquence

L'ordre est celui du MoU §10.1 (figure 5) et du Cahier §1.2 ; il compte : un
verrou déclenché n'est jamais effacé par une moyenne favorable.

| Étape | Règle | Seuils | Issue (`outcome`) | Classe | Source |
|---|---|---|---|---|---|
| 1. Sas d'intégrité | IIAC disqualifiée (verrou `AC1.1`/`AC3.2`) **ou** IIAC < 35 | `iiac_reject_below` | `INTEGRITY_REJECTED`, verrou `DISJONCTEUR_IIAC` ; l'entité passe `is_blocked=True` | D | MoU §10.1, tableau 8 ; Cahier §1.2 étape 1 |
| | 35 ≤ IIAC < 60 | `iiac_clear_from` | la suite est instruite, `forensic_audit_required=True` (« audit forensic avant toute commande ferme ») | - | idem |
| | IIAC ≥ 60 | | instruction débloquée | - | idem |
| 2. Verrou RSE 0,3 % | une dotation RSE de l'entité (toutes périodes) a `amount_paid < amount_due` et une échéance antérieure à aujourd'hui − 6 × 30 jours | `rse_max_delay_months`, `rse_zeroed_pcl_pillar` | verrou `VERROU_RSE` ; le pilier PCL configuré est ramené à zéro **avant** tout calcul | - | MoU tableau 8 ; Cahier §2.2 ; Art. 258 bis Code minier |
| 3. Verrou contenu local | PCL disqualifiée (`PCL3.2` ou `PCL5.1` à zéro) | - | `PCL_DISQUALIFIED`, verrou `VERROU_CONTENU_LOCAL` | D | Classeur PCL (formule de verdict) |
| - | pas d'IAC validée et PCL non disqualifiée | - | **aucune décision** : 409 « Aucune campagne IAC recevable » | - | MoU §12 (l'IAC n'existe que sur campagne recevable) |
| 4. Veto communautaire | IAC < 35 | `iac_veto_below` | `COMMUNITY_VETO`, verrou `VETO_COMMUNAUTAIRE` | D | MoU tableau 8 ; Cahier §1.2 étape 3, §2.2 |
| 5. Détecteur de discordance | PCL retenu − IAC ≥ 30 (écart **signé**) | `discordance_min_gap` | `DISCORDANCE`, verrou `DISCORDANCE` ; la LSO et la classe sont tout de même calculées | A/B/C | MoU tableau 8 ; Cahier §1.2, §2.2 (voir §7.9, écart n° 2) |
| 6. Score LSO | 0,5 × PCL retenu + 0,5 × IAC, arrondi au centième | pondérations | `LICENSED` | A ≥ 85, B ≥ 60, C ≥ 35, D sinon | MoU §10.1, tableau 7 ; Cahier §1.2 |

Tous les verrous applicables sont consignés dans `Decision.locks`, même quand
un verrou de rang supérieur fixe l'issue : un PCL de 99 avec un IAC de 34
produit `COMMUNITY_VETO` avec les deux verrous `VETO_COMMUNAUTAIRE` et
`DISCORDANCE` (test `test_community_veto_below_35_even_with_excellent_pcl`).
Précédence de l'issue : intégrité > contenu local > veto > discordance.

Chaque verrou porte le message et l'autorité d'appui du MoU tableau 8
(constantes `LOCK_*` de `engine.py`) : CENAREF / IGF ; ARSP ; chefferies /
société civile ; ARSP / Ministère des Mines ; Ministère des Mines et Ministère
d'État aux Affaires sociales.

Conséquence de chaque classe selon le MoU (tableau 7, reprise sur le document
de décision) : A licence sans réserve ; B licence sous condition, plan correctif
sous 90 jours ; C licence en sursis, audit contradictoire renforcé ; D ne peut
survenir qu'après un veto ou un disjoncteur.

### 7.3.2 Ce que la décision enregistre

`Decision` (`arb_decisions`) conserve : les trois évaluations utilisées
(`PROTECT`), le jeu de seuils (`PROTECT`), les scores IIAC / PCL déclaré / PCL
retenu / IAC / LSO, la classe, l'issue, l'état du sas, l'indicateur d'audit
forensic, les verrous, les axes de l'histogramme, la motivation en texte
(une ligne par étape), l'auteur, la date et
`content_hash = SHA-256(JSON canonique {entité, période, version des seuils,
empreintes des trois évaluations, issue, LSO, classe})`.

Effets de bord : journal `arbitrage.decision_rendered` (charge utile = celle de
l'empreinte), notification e-mail `LSO_DECISION` et, s'il y a un verrou,
notification in-app `LOCK_TRIGGERED` au propriétaire ; après validation de la
transaction, tâche Celery `arbitrage.tasks.generate_decision_document` qui produit le
document de décision en PDF (ReportLab), chiffré et stocké comme toute pièce
(`Decision.decision_document`, ancien `certificate`). Ce document **n'est pas public** : il porte la mention
« Seule une attestation LSO inscrite à l'index public du Programme fait foi » ; seule une attestation
`GCL-LSO-AAAA-NNNNN` se vérifie en ligne (chapitre 22).

![Figure : Document de décision LSO produit par arbitrage.tasks.build_decision_pdf (décision de démonstration Nzuri Cuivre & Cobalt, données fictives) : page 1, décision motivée, empreinte et mention « Document non public » ; page 2, tableau de bord exécutif et histogramme PCL / IAC](images/certificat-lso.png)

### 7.3.3 Cas chiffré du MoU (tableau 10)

| Étape | Donnée | Résultat du moteur |
|---|---|---|
| Sas d'intégrité | IIAC = 100 | ≥ 60 : instruction débloquée (`CLEARED`) |
| Flux A | PCL = 92,5 | retenu tel quel (pas de verrou RSE) |
| Flux B | IAC = 83,5 | ≥ 35 : pas de veto |
| Discordance | 92,5 − 83,5 = 9 | < 30 : pas d'alerte |
| Score LSO | 0,5 × 92,5 + 0,5 × 83,5 | **88,00** |
| Classe | 88,00 ≥ 85 | **A**, issue `LICENSED`, aucun verrou |

Test : `test_memorandum_table_10_illustration_case` (`backend/arbitrage/tests/test_engine.py`).

Autres cas couverts par les tests du même fichier : IIAC 34 → `INTEGRITY_REJECTED`
et LSO non calculée ; IIAC 50 → `LICENSED` avec audit forensic ; PCL 95 / IAC 65
→ `DISCORDANCE`, LSO 80,00 ; PCL 50 / IAC 85 → pas de discordance ; classes
85/85 → A, 60/60 → B, 40/40 → C ; verrou RSE qui retire le pilier P4 ; `PCL5.1`
à zéro → `PCL_DISQUALIFIED`, classe D.

### 7.3.4 Cas du jeu de démonstration

`seed_demo` construit trois donneurs d'ordre fictifs
(`backend/core/demo/arbitrage_data.py`) qui illustrent trois issues :

| Entité | IIAC | PCL | IAC | Issue attendue |
|---|---|---|---|---|
| Nzuri Cuivre & Cobalt | 92 | 92 | élevé (110 ménages, USSD 81 % favorables → 6 pts) | `LICENSED`, classe A |
| Kitoko Mining Resources | 71 | 97 déclaré, 82 retenu (dotation RSE 2025 échue au 31/03/2026, payée à 150 000 / 540 000 → pilier P4 à zéro) | faible | `DISCORDANCE` |
| Mwinda Metals | 48 (actionnaire PPE, UBO non attestés) | 72 | moyen | `LICENSED` avec audit forensic, auditeur invité |

---

## 7.4 Histogramme bi-axial PCL / IAC

Source : Cahier §3.2 (histogramme « Déclaratif PCL vs Réalité IAC ») et §3.3
(tableau d'analyse d'écart).

`engine.compare_axes` est calculé à chaque décision disposant d'un IAC et
stocké dans `Decision.axes`. Pour chaque axe :

- part déclarée = somme des notes PCL retenues des piliers de l'axe / somme de
  leurs maxima × 100 (après verrou RSE) ;
- part constatée = même calcul sur les piliers IAC de l'axe ;
- écart = part PCL − part IAC ; `discordant` si écart ≥ `discordance_min_gap` ;
- statut : `CRITIQUE` si part IAC < `iac_veto_below` (35), `SOUS_SURVEILLANCE`
  si < 75, sinon `CONFORME`. Le seuil de 75 % est la constante
  `AXIS_CONFORM_FROM` de `engine.py` : il reprend l'exemple du Cahier §3.2 et
  **n'est pas** dans `ThresholdSet`.

Un axe « Ensemble » est toujours ajouté et compare les deux totaux.

### 7.4.1 Axes par défaut

`engine.DEFAULT_AXES` : correspondance **proposée** par le prestataire, à
valider par la Coordination :

| Axe | Piliers PCL | Piliers IAC |
|---|---|---|
| Emploi et recrutement des jeunes | P2 (quotas de marchés inclusifs) | P3 (emploi des jeunes riverains) |
| Réalisations RSE et vigilance sociale | P5 (vigilance sociale, SMIG, cash) | P2 (contrôle citoyen des réalisations RSE) |
| Ensemble | tous | tous |

![Figure : Histogramme bi-axial et analyse d'écart par axe sur le détail d'une décision (Decision.axes, axes par défaut)](images/decision-histogramme.png)

### 7.4.2 Surcharge

La clé `lso_axes` de `PlatformSetting` remplace la liste (hors « Ensemble »,
toujours ajouté). Les décisions déjà rendues gardent les axes calculés à leur
date.

### 7.4.3 Exemple de modification (shell Django)

```python
from arbitrage.models import PlatformSetting
from core.audit import write_audit_log

axes = [
    {"label": "Emploi et recrutement des jeunes", "pcl": ["P2"], "iac": ["P3"]},
    {"label": "Réalisations RSE (eau, écoles)", "pcl": ["P5"], "iac": ["P2"]},
    {"label": "Environnement et nuisances", "pcl": ["P5"], "iac": ["P4"]},
]
PlatformSetting.objects.update_or_create(key="lso_axes", defaults={"value": axes})
write_audit_log(action="arbitrage.lso_axes_changed", resource_type="PlatformSetting",
                resource_id="lso_axes", after={"axes": axes})
```

Sans l'appel explicite à `write_audit_log`, la modification n'apparaîtrait pas
dans le journal chaîné (aucune route ne l'encadre).

---

## 7.5 Collecte citoyenne et calcul de l'IAC

Sources : MoU §12 (figure 9, **tableau 12**), Cahier §2.1.

### 7.5.1 Règles de recevabilité d'un formulaire (MoU tableau 12)

Chaque formulaire synchronisé par l'application des brigades
(`POST /api/v1/collecte/synchronisation`) est **accepté** ou **rejeté avec
motifs** ; il est enregistré dans les deux cas (`col_submissions`), ce qui
laisse une trace des rejets.

| Exigence (tableau 12) | Contrôle serveur | Paramètre (défaut) | Où |
|---|---|---|---|
| Saisie hors ligne complète | Base SQLCipher chiffrée côté application, clé par enquêteur, effacement après accusé de réception | - | `mobile/` (voir `mobile/README.md`) ; le serveur ne peut pas le vérifier |
| Position inviolable | précision GPS ≤ seuil (rejet si strictement supérieure) | `Campaign.max_gps_accuracy_m` (10 m) | `collecte/engine.check_submission` |
| | point dans le polygone GeoJSON de la concession (un point sur la limite est accepté) | `Campaign.polygon` | `engine.point_in_campaign` (Shapely `covers`) |
| Heure inviolable | l'heure retenue est **celle du serveur** (`server_received_at`) ; rejet si l'heure du terminal dépasse l'heure serveur de plus de 5 min, ou si la réception est plus de 24 h après la saisie | 5 min en dur ; `Campaign.max_clock_skew_minutes` (1 440) | `check_submission` |
| Photographies intégrées | au moins N photos, JPEG ou PNG, prises par **le même enquêteur**, non rattachées à un autre formulaire ; les empreintes SHA-256 des octets reçus (`SurveyPhoto.original_sha256`) doivent égaler `photoHashes` | `Campaign.min_photos` (2) | `collecte/services._sync_one` |
| | prise dans l'application, import galerie désactivé, bandeau incrusté | - | `mobile/` uniquement |
| Intégrité après réception | empreinte SHA-256 de la chaîne canonique du formulaire (§7.5.3) et empreintes des photos consignées dans le journal chaîné (`collecte.submission_received`) ; si l'application fournit `contentHash`, il doit correspondre | - | `_sync_one` |
| Unicité des ménages | un `householdId` déjà **accepté** dans la campagne est rejeté ; un formulaire à moins de R mètres d'un formulaire accepté de la **même chefferie** est rejeté | `Campaign.duplicate_radius_m` (3 m ; 0 désactive) | `_position_duplicate` (haversine) |
| | pour l'USSD : un vote par numéro haché et par campagne | contrainte `uniq_campaign_msisdn_vote` | `ussd/models.py` |
| Cohérence | chefferie rattachée à la campagne ; réponses présentes pour chaque critère IAC sauf `AC1.3` ; chaque réponse entière de 0 à 4 ; campagne `OPEN` à la réception (en pratique, un enquêteur ne voit que les campagnes `OPEN` : une campagne close répond 404 au lot entier avant ce contrôle) | - | `check_submission`, `_sync_one` |
| Consentement éclairé (MoU ch. 26, hors tableau 12) | `informedConsent` doit valoir `true` ; absent ou faux → formulaire **rejeté** avec le motif « Consentement éclairé du ménage non recueilli » (pas une erreur 400). La valeur est stockée (`col_submissions.informed_consent`) mais ne fait **pas** partie de la chaîne canonique | - | `check_submission` |

Règles de lot : 50 formulaires au plus par appel ; un `clientSubmissionId` déjà
reçu renvoie le verdict existant (`alreadyReceived: true`) ; s'il a été reçu
d'un autre enquêteur, 409. Une campagne est verrouillée (`SELECT … FOR UPDATE`)
pendant l'enregistrement pour qu'un même ménage ne soit pas compté deux fois par
deux synchronisations simultanées.

`max_clock_skew_minutes`, `duplicate_radius_m` et `ussd_code` ont une valeur
par défaut en base mais **ne sont pas exposés** dans `CampaignInput`
(`collecte/api.py`) : ils ne se modifient aujourd'hui qu'en base.

L'unicité par `householdId` repose sur un identifiant saisi par l'enquêteur ;
elle est complétée par le contrôle de position, mais ne l'est pas contre un
enquêteur qui changerait à la fois l'identifiant et la position de plus de 3 m.

### 7.5.2 Quorum de la campagne

`engine.quorum` : au moins **100 ménages distincts** (identifiants distincts
parmi les formulaires acceptés) répartis sur au moins **3 chefferies**
(`Campaign.min_households`, `Campaign.min_chefferies`). Source : MoU tableau 12,
Cahier §2.1. En deçà, la campagne est « non recevable » et l'IAC ne peut pas
être calculé. L'avancement est exposé dans `GET /collecte/campagnes/<id>`
(`progress.quorumReached`, `progress.missing`).

![Figure : Écran d'administration d'une campagne IAC : avancement du quorum, polygone de la concession, règles de la campagne, brigades affectées et questionnaire des ménages](images/admin-campagne-iac.png)

### 7.5.3 Chaîne canonique d'un formulaire

`collecte/services.canonical_submission` (répliquée à l'identique par
`mobile/lib/core/canonical.dart`) :

```text
clientSubmissionId|campaignId|householdId|chefferie|lat(6 déc.)|lon(6 déc.)|précision(2 déc.)|deviceCapturedAt UTC "YYYY-MM-DDTHH:MM:SSZ"|réf=valeur,… triées par réf.|empreintes photos triées, séparées par des virgules
```

Le détail (exemple calculé, pièges d'arrondi) est dans le
[guide d'intégration mobile](../api/mobile-integration-guide.md#63-chaîne-canonique-et-contenthash).

### 7.5.4 Calcul de l'IAC

`POST /api/v1/collecte/campagnes/<id>/iac` (`collecte:manage` ou
`arbitrage:decide`), `collecte/services.compute_iac` puis
`collecte/engine.iac_scores`. Conditions : campagne `CLOSED`, quorum atteint,
aucun IAC non remplacé déjà calculé pour cette campagne.

- Chaque ménage note chaque critère sur une échelle de Likert de 0 à 4.
  **Note du critère = moyenne des réponses acceptées / 4 × maximum du
  critère**, arrondie au centième. Un critère sans réponse vaut 0.
- `AC1.3` (« indice de perception générale et réputation locale, sondage USSD »)
  vient du sondage USSD, selon le barème du classeur IAC : ≥ 75 % d'avis
  favorables → 6 pts ; 50 à 74 % → 3 pts ; < 50 % → 0. Ce barème est la
  constante `USSD_BANDS` de `collecte/engine.py`.
- L'évaluation IAC ainsi créée est au statut `SUBMITTED`, rattachée à la
  campagne (`Evaluation.campaign`), et doit être **validée** par un régulateur
  avant de pouvoir entrer dans une décision.

Exemple : 110 ménages, moyenne 3 sur `AC2.1` (maximum 10) → 3 / 4 × 10 = 7,50 ;
64 votes USSD dont 52 favorables → 81,25 % → `AC1.3` = 6.

---

## 7.6 Appels d'offres : fonctionnalité retirée

La gestion des appels d'offres (publication par le donneur d'ordre, dépôt des
offres des MPME, dépouillement au **prix ajusté** Offre × (1 − IVP / 100 ×
0,20) du MoU §10.4 et tableau 9) a été **retirée le 11 octobre 2026 à la
demande du client**. Ont été supprimés : les modèles `Tender` et `Bid` (tables
`arb_tenders`, `arb_bids`) et le coefficient `ThresholdSet.icv_coefficient`
(migration `arbitrage/0005_remove_tenders_and_icv`), les fonctions
`engine.adjusted_price` et `engine.rank_bids`, les routes
`/api/v1/arbitrage/appels-offres*` et `/api/v1/arbitrage/offres`, les écrans
correspondants des espaces MPME et donneur d'ordre, et l'appel d'offres du jeu
de démonstration.

La comparaison d'offres relève désormais des **calculateurs TCO**
([chapitre 9](./09-calculateurs-tco.md)) : le donneur d'ordre compare sur
leur coût total de possession trois offres d'équipement ou deux offres de
service, avec une bonification IVP de comparaison (TCO évalué IVP = TCO ×
(1 − IVP / 100 × coefficient / 100), coefficient de 20 % par défaut) qui ne
modifie jamais le montant contractuel, ainsi qu'un intrant local et son
équivalent importé ; la MPME construit l'argumentaire de son
offre face à l'offre importée. L'IVP y est une hypothèse saisie par offre, et
non la dernière évaluation IVP validée du moteur.

Le reste du moteur est inchangé : les grilles IVP et IIAC des MPME sont
toujours notées, validées et contestables, et le disjoncteur d'intégrité
bloque toujours une MPME dont l'IIAC validée est sous le seuil de rejet ou
disqualifiée (§7.2). La sanction du MoU tableau 8 pour un IIAC rejeté
(« élimination d'office des appels d'offres ») reste la sanction légale
attachée au blocage ; la plateforme ne gérant plus d'appels d'offres, elle la
matérialise par le blocage du compte et la décision de classe D.

---

## 7.7 Rôles, auditeurs, index public

### 7.7.1 Accès (MoU §13.1, tableau 13 ; Cahier §3.1)

| Rôle | Espace (front) | Périmètre dans le moteur |
|---|---|---|
| `SME` | `/tableau-de-bord/pme` | Ses entités `SME` ; IVP et SIC en auto-déclaration |
| `PRINCIPAL` | `/tableau-de-bord/donneur-ordre` | Ses entités `PRINCIPAL` ; PCL et SIC ; dotations RSE ; signalements du Baromètre citoyen visant ses concessions (`grievance:manage-own`) |
| `REGULATOR` | `/tableau-de-bord/regulateur` | Lecture globale, IIAC, validation, décisions du moteur, contestations, invitations d'auditeurs (plus les signalements du Baromètre citoyen depuis le 14 novembre 2026) ; libellé à l'écran « Régulateur (ARSP / Mines) », profil d'une autorité distinct du Programme ; plus de publication à l'index depuis le 13 novembre 2026 |
| `AUDITOR` | `/tableau-de-bord/auditeur` | Les seules entités couvertes par une invitation active ; IIAC ; avis d'audit |
| `LSO_COMMITTEE` | `/comite-lso` | Comité d'évaluation LSO du Programme : dossier LSO, notification du projet, décision motivée et validation (chapitre 22) ; double authentification |
| `FIELD_SURVEYOR` | `/tableau-de-bord/brigade` + application `mobile/` | Campagnes auxquelles il est affecté ; synchronisation ; signalements du Baromètre citoyen (canal APP) |
| `ADMIN` | `/admin/arbitrage` | Tout, plus configuration des grilles, seuils, campagnes ; Coordination Générale : activation de l'index à double validation, publication, correction et retrait des attestations |

Une entité hors périmètre répond **404** (et non 403) pour ne pas en révéler
l'existence (`services.get_entity_for`).

### 7.7.2 Invitation des auditeurs

MoU §13.1 : « l'invitation d'un auditeur indépendant est émise par la
Coordination Générale ou par l'ARSP […] et jamais par l'entité auditée ».
`services.invite_auditor` exige `arbitrage:auditor-invite` (ADMIN, REGULATOR),
un compte portant déjà le rôle `AUDITOR`, et refuse qu'un auditeur audite une
entité dont il est propriétaire. L'invitation a une date de fin
(`days`, 1 à 180 jours, 30 par défaut), est révocable, et borne tout accès de l'auditeur
(`services.active_invitation`). Le rôle `AUDITOR` n'est pas auto-inscriptible
(`accounts/api.py`, `SELF_REGISTRABLE_ROLES`) : il est attribué par un
administrateur (`POST /api/v1/admin/users/<id>/roles`).

L'avis d'audit (`/evaluations/<id>/avis-audit`, ancienne route `/certifier`) enregistre une opinion, un
rapport et `signed_hash = SHA-256(empreinte de l'évaluation, opinion, rapport,
horodatage)` ; elle passe l'évaluation de `SUBMITTED` à `UNDER_AUDIT`.

### 7.7.3 Index public et vérification

Depuis le 13 novembre 2026, l'index public est celui des **Licences Sociales d'Opérer** (spécification
GCL-LSO-2026-01-DEV), décrit au **chapitre 22** : dossier LSO instruit par le Comité d'évaluation LSO, contradiction
de 30 jours, décision motivée validée, publication des seules classes A et B avec un numéro `GCL-LSO-AAAA-NNNNN`,
ouverture de l'index à double validation jamais avant le 30 juin 2028.

- `GET /api/v1/arbitrage/index` (public, 60 requêtes/min/IP) : état « avant publication » et liste vide tant que
  l'index n'est pas ouvert.
- Publication : `POST /arbitrage/decisions/<id>/publier` (`arbitrage:index-publish`, Coordination Générale
  seulement ; le rôle `REGULATOR` ne publie plus).
- `GET /api/v1/arbitrage/verification/<numero>` (public, 30 requêtes/min/IP) : vérification d'une attestation par son
  numéro. L'ancienne vérification par empreinte (`/lso/verification/<hash>`) est supprimée.

Pages : `src/app/(public)/index-lso/page.tsx`, `src/app/(public)/lso/verifier/[numero]/page.tsx`.

### 7.7.4 Files de travail

| Route | Accès | Contenu |
|---|---|---|
| `GET /api/v1/arbitrage/evaluations?status=&gridCode=` | tout utilisateur authentifié, filtré sur les entités qu'il peut lire | Évaluations (500 au plus, les plus récentes d'abord) |
| `GET /api/v1/arbitrage/contestations?status=` | idem | Contestations des évaluations visibles |
| `GET /api/v1/arbitrage/auditeurs` | `arbitrage:auditor-invite` | Comptes actifs ayant le rôle `AUDITOR`, pour émettre une invitation |

### 7.7.5 Tableau de bord du régulateur

`GET /api/v1/arbitrage/tableau-de-bord` (`arbitrage:read-all`) : dernière
décision par entité, répartition par classe et par issue, entités bloquées,
validations et contestations en attente, analyse d'écart PCL/IAC, et deux
indicateurs du MoU tableau 4 : délai médian dossier complet → décision en
**jours ouvrables** (cible 15 ; « dossier complet » = date de validation la plus
tardive des trois évaluations) et part des campagnes closes recevables.

![Figure : Tableau de bord consolidé du régulateur : compteurs, indicateurs du MoU tableau 4, répartition par classe et par issue](images/regulateur-tableau-de-bord.png)

![Figure : Analyse des écarts PCL / IAC du tableau de bord du régulateur](images/regulateur-ecarts.png)

---

## 7.8 Sondage USSD et signalements du Baromètre citoyen

### 7.8.1 Protocole USSD `*404#`

Source : MoU §12 (figure 9 : « numéro haché, un vote par ménage ») et §11.2.

`POST /api/v1/ussd/callback` (public, 600 requêtes/min/IP), appelé par
l'agrégateur à chaque touche (protocole de type Africa's Talking) :

- corps `application/x-www-form-urlencoded` : `sessionId`, `phoneNumber`,
  `serviceCode`, `text` (choix cumulés séparés par `*`, ex. `1*2`) ;
- en-têtes `X-Ussd-Timestamp` (horodatage Unix en secondes) et
  `X-Ussd-Signature` ;
- **signature = hex(HMAC-SHA256(USSD_CALLBACK_SECRET, "<timestamp>.<corps brut>"))**,
  comparée en temps constant ; requête refusée (401) si l'horodatage s'écarte
  de plus de **300 secondes** de l'heure du serveur, si un en-tête manque, ou si
  `USSD_CALLBACK_SECRET` est vide (`ussd/services.verify_signature`) ;
- réponse `text/plain` : `CON <écran>` (la session continue) ou `END <message>`.

Exemple vérifiable : secret `demo-secret`, horodatage `1790000000`, corps
`sessionId=ATUid_1&phoneNumber=%2B243810000000&serviceCode=%2A404%23&text=1%2A1`
→ signature `5aa72da3b44a8c6528b1a65e2ed97c3bb6042cc77f4204222eb98394278995ed`.

Déroulé (`ussd/services.handle`) :

1. le numéro est normalisé (chiffres seuls) puis haché :
   `HMAC-SHA256(USSD_MSISDN_HASH_KEY, numéro)` ; **le numéro n'est jamais
   stocké en clair** ; une session dont le haché change est refusée ;
2. campagnes `OPEN` dont `ussd_code` égale `serviceCode` (5 au plus) ; s'il y en
   a plusieurs, le premier écran fait choisir la concession ;
3. si ce numéro a déjà voté pour la campagne : `END` ;
4. trois questions Oui/Non : perception favorable (→ `AC1.3`), accès à l'eau
   (avec « Ne sait pas »), embauche locale ; seules les réponses à la première
   entrent dans l'IAC, les deux autres sont conservées dans `UssdVote.answers` ;
5. le vote est enregistré à la dernière réponse (`uniq_campaign_msisdn_vote`).

Simulateur : `POST /api/v1/ussd/simulateur` (`collecte:manage`), actif seulement
si `USSD_SIMULATOR_ENABLED` (par défaut égal à `DJANGO_DEBUG`) ; 404 sinon.

### 7.8.2 Signalements du Baromètre citoyen (anciennes doléances)

Source : MoU tableau 13 (« saisie des doléances » pour les citoyens) ; critère
IAC `AC5.1` (« traitement effectif sous 30 jours des plaintes ») ; depuis le
14 novembre 2026, note `GCL-SITE-2026-11-BAR` : les doléances deviennent les
signalements du **Baromètre citoyen de l'acceptabilité** (formulaire public
« Faire entendre votre voix », dix catégories, « Autre entreprise ou site »,
photo, suivi en quatre étapes ; détail au chapitre 24). L'adresse d'API
`/api/v1/doleances` est inchangée. Distinct du portail de signalement GlobaLeaks
(MoU §14.1), isolé, hors de ce dépôt et pas encore en ligne.

| Étape | Route | Règles |
|---|---|---|
| Dépôt public | `POST /api/v1/doleances` sans session | Preuve de travail ALTCHA exigée, 5 dépôts / 10 min / IP, canal `WEB` ; `entityId` ou `otherEntity` ; photo facultative en multipart |
| Dépôt par une brigade | même route, session `grievance:submit` | Pas d'ALTCHA, canal `APP`, `clientGrievanceId` rend le renvoi idempotent |
| Session expirée | même route avec un jeton invalide | 401 (et non dépôt anonyme) pour que le client rafraîchisse |
| Suivi | `GET /api/v1/doleances/suivi/<code>` (public) | Code `DOL-XXXX-XXXX` (alphabet sans caractères ambigus) ; ne renvoie ni description, ni contact, ni photo |
| Traitement | `POST /api/v1/doleances/<id>/traiter` | `grievance:manage-all` (ADMIN seul, écran `/admin/barometre`) ou `grievance:manage-own` (PRINCIPAL, ses concessions) ; transitions depuis `RECEIVED` vers `ACKNOWLEDGED`, `IN_PROGRESS`, `RESOLVED` ou `REJECTED`, depuis `ACKNOWLEDGED` vers `IN_PROGRESS`, `RESOLVED` ou `REJECTED`, depuis `IN_PROGRESS` vers `RESOLVED` ou `REJECTED` ; réponse motivée ≥ 10 caractères pour clore |
| Photo | `GET /api/v1/doleances/<id>/photo` | `grievance:manage-all` seulement (jamais l'entreprise visée) ; 409 avant la fin de l'analyse antivirale ; journalisé |
| Indicateurs | `GET /api/v1/doleances/statistiques` | Taux de résolution, accusés de réception en retard (> 72 h), délais médians : éléments de notation d'`AC5.1` |

Le contact éventuel est chiffré (AES-256-GCM, `FILE_ENCRYPTION_KEY`) et n'est
jamais renvoyé par l'API ; le journal d'audit ne contient ni contact ni IP pour
ce dépôt. Un signalement « Autre entreprise ou site » n'a pas d'entité du moteur :
il n'est visible qu'avec `grievance:manage-all` (Programme, `/admin/barometre`) et compte dans ses indicateurs globaux
(`/doleances/statistiques`), jamais dans ceux d'une entité.

---

## 7.9 Écarts entre les sources et décisions prises

| N° | Écart constaté | Décision appliquée dans le code | Où la changer |
|---|---|---|---|
| 1 | **Seuil du disjoncteur IIAC et du veto : 35 ou 50.** Le MoU (tableau 8) et le Cahier (§1.2, §2.2, encadré « Harmonisation appliquée ») fixent 35 et expliquent avoir abandonné « le seuil isolé à 50 pts » des versions antérieures ; un courriel ultérieur de la Coordination (non versé au dépôt) cite 50. | 35, aligné sur les documents contractuels (`ThresholdSet` v1). À confirmer par écrit par la Coordination. | Nouvelle version de seuils (`POST /arbitrage/seuils`, `iiac_reject_below`, `iac_veto_below`) ; aucune migration nécessaire, les décisions passées gardent leur version. |
| 2 | **Discordance signée ou absolue.** MoU tableau 8 : « PCL − IAC ≥ 30 » ; Cahier : « Δ(PCL − IAC) ≥ 30 », notation qui peut se lire comme une valeur absolue. | Écart **signé** : seul un déclaratif supérieur au constat déclenche l'alerte (c'est un détecteur de *greenwashing*). Un IAC supérieur de 30 points au PCL ne déclenche rien. Test `test_no_discordance_when_community_rates_higher_than_plan`. | `engine.decide_lso` et `engine.compare_axes` (non paramétrable ; changer le code et le test). |
| 3 | **Verrou RSE et « Pilier 4 PCL ».** Le Cahier §2.2 prescrit la « mise à zéro immédiate du Pilier 4 PCL » ; le MoU tableau 8 dit « le pilier concerné ». Dans le classeur PCL, P4 porte sur le délotissement et les délais de paiement, sans lien avec la dotation RSE. | P4 par défaut (lecture littérale du Cahier), rendu **paramétrable** (`rse_zeroed_pcl_pillar`) ; écart signalé à la Coordination (commentaire dans `arbitrage/models.py`). | `ThresholdSet.rse_zeroed_pcl_pillar`. |
| 4 | **Classeur IAC : « CLASSE A » affiché pour 84.** La cellule de verdict `F36` est un texte fixe (« … CONSENTIE (CLASSE A) ») alors que le total calculé `E36` vaut 84 ; la cellule `C61` du même classeur, calculée, donne bien « Classe B ». | La classe est toujours **calculée** (`engine.classify`) sur les paliers 35/60/85 ; aucun libellé de verdict n'est repris des classeurs. 84 donne B. | - |
| 5 | **Nom de l'onglet du classeur PCL.** Le classeur PCL (`IVP_Plan_Conformite_Contenu_Local_2027.xlsx`) a pour onglet principal `IVP_Plan_Conformite_Diaspora`, alors que l'IVP est la grille des MPME. | Le contenu est celui du PCL (piliers, verrous `PCL3.2`/`PCL5.1`) : il est chargé sous le code `PCL`. Le nom d'onglet est ignoré. | `grids_v1.json` |
| 6 | **`PCL3.1` libellé « (Clause Verrou) ».** Le libellé du critère le dit verrou, mais la formule de verdict du classeur ne teste que `PCL3.2` et `PCL5.1`. | La formule fait foi : `PCL3.1` n'est pas un verrou (`is_lock=false`). | Révision de grille (`is_lock`) si la Coordination en décide autrement. |
| 7 | **Formule TCO.** Le Cahier §1.1 écrit « Offre × [1 − (Score IVP × 0,20)] », ce qui donnerait un prix négatif pour tout IVP > 5 ; le MoU §10.4 divise l'IVP par 100. | Le dépouillement des appels d'offres a été retiré le 11/10/2026 (§7.6). La bonification IVP du calculateur TCO du donneur d'ordre applique la lecture du MoU : TCO évalué IVP = TCO × (1 − IVP / 100 × coefficient / 100). | `tco/engine/equip_do.py` ; coefficient `ivpBonusCoefficient` (20) des paramètres de référence TCO (§9.8). |
| 8 | **Version du Cahier.** Le code et le MoU citent « Cahier V3.6 » ; le PDF fourni porte « V3.5, corrections appliquées ». | Les règles appliquées sont celles du PDF fourni, identiques à celles que le MoU attribue à la V3.6. | - |
| 9 | **Dépouillement et licence du donneur d'ordre.** Le MoU §10.4 place le dépouillement « lorsque la licence du donneur d'ordre est validée ». | Sans objet depuis le retrait des appels d'offres (11/10/2026, §7.6) : la plateforme ne dépouille plus d'offres. Les calculateurs TCO ne sont pas conditionnés à la LSO du donneur d'ordre. | À trancher si le Programme souhaite conditionner l'usage des calculateurs à la licence. |

Points de comportement à connaître, qui ne sont pas des écarts de source :

- le verrou RSE examine **toutes** les dotations de l'entité, quelle que soit
  la période de la décision, et approxime « 6 mois » par 6 × 30 jours ;
- une entité est bloquée automatiquement (`is_blocked`) par une décision LSO
  rejetée au sas d'intégrité ou, pour une **MPME**, dès la validation d'un IIAC
  sous le seuil de rejet ; le déblocage est une décision motivée du régulateur
  (`POST /arbitrage/entites/<id>/debloquer`, bouton sur la fiche entité) ;
- le déclenchement manuel d'audit (MoU tableau 13, permission
  `arbitrage:audit-trigger`) passe une évaluation soumise ou validée en
  `UNDER_AUDIT` (`POST /arbitrage/evaluations/<id>/audit`, bouton
  « Déclencher un audit » sur la page d'évaluation du régulateur) ;
  l'invitation d'un auditeur reste le moyen d'obtenir un avis d'audit sur l'évaluation.
