# Moteur de calcul TCO — documentation technique

Module `backend/tco` de la plateforme GCL. Il remplace la logique de calcul des trois calculateurs HTML fournis par le Programme (`docs/tco/prototypes/`, **version 2026.10 du pack développeur v3.1**, copies identiques de `docs/contenus/pack-v3.1/Calculateurs_TCO/`), qui restent la **référence des formules** mais ne sont pas livrés tels quels :

| Outil | Prototype | Onglets | Permission |
|---|---|---|---|
| `DO` — donneur d'ordre | `calculateur_tco_gcl.html` | `equip`, `intrant`, `service` | `tco:use-do` (PRINCIPAL, COMPANY) |
| `PME` — PME soumissionnaire | `argumentaire_tco_pme_gcl.html` | `equip`, `intrant`, `service`, `imp` | `tco:use-pme` (SME) |
| `ETU` — étudiants-chercheurs | `viabilite_chercheurs_gcl.html` | `etu` | `tco:use-etu` (STUDENT, RESEARCHER) |

Principe directeur : **un calcul n'existe qu'à un seul endroit**, le moteur Python `tco/engine`. Le front, l'API, l'export CSV et le PDF affichent ce que le moteur renvoie, y compris les phrases de verdict.

---

## 1. Structure

```
backend/tco/
├── engine/                 moteur pur (aucune dépendance Django)
│   ├── __init__.py         API publique : TOOLS, form_schema, blank, example, normalize, compute, to_usd
│   ├── jsnum.py            arithmétique et format « comme JavaScript » (n(), Math.round, Intl fr-FR)
│   ├── finance.py          moteur commun : pv, pv0, cdf_loss, fin_note, cdf_advice
│   ├── params.py           DEFAULT_PARAMS (valeurs des prototypes) et fusion d'un jeu partiel
│   ├── schema.py           briques des schémas de formulaire, normalisation, conversion CDF, aplatissement
│   ├── fingerprint.py      canon() et SHA-256 identiques au prototype
│   ├── equip_do.py         Équipement, donneur d'ordre (3 offres)
│   ├── equip_pme.py        Équipement, PME (votre offre / offre importée)
│   ├── intrant.py          Intrant ou fourniture récurrente (identique DO et PME)
│   ├── service.py          Service ou consultance (drapeau `pme` : intitulés et argumentaire)
│   ├── importer.py         PME importatrice
│   └── viability.py        Fiche de viabilité étudiants-chercheurs (variantes bien / service)
├── models.py               paramètres, taux, dossiers, versions, signatures, commentaires, décisions
├── migrations/             0001 modèles · 0002 « ajout seul » · 0003 paramètres v1 · 0004 Jury Spécial, partages · 0005 paramètres v2026.10
├── access.py               périmètre de lecture (anti-BOLA), dont supervised_dossier_ids()
├── services.py             règles métier (versions, concurrence, soumission, Jury, paramètres, taux)
├── api.py, urls.py, schemas.py   routes /api/v1/tco et contrat OpenAPI
├── exports.py              CSV (Excel)
├── pdf.py                  rapport PDF (reportlab, police DejaVu embarquée dans tco/fonts)
├── tasks.py                mise à jour automatique du taux BCC (désactivée par défaut)
└── tests/                  parité, moteur, API ; fixtures/prototype_golden.json
```

### API du moteur

```python
from tco import engine
engine.TOOLS                      # {"DO": ["equip","intrant","service"], "PME": [...,"imp"], "ETU": ["etu"]}
engine.form_schema(tool, tab, params)            # schéma du formulaire (voir § 9)
engine.blank(tool, tab, params)                  # saisie vierge normalisée
engine.example(tool, tab, params, variant=None)  # exemple du prototype ; ETU : variant "bien" | "serv"
engine.compute(tool, tab, hypotheses, finances, params)
# -> {"results": {...nombres...}, "rows": [[libellé, valeur, unité], ...], "report": [blocs...]}
```

`params` est le jeu de paramètres de référence actif (§ 5) ; `None` vaut les valeurs des calculateurs v2026.10. `finances = {"r": 12, "g": 4, "gl": 4, "pay": "USD"|"CDF_fixe"|"CDF_indexe", "dep": 15}` (taux en % par an) : `g` est l'inflation des coûts importés gᵢ, `gl` celle des coûts locaux gₗ ; **sans `gl`** (versions enregistrées avant le pack v3.1, appel d'API qui ne l'envoie pas) on reprend `g`, ce qui redonne l'inflation unique d'avant. Le taux de change n'intervient jamais dans le calcul.

### Forme normalisée des hypothèses

Toujours `{"settings": {...scalaires...}, <matrices>}` :

| Onglet | `settings` | Matrices |
|---|---|---|
| DO `equip` | objet, filiere, client, horizon, arret, attente, coef | `offers` : 3 × (nom, origine, ivp, local, prix, fret, droits, dedouan, pertes, install, form, delai, acompte, change, maint, pieces, energie, garantie, pannes, sav, rep, appro, rprob, rmont, dprob, dmont, vie, resid, demant) |
| PME `equip` | pme, arsp, client, ref, objet, ivp, local, horizon, arret, attente, coef | `offers` : [votre offre, offre importée] × (prix, init, maint, pieces, autres, pannes, sav, rep, appro, delai, acompte, pertes, change, dprob, dmont) |
| `intrant` | nom, unite, fob, ploc, f1…f10, fu1, fu3, r1…r4, u, q0, r, vm, dur | — |
| `service` | objet, nature, client, arret, attente, interne, livr, coef, u, ans | `offers` : 2 × (nom, origine, ivp, local, jh, tj, forfait, interv, voy, billet, tloc, visa, jsite, sejour, secu, ret, brut, fb, chg, ac, delai, duree, urg, arrh, sup, rep, rappel, rprob, rmont, dprob, dmont) |
| `imp` | nom, unite, client, fob, vol, fobp, struct, res, prix, rot, taux, u, ans | `costs` : [client, PME] × (f1…f10, u1, u3) ; `stages` : [aujourd'hui, étape 2, étape 3] × (act, an, part, emp, sal, f, r, e) |
| `etu` | ent, verrou, unite, nat, fob, vol, tcod, f1…f10, fu1, fu3, h, ret, fb, ac, rep, mob, att, sup, rap, rk, u, trl, pv, c0, q0, r, part, dur, emp, sal, f, rr, e, bud, rdur, labo, port, enc | — |

Dans les onglets Équipement, le taux d'actualisation et l'inflation sont ceux des paramètres financiers communs (le prototype synchronisait `s_taux`/`s_infl` avec le panneau commun ; `s_infl` correspond à gᵢ). Depuis la v2026.10, l'onglet Service n'a plus de `taux` propre : le coût de l'acompte utilise le taux d'actualisation commun (une clé `taux` encore présente dans une ancienne saisie est ignorée).

---

## 2. Conventions numériques (parité avec JavaScript)

- **Saisie** : chaque valeur passe par l'équivalent de `n(v) = parseFloat(String(v).replace(",", "."))`, 0 si le résultat n'est pas fini (virgule décimale acceptée, texte illisible → 0, préfixe numérique lu : `"3abc"` → 3). Clés inconnues ignorées, clés absentes reprises de la saisie vierge, listes déroulantes ramenées à leur valeur par défaut si la valeur n'existe pas, textes tronqués à 300 caractères.
- **Calcul** en doubles IEEE-754 (flottants Python = `Number` JavaScript) avec **le même ordre des opérations** que les prototypes : les 647 valeurs numériques des fixtures sont identiques au bit près.
- Les opérations qui ne lèvent jamais d'erreur en JavaScript (division par zéro, puissance hors domaine) rendent `Infinity`/`NaN` ; en sortie, ces valeurs deviennent `null` (JSON strict).
- `Math.round` (demis vers +∞, `-0` conservé) et `Intl.NumberFormat("fr-FR")` (espace fine insécable U+202F, virgule décimale, arrondi « demi éloigné de zéro » sur l'écriture décimale la plus courte, `-0` affiché) sont reproduits : les phrases produites sont identiques à celles des prototypes.
- **Garde-fou serveur** : toute durée qui pilote une boucle (horizon, durée de contrat, commande ferme) est bornée à 100 ans ; les paramètres financiers sont bornés par l'API (r et g de 0 à 80 %, dépréciation de 0 à 200 %).

---

## 3. Formules par onglet

### 3.1 Moteur commun (`finance.py` ← bloc `GCL:moteur`)

- `pv(A, n, g?)` = Σₜ₌₁…⌈n⌉ A × wₜ × (1+g)^(t−1) / (1+r)^t, wₜ = min(1, n − (t−1)) — versements en fin d'année, dernière année au prorata ; g = gᵢ par défaut, gₗ quand l'appelant le passe (`rates(finances)["gl"]`).
- `pv0(A, n, g?)` = Σₜ₌₀…⌈n⌉−1 A × wₜ × (1+g)^t / (1+r)^t — versements en début d'année.
- gₗ s'applique à l'offre locale : fournisseur local (RDC) en Équipement DO, offre de la PME en Équipement PME, prestataire local en Service (contrat pluriannuel), coût de l'offre locale en Intrant et prix local en fiche ETU ; gᵢ à tout le reste (offres importées, PME importatrice).
- `cdf_loss(R, n)` = Σ R × wₜ × (1 − (1+d)^(−t)) / (1+r)^t, seulement si l'offre locale est payée en CDF à prix fixe et d > 0.
- `fin_note`, `cdf_advice` : textes du prototype (avertissement de change si perte > 0).

### 3.2 Équipement, donneur d'ordre (`equip_do.py` ← `compute()`/`render()` du script principal)

N = max(1, arrondi(horizon)). Pour chaque offre dont le prix est > 0 :
- coûts initiaux : prix ; importation = fret + prix × droits + dédouanement + installation + formation + prix × pertes ;
- risques ponctuels = prix × change + p(défaillance) × coût ; attente = délai × coût d'une semaine ; acompte = prix × acompte × r × délai / 52 ;
- chaque année t, facteur fₜ = (1+g)^(t−1)/(1+r)^t : maintenance + pièces (hors garantie), énergie, arrêts = pannes × (SAV + réparation) × coût horaire, stock = pièces × délai d'appro / 365 × r, non-conformité = p × montant ; renouvellement tous les `vie` ans (t < N) ;
- démantèlement actualisé ; **TCO = Σ postes − valeur résiduelle actualisée** ; TCO évalué IVP = TCO × (1 − IVP/100 × coef/100) ; valeur locale = (TCO hors résiduel) × part RDC.
- g = gₗ pour une offre « Fournisseur local (RDC) », gᵢ sinon (y compris pour le renouvellement).
- Rapport : verdict, barres empilées, indicateurs, tableau détaillé, **analyse de sensibilité** (9 scénarios recalculés, dont « Inflation des coûts importés doublée » qui ne touche que gᵢ) suivie de la phrase « Résultat robuste / Résultat fragile : le classement s'inverse dans n scénarios (…) », avertissement de change pour un fournisseur local payé en CDF à prix fixe (perte sur maintenance + pièces, sur N ans), courbe des coûts cumulés.

### 3.3 Équipement, PME (`equip_pme.py`)

Formules simplifiées du prototype PME (l'offre de la PME indexée sur gₗ, l'offre importée sur gᵢ) : init en un seul montant ; poste « délais » = délai × attente + acompte × r × délai / 52 + prix × pertes + prix × change + p × coût de défaillance ; postes annuels (maintenance + pièces + autres), arrêts, stock, actualisés sur N ans ; pas de valeur résiduelle ni de garantie. Argumentaire « D'où vient la différence » trié par impact. Note interne (v2026.10) : résultat robuste ou fragile sur 8 scénarios de sensibilité, et perte de change actualisée sur maintenance + pièces si paiement en CDF à prix fixe.

### 3.4 Intrant ou fourniture récurrente (`intrant.py` ← bloc `GCL:intrant`)

- TCO_import = P_FOB × (1 + Σ fᵢ) ; le fret saisi en USD par unité remplace f1/f3.
- TCO_local = P_local × (1 + Σ rᵢ) ; filtre satisfait si TCO_local ≤ TCO_import ; fourchette ± incertitude u (bas : surcoûts × (1−u), haut : × (1+u)) ; robuste si TCO_local haut ≤ TCO_import bas.
- Prix local maximal acceptable P_max = TCO_import / (1 + Σ rᵢ).
- Commande ferme : économie actualisée `pv(12 × vm × TCO_import, durée/12, gᵢ) − pv(12 × vm × TCO_local, durée/12, gₗ)` (v2026.10 ; avant : `pv(12 × vm × (TCO_import − TCO_local))`), perte de change `cdf_loss`.
- Point de contrôle à mi-parcours (filtre non satisfait, vm > 0) : mois m = max(1, arrondi(durée/2)), coût attendu C(q₀ + vm × m).
- Aide au calcul de f₂ (`results.dutyBandF2`, boutons « f₂ : droit 5/10/20 % » décrits par `schema.resultPresets`) : f₂ = arrondi au dixième de (droit + 6,08) × (1 + f₁) + 1,5, avec f₁ = fret USD / FOB s'il est saisi (note méthodologique 6.2 bis).
- Courbe de Wright : b = −log₂(taux), C₁ = P_local × q₀^b, Q* = (C₁/P_max)^(1/b), coût d'apprentissage = C₁/(1−b) × (Q*^(1−b) − q₀^(1−b)) − P_max × (Q* − q₀), mois de rupture = ⌈(Q* − q₀)/vm⌉.

### 3.5 Service ou consultance (`service.py` ← bloc `GCL:service`)

TCO_service = H × (1 + Σ gᵢ) + M : H = jours-homme × tarif + forfait ; gᵢ = retenue en brut H × t/(1−t) si prise en charge par le client, frais bancaires, change, reprises, coût de l'acompte (acompte × taux × (délai + durée)/52) ; M = mobilisation, séjour, attente, arrêts, supervision, rappels, non-conformité, défaillance. Coût de l'acompte = H × acompte × r (taux commun) × (délai + durée)/52. Coût par livrable, TCO évalué IVP, robustesse (coûts cachés ± u), `pv0` sur la durée du contrat si > 1 an (gₗ pour le prestataire local, gᵢ sinon), perte de change du prestataire local. Le drapeau PME ne change que les intitulés (« Votre offre / Offre concurrente ») et l'argumentaire.

### 3.6 PME importatrice (`importer.py`)

TCO_direct = P_FOB × (1 + Σ fᵢ client) ; C_PME = P_FOB,PME × (1 + Σ fᵢ PME) × (1 + structure) × (1 + taux × jours/365) ; P_max = TCO_direct / (1 + surcoûts résiduels) ; prix proposé = (C_PME + P_max)/2 ; robustesse avec incertitude ; valeurs actualisées sur le contrat ; IVP opérationnel de chaque étape = (emplois × salaire × 12)/CA + (F + R + E)/100, comparé au seuil ; indicateur hors fiscalité (sans F) affiché à côté (`ivpExcludingTax`).

### 3.7 Fiche de viabilité étudiants-chercheurs (`viability.py`)

Bien : TCO = P_FOB × (1 + Σ fᵢ) + fret USD ; service : TCO = H × (1 + t/(1−t) + fb + ac + rep) + M ; ou TCO communiqué par l'entreprise. Prix avec décote P × (1 + rk) ; prix maximal TCO/(1+rk) ; Wright sur le coût de production (volume Qᵣ où le coût passe sous le prix, mois de rentabilité, pertes de démarrage) ; CF = prix × volume de la commande ferme ; IVP = (emplois × salaire × durée)/CF + F + R + E, plus l'indicateur complémentaire hors fiscalité (S + R + E)/CF ; économies et délai de remboursement du budget de recherche ; économie actualisée = pv(TCO × vol × part, gᵢ) − pv(P × (1 + rk) × vol × part, gₗ) ; point de contrôle à mi-parcours ; aide au calcul de f₂ ; quatre conditions.

---

## 4. Rapport : blocs d'affichage communs (front et PDF)

`report` est une liste de blocs, sans HTML, rendue génériquement par le front et par le PDF :

| Bloc | Champs |
|---|---|
| `heading` | `text` |
| `verdict` | `tone` (`ok` \| `ko` \| `neutral`), `text` |
| `paragraph` | `text`, `tone?` |
| `formula` | `text` (texte brut : indices Unicode d'une lettre — fᵢ, rᵢ, gᵢ, C₁, Qᵣ — et notation `TCO_import`, `P_FOB`, `P_max` pour les indices longs) |
| `kpis` | `items: [{label, value (nombre), unit, tone?}]` — `unit` : `USD`, `h`, `mois`, `unités`… |
| `table` | `columns: [texte]`, `rows: [[texte déjà mis en forme]]` |
| `list` | `items: [texte]` |
| `stacked-bars` | `title?`, `categories: [{key, label, color}]`, `series: [{label, sublabel?, values: {key: nombre}, total, note?, highlight?}]` |
| `line-chart` | `xLabel`, `yLabel`, `lines: [{label, points: [[x, y]], style: solid\|dashed, color}]`, `markers: [{x, label}]`, `bands: [{from, to, label}]` |
| `gauge` | `label`, `value`, `threshold`, `max?` (échelle commune à plusieurs jauges), `segments: [{label, value, color}]` |
| `note` | `text` |

Couleurs (jetons) : `navy` #1F3864, `navy-2` #2F5597, `copper` #B4652F, `copper-2` #D9965F, `copper-3` #EBC29B, `malachite` #2E7D5B, `alert` #C00000, `violet` #6B4E9C, `slate` #5D6D7E, `blue` #2E74B5 (palette des prototypes). Onze postes de coût pour dix couleurs dans l'onglet Équipement DO : « Renouvellement » partage `navy` avec le prix d'achat et « Démantèlement » partage `slate` avec l'acompte.

`rows` reprend exactement les lignes de résultats du prototype (section RÉSULTATS de son export CSV) ; `results` expose des valeurs numériques détaillées (camelCase) propres à chaque onglet.

---

## 5. Paramètres de référence versionnés

Modèle `ReferenceParameterSet` (version unique, valeurs JSON, note, auteur, date, actif). La version 1 est amorcée par la migration `0003` avec les valeurs des premiers prototypes. La migration `0005` (pack v3.1, calculateurs v2026.10) publie une nouvelle version à partir du jeu actif, en ne changeant que les valeurs encore égales à celles des premiers prototypes (taux d'apprentissage par défaut 85 → 90 %, note de f7 sourcée) : une valeur republiée par l'administration est conservée, aucune version existante n'est modifiée. `engine.params.DEFAULT_PARAMS` porte les valeurs v2026.10. Une nouvelle version se publie par `POST /tco/parametres` (`tco:configure`) : elle devient active, les précédentes restent consultables et **ne sont jamais modifiées** (déclencheur PostgreSQL : seul l'état actif peut changer, suppression interdite).

| Clé (JSON) | Valeur v1 | Usage |
|---|---|---|
| `factors` f1…f10 | fourchettes 10–15, 15–20, 8–12, 4–6, 3–5, 2–4 (« repère Livre Blanc ») ; 1–3, 1–2, 1–3, 0–3 (« repère indicatif GCL ») ; libellés et notes | aides de saisie, préréglage « milieu des fourchettes » |
| `localRisks` r1…r4 | 1–4, 1–3, 0–3, 1–4 (« repère indicatif GCL ») | idem |
| `ivpThreshold` | 0,65 | verdicts IVP (ETU, PME importatrice) |
| `ivpBonusCoefficient` | 20 | coefficient `coef` par défaut |
| `nonResidentWithholding` | 14 | retenue des exemples Service et ETU, aides de saisie |
| `defaultUncertainty` | 25 | incertitude ± par défaut |
| `defaultLearningRate` | 85 (v1) → 90 (v2026.10) | taux d'apprentissage d'une **saisie vierge** (Intrant, ETU) ; les exemples gardent les 85 % des calculateurs |
| `etuRiskDiscount` | 3–8 | repère de décote de risque (ETU) |

Chaque `TcoVersion` enregistre le jeu utilisé (`parameter_set`, `params_version`) et les résultats calculés à ce moment : une version calculée avec la v1 continue d'afficher la v1 après publication d'une v2 ; les nouvelles versions utilisent le jeu actif.

---

## 6. Devise et taux de change

- `ExchangeRate` : date, taux (CDF pour 1 USD), source (`BCC_MANUAL` saisi par l'administration, `BCC_AUTO`), auteur. Saisie : `POST /tco/taux-change` (`tco:configure`).
- Une version saisie en CDF (`currency = "CDF"`) : les champs `monetary: true` du schéma sont divisés par le taux **avant** le calcul ; les hypothèses restent stockées telles que saisies ; les résultats sont en USD, la réponse porte `exchangeRate` pour l'affichage des équivalents CDF.
- Un taux est obligatoire (le plus récent par défaut) si la saisie est en CDF ou si l'offre locale est payée en CDF ; il est figé dans la version (valeur, date, source).
- Mise à jour automatique : tâche Celery `tco.tasks.refresh_bcc_rate` (beat toutes les 6 h), **sans effet tant que `TCO_BCC_RATE_URL` n'est pas configuré**. La BCC ne publie pas d'API documentée : on ne lit aucune page à l'aveugle. Pour l'activer : `TCO_BCC_RATE_URL` (HTTPS) et `TCO_BCC_RATE_PARSER` (fonction `parse(body) -> (date, Decimal)`, par défaut un JSON `{"date", "rate"}`). En cas d'échec ou de valeur hors 100–100 000, l'erreur est journalisée et le dernier taux reste en vigueur.

---

## 7. Dossiers, versions, empreinte, signature

- **Une sauvegarde = une nouvelle version** (`TcoVersion`), jamais de modification. Tables `tco_versions`, `tco_signatures`, `tco_comments`, `tco_reviews` en **ajout seul** imposé par la base (déclencheurs `BEFORE UPDATE OR DELETE`, migration `0002`).
- **Concurrence optimiste** : le client envoie `baseVersion` (numéro de la dernière version connue, 0 au départ) ; 409 `CONFLICT` avec `error.details.latestVersion` sinon (verrou de ligne sur le dossier).
- **Historique** : chaque version porte `changes` = `[{path, label, old, new}]` par rapport à la précédente (libellés du schéma, « libellé — colonne » pour les matrices ; paramètres financiers, devise et taux inclus). `GET /historique` les aplatit avec l'auteur et la date.
- **Empreinte** : SHA-256 du JSON canonique (clés triées, nombres écrits comme `JSON.stringify`, même `canon()` que le prototype, vérifié sur une empreinte calculée dans Chromium) de `{dossier, outil, onglet, version, hypotheses, finances, devise, tauxDeChange {valeur, date, source}, versionParametres, auteur, organisation}`. L'identifiant du dossier est ajouté à la liste demandée pour rendre l'empreinte unique (deux dossiers identiques n'ont pas la même empreinte, la vérification publique reste univoque).
- **Soumission** (`POST /soumettre`, `declaration: true`) : seule la dernière version ; l'empreinte est recalculée et comparée (409 et trace d'audit `tco.fingerprint_mismatch` si elle diffère) ; création de la `TcoSignature` (nom et organisation du signataire, déclaration, empreinte) ; dossier `SUBMITTED` (figé) ; notification `TCO_SUBMITTED` aux membres du Jury.
- **Jury Spécial** : commentaires (éventuellement sur une version et un champ), décision `REQUEST_CHANGES` (motif ≥ 10 caractères ; dossier `CHANGES_REQUESTED`, rouvert au porteur, `TCO_CHANGES_REQUESTED`) ou `ACCEPT` (`ACCEPTED`, `TCO_ACCEPTED`). Commentaires notifiés (`TCO_COMMENTED`).
- Journal d'audit : `tco.dossier_created`, `tco.version_saved`, `tco.version_submitted`, `tco.fingerprint_mismatch`, `tco.comment_added`, `tco.decision`, `tco.parameters_published`, `tco.exchange_rate_recorded`.

### Droits

| Qui | Voit | Écrit |
|---|---|---|
| Porteur (permission de l'outil) | ses dossiers | versions (brouillon, correction demandée), soumission, commentaires |
| Jury (`tco:review`) | dossiers soumis, en correction ou acceptés | commentaires, décision |
| Administration (`tco:read-all`, `tco:configure`) | dossiers soumis, en correction ou acceptés | paramètres, taux |
| Encadrement (`tco:read-supervised`) | dossiers rattachés à une candidature dont il est l'encadreur accepté ou membre du centre de recherche accepté (`access.supervised_dossier_ids`) | commentaires |

Un brouillon jamais soumis n'est visible que de son porteur (et de son encadrement). Hors périmètre : 404. Le rattachement à une candidature (`applicationId`) est réservé au titulaire de la candidature.

---

## 8. Routes (`/api/v1`, enveloppe `{"data": …}`, camelCase)

| Méthode et route | Rôle |
|---|---|
| `GET /tco/outils` | outils et onglets accessibles à l'appelant |
| `GET /tco/formulaires/{tool}/{tab}` | `{tool, tab, schema, blank, examples, financesDefault, paramsVersion}` |
| `POST /tco/calcul` | aperçu sans enregistrement `{tool, tab, hypotheses, finances, currency?, exchangeRateId?}` → `{results, rows, report, hypotheses, finances, currency, paramsVersion, exchangeRate}` ; limite propre 120/min |
| `GET /tco/dossiers?scope=own\|jury\|supervised&status=` | liste (200 au plus) |
| `POST /tco/dossiers` | `{tool, tab, title, applicationId?, hypotheses?, finances?, currency?, exchangeRateId?, note?, organisation?}` (crée la version 1 si `hypotheses`) |
| `GET /tco/dossiers/{id}` | dossier + dernière version complète + signatures + décisions + `canEdit/canSubmit/canComment/canDecide` |
| `GET/POST /tco/dossiers/{id}/versions` | liste ; nouvelle version `{baseVersion, hypotheses, finances, currency, exchangeRateId?, note?, organisation?}` |
| `GET /tco/dossiers/{id}/versions/{n}` | version figée complète |
| `GET /tco/dossiers/{id}/versions/{n}/export.csv` \| `export.pdf` | fichiers (pièce jointe) |
| `GET /tco/dossiers/{id}/historique` | modifications champ par champ |
| `POST /tco/dossiers/{id}/soumettre` | `{version, declaration: true}` |
| `GET/POST /tco/dossiers/{id}/commentaires` | `{body, version?, fieldPath?}` |
| `POST /tco/dossiers/{id}/decision` | `{decision: REQUEST_CHANGES\|ACCEPT, comment}` (`tco:review`) |
| `GET /tco/verification/{fingerprint}` | public, 60/min/IP : outil, onglet, version, signature, statut |
| `GET/POST /tco/parametres` | `tco:configure` |
| `GET /tco/taux-change` · `POST` | lecture : tout utilisateur authentifié ; saisie : `tco:configure` |

Le schéma de formulaire (`schema`) : `{tool, tab, toolLabel, tabLabel, title, intro, warning?, sections, presets, variants, financeFields}` ; section `{id, title, lead, kind: "fields"|"matrix", path, fields | (columns, groups: [{title, fields}]), visibleWhen?}` ; champ `{key, label, type: number|text|select, monetary, hint?, unit?, step?, min?, max?, options?: [{value, label}], range?: {lo, hi, source, note?}, placeholder?, visibleWhen?}` ; `visibleWhen = {field: "settings.nat", equals: "serv"}` ; préréglage `{id, label, hint?, path ("settings" ou "costs[0]"), values, visibleWhen?}`. Toutes les routes sont décrites dans le contrat OpenAPI (`/api/docs/openapi.json`, étiquettes « Calculateurs TCO »).

---

## 9. Exports

- **CSV** (structure de `exportCsv()` du prototype) : point-virgule, UTF-8 avec BOM, virgule décimale, CRLF. En-tête : Outil, Dossier, Version, Onglet, Saisi par, Organisation, Établi le, Empreinte SHA-256, Signature, Version des paramètres de référence, Devise de saisie, Taux de change (valeur, source, date) ; puis HYPOTHÈSES (libellés du schéma, « libellé — colonne » pour les matrices, unité), PARAMÈTRES FINANCIERS COMMUNS, RÉSULTATS (`rows`, arrondis au centime), mention finale. Les textes commençant par `=`, `+`, `-` ou `@` sont neutralisés (injection de formule Excel).
- **PDF** (reportlab, généré à la demande de façon synchrone : 65 à 75 ko, moins de 0,1 s une fois la police chargée ; le calcul lui-même prend 1 à 2 ms et sa réponse pèse 8 à 15 ko) : titre, outil et onglet, dossier, porteur et organisation, statut, version « n sur N », date, **empreinte complète**, signataire et date de signature ou « Version non signée » (bandeau), version des paramètres, taux de change, paramètres financiers ; blocs du rapport (verdicts, paragraphes, formules, indicateurs, tableaux, listes, barres empilées, courbes et jauges dessinées avec `reportlab.graphics`) ; hypothèses par section (une colonne par offre ou étape) ; QR code vers `APP_URL/tco/verification/<empreinte>` ; numéro de page et mention de responsabilité. Police DejaVu Sans embarquée (indices, Σ, ≤, −, ⚠).

---

## 10. Tests et fixtures dorées

`tco/tests/fixtures/prototype_golden.json` (81 cas, 905 lignes de résultats) est produit par `docs/tco/generer_fixtures.js` (Playwright, Chromium sans interface, aucun accès réseau) : chaque cas — outil, onglet, état natif du calculateur, paramètres financiers dont `gl` — est rejoué dans les calculateurs v2026.10 et l'on relève état, `rows()`, `GCL.fin()` et texte affiché ; la fixture sert elle-même d'entrée (`node docs/tco/generer_fixtures.js docs/tco/prototypes backend/tco/tests/fixtures/prototype_golden.json sortie.json`). Les 65 cas d'origine (« Charger l'exemple », puis variantes (paiement en CDF à prix fixe avec dépréciation de 15 à 25 %, contrat de service de 3 ans, filtre intrant non satisfait, résultat fragile, fret en USD, absence d'apprentissage, commande insuffisante, exemple ETU « service », TCO communiqué, IVP insuffisant, prix PME hors plafond ou sous le coût, etc.). Pour chacun : l'état du prototype, ses lignes de résultats (doubles exacts lus dans `rows()` de l'onglet) et le texte affiché. Cas ajoutés pour la v2026.10 : inflation locale distincte (`*-gl*`), sensibilité fragile en Équipement DO (`do-equip-fragile*`), coût de l'acompte au taux commun (`do-service-r20`), change en Équipement PME (`pme-equip-cdf`).

- **Résultats de référence du Programme** : `fixtures/ref_resultats_2026.10.json` (archive Sources_calculateurs_TCO_GCL) — le moteur reproduit au centime près les lignes RÉSULTATS des sept exports (`test_reference_results_2026_10`), et le test de contre-calcul du Programme (`fixtures/contre_calcul_2026_10.py.txt`, copie inchangée de `contre_calcul.py`, exécutée avec `python -I`) accepte les résultats du moteur : 28 contrôles conformes sur 28.

- `test_engine_parity.py` : les 647 valeurs numériques sont identiques (tolérance 1e-9 relative) et **chaque verdict et paragraphe produit par le moteur figure mot pour mot** dans le texte du prototype (327 phrases) ; valeurs de non-régression du cahier des charges.
- `test_engine.py` : conversions `n()`, format `Intl` fr-FR, arithmétique JavaScript, empreinte identique au prototype, fonctions financières, contrat des schémas et des blocs, saisies hostiles (aucune exception, JSON strict), conversion CDF, effet des paramètres.
- `test_api.py` : matrice de droits par rôle, concurrence 409, gel après soumission, signature et vérification d'empreinte, Jury (commentaires, correction, acceptation, notifications), encadrement, versions de paramètres, déclencheurs « ajout seul », CSV, PDF de chaque onglet, taux de change et tâche BCC.

Commande : `cd backend && DB_TEST_NAME=test_gcl_tco TEST_REDIS_DB=12 .venv/bin/python -m pytest tco --cov=tco`.

### Passage aux calculateurs v2026.10 (pack développeur v3.1)

Les trois fichiers livrés sont identiques à la construction de leurs sources (`build.py` + `src/`). Écarts avec les prototypes précédents :

- **Calcul** : inflation des coûts locaux gₗ (`finances.gl`) à côté de gᵢ ; économie actualisée Intrant et ETU recalculée avec gᵢ/gₗ ; Équipement DO et PME : offre locale indexée sur gₗ ; Service : acompte au taux commun (champ `taux` supprimé) et `pv0` avec gₗ/gᵢ ; taux d'apprentissage d'une saisie vierge 90 %.
- **Nouveaux éléments de rapport** : robustesse de la sensibilité (DO), note interne de sensibilité et de change (PME), avertissement de change du fournisseur local (DO), point de contrôle à mi-parcours (Intrant, ETU), IVP hors fiscalité (PME importatrice, ETU), aide au calcul de f₂.
- **Textes** : bandeau « Version 2026.10 — usage à titre indicatif » (repris sous la mention obligatoire à l'écran et dans le PDF), libellés d'inflation, coefficient IVP « préférence GCL, base légale à confirmer », retenue non-résident « 14 % du montant brut (PwC, avril 2026) » et conventions Belgique / Afrique du Sud, « législation sur la sous-traitance » au lieu de « Loi n° 26/017 », avertissement Deloitte (PME importatrice), repères de fret (Lobito, Kasumbalesa), composantes de f₂, note de f7. Les calculateurs écrivent encore « Jury Souverain » : le moteur et les fixtures gardent « Jury Spécial ».

### Terminologie « Jury Spécial » (dossier des contenus v1.8)

Le dossier des contenus v1.8 (Partie C) nomme le jury **« Jury Spécial »** ; l'ancienne appellation « Jury Souverain » a été
remplacée partout : textes du moteur (`intrant.py`, `viability.py`), libellé du statut `SUBMITTED` (« Soumis au Jury Spécial »,
migration `tco/0004`), déclaration de signature, notifications, PDF, interface (`/jury` reste l'adresse de l'espace) et
documentation. Les prototypes HTML de référence (`docs/tco/prototypes/`) ne sont pas modifiés : les fixtures dorées
(`prototype_golden.json`) ont reçu la même substitution, **volontairement**, dans les textes relevés (29 occurrences) ; les
valeurs numériques sont inchangées et la parité numérique reste stricte. Une régénération des fixtures depuis les prototypes doit
rejouer cette substitution.

---

## 10 bis. Règles d'intégration des calculateurs (dossier des contenus v1.8, Partie C)

- **Mention obligatoire** : « Outil indicatif — en attente de revue indépendante » (note méthodologique version 2026.10) est
  affichée en permanence sur chaque écran des calculateurs (liste et éditeur), en tête et en bandeau de chaque page du PDF, et en
  deuxième ligne du CSV (`Avertissement;…`), avec la ligne `Version de l'outil;2026.10` (`tco/exports.py`, `TOOL_VERSION`).
- **Exemples de démonstration** : les exemples des prototypes (raisons sociales et chiffres fictifs) ne sont servis par
  `GET /tco/formulaires/{outil}/{onglet}` que si `DEMO_FEATURES_ENABLED` est vrai (serveur de démonstration,
  `infra/vps-mono/release.sh`) ; sinon `examples` est vide et le bouton « Charger l'exemple » n'est pas proposé (le front
  vérifie aussi `demoFeaturesEnabled` de `GET /auth/me`). Les tests de parité utilisent toujours les exemples du moteur.
- **Pré-remplissage** (`tco/prefill.py`) : un dossier sans version expose `prefill`, saisie vierge complétée avec le profil —
  raison sociale, numéro ARSP et score IVP-PME validé (PME), client et filière (donneur d'ordre), entreprise, verrou, encadreur,
  laboratoire et porteur (fiche de viabilité rattachée à une candidature). Rien n'est enregistré avant la première version.
- **Dupliquer** : `POST /tco/dossiers/{id}/dupliquer` `{version, title}` crée un dossier dont la version 1 reprend la version
  choisie (porteur seulement). **Comparer** : `GET /tco/dossiers/{id}/comparer?a=1&b=2` renvoie les hypothèses différentes et
  les résultats clés des deux versions (onglet « Comparer deux versions »).
- **Partage** (`tco/sharing.py`, table `tco_shares`) : le porteur d'un argumentaire **PME** le partage avec un compte donneur
  d'ordre ou entreprise (`GET /tco/destinataires?q=` par raison sociale, `POST /tco/dossiers/{id}/partages`), puis le révoque
  (`POST …/partages/{partage}/revocation`) ; partage et révocation sont journalisés (`tco.shared`, `tco.share_revoked`). Le
  destinataire voit le dossier dans `scope=shared` (section « Argumentaires partagés par des PME »), le lit et le commente
  (qualité « Donneur d'ordre destinataire »), sans pouvoir le modifier ; sans partage, il n'y a pas accès (404).
- **Rapport rangé dans « Mes documents »** : quand le Jury Spécial accepte un dossier, le rapport de la version acceptée est
  délivré comme document officiel `RAPPORT_TCO` au porteur (numéro `GCL-TCO-…`, code de vérification), avec l'empreinte et la
  version de l'outil (`documents/official.py`, `issue_tco_report`) ; son PDF est la page de garde du document officiel suivie
  du rapport complet de la version.
- **Détenteurs de technologies** : le rôle `TECH_HOLDER` utilise le calculateur du donneur d'ordre (`tco:use-do`) pour simuler
  une production locale sous licence (`/detenteur/tco`).

---

## 11. Écarts et anomalies relevés dans les prototypes

La parité est conservée (aucune formule n'a été « corrigée ») ; ces points sont à arbitrer par le Programme :

1. **Onglet Équipement DO — taux de l'exemple** : « Charger l'exemple » remet `taux = 12` et `infl = 4` dans l'onglet sans les répercuter dans le panneau commun : si l'utilisateur avait modifié le taux commun, l'onglet calcule avec 12 % tandis que le panneau affiche autre chose. Le moteur prend toujours les paramètres financiers communs (incohérence supprimée, valeurs identiques avec l'exemple).
2. **Onglet Service — deux taux d'actualisation** : le coût de l'acompte utilise le `taux` propre à l'onglet, l'actualisation pluriannuelle (`pv0`) celui du panneau commun. Conservé.
3. **ETU, mode service avec TCO communiqué** : la formule affiche « TCO_import communiqué par l'entreprise » et l'avertissement de fragilité parle du « coût réel de l'importé », même pour un prestataire de service. Libellés conservés.
4. **Équipement DO — garantie** (toujours présent en v2026.10) : les pièces de rechange sont exclues pendant la garantie, mais le coût du stock de pièces (`stk`) reste compté ces années-là.
5. **Exemple ETU « bien »** : f7 à f10 sont absents de l'exemple (donc à 0) ; le TCO de 3 648 USD/t n'utilise que f1 à f6.
6. **Équipement PME** : modèle simplifié par rapport au DO (pas de valeur résiduelle, de garantie, de renouvellement ni de démantèlement) : une même offre n'a pas le même TCO dans les deux outils (exemple : 1 043 887 USD côté PME contre 1 041 361 USD côté DO pour l'atelier A).
7. **Seuil IVP 0,65 codé en dur** dans plusieurs textes des prototypes : il vient désormais du jeu de paramètres.
8. **Onze postes, dix couleurs** dans la décomposition de l'onglet Équipement DO (voir § 4).

## 12. Points à valider juridiquement

- **Retenue sur prestataire non-résident ≈ 14 %** (DGI) : taux et assiette (calcul en brut H × t/(1−t) quand le client prend la retenue à sa charge).
- **Loi n° 26/017** : éligibilité à la sous-traitance des activités de revente d'importé (onglet PME importatrice) et réservation des prestations aux entreprises éligibles (onglet Service) ; avis de l'ARSP.
- **Repères indicatifs GCL** f7 à f10 et r1 à r4 : fourchettes non issues du Livre Blanc, à confirmer ou à sourcer.
- **Règle P_local ≤ TCO_import** : doctrine du Livre Blanc GCL (chapitre 9 bis), non norme légale ; seuil IVP 0,65 et coefficient de bonification de 20 % de la grille IVP-PME.
- **Loi n° 26/031 du 6 août 2026** citée comme base légale du volet recherche (fiche ETU).
