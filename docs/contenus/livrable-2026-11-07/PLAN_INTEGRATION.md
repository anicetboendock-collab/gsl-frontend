# Plan d'intégration — Livrable du 7 novembre 2026 (sujets, routage, validation)

Documents traités : GCL-SPEC-DASH-2026-01 (document directeur, « doc 1 »), GCL-SPEC-VAL-2026-01 (« doc 2 »),
GCL-VAL-CDC-2026-01 (« doc 3 »), données `4_Donnees_Sujets_GCL_464.json/.csv`, recueils 5 et 6 (PDF),
tableau de suivi `7_Tableau_Suivi_Validation_Cahiers_des_Charges_GCL.xlsx`.

Consigne du client : « intégrer tout ce qui est demandé sans casser les choses ». Échéance : 20 novembre 2026
(nous sommes le 8 novembre : 9 jours ouvrés).

Ce plan ne modifie rien : il a été établi par lecture du code (`backend/`, `src/`) et des données.

---

## 0. Synthèse

| Question | Réponse |
|---|---|
| Un « sujet » est-il une problématique (`Problem`) ? | **Non.** C'est un objet distinct : un cahier des charges rédigé par le Programme, sans entreprise propriétaire, avec un cycle de validation, d'ouverture et de financement propre. La problématique (verrou) reste ce qu'elle est : un besoin déposé par une entreprise ou une institution, qui peut **donner naissance** à un sujet ou lui être **rapprochée**. |
| Approche retenue | **Option B : nouvelle application Django `sujets`**, modèle `Sujet` unique (identifié par son code), liens facultatifs vers `Guichet`, `Problem`, `Application`, `FollowUp`. Aucune colonne retirée ni modifiée dans les tables existantes ; seulement des clés étrangères **nullables** ajoutées à `applications` et `followups`. |
| Routage | Un **filtre déterministe** (visibilité) calculé dans `sujets/routing.py` à partir des clés de routage du sujet et du profil déclaré ; le moteur de `matching` ne fait que **classer** à l'intérieur de l'ensemble visible. |
| Vocabulaire | **Un seul référentiel** : `matching/domains.py`, étendu (mots-clés et 3 domaines ajoutés en fin de liste), plus deux tables de correspondance (`FILIERE_DOMAINS`, `SECTEUR_GUICHETS`). |
| Guichets | Les 13 codes du JSON correspondent aux 12 guichets (`GCL-` + code) **sauf `TRANSVERSAL` (40 sujets)**, sans guichet en base. Le guichet DSEC (16 sujets) est « sensible » : aucune candidature ni problématique en ligne aujourd'hui. Deux décisions client nécessaires. |
| Livraison | 5 lots (0 à 4) : un lot 0 de fondations, puis quatre sous-lots menés en parallèle par 4 agents ; 26 à 28 jours-développeur ; tenable au 20 novembre **si** les questions Q1, Q2, Q3, Q4 et Q11 sont tranchées au plus tard le 11 novembre. |

---

## 1. Constat sur le livrable

### 1.1 Données (JSON, source de vérité)

- 464 sujets, codes tous uniques, métadonnées `reference = GCL-SPEC-VAL-2026-01`, `version = 1.0`, `nb_sujets = 464`.
- Deux familles de cahiers, **champs disjoints** :

| Famille | Nombre | Champs du cahier | `filiere` |
|---|---|---|---|
| `recueil = "Recueil des 179 sujets"` (sic : le PDF et le xlsx disent 189) | 189 | `verrou`, `specifications`, `criteres_trl`, `nomenclature_bom`, `protocole_essai` | renseignée (13 filières) |
| `recueil = "Recueil complémentaire (275 sujets)"` | 275 | `problematique`, `livrable`, `methode_terrain` | `null` |

- Champs communs : `code`, `titre`, `recueil`, `cahier_detaille_lot5` (20 vrais : MPE-TEX-02, 04, 05, 08, 11 à 16 ; MPE-LOG-03, 11 à 19), `province` (387 « Toutes provinces », 77 provinciaux sur 26 provinces), `nature` (272 prototype ou pilote, 192 étude), `profil_candidats` (texte), `guichet`, `guichet_nom`, `niveau`, `apport_incubateur_usd`, `porteurs_code`, `porteurs_admis`, `statut_validation` (464 `A_VALIDER`), `statut_financement` (464 `FINANCE_ET_OUVERT_DES_VALIDATION`).
- Cohérence parfaite niveau / porteurs / apport : léger = ETUDIANTS = 20 000 (197) ; moyen = MIXTE = 30 000 (218) ; lourd = ENTREPRISES_PRIORITAIRES = 50 000 (49). Apport total si tout est validé : **12 930 000 USD**.
- Répartition par guichet : GIC 71, RAIT 70, MVCS 58, CEIDA 53, TRANSVERSAL 40, BLAS 33, HCRC 32, SECE 29, DFIC 27, DSEC 16, HGTT 16, SMAP 13, ATRC 6.
- `profil_candidats` est structuré par convention : « disciplines : … ; niveau [d'études] : … ; [âge :] moins de 40 ans … ». Les disciplines sont extractibles par expression régulière sur 464/464 sujets ; 193 libellés distincts. Six formulations seulement du niveau :

| Formulation du niveau | Sujets | Niveaux admis normalisés |
|---|---|---|
| master (M1 ou M2) ou dernière année d'ingénieur civil, ou doctorant | 199 | M1, M2, ING5, DOCTORANT |
| étudiant de master 2 ou dernière année d'ingénieur civil (bac + 5), doctorant, ou chercheur indépendant de niveau équivalent | 130 | M2, ING5, DOCTORANT, CHERCHEUR |
| équipe conduite par un doctorant ou un post-doctorant, avec des M2 ou ingénieurs (bac + 5), portée par une MPME, en co-incubation ou Co-Research | 46 | DOCTORANT, POSTDOC (chef d'équipe) ; M2, ING5 (membres) |
| master 2, doctorant ou post-doctorant | 38 | M2, DOCTORANT, POSTDOC |
| identique à la 1re + « ouvert aussi à la licence lorsque ce niveau sera ouvert » | 38 | M1, M2, ING5, DOCTORANT (+ LICENCE derrière un paramètre) |
| étudiant de master 1 ou de master 2, ou dernière année d'ingénieur civil | 13 | M1, M2, ING5 |

### 1.2 Recueils PDF : où est le texte du cahier ?

Extraction `pdftotext` des deux recueils (127 et 128 pages) : chaque cahier y figure sous la forme
« CODE : Titre » suivi de puces reprenant **exactement** les champs du JSON (verrou, spécifications, critères TRL 5/6,
nomenclature, protocole, profil, guichet et niveau, porteurs, statut). Comparaison automatique : les 464 codes
sont retrouvés dans les PDF (page localisable pour chacun), les textes du JSON s'y retrouvent (3 écarts mineurs
de césure), et le guichet du PDF est identique à celui du JSON pour tous les sujets.

Conséquence : **le JSON contient l'intégralité du contenu par sujet** ; les PDF n'apportent que le cadre
directeur commun (chapitre 1 du recueil 189 : principes, TRL 5/6, dossier d'industrialisation, règles par niveau,
participation indicative des MPME ; partie I du recueil 275). La fiche est donc **rendue à partir du JSON** ;
le PDF du recueil est servi en téléchargement, avec le numéro de page du sujet (calculé à l'import).

**Manque** : le « Lot 5 détaillé » (cahiers complets des 20 sujets `cahier_detaille_lot5 = true`, « à joindre en PDF
à la fiche », doc 2 annexe A) **n'est pas dans le paquet** (Q8).

### 1.3 Tableau de suivi (xlsx)

Feuille « Suivi des validations », ligne 3 d'en-têtes, ligne 4 d'exemple, 464 lignes (mêmes codes que le JSON,
mêmes guichets) ; 20 colonnes :

| Col. | En-tête | Origine dans la plateforme |
|---|---|---|
| A–H | Code, Sujet, Recueil, Guichet, Province, Niveau, Apport (USD), Financement | `Sujet` (import) |
| I | Acheteurs à consulter | **absent du JSON** ; 13 valeurs, une par guichet (ex. MVCS : « sociétés minières, usines de traitement, sous-traitants miniers ») → table `ACHETEURS_PAR_GUICHET` |
| J | Entreprises consultées | invitations envoyées (campagnes) |
| K, L | Date d'envoi, Date de réponse | première invitation, première validation reçue |
| M | Statut de validation (liste : Validé, Validé avec modifications, Validé par le Programme, Non confirmé, À valider) | statut calculé (voir §4.1, correspondance) |
| N | Modifications demandées | dernière validation « avec modifications » (bloc B, q. 5) |
| O | Lettre d'intérêt (Oui/Non) | `LettreInteret` signée |
| P | Engagement obtenu | bloc E, q. 14 (cases cochées) |
| Q | Observations | note libre du responsable |
| R | Porteurs admis | `Sujet` |
| S | Porteur retenu (liste : Étudiants-chercheurs, Binôme entreprise-étudiant, MPME, Start-up, Co-incubation, Co-Research & Tech Transfer) | attribution |
| T | Participation de l'entreprise (USD) | candidature entreprise, champ masqué |

Feuille « Synthèse » : comptage par statut, part « validé par le Programme » (dénominateur = **sujets validés**),
lettres d'intérêt, tableau par guichet (cahiers, validés, apport engagé, apport si tout validé), sujets portés par
une entreprise, participation convenue. Ces formules sont à reproduire en indicateurs et dans l'export.

### 1.4 Incohérences internes du livrable (à signaler au client)

| Point | Doc 1 | Doc 2 | Doc 3 | Données |
|---|---|---|---|---|
| Nombre de sujets | 464 (189 + 275) | 445 (170 + 275), scénario de recette n° 1 « 445 » | 438 | 464 ; champ `recueil` « 179 sujets » ; xlsx « 189 » |
| Validations nécessaires | entreprise **et** institution si requis (double validation) | **une seule** validation vérifiée suffit (entreprise **ou** institution) | idem doc 2 | aucun indicateur « institution requise » |
| Plafond « validé par le Programme » | — | 20 % des sujets **financés** | 20 % des sujets financés | xlsx : 20 % des sujets **validés** |
| État initial | « Proposé », puis publication par l'administrateur | `A_VALIDER` dès l'import, publié | publication au lancement | `A_VALIDER` |

Arbitrage proposé (doc 1 est directeur) : voir §4 et §8.

---

## 2. Correspondance des concepts et approche recommandée

### 2.1 Ce que fait la plateforme aujourd'hui

- `problems.Problem` : problématique **d'une entreprise** (`company` FK **non nulle**, `PROTECT`), guichet obligatoire,
  statuts de modération `DRAFT / SUBMITTED / UNDER_REVIEW / PUBLISHED / CLOSED / REJECTED`, confidentialité,
  anonymat (charte des verrous, engagements et journal d'accès à l'identité), case « institution publique ».
  Consommateurs : catalogue public `/verrous`, catalogues des espaces (étudiant, professeur, centre), candidatures
  (`Application.problem`), suivi (`FollowUp.problem`), matching (`problem_profiles`), indicateurs du tableau de bord
  Institutions (« SES verrous »), notifications `NEW_PROBLEM`.
- `applications.Application` : candidature d'un étudiant ou chercheur à un **guichet** (obligatoire), facultativement
  à une problématique ; accords de l'encadreur et du centre (`ApplicationEndorsement`) ; à la validation, ouverture
  d'un `FollowUp` (jalons, livrables, tranches payées par `finance`), puis Jury Spécial (`juries`).
- `guichets.Guichet` : 12 guichets exactement (`GCL-MVCS` … `GCL-DSEC`), `GCL-DSEC` `is_sensitive` (pas de dépôt en
  ligne, exclu des catalogues et agrégats). `GuichetResponsible` existe mais n'est utilisé nulle part ;
  `UserRoleAssignment.guichet` donne des portées par guichet (`auth.guichet_scopes`).
- `matching` : référentiel de 17 domaines (`domains.py`), table `GUICHET_DOMAINS`, moteur explicable recalculé à
  chaque lecture (aucune table de score).
- `finance` : conventions, lignes budgétaires versionnées, engagement de dépense refusé au-delà du disponible
  (`BUDGET_INSUFFICIENT`), routage des demandes de paiement par origine (`PaymentRoute`). **Aucune notion
  d'« enveloppe de l'exercice »** ni de règle « dans la limite des ressources » n'existe encore dans le code.

### 2.2 Options comparées

| Critère | A. Étendre `Problem` et importer les 464 comme problématiques | B. Nouveau modèle `Sujet` (app `sujets`), liens facultatifs | C. `Problem` + table annexe 1-1 `SujetDetails` |
|---|---|---|---|
| Entreprise propriétaire | Obligatoire en base : il faudrait une entreprise fictive « Programme » ou rendre `company` nullable (impact sur toutes les requêtes, l'anonymat, la charte, les indicateurs) | Sans objet (auteur facultatif, pour les sujets proposés) | Même problème que A |
| Statuts | Mélange modération et validation/financement dans un seul `status` ; risque de régression sur tous les filtres `PUBLISHED` | Statuts propres ; `Problem` inchangé | Deux statuts concurrents sur le même objet |
| Catalogues existants | 464 lignes déversées d'un coup dans `/verrous`, les catalogues des espaces, le matching, les compteurs Institutions et les notifications `NEW_PROBLEM` | Rien ne bouge tant que le module n'est pas ouvert | Comme A |
| Données de production | Migration de données sur une table vivante ; retour arrière délicat (lignes mêlées aux vrais verrous) | Tables neuves ; retour arrière = désactiver puis supprimer les tables neuves | Comme A |
| Non-duplication | Garantie | Garantie (un `Sujet` par code ; un verrou rapproché n'est pas recopié) | Garantie |
| Charge | Faible en apparence, forte en tests de non-régression | Moyenne, isolée | Moyenne + régressions de A |

**Recommandation : option B.** Elle est la seule qui laisse intacts les verrous, candidatures, jurys, matching et
suivis existants, tout en respectant « projeté, jamais dupliqué » : chaque espace lit **le même** `Sujet`.

### 2.3 Liens avec l'existant (tous additifs)

| Lien | Implémentation | Effet sur l'existant |
|---|---|---|
| Sujet → guichet | `Sujet.guichet` FK nullable vers `Guichet` + `Sujet.guichet_code` (texte, toujours renseigné, ex. `TRANSVERSAL`) | aucun |
| Verrou ↔ sujet (voie 2, scénario 13) | table `SujetProblemLink(sujet, problem, kind = RAPPROCHE | TRANSFORME, by, at)` | `problems` inchangé |
| Candidature → sujet | `Application.sujet` FK **nullable** + contrainte unique partielle (une candidature non rejetée par personne et par sujet) | colonne nulle pour toutes les candidatures existantes ; les candidatures libres et sur verrou continuent |
| Suivi → sujet | `FollowUp.sujet` FK nullable | idem |
| Engagement d'apport → finance | `ApportEngagement` dans `sujets`, lié à une `BudgetLine` (voir §4.5) | aucune écriture dans les tables financières existantes avant le paiement des tranches |

### 2.4 Migrations, compatibilité, retour arrière

- Migrations : `sujets/0001_initial` (tables neuves) ; `applications/00xx_application_sujet` et
  `followup/00xx_followup_sujet` (AddField nullable, sans défaut : instantané sous PostgreSQL 17, sans réécriture) ;
  aucune migration de données sur une table existante. L'import des 464 sujets est une **commande**, pas une migration.
- Drapeau `SUJETS_ENABLED` (paramètre d'environnement, défaut `False` en production tant que la recette n'est pas faite,
  sur le modèle de `OWNERSHIP_REGISTRY_ENABLED`) : il masque routes, entrées de menu et notifications.
- Retour arrière, dans l'ordre : (1) `SUJETS_ENABLED=false` (immédiat, rien de visible) ; (2) si nécessaire,
  `migrate applications <précédente>` et `migrate followup <précédente>` (suppression des colonnes nullables) puis
  `migrate sujets zero`. Avant (2) : sauvegarde `pg_dump` des tables `sujets_*`, car validations et lettres d'intérêt
  sont des **données de production** à conserver.
- Déploiement : rappel de la règle d'exploitation, aucune donnée applicative (stockage des documents) ne doit être
  synchronisée depuis le poste local ; toute commande `rsync --delete` passe d'abord par `--dry-run --itemize-changes`
  et `grep -i storage` vide, avec exclusion non ancrée `--exclude 'storage/'` et `--filter='protect storage/***'`.

---

## 3. Correspondance des champs

### 3.1 JSON → modèle `Sujet`

| Champ JSON | Modèle | Remarque |
|---|---|---|
| `code` | `Sujet.code` (unique, immuable) | clé d'upsert |
| `titre` | `CahierVersion.titre` | versionné |
| `recueil` | `Sujet.recueil` (`R189` / `R275`) + libellé d'origine conservé | le libellé « 179 » est corrigé à l'affichage (Q7) |
| `cahier_detaille_lot5` | `Sujet.lot5_detaille` + `Sujet.lot5_document` FK `documents.Document` (vide tant que le PDF n'est pas livré) | |
| `filiere` | `Sujet.filiere` (choix parmi 13, nullable) | |
| `guichet`, `guichet_nom` | `Sujet.guichet_code`, `Sujet.guichet` (FK si `GCL-<code>` existe) ; `guichet_nom` contrôlé à l'import, non stocké (le nom fait foi en base) | |
| `province` | `Sujet.province` (`""` = toutes provinces) | normalisé avec la liste des 26 provinces |
| `nature` | `Sujet.nature` (`ETUDE` / `PROTOTYPE_PILOTE`) | |
| `niveau` | `Sujet.niveau` (`LEGER` / `MOYEN` / `LOURD`) | |
| `apport_incubateur_usd` | `Sujet.apport_usd` | contrôlé contre le barème 20/30/50 000 |
| `porteurs_code`, `porteurs_admis` | `Sujet.porteurs_code` ; texte affiché dans `CahierVersion` | |
| `verrou`, `specifications`, `criteres_trl`, `nomenclature_bom`, `protocole_essai` | `CahierVersion` (champs du même nom) | recueil 189 |
| `problematique`, `livrable`, `methode_terrain` | `CahierVersion` (champs du même nom) | recueil 275 |
| `profil_candidats` | `CahierVersion.profil_candidats` (texte affiché) + champs dérivés `Sujet.disciplines` (liste), `Sujet.niveaux_admis` (liste normalisée, §1.1) | dérivés recalculés à chaque import |
| `statut_validation`, `statut_financement` | état initial seulement (`A_VALIDER`) ; jamais réécrit par un ré-import | |
| (calculé) | `Sujet.recueil_page` | page du sujet dans le PDF du recueil |

### 3.2 Les clés « à ajouter » (doc 1 §3) : saisies une seule fois

| Clé | Règle | Où elle vit |
|---|---|---|
| **Domaines de recherche** | dérivés : `FILIERE_DOMAINS[filiere]` ∪ `domains.infer(disciplines)` ; à défaut, `GUICHET_DOMAINS[guichet]` ; surcharge administrateur possible (`domaines_override`) | `Sujet.domaines` (calculé à l'import et à chaque modification de l'override) |
| **Compétences / services MPME** | dérivés : domaines du sujet ∪ secteur du guichet (`GUICHET_SERVICES`) ; surcharge administrateur | `Sujet.competences` |
| **Validation institutionnelle requise + institution** | déclarée par l'administrateur (`institution_requise` booléen, `institution_label`, `institutions` M2M vers les comptes INSTITUTION) ; **pré-remplissage proposé** à valider par le client : guichets HCRC, SMAP, DSEC et filières « Pharmacie, santé publique et biomédical », « Ingénierie de sécurité, défense » (71 sujets) ; mines et environnement (34 de plus) seulement si le client le confirme (Q2) | `Sujet` |
| **Responsable de suivi et validation** | dérivé du guichet : table `ResponsableGuichet(guichet_code unique, user)` ; surcharge par sujet possible (`responsable_override`) | `sujets` |
| **Partenaires associés** | déclarés : `SujetPartenaire(partner FK finance.Partner, portée = SUJET / GUICHET / FILIERE, valeur)` | `sujets` |
| **Acheteurs à consulter** (xlsx col. I) | dérivé du guichet : `ACHETEURS_PAR_GUICHET` (13 libellés du xlsx) | constante |

### 3.3 Un seul vocabulaire : extension de `matching/domains.py`

Test réalisé : `domains.infer()` appliqué aux disciplines des 464 sujets laisse **64 sujets sans aucun domaine** ;
85 libellés de disciplines ne sont reconnus par aucun domaine, dont « économie » et « gestion » (115 sujets chacun),
« géographie » et « communication ou lettres » (51), « urbanisme » (18), « statistique » (17), « génie textile » (15),
« mathématiques », « physique » (12), « mécatronique », « automatique », « télécommunications »…

Extension proposée (règles du module conservées : codes historiques intacts, ajouts en fin de liste) :

| Action | Détail |
|---|---|
| Mots-clés ajoutés à des domaines existants | `GESTION_FINANCE` : ECONOMIE, GESTION (mot entier), STATISTIQUE ; `SCIENCES_SOCIALES` : GEOGRAPHIE, COMMUNICATION, LETTRES, SCIENCES SOCIALES ; `GENIE_CIVIL` : URBANISME, GEOTECHNI, GENIE RURAL ; `TECHNOLOGIE` : MECATRONIQUE, AUTOMATIQUE, ROBOTIQUE, INSTRUMENTATION, TRAITEMENT DU SIGNAL, OPTIQUE, TELECOMMUNICATION ; `INFORMATIQUE` : CRYPTOGRAPHIE, SECURITE INFORMATIQUE ; `CHIMIE_ENVIRONNEMENT` : PLASTURGIE, POLYMERE, MATERIAUX, ELECTROCHIMIE ; `SANTE` : BIOMEDICAL, IMMUNOLOG, TOXICOLOG ; `ENVIRONNEMENT` : HYDROLOG, HYDROGEOLOG, GENIE SANITAIRE, EAU ; `AGRONOMIE` : AQUACULTURE, ZOOTECHNIE, PROTECTION DES CULTURES |
| Domaines ajoutés (en fin de liste, donc fiches existantes inchangées) | `TEXTILE_CUIR` (« Textile, cuir et EPI »), `LOGISTIQUE_TRANSPORT` (« Logistique et transport »), `SCIENCES_FONDAMENTALES` (« Mathématiques, physique, statistique ») |
| Nouvelle table | `FILIERE_DOMAINS` : les 13 filières → domaines (ex. « Mines, extraction et métallurgie » → INGENIERIE_MINES, CHIMIE_ENVIRONNEMENT ; « Bois… » → ENVIRONNEMENT, DESIGN_ARCHITECTURE ; « Logistique… » → LOGISTIQUE_TRANSPORT) |
| Nouvelle table | `SECTEUR_GUICHETS` : secteur de la fiche donneur d'ordres → guichets (MINES → MVCS ; BTP → CEIDA ; ENERGIE → GIC, RAIT ; AGRO_INDUSTRIE et PECHE_AQUACULTURE → RAIT ; SANTE → HCRC, BLAS, SMAP ; NUMERIQUE → DFIC ; AUTRE → tous) |
| `RELATED` | paires ajoutées : (TEXTILE_CUIR, CHIMIE_ENVIRONNEMENT), (LOGISTIQUE_TRANSPORT, GESTION_FINANCE), (SCIENCES_FONDAMENTALES, TECHNOLOGIE) |

Effet sur l'existant, **à signaler** : ajouter des mots-clés change le résultat de `infer()` pour les profils et
problématiques existants, donc les suggestions du matching (recalculées, non stockées). Aucune donnée n'est
modifiée ; les 13 tests de `matching/tests/test_matching.py` sont rejoués, et un test de non-régression vérifie
que les domaines des fiches existantes (codes stockés) restent lisibles. Les cases des fiches gagnent 3 options
en fin de liste (aucune fiche existante invalidée).

### 3.4 Guichets du JSON contre les 12 guichets de la plateforme

| Code JSON | Guichet en base | Sujets | Constat |
|---|---|---|---|
| MVCS, BLAS, GIC, RAIT, HGTT, CEIDA, DFIC, ATRC, HCRC, SMAP, SECE | `GCL-<code>`, noms identiques à `guichet_nom` | 408 | conforme |
| DSEC | `GCL-DSEC`, `is_sensitive = True` | 16 (11 moyens, 5 lourds) | **conflit** : la règle actuelle interdit tout dépôt et toute candidature en ligne et exclut le guichet des catalogues et agrégats (Q4) |
| TRANSVERSAL | **aucun** | 40 (39 légers, 1 moyen) | **écart** : `Application.guichet` et `FollowUp.guichet` sont obligatoires (Q3) |

Proposition par défaut (sans casser la règle « 12 guichets exactement ») : DSEC reste sensible (fiche publique avec
`special_provisions`, aucun bouton de validation ni de candidature en ligne, consolidation administrateur seulement) ;
pour TRANSVERSAL, l'administrateur rattache chaque sujet à un guichet de suivi (`Sujet.guichet` renseigné,
`guichet_code` conservé à `TRANSVERSAL` pour l'affichage et l'export) ; sans rattachement, le sujet reste
consultable et validable mais pas « candidatable ».

---

## 4. Routage par rôle (doc 1 §4 et §6)

Principe : `sujets/routing.py` expose `visible_sujets(auth)`, un **filtre en base** (QuerySet) sur les sujets
publiés, calculé à partir du profil déclaré. Le même `Sujet` apparaît dans tous les espaces qui satisfont leur règle.
Le matching (`matching.engine`, nouvelle fonction `score_sujet` réutilisant `domain_points`) ne fait que trier
l'ensemble visible et afficher « pourquoi » ; il ne retire ni n'ajoute aucun sujet. Chaque liste propose
« Élargir à tout le catalogue » (doc 2 §4.1) : la visibilité générale reste publique (fiche publique), le routage
détermine ce qui est **proposé par défaut** et les **actions** permises.

| Tableau de bord (espace) | Champs de profil existants | Manquants | Règle de correspondance | Interface |
|---|---|---|---|---|
| Étudiant (`/etudiant`, STUDENT) et chercheur (`/chercheur`, RESEARCHER) | fiche FE-GCL-ETUDIANT : `domaine`, `domaines_secondaires`, `filiere` (texte), `statut_academique` (LICENCE/MASTER/DOCTORAT/DIPLOME), `date_naissance` (KYU) ; `StudentProfile.level`, `program` ; `ResearcherProfile.grade`, `highest_degree`, `research_domains` | distinction M1/M2 et « dernière année d'ingénieur » (Q6) | `sujet.domaines ∩ domaines(profil) ≠ ∅` (repli : `infer(filiere, program, faculty)`) **et** niveau du profil ∈ `sujet.niveaux_admis` (MASTER → M1/M2/ING5 ; DOCTORAT → DOCTORANT ; chercheur post-doc → POSTDOC ; chercheur indépendant → CHERCHEUR ; LICENCE → aucun tant que le paramètre `LICENCE_OUVERTE` est faux) | nouvelle page « Sujets » dans l'espace (à côté de « Problématiques », inchangée) ; boutons [Suivre ce sujet], [Candidater] (si ouvert) |
| Professeur / encadreur (`/professeur`) | fiche FE-GCL-ENCADREUR : `domaine`, `domaines_secondaires`, `sous_specialite` ; `MentorProfile.expertise_areas` | aucun | `sujet.domaines ∩ domaines(profil) ≠ ∅` (repli `infer(sous_specialite)`) | page « Sujets » ; [Proposer d'encadrer] ; suivi de ses encadrés (existant) |
| Centre de recherche (`/centre-recherche`) | fiche FE-GCL-LABORATOIRE : `domaine` (un seul), `equipements` | « domaines déclarés » au pluriel : ajout d'un champ **facultatif** `domaines_secondaires` à la fiche laboratoire (aucune fiche existante invalidée) | `(FILIERE_DOMAINS[filiere] ∪ sujet.domaines) ∩ domaines(centre) ≠ ∅` | page « Sujets » ; [Porter / co-porter], [Proposer d'accueillir les essais] |
| MPME / start-up (`/tableau-de-bord/pme`, SME) | `arbitrage.EvaluatedEntity.sector`, `territory` ; aucune déclaration de services | **déclaration « Services et compétences »** (domaines, guichets, provinces, équipements, effectif, références) : nouveau modèle `ProfilCapacite` dans `sujets`, rempli une fois | `sujet.competences ∩ profil.competences ≠ ∅` ou `sujet.guichet ∈ profil.guichets` ; province : sujet « toutes provinces » ou province du sujet ∈ provinces déclarées ; par défaut moyens et lourds, légers avec la mention « entreprise d'accueil » | nouvelle page « Sujets pour votre entreprise » ; [Nous pouvons réaliser ce sujet], [Candidater], [Proposer d'accueillir le projet] |
| Donneur d'ordre (PRINCIPAL `/tableau-de-bord/donneur-ordre`, COMPANY `/entreprise`) | fiche FE-GCL-DONNEUR-ORDRES : `secteur` (choix), `siege` ; `CompanyProfile.sector` (texte) | niveau d'investissement envisagé et province structurée : ajout de deux champs **facultatifs** à la fiche (`niveaux_envisages`, `provinces`) ; défaut : tous | `sujet.guichet ∈ SECTEUR_GUICHETS[secteur]` (repli `infer(CompanyProfile.sector)`) et `sujet.niveau ∈ niveaux_envisages` et province compatible | nouvelle rubrique « Sujets à valider » ; « Mes validations et mes sujets » ; [Proposer mon sujet], [Décrire un problème] (= dépôt de verrou existant) |
| Institution (`/institution`) | `InstitutionClassification` (AUTORITE / ACHETEUR_PUBLIC) | domaine de compétence : déclaré une fois par l'administrateur (`PerimetreInstitution` : guichets, domaines) | `sujet.institution_requise` et (institution ∈ `sujet.institutions` ou périmètre ∩ guichet/domaines) ; en plus, comme valideur ordinaire (doc 2), les sujets de son périmètre | rubrique « Validations institutionnelles » (nouvelle) ; « Sujets à valider » commune avec les donneurs d'ordre |
| Guichet / transfert de technologie | portée `UserRoleAssignment.guichet` ; Guichet international (`technology:review`) | aucun | `sujet.guichet = guichet de l'utilisateur` ; colonnes nature, TRL visé (5/6, texte `criteres_trl`), état du suivi | nouvelle vue « Sujets du guichet » dans l'administration du guichet ; lien vers le suivi et le jury existants |
| Partenaire (`/partenaire`) | `finance.PartnerMember` → `Partner` | association aux sujets | `SujetPartenaire` couvrant le sujet, son guichet ou sa filière | page « Sujets associés » dans l'espace partenaire (à côté de « Opportunités ») |
| Administrateur | tous les rôles internes | responsable par guichet (`ResponsableGuichet`) | tous les sujets, regroupés par responsable | nouvelle section `/admin/sujets` (attention : `/admin/routage` existe déjà et concerne le routage des formulaires de contact ; ne pas réutiliser ce nom) |

Règles transversales : visibilité et action sont distinctes (`sujets/access.py` : `can_view`, `can_validate`,
`can_apply`, `can_carry`, `can_follow`), chaque action vérifiée côté serveur ; les données confidentielles
(blocs C et D, pièces de trésorerie, identité des valideurs anonymes, participation de l'entreprise) ne sortent
que vers le responsable du suivi, le comité technique et le coordonnateur.

---

## 5. Circuit de validation

### 5.1 États : un statut machine (doc 2), une phase affichée (doc 1)

`Sujet.statut` porte les codes de doc 2 ; `Sujet.publie` (booléen) porte la publication de doc 1 ; la phase
affichée en est déduite. Les statuts de `Problem` ne sont pas réutilisés (ce sont des statuts de modération).

| Code `Sujet.statut` (doc 2) | Phase doc 1 | Colonne M du xlsx | Correspondance avec l'existant |
|---|---|---|---|
| `A_VALIDER` et `publie = False` | Proposé | À valider | — |
| `A_VALIDER` et `publie = True` | Publié | À valider | — |
| `PROPOSE_ENTREPRISE` | Proposé (revue de recevabilité) | À valider | proche de `Problem` SUBMITTED/UNDER_REVIEW, sans lien technique |
| `VALIDATION_RECUE` | En validation | À valider | — |
| `A_MODIFIER` | En validation | Validé avec modifications | — |
| `VALIDE` | Validé | Validé (ou « avec modifications » si la validation retenue l'était) | — |
| `VALIDE_PROGRAMME` | Validé | Validé par le Programme | — |
| `NON_CONFIRME` | (non prévu par doc 1 : affiché « Non confirmé ») | Non confirmé | — |
| `OUVERT` | Financé et ouvert | (validé) | les candidatures (`Application.sujet`) deviennent possibles |
| `OUVERTURE_PROGRAMMEE` | Validé, ouverture sur l'exercice suivant | (validé) | — |
| `ATTRIBUE` | Porté | (validé) | candidature `VALIDATED` + convention signée (`FollowUp.convention_signed_at`) |
| `EN_COURS` | En cours / suivi | (validé) | `FollowUp.status` en cours |
| `TERMINE` | Soutenu / clôturé | (validé) | `FollowUp.outcome` publié après la décision et le procès-verbal du Jury Spécial (`juries.Decision`, `Minutes`) |

Les trois derniers statuts sont **calculés** à partir du suivi existant (signal ou tâche de synchronisation) :
le module de suivi n'est pas modifié, il est lu.

Transitions dans `sujets/workflow.py` (une seule fonction `transition(sujet, vers, auth, motif, version)`), toutes
écrites au journal d'audit (`core.audit.write_audit_log`, chaîné et non modifiable) et dans `SujetHistorique`
(ajout seul, déclencheur PostgreSQL comme les autres tables en ajout seul du projet).

### 5.2 Cahier des charges versionné

- `CahierVersion(sujet, numero "1.0", "1.1"…, champs du cahier, sha256 du contenu canonique, source = IMPORT /
  INCUBATEUR / AUTEUR, cree_par, cree_le, changements)` : **ajout seul**, jamais modifiée.
- `Sujet.version_courante` pointe la dernière version publiée.
- Toute validation référence `version` (FK `PROTECT`) et l'empreinte affichée au valideur ; elle est horodatée
  côté serveur. La page de validation affiche **le cahier entier** (verrou ou problématique, spécifications,
  critères TRL, nomenclature, protocole, livrable, méthode, profil, porteurs) : le bouton d'envoi n'est actif
  qu'après affichage de la version (identifiant de version renvoyé par le formulaire, refus 409 s'il n'est plus courant).
- « Validé avec modifications » : l'Incubateur crée la version 1.1 ; le valideur est invité à la confirmer ;
  sans réponse sous 7 jours, elle est réputée acceptée (tâche Celery beat, motif tracé « acceptation tacite »).

### 5.3 Formulaire du donneur d'ordre, conforme à doc 3

Modèle `Validation` : six blocs A à F, questions 1 à 15 de doc 3 §3 avec leurs choix exacts (fourchettes de coût :
moins de 50 000 / 50 000 à 500 000 / 500 000 à 5 millions / plus de 5 millions ; paiement : comptant / 30 / 60 /
90 jours ou plus / autre ; frein : qualité, prix, capacité et régularité, certification, délais, confiance, autre ;
engagements q. 14 : 7 cases), avis global obligatoire (Validé / Validé avec modifications / Non confirmé),
déclaration d'absence de conflit d'intérêts (obligatoire), nom et fonction du signataire, choix d'anonymat
(nom autorisé ou secteur seulement). Obligatoires : q. 1, q. 4, avis global (doc 2 §4.2).

- Blocs C et D chiffrés au repos (`core.crypto`), lisibles par le responsable du suivi, le comité technique et le
  coordonnateur seulement.
- Brouillon enregistré automatiquement ; validation groupée (avis global sur plusieurs sujets dans un tableau).
- Conflit d'intérêts (scénario 6) : refus si l'organisation du valideur, une société déclarée de son groupe ou un
  dirigeant est candidat porteur (candidature entreprise ou membre d'une candidature) sur le sujet ; contrôle à
  l'envoi et de nouveau à la vérification.
- Compte vérifié (scénario 4) : la validation d'un compte dont la fiche d'enregistrement n'est pas approuvée
  (`RegistrationFiche` non validée, ou institution non classée) est **conservée** avec `compte_verifie = False` et ne
  compte qu'après vérification.
- Numéro de validation (`VAL-2026-000123`) ; accusé à l'écran et par courriel avec le texte de doc 2 §9.5.
- Lettre d'intérêt : générée en PDF (reportlab, comme `juries/pdf.py`) à partir des réponses, signée par code à
  usage unique envoyé par courriel ou SMS (`ussd.sms.send_sms` existe ; rappel : `SMS_DEMO_ECHO` jamais en production).

### 5.4 Validation institutionnelle et règle d'ouverture

`Sujet.regle_validation` : `UNE` (défaut, doc 2 et doc 3 : une validation vérifiée d'une entreprise **ou** d'une
institution suffit) ou `DOUBLE` (doc 1 : une validation d'entreprise **et** une validation institutionnelle).
`institution_requise = True` impose `DOUBLE`. La fonction `validations_requises_obtenues(sujet)` est la seule
porte vers `VALIDE` ; elle ne compte que les validations vérifiées, rattachées à la version courante (ou confirmées
pour elle). Une réponse « Non confirmé » ne ferme jamais le sujet ; seul le comité technique décide `NON_CONFIRME`.

### 5.5 « Financé et ouvert » : apport « dans la limite des ressources de l'exercice »

- `Exercice(annee, enveloppe_usd, budget_line FK finance.BudgetLine nullable, ouvert)` : l'enveloppe de l'exercice
  est fixée par le gestionnaire financier (FINANCE_MANAGER), idéalement égale au montant prévu d'une ligne du
  dispositif `MEMOIRE_PROJET` (Q9).
- `ApportEngagement(sujet, exercice, montant, statut = PROPOSE / CONFIRME / ANNULE, cofinancement, confirme_par)` :
  à la validation, la plateforme **propose** l'engagement ; le gestionnaire financier confirme ; contrôle
  transactionnel (verrou sur l'exercice) : `somme des engagements confirmés + montant ≤ enveloppe`. Sinon
  `OUVERTURE_PROGRAMMEE`, file d'attente par date de validation ; un cofinancement enregistré permet d'ouvrir plus tôt.
- **Pas de double comptage** : l'engagement d'apport est une **réservation** de programme, pas une dépense. Les
  dépenses réelles restent celles du circuit existant (tranches du `FollowUp` → `finance.create_payment_request`,
  imputées via `PaymentRoute` sur la ligne budgétaire). Le disponible affiché = enveloppe − réservations non
  consommées − dépenses hors sujets ; la réservation d'un sujet est réduite au fur et à mesure des tranches payées
  de ses suivis (`FollowUp.sujet`). Aucun module financier existant n'est modifié ; seul un rapprochement en lecture
  est ajouté. Les tableaux de transparence des partenaires lisent les montants engagés agrégés.

### 5.6 Porté, en cours, soutenu

- Candidature étudiant ou chercheur : `Application` existante avec `sujet` renseigné (guichet = guichet du sujet) ;
  contrôle d'âge (moins de 40 ans à la date du dépôt, date de naissance KYU ou fiche) et de niveau, **seulement**
  pour les candidatures à un sujet (les candidatures libres et sur verrou ne changent pas).
- Candidature entreprise (MPME, start-up) : nouveau modèle `CandidatureEntreprise` (identité reprise du profil,
  capacité, jeune chercheur invité qui accepte en ligne, programme de travail, participation facultative et pièces
  de trésorerie **masquées au Jury Spécial et aux évaluateurs** jusqu'à la décision).
- Attribution (`ATTRIBUE`) : décision existante sur la candidature + convention ; ouverture du `FollowUp`
  (boursier = étudiant ou jeune chercheur associé ; `sujet` renseigné). Jalons, livrables, tranches et Jury Spécial :
  modules existants, inchangés.

### 5.7 Traçabilité

Chaque action (validation, vérification, modification de cahier, décision du comité, engagement, transition,
affectation de responsable, candidature) : `write_audit_log(action="sujet.*", resource_type, resource_id, before,
after)` + `SujetHistorique`. Le tableau de suivi lit l'historique (dates d'envoi, de réponse).

---

## 6. Administration

### 6.1 Responsable de suivi et validation (un par guichet)

Pas de nouveau rôle pour lui : c'est une **affectation** d'un compte interne existant (FOLLOWUP_OFFICER, responsable
du suivi du Mémoire-projet) à un guichet : `ResponsableGuichet(guichet_code unique, user)`, 13 lignes (12 guichets
+ TRANSVERSAL), et une `UserRoleAssignment(role=FOLLOWUP_OFFICER, guichet=…)` pour la portée
(`auth.guichet_scopes`). Nouvelles permissions dans `core/permissions.py` : `sujet:manage` (ADMIN),
`sujet:officer` (FOLLOWUP_OFFICER, portée guichet), `sujet:validate` (PRINCIPAL, COMPANY, INSTITUTION),
`sujet:institution-validate` (INSTITUTION), `sujet:capacity` (SME), `sujet:follow` (STUDENT, RESEARCHER,
PROFESSOR, RESEARCH_CENTER), `sujet:committee` (nouveau rôle `TECH_COMMITTEE`, voir §7.2), `sujet:commit-apport`
(FINANCE_MANAGER), `sujet:read-all` (COORDINATOR). Aucun droit existant n'est retiré.

### 6.2 Tableau de suivi en ligne (remplace le classeur)

- `/admin/sujets` : un sujet par ligne, colonnes A à T du xlsx, filtres (guichet, responsable, statut, province,
  niveau, recueil), regroupement par responsable (doc 1 §4.9), actions : publier (unitaire ou par lot), affecter ou
  changer le responsable, relancer une validation, observations (col. Q).
- Synthèse : formules de la feuille « Synthèse » reproduites (comptes par statut, part validée par le Programme,
  lettres d'intérêt, tableau par guichet avec apport engagé et apport si tout validé, sujets portés par une
  entreprise, participation convenue).
- Export Excel (openpyxl, déjà dans `requirements.txt`) **au format exact du modèle** : deux feuilles, mêmes
  en-têtes, mêmes listes de validation, et CSV (séparateur point-virgule, UTF-8). Test : l'export relu doit
  présenter les mêmes en-têtes et les mêmes 464 codes que le fichier 7.

---

## 7. Compléments du doc 2

| Exigence | Intégration |
|---|---|
| **7.1 « Proposer un sujet ou déposer une problématique »** | Voie 1 « Je rédige mon sujet » : nouveau formulaire guidé → `Sujet` `PROPOSE_ENTREPRISE` (auteur, mention « proposé par une entreprise / une institution »), revue de recevabilité sous 10 jours ouvrés, ajustements acceptés ou refusés en ligne, code attribué dans la série du guichet, puis « validé par son auteur » et engagement d'apport. Voie 2 « Je décris mon problème » : **le dépôt de verrou existant, inchangé** ; l'administrateur rapproche le verrou d'un sujet ou le transforme en cahier (`SujetProblemLink`), que le déposant valide en ligne. Dans les deux voies, sujets proches affichés dès la saisie (mots-clés, guichet, province) puis invitation à valider les sujets du secteur. Anonymat : mêmes règles que la charte des verrous. |
| **7.2 Comité technique** | Nouveau rôle interne `TECH_COMMITTEE` (création par l'administration, double authentification comme les autres comptes internes). File des sujets sans validation 60 jours (paramètre) après la première invitation ; dépôt des preuves (documents), décision motivée, procès-verbal PDF ; plafond de 20 % calculé en continu et bloquant (scénario 11), alerte au coordonnateur à 18 %. Dénominateur à confirmer (Q5). |
| **7.3 Campagnes d'invitation** | `Campagne` (ciblage guichet, secteur, province ; sujets ou liste du secteur) et `Invitation` (destinataire : compte existant ou contact importé CSV). Pour un contact sans compte : courriel via `enqueue_external_email` avec un **jeton signé** (`django.core.signing`, empreinte stockée, 30 jours, sur le modèle de `PlatformInvitation`) qui ouvre la fiche du sujet et propose la création du compte donneur d'ordre ; la validation n'est possible qu'après création du compte et ne compte qu'après vérification. Relances J+7 et J+14 (Celery beat). SMS : seulement pour les comptes ayant un téléphone. Texte du courriel : doc 2 §9.4 à l'identique. |
| **7.4 « Nous pouvons réaliser ce sujet »** | `ManifestationCapacite(sujet, entreprise, description, équipements, personnel, références, pièces facultatives, accord_transmission)` ; compteur visible des valideurs ; notification prioritaire à l'ouverture ; message de doc 2 §9.5. |
| **7.5 Suivre un sujet / liste d'attente** | `SuiviSujet(sujet, user)` ; notification à l'ouverture. |
| **7.6 Mise en relation** | La MPME voit les étudiants qui suivent le sujet (profil résumé, sans coordonnées) et envoie une **invitation à former un binôme** (`InvitationBinome`, acceptée ou refusée par l'étudiant). La messagerie actuelle est réservée au couple étudiant–professeur référent (`ConversationKind.REFERENT`, ADMIN sans droit `messagerie:*`) : l'ouvrir aux MPME serait un **changement de comportement** ; proposition : nouveau type de conversation `BINOME` ouvert seulement après acceptation de l'invitation (Q10). [Proposer d'encadrer] et [Proposer d'accueillir les essais] : `PropositionAppui`. |
| **7.7 Indicateurs** | Sujets par statut, guichet, province ; taux de réponse des invitations ; part validée par le Programme ; apport engagé et restant ; MPME déclarées capables ; lettres d'intérêt ; sujets portés par des entreprises ; participation convenue. Agrégés sans données confidentielles vers les tableaux Institutions et partenaires, avec la règle existante de masquage des cases inférieures à 3 et l'exclusion du guichet DSEC. |
| **7.8 Notifications** | Les 10 événements de doc 2 §8 ; nouveaux types `NotificationType` (`SUJET_*`, ajout de valeurs, sans migration de données). |
| **7.9 Textes d'interface** | Encadrés de doc 2 §9.1 à 9.3 ajoutés aux messages d'accueil existants (`dashboards/welcome.py`). « 445 sujets » de §9.3 à remplacer par le nombre réel calculé (Q1). Messages de confirmation, à l'identique : « Merci. Votre validation n° {numéro} a bien été reçue. Nous la vérifions sous cinq jours ouvrés ; vous serez informé de l'ouverture du sujet. » ; « Votre entreprise figure parmi celles qui peuvent réaliser ce sujet. Vous serez prévenu dès son ouverture. » ; « Bonne nouvelle : le sujet {code} — {titre} est financé et ouvert. Les candidatures sont reçues jusqu'au {date}. » (le tiret long du texte client est conservé dans ce message cité, ou remplacé par deux-points si la règle maison « sans tiret long » s'applique : Q15). |
| **7.10 Performance et faible débit** | Fiche publique rendue côté serveur, légère, mise en cache ; PDF du cahier généré à la demande et mis en cache par version. |

---

## 8. Import

- Commande idempotente `python manage.py load_sujets --json <fichier> [--recueil189 <pdf>] [--recueil275 <pdf>] [--dry-run]` :
  1. contrôle du fichier (empreinte SHA-256, `nb_sujets` = nombre réel, codes uniques, barème niveau/apport/porteurs,
     guichet connu, `guichet_nom` égal au nom en base) ; en cas d'écart, arrêt sans écriture ;
  2. upsert par `code` dans une transaction ; champs de routage recalculés ;
  3. cahier : si le contenu canonique diffère de la version courante, **nouvelle** `CahierVersion` (source IMPORT) ;
     jamais de réécriture d'une version existante ; si la version courante porte une validation, la nouvelle version
     déclenche l'invitation du valideur à confirmer (§5.2) au lieu de remplacer silencieusement ;
  4. statut : fixé à `A_VALIDER` à la création seulement ; un ré-import ne touche jamais au statut, aux validations,
     aux engagements ;
  5. un code absent du nouveau fichier n'est pas supprimé (doc 2 §7.1 : aucune suppression) : il est signalé ;
  6. PDF des recueils chargés par la chaîne documentaire (`documents.services.upload_document` : type réel,
     antivirus, chiffrement) comme `load_guichet_tdr`, puis numéro de page de chaque sujet enregistré ;
  7. rapport final et une entrée d'audit `sujet.import`.
- Affichage « Recueil » : fiche rendue depuis le JSON ; bouton « Télécharger le cahier (PDF) » généré par version ;
  lien « Voir dans le recueil (p. N) » vers le PDF du recueil.
- `--dry-run` obligatoire en production avant l'exécution réelle (même logique que la règle `rsync`).

---

## 9. Conflits, écarts et questions

### 9.1 Changements de comportement existant (signalés explicitement)

| # | Changement | Pourquoi | Mesure de protection |
|---|---|---|---|
| C1 | Mots-clés et 3 domaines ajoutés au référentiel : suggestions du matching modifiées | un seul vocabulaire (doc 1 §3) | ajout en fin de liste, codes conservés, tests de non-régression |
| C2 | Champs facultatifs ajoutés aux fiches laboratoire (`domaines_secondaires`) et donneur d'ordres (`niveaux_envisages`, `provinces`) | règles de routage de doc 1 | `required=False` ; aucune fiche soumise invalidée |
| C3 | Contrôle d'âge (moins de 40 ans) et de niveau au dépôt d'une candidature | doc 2 §5.3 et §6 | seulement pour `Application.sujet` non nul |
| C4 | Messagerie ouverte à un nouveau couple MPME–étudiant | doc 2 §5.4 | type de conversation distinct, après acceptation (Q10) |
| C5 | Nouveau rôle interne `TECH_COMMITTEE` | doc 2 §7.4 | permissions listées une à une |

Aucun changement n'est prévu sur : le dépôt et la modération des verrous, leur anonymat, les candidatures libres,
les accords d'encadrement, le suivi des boursiers et ses tranches, les jurys, la finance, le registre de la propriété
réelle.

### 9.2 Contradictions avec les règles actuelles de la plateforme

| Sujet | Livrable | Plateforme actuelle | Proposition |
|---|---|---|---|
| Qui valide | entreprise ou institution vérifiée ; Incubateur vérifie et statue ; comité technique en dernier recours | les problématiques sont modérées par l'administration ; aucun circuit de validation par un tiers | nouveau circuit, propre au sujet |
| Jury Spécial | « Soutenu / clôturé » par PV du Jury Spécial ; participation masquée au jury | Jury Spécial existant (sessions, PV, certification) | lecture seule du résultat du jury ; masquage testé (scénario 10) |
| Règle des 51 % | candidature entreprise : « société à capitaux congolais (Loi n° 26/017, art. 3, pt 24) » | contrôle 51 %/49 % seulement dans le binôme Co-Research (`technologies/coresearch.py`) | déclaration et pièce à la candidature entreprise, contrôle par le responsable du suivi ; réutiliser `CONGOLESE_MIN` |
| Apport | engagement « dans la limite des ressources de l'exercice », par ordre de validation | aucune enveloppe d'exercice en finance | `Exercice` + réservation, sans toucher aux dépenses (§5.5) |
| Guichet sensible DSEC | 16 sujets à router | aucun dépôt ni candidature en ligne, exclu des catalogues | maintenir la règle par défaut (Q4) |
| Licence | 38 sujets « ouverts aussi à la licence lorsque ce niveau sera ouvert » | fiches acceptent LICENCE | paramètre `LICENCE_OUVERTE = False` |

### 9.3 Questions au client

| # | Question | Bloquante pour |
|---|---|---|
| Q1 | Le catalogue compte-t-il bien **464** sujets (et non 445 ou 438) ? Le scénario de recette n° 1 et le texte d'accueil §9.3 sont-ils à lire « 464 » ? | lot 1 |
| Q2 | Double validation (doc 1) ou validation unique (doc 2/3) ? Quels sujets portent « validation institutionnelle requise », et quelle institution ? Valider la liste proposée (71 sujets santé et défense ; +34 mines et eau ?) | lot 1 |
| Q3 | Rattachement des 40 sujets TRANSVERSAL : quel guichet de suivi pour chacun, ou un 13e guichet non public ? | lot 2 (candidatures) |
| Q4 | Sujets DSEC : maintenir l'absence de validation et de candidature en ligne, ou procédure particulière ? | lot 1 |
| Q5 | Plafond de 20 % : des sujets **financés** (doc 2) ou **validés** (xlsx) ? | lot 3 |
| Q6 | Faut-il distinguer M1 / M2 / dernière année d'ingénieur dans le profil (130 sujets exigent le M2) ? | lot 2 |
| Q7 | Libellé du recueil : « 189 sujets » (PDF, xlsx) ou « 179 » (JSON) ? | lot 1 |
| Q8 | Fournir le PDF du « Lot 5 détaillé » (20 sujets textile et logistique). | lot 1 (pièce jointe) |
| Q9 | Montant de l'enveloppe de l'exercice 2026 et ligne budgétaire (convention) qui la porte ; qui confirme l'engagement (gestionnaire financier seul ?) ; date de bascule d'exercice. | lot 3 |
| Q10 | Mise en relation MPME–étudiant : invitation seule, ou conversation dans la messagerie après acceptation ? | lot 2 |
| Q11 | Publication initiale : import « Proposé » puis publication par l'administrateur (doc 1) ou publication immédiate « à valider » (doc 2/3) ? Recommandé : import non publié, publication par lot après contrôle. | lot 1 |
| Q12 | Qui désigne les 13 responsables de suivi et validation (noms et comptes) ; qui siège au comité technique ? | lot 1 / lot 3 |
| Q13 | Délai de candidature à l'ouverture (« jusqu'au {date} ») : durée par défaut ? | lot 2 |
| Q14 | Contacts importés pour les campagnes (fédérations, chambres, régies) : fichier et base légale du traitement (Loi n° 20/017). | lot 3 |
| Q15 | Textes d'interface : conserver le tiret long des messages cités (doc 2 §9.5) ou appliquer la règle « sans tiret long » adoptée le 7 novembre ? | lot 1 (textes) |

### 9.4 Risques

| Risque | Gravité | Parade |
|---|---|---|
| Délai (9 jours ouvrés) pour l'ensemble des trois lots du doc 2 | élevée | livrer lots 0 à 2 au 20 novembre, lot 3 (comité, finance, campagnes) au plus tard à la même date en version minimale ; drapeau `SUJETS_ENABLED` |
| Questions Q1 à Q4 non tranchées | élevée | valeurs par défaut documentées ici, réversibles par paramètre |
| Régression du matching par l'extension du vocabulaire | moyenne | tests existants + tests de non-régression sur fiches réelles anonymisées |
| Fuite de données confidentielles (blocs C/D, participation) | élevée | chiffrement, sérialiseurs par rôle, tests dédiés (scénarios 2 et 10) |
| Double comptage de l'apport | moyenne | réservation distincte des dépenses, rapprochement en lecture seule |
| Écrasement de données de production au déploiement | élevée | règle `rsync --dry-run` ; aucune donnée applicative depuis le poste local ; `pg_dump` avant migration |
| Volume de notifications (464 sujets publiés d'un coup) | moyenne | publication par lot, notifications groupées par secteur (une par destinataire) |

---

## 10. Plan de livraison par lots

Ordre de doc 2 §11.1 respecté (lot 1 « validation » avant les candidatures), précédé d'un lot de fondations.

### Lot 0 — Fondations (séquentiel, premier) — 3 j

- **Portée** : app `sujets` (modèles `Sujet`, `CahierVersion`, `SujetHistorique`, `ResponsableGuichet`,
  `SujetPartenaire`, `SujetProblemLink`), commande `load_sujets`, extension de `matching/domains.py`
  (`FILIERE_DOMAINS`, `SECTEUR_GUICHETS`, mots-clés, 3 domaines), parseur de `profil_candidats`, `routing.py`
  (squelette), `access.py`, permissions, drapeau `SUJETS_ENABLED`, AddField nullables `Application.sujet` et
  `FollowUp.sujet`.
- **Fichiers** : `backend/sujets/*` (nouveau), `backend/matching/domains.py`, `backend/core/permissions.py`,
  `backend/core/enums.py` (rôle `TECH_COMMITTEE`, types de notification), `backend/config/settings.py`,
  `backend/applications/models.py`, `backend/followup/models.py`.
- **Migrations** : `sujets/0001`, `sujets/0002` (déclencheurs ajout seul), `applications/00xx`, `followup/00xx`.
- **Tests** : import idempotent (deux passes = zéro écriture), 464 codes, barème, ré-import d'un texte modifié →
  version 1.1 sans réécriture de 1.0, code disparu non supprimé ; 464 sujets ont au moins un domaine ; matching
  existant vert.

### Lot 1 — Catalogue, validation, proposition de sujets (doc 2 lot 1) — 7 j, deux agents

- **1a Back-end** (agent A) : `workflow.py`, `Validation` (blocs A–F, chiffrement C/D), vérification par l'Incubateur
  (confirmer, demander une précision, rejeter), versions et confirmation tacite à 7 jours, double validation,
  proposition de sujet voie 1 + revue de recevabilité, rapprochement voie 2, lettre d'intérêt (PDF + code), accusé,
  notifications de base, audit. Fichiers : `backend/sujets/{workflow,validation,proposals,letters,notify,api,urls,schemas}.py`.
- **1b Front** (agent B) : fiche publique `src/app/(public)/sujets/[code]`, catalogue public, rubriques « Sujets à
  valider », formulaire mobile avec brouillon, « Mes validations et mes sujets », « Proposer mon sujet » dans
  `src/app/(dashboard)/tableau-de-bord/donneur-ordre/sujets`, `src/app/(dashboard)/entreprise/sujets`,
  `src/app/(dashboard)/institution/sujets` ; file de vérification et revue de recevabilité dans
  `src/app/(dashboard)/admin/sujets` ; composants partagés dans `src/components/sujets/`.
- **Recette doc 2 §11.2** : scénarios 1, 2, 3, 4, 5, 6, 12, 13, 14 (partiel).

### Lot 2 — Routage des neuf tableaux de bord, MPME, étudiants, mise en relation (doc 2 lot 2) — 6 j, deux agents

- **2a Routage et espaces de lecture** (agent C) : `routing.py` complet pour les 9 rôles, `score_sujet` dans
  `matching/engine.py` (ajout, sans toucher aux scores existants), pages « Sujets » des espaces étudiant, chercheur,
  professeur, centre, guichet, partenaire ; champs facultatifs ajoutés aux fiches laboratoire et donneur d'ordres.
- **2b Actions MPME et étudiants** (agent D) : `ProfilCapacite`, `ManifestationCapacite`, `SuiviSujet`,
  `CandidatureEntreprise` (participation masquée), candidature étudiant sur sujet (âge et niveau), invitations de
  binôme, propositions d'encadrer et d'accueillir les essais, notification d'ouverture.
- **Recette** : scénarios 8, 9, 10 ; tests de routage : pour chaque rôle, un profil type voit exactement l'ensemble
  attendu (et rien d'autre) ; un même sujet visible simultanément dans cinq espaces ; modification d'un cahier
  visible partout sans copie.

### Lot 3 — Comité technique, apport, indicateurs, campagnes (doc 2 lot 3) — 6 j, deux agents

- **3a** (agent A) : comité technique, plafond de 20 % bloquant et alerte à 18 %, `Exercice` et `ApportEngagement`
  (verrou transactionnel, file d'ouverture programmée, cofinancement), rapprochement en lecture avec `finance`,
  statuts calculés `ATTRIBUE / EN_COURS / TERMINE` depuis `followup` et `juries`.
- **3b** (agent B ou C) : tableau de suivi en ligne et export xlsx/CSV au format du fichier 7, vue par responsable,
  indicateurs agrégés (Institutions, partenaires), campagnes d'invitation avec jetons et relances J+7/J+14.
- **Recette** : scénarios 7, 11, 14 (complet) ; export comparé au modèle xlsx.

### Lot 4 — Recette, documentation, mise en production — 2 j

- Jeu de recette de bout en bout des 14 scénarios sur une base neuve ; mise à jour de `docs/technical-guide`
  (nouveau chapitre « Sujets et validation ») et du guide utilisateur ; `load_sujets --dry-run` puis réel en
  production ; publication par lot après accord du client.

### Correspondance scénarios de recette → tests

| Scénario doc 2 §11.2 | Test | Lot |
|---|---|---|
| 1. Catalogue complet, champs affichés, PDF téléchargeable | `test_import_464`, `test_fiche_affiche_tous_les_champs`, `test_pdf_cahier` | 0, 1 |
| 2. Visiteur : fiche publique sans bouton ni donnée confidentielle | `test_fiche_publique_anonyme` | 1 |
| 3. Société minière vérifiée valide depuis un téléphone ; validation reçue puis validé ; accusé | `test_validation_puis_verification`, test front mobile | 1 |
| 4. Compte non vérifié : validation non comptée | `test_validation_compte_non_verifie` | 1 |
| 5. Avec modifications → version 1.1, confirmation → validé | `test_version_1_1_confirmee` | 1 |
| 6. Conflit d'intérêts : validation refusée | `test_conflit_interets_groupe` | 1 |
| 7. Engagement si enveloppe, sinon ouverture programmée | `test_engagement_enveloppe`, `test_ouverture_programmee_file` | 3 |
| 8. À l'ouverture, MPME capables et liste d'attente notifiées | `test_notification_ouverture` | 2 |
| 9. 40 ans refusé, 39 ans accepté | `test_controle_age_bornes` | 2 |
| 10. Participation invisible pour un membre du Jury Spécial | `test_participation_masquee_jury` | 2 |
| 11. Plafond de 20 % bloquant | `test_plafond_programme` | 3 |
| 12. Entreprise rédige son sujet : sujets proches, invitation, recevabilité, apport | `test_proposition_voie_1` | 1 |
| 13. Verrou rapproché ou transformé | `test_rapprochement_verrou` | 1 |
| 14. Chaque action au journal d'audit | `test_audit_toutes_actions` (paramétré sur les scénarios) | 1–3 |
| Non-régression | suites existantes `problems`, `applications`, `followup`, `juries`, `matching`, `finance` vertes, sans modification de leurs tests | tous |

### Parallélisme (sans conflit de fichiers)

| Période | Agent A | Agent B | Agent C | Agent D |
|---|---|---|---|---|
| 9–11 nov. | Lot 0 (seul : il fixe modèles, permissions, vocabulaire) | maquettes front sur données factices | — | — |
| 12–18 nov. | 1a puis 3a (`sujets/workflow`, `validation`, `apport`) | 1b (front validation, admin) | 2a (`routing`, `matching/engine`, pages de lecture) | 2b (`sujets/capacite`, `candidatures`, front MPME et étudiant) |
| 17–19 nov. | 3a | 3b (suivi, export, campagnes) | 2a fin, appui recette | 2b fin |
| 19–20 nov. | Lot 4 (recette commune, déploiement) | | | |

Règles : un seul propriétaire par fichier ; `core/permissions.py`, `core/enums.py`, `matching/domains.py` et les
migrations sont figés à la fin du lot 0 (toute addition ultérieure passe par l'agent A) ; chaque sous-lot a son
module (`sujets/<domaine>.py`) et son dossier front.

### Estimation

| Lot | Charge (jours-développeur) |
|---|---|
| 0 Fondations | 3 |
| 1 Catalogue et validation | 7 |
| 2 Routage, MPME, étudiants | 6 |
| 3 Comité, apport, indicateurs, campagnes | 6 |
| 4 Recette et mise en production | 2 |
| Réserve (questions client, corrections) | 2 à 4 |
| **Total** | **26 à 28** |

Avec quatre agents en parallèle après le lot 0, la durée calendaire est d'environ 9 jours ouvrés : tenable pour le
20 novembre à condition que Q1, Q2, Q3, Q4 et Q11 soient tranchées au plus tard le 11 novembre et Q5, Q9, Q12 le
14 novembre. À défaut, livrer au 20 novembre les lots 0 à 2 et la partie 3b, et la partie 3a (comité, apport)
dans la semaine suivante, le module restant fermé par `SUJETS_ENABLED` pour la partie non recettée.

## Décisions du 8 novembre 2026 (direction du projet)

| # | Décision |
|---|---|
| Q2 | Double validation lorsqu'elle est requise : validation de l'entreprise pour tous les sujets ; validation institutionnelle en plus pour les sujets marqués (proposition initiale : filières santé et défense-sécurité, 71 sujets), liste modifiable par l'administrateur. |
| Q3 | Les 40 sujets « TRANSVERSAL » sont rattachés au guichet le plus proche selon leur filière (table de correspondance), corrigeable par l'administrateur. Aucun 13e guichet. |
| Q4 | Sujets DSEC : titre et fiche visibles selon le routage, mais candidature et validation par la procédure hors ligne actuelle du guichet DSEC (aucun dépôt ni candidature en ligne). |
| Q11 | Publication immédiate à l'import (état « Publié »), sans notification individuelle par sujet : une seule annonce groupée par tableau de bord concerné. |

Valeurs par défaut retenues en attendant le client (paramétrables par l'administrateur, sans redéploiement) :
Q1 464 sujets (le JSON fait foi) ; Q5 plafond de 20 % calculé sur les sujets financés ; Q6 niveaux « licence / master 1 / master 2 / ingénieur / doctorat » dans le profil (champ facultatif) ; Q7 libellé du recueil repris tel quel des données ; Q8 lien « cahier détaillé à paraître » pour les 20 sujets du lot 5 ; Q9 enveloppe de l'exercice saisie par l'administrateur (aucun montant par défaut, aucun financement possible tant qu'elle n'est pas saisie) ; Q10 mise en relation MPME-étudiant par invitation, puis conversation dans la messagerie une fois acceptée ; Q12 responsables et comité affectés par l'administrateur ; Q13 délai de candidature paramétrable (30 jours par défaut) ; Q14 campagnes : import d'un fichier de contacts par l'administrateur avec déclaration de la base légale, désinscription en un clic ; Q15 aucun tiret long dans les textes affichés (règle du 6 novembre).

## Lot 0 : réalisé (8 novembre 2026)

Fondations livrées, sans changement de comportement de l'existant (suite complète verte). Rien n'est visible tant que
`SUJETS_ENABLED` est faux (défaut en production ; vrai en développement) : toutes les routes du module répondent
404 `SUJETS_DISABLED`, contrôle fait avant l'authentification.

### Ce qui existe

| Élément | Contenu |
|---|---|
| App `backend/sujets/` | `models.py`, `states.py`, `history.py`, `profil.py`, `derive.py`, `services.py`, `administration.py`, `access.py`, `routing.py` (squelette), `presenters.py`, `schemas.py`, `api.py`, `urls.py`, commande `load_sujets`, données `data/4_Donnees_Sujets_GCL_464.json` (copie à l'identique, SHA-256 b5ea2fb2…) et `data/recueil_pages.json` (page de chaque sujet dans son recueil PDF, calculée une fois). |
| `Sujet` | unique par `code` ; `recueil`, `recueil_libelle` (tel quel, Q7), `recueil_page`, `lot5_detaille`, `lot5_document` ; `filiere` (code de `matching.domains.FILIERES`), `filiere_rattachement` (TRANSVERSAL), `guichet_code` (code du fichier, TRANSVERSAL conservé), `guichet` (FK, guichet de suivi) et `guichet_source` (DONNEES, TABLE, ADMIN) ; `hors_ligne` (guichet sensible DSEC, Q4) ; `province` (vide = toutes) ; `nature`, `niveau`, `apport_usd`, `porteurs_code` ; dérivés de `profil_candidats` : `disciplines`, `niveaux_admis` (M1, M2, ING5, DOCTORANT, POSTDOC, CHERCHEUR), `niveaux_chef_equipe`, `licence_conditionnelle` ; `domaines` / `domaines_override`, `competences` / `competences_override` ; `institution_requise`, `institution_label`, `institution_source`, `institutions` (M2M comptes) ; `responsable_override` ; état : `statut` (codes de doc 2), `publie`, `phase` (doc 1 : PROPOSE, PUBLIE, EN_VALIDATION, VALIDE, NON_CONFIRME, FINANCE_OUVERT, PORTE, EN_COURS, CLOTURE ; copie indexée de `states.phase_for(statut, publie)`), `publie_le`, `version_courante`, `statut_import`, `auteur`. |
| `CahierVersion` | ajout seul (déclencheur PostgreSQL `sujets_append_only`, migration `sujets/0002`) : `rang`, `numero` (1.0, 1.1…), les 11 champs du cahier (titre, verrou, specifications, criteres_trl, nomenclature_bom, protocole_essai, problematique, livrable, methode_terrain, profil_candidats, porteurs_admis), `empreinte` SHA-256 du contenu canonique, `source` (IMPORT, INCUBATEUR, AUTEUR), `cree_par`, `changements`. |
| `SujetHistorique` | ajout seul : `evenement` (IMPORT, PUBLICATION, TRANSITION, NOUVELLE_VERSION, CORRECTION), de/vers statut et phase, `publie`, `version`, `acteur`, `motif`, `details`, `cree_le`. Écrit par `history.record(...)`. |
| Tables d'administration | `FiliereGuichet` (filière ou clé TRANSVERSAL vers guichet), `RegleInstitutionnelle` (portée FILIERE ou GUICHET), `ResponsableGuichet` (un compte FOLLOWUP_OFFICER par guichet, aucun rôle nouveau), `SujetPartenaire` (portée SUJET, GUICHET ou FILIERE vers `finance.Partner`), `SujetProblemLink` (verrou RAPPROCHE ou TRANSFORME). |
| Liens additifs | `Application.sujet` (FK nullable, PROTECT) + contrainte unique partielle `uniq_active_application_per_sujet` (sans effet si vide) ; `FollowUp.sujet` (FK nullable, SET_NULL). Contrat JSON inchangé : `API_HIDDEN_FIELDS = ("sujet",)` sur ces deux modèles, respecté par `core.serialization.model_dict` et `core.openapi.model_schema` (la colonne n'est rendue que si `only` la nomme) ; le Lot 2b l'expose explicitement. |
| Migrations | `sujets/0001_initial`, `sujets/0002_append_only`, `applications/0005_application_sujet`, `followup/0006_followup_sujet`, `accounts/0016_role_tech_committee`, `notifications/0006_sujet_notification_types` (choix seulement, aucune donnée). |
| Rôle et permissions | rôle interne `TECH_COMMITTEE` (double authentification, espace `/comite-technique` réservé, page d'attente) ; permissions `sujet:manage` (ADMIN), `sujet:read-all` (ADMIN, COORDINATOR, TECH_COMMITTEE), `sujet:officer` (FOLLOWUP_OFFICER), `sujet:committee` (TECH_COMMITTEE), `sujet:commit-apport` (FINANCE_MANAGER), `sujet:validate` (PRINCIPAL, COMPANY, INSTITUTION), `sujet:institution-validate` (INSTITUTION), `sujet:capacity` (SME), `sujet:follow` (STUDENT, RESEARCHER, PROFESSOR, RESEARCH_CENTER). Aucun droit retiré. |
| Notifications | types ajoutés (non utilisés au Lot 0) : `SUJETS_PUBLIES` (annonce groupée, Q11), `SUJET_NOUVEAU_SECTEUR`, `SUJET_INVITATION`, `SUJET_VALIDATION_RECUE`, `SUJET_VALIDATION_VERIFIEE`, `SUJET_PROPOSITION`, `SUJET_VERSION_A_CONFIRMER`, `SUJET_OUVERT`, `SUJET_OUVERTURE_PROGRAMMEE`, `SUJET_INVITATION_BINOME`, `SUJET_SANS_REPONSE`, `SUJET_PLAFOND_PROGRAMME`. |
| Paramètres | `SUJETS_ENABLED` (défaut `DEBUG`), `SUJETS_LICENCE_OUVERTE` (faux). `release.sh` : `SUJETS_ENABLED=false` dans l'environnement et `load_sujets --dry-run && load_sujets` après les documents de référence ; `seed_demo` appelle `load_sujets` après les TDR des guichets. |

### Import (`python manage.py load_sujets [--dry-run] [--json <fichier>] [--verbose-report]`)

Contrôles avant écriture (nombre annoncé, codes uniques, barème 20/30/50 000, guichet et nom identiques à la base,
filière, province, niveaux lisibles) ; upsert par code ; nouvelle version seulement si l'empreinte change ; statut
`A_VALIDER` publié (phase « Publié ») à la création seulement, **aucune notification** (Q11) ; code absent du fichier
conservé et signalé ; une entrée d'audit `sujet.import` seulement si quelque chose a changé (deux passes = zéro écriture,
y compris dans `seed_demo`). Résultat sur une base neuve : 464 créés, 464 publiés, 464 versions 1.0, 0 sans domaine.

| Guichet de suivi | ATRC | BLAS | CEIDA | DFIC | DSEC | GIC | HCRC | HGTT | MVCS | RAIT | SECE | SMAP |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Sujets | 6 | 33 | 54 (53 + 1 TRANSVERSAL) | 27 | 16 | 72 (71 + 1) | 32 | 16 | 96 (58 + 38) | 70 | 29 | 13 |

- TRANSVERSAL (Q3) : les 40 sujets n'ont pas de filière dans les données ; une filière de rattachement est déduite du
  titre (`referentiels.FILIERE_TRANSVERSAL_MOTS` : logistique 12, textile 3, mines 2, BTP 1, énergie 1, mécanique 1),
  sinon la clé TRANSVERSAL (20 sujets : commande publique, sous-traitance, commerce). Table par défaut : guichet le plus
  fréquent de chaque filière dans les 189 sujets, clé TRANSVERSAL vers GCL-MVCS (approvisionnement local). Résultat :
  38 vers GCL-MVCS, 1 vers GCL-CEIDA (ciment), 1 vers GCL-GIC (batteries). Table et sujet corrigeables.
- DSEC (Q4) : 16 sujets `hors_ligne` ; absents du catalogue anonyme, fiche visible aux comptes connectés, aucune action.
- Validation institutionnelle (Q2) : règles FILIERE SANTE et DEFENSE, GUICHET GCL-HCRC, GCL-SMAP, GCL-DSEC : 71 sujets
  (HCRC 32, DSEC 16, SMAP 13, BLAS 10). Une règle modifiée recalcule les sujets non corrigés à la main ; une correction
  manuelle n'est jamais écrasée (ni par les règles, ni par un ré-import).

### API (Lot 0)

| Route | Accès |
|---|---|
| `GET /sujets` (filtres `q`, `guichet`, `guichetCode`, `filiere`, `domaine`, `province`, `niveau`, `nature`, `porteurs`, `recueil`, `statut`, `phase`, `institutionRequise`, `horsLigne`, `page`, `pageSize`) | public ; sans session hors DSEC ; personnel interne : sujets non publiés compris |
| `GET /sujets/referentiels` | public |
| `GET /sujets/{code}` | même visibilité ; cahier courant complet, versions, `actions` (valider, validerInstitution, candidater, porter, suivre, administrer), responsable (personnel interne seulement) |
| `GET /admin/sujets/{code}/historique` | personnel interne (`sujet:manage`, `read-all`, `officer`, `committee`) |
| `PATCH /admin/sujets/{code}` (`guichetCode`, `institutionRequise`, `institutionLabel`, `motif`) | `sujet:manage` ; null = retour au calcul automatique |
| `GET /admin/sujets/rattachements`, `PUT /admin/sujets/rattachements/{filiere}` | `sujet:manage` |
| `GET` et `PUT /admin/sujets/regles-institutionnelles` | `sujet:manage` |
| `GET /admin/sujets/responsables`, `PUT /admin/sujets/responsables/{guichetCode}` | `sujet:manage` ; compte FOLLOWUP_OFFICER actif |

### Points d'entrée pour les lots suivants

- `sujets/states.py` : `phase_for(statut, publie)`, `TRANSITIONS`, `can_transition(de, vers)`. La fonction
  `transition(sujet, vers, auth, motif, version)` est à écrire dans `sujets/workflow.py` (Lot 1a) : elle met à jour
  `statut`, `phase`, appelle `history.record(...)` et `core.audit.write_audit_log(action="sujet.*", ...)`.
- `sujets/services.py` : `create_version(sujet, content, source=, acteur_id=, changements=)`, `empreinte(content)`,
  `recompute(queryset, acteur_id=, motif=)`. Un ré-import qui crée une version pour un sujet déjà validé ne prévient
  encore personne : le Lot 1a branche l'invitation à confirmer (§5.2) à cet endroit.
- `sujets/access.py` : `enabled`, `assert_enabled`, `is_staff`, `visible_queryset`, `can_view`, `can_validate`,
  `can_institution_validate`, `can_apply`, `can_carry`, `can_follow`, `actions` (règles générales ; compte vérifié et
  conflit d'intérêts au Lot 1a, âge et niveau au Lot 2b).
- `sujets/routing.py` (squelette, Lot 2a) : `published()`, `visible_sujets(auth, *, elargir=False)`,
  `for_student(auth)`, `for_professor(auth)`, `for_research_center(auth)`, `for_sme(auth)`, `for_principal(auth)`,
  `for_institution(auth)`, `for_guichet(auth)`, `for_partner(auth)`, `for_admin(auth)` (toutes renvoient un QuerySet de
  `Sujet`, lèvent `NotImplementedError` aujourd'hui) ; `responsable_for(sujet)` est déjà implémentée.
- Vocabulaire : `matching.domains.FILIERES`, `FILIERE_DOMAINS`, `SECTEUR_GUICHETS`, `filiere_from_label`,
  `for_filiere`, `guichets_for_secteur` ; `sujets.referentiels.NIVEAUX_PAR_STATUT_ACADEMIQUE`, `ACHETEURS_PAR_GUICHET`.
- Vue de base : `sujets.api.SujetsView` (drapeau vérifié en premier) ; toute nouvelle route du module en hérite.

### Vocabulaire : effet constaté sur le matching

Ajouts seulement dans `matching/domains.py` (bloc « Livrable du 7 novembre 2026 ») : mots-clés du §3.3 sur les domaines
existants, trois domaines en fin de liste (`TEXTILE_CUIR`, `LOGISTIQUE_TRANSPORT`, `SCIENCES_FONDAMENTALES`), trois paires
proches, tables `FILIERES`, `FILIERE_DOMAINS`, `SECTEUR_GUICHETS`. Écart avec le §3.3 : « GESTION » est reconnu en début
de mot (comme tous les mots-clés du référentiel), pas en mot entier. Les 13 tests du matching passent sans modification.
Effet : `infer()` ne retire jamais un domaine, il peut en ajouter ; sur les 12 problématiques de démonstration, 4 gagnent
un domaine (eau : ENVIRONNEMENT ; chaîne du froid : LOGISTIQUE_TRANSPORT ; électrification : GESTION_FINANCE ; mobilier
en éco-matériaux : CHIMIE_ENVIRONNEMENT). Les suggestions peuvent donc être plus nombreuses et leur ordre changer. Cas
limite : une fiche dont le domaine principal est « Autre » avec une précision libre prend le premier domaine reconnu ;
un mot nouvellement reconnu placé plus haut dans la liste (par exemple « eau ») peut changer ce domaine principal déduit.
Les fiches gagnent trois cases en fin de liste ; aucune fiche existante n'est invalidée.

### Découpage proposé pour les lots 1 à 3 (un propriétaire par fichier)

| Lot (agent) | Fichiers back-end (création) | Fichiers front | Migrations |
|---|---|---|---|
| 1a (A) | `sujets/validation_models.py` (déjà créé, vide), `sujets/workflow.py`, `validation.py`, `proposals.py`, `letters.py`, `notify.py`, `api_validation.py`, `tests/test_validation*.py` | aucun | `sujets/0003_lot1a_validation.py` |
| 1b (B) | aucun | `src/app/(public)/sujets/**`, `src/app/(dashboard)/tableau-de-bord/donneur-ordre/sujets/**`, `src/app/(dashboard)/entreprise/sujets/**`, `src/app/(dashboard)/institution/sujets/**`, `src/app/(dashboard)/admin/sujets/**`, `src/components/sujets/**`, `src/lib/sujets.ts` (types et appels API) | aucune |
| 2a (C) | `sujets/routing.py` (corps), `matching/engine.py` (ajout de `score_sujet` seulement), `sujets/api_routing.py`, `tests/test_routing*.py` ; champs facultatifs des fiches laboratoire et donneur d'ordres dans `registration/definitions/` (ajouts seulement) | pages « Sujets » des espaces `etudiant`, `chercheur`, `professeur`, `centre-recherche`, `partenaire`, administration du guichet | aucune |
| 2b (D) | `sujets/capacite_models.py` (déjà créé), `capacite.py`, `candidatures.py`, `api_capacite.py`, `tests/test_capacite*.py` ; contrôle d'âge et de niveau dans `applications/` limité à `Application.sujet` non nul | `src/app/(dashboard)/tableau-de-bord/pme/sujets/**`, actions étudiant (`src/components/sujets/actions-*`) | `sujets/0003_lot2b_capacite.py` |
| 3a (A) | `sujets/apport_models.py` (déjà créé), `apport.py`, `comite.py`, `sync_followup.py`, `api_comite.py`, `tasks.py` | `src/app/(dashboard)/comite-technique/**` (remplace la page d'attente) | `sujets/0003_lot3a_apport.py` |
| 3b (B) | `sujets/campagne_models.py` (déjà créé), `campagnes.py`, `suivi_export.py`, `indicateurs.py`, `api_suivi.py` | `src/app/(dashboard)/admin/sujets/suivi/**` | `sujets/0003_lot3b_campagnes.py` |

Règles : `sujets/models.py`, `states.py`, `derive.py`, `services.py`, `access.py`, `core/permissions.py`,
`core/enums.py`, `matching/domains.py` et `config/settings.py` restent sous la responsabilité de l'agent A (toute addition
passe par lui) ; `sujets/urls.py` et `config/settings.py` (`ENUM_NAME_OVERRIDES`) : ajout de lignes seulement, chaque
lot sous un commentaire à son nom ; les modèles se déclarent avec des références en chaîne (`"sujets.Sujet"`) pour éviter
les imports circulaires (ils sont importés à la fin de `models.py`) ; les migrations parallèles dépendent toutes de
`sujets/0002_append_only` et sont fusionnées au Lot 4 (`makemigrations --merge`, tables disjointes). Le PDF des recueils
(téléchargement et lien « Voir dans le recueil, p. N ») est au Lot 1 : les numéros de page sont déjà en base.

## Lots 1 à 3 réalisés, intégration du Lot 4 (10 novembre 2026)

Les cinq lots parallèles (1, 2a, 2b, 3a, 3b) sont réunis. Le module reste masqué en production (`SUJETS_ENABLED=false`).

### Intégration

- Migrations : `sujets/0004_lots_0003.py` fusionne les cinq `0003` (tables disjointes) ; `makemigrations --check` ne
  détecte plus rien.
- Routage : `routing.for_principal` (secteur de la fiche entreprise, guichets de `SECTEUR_GUICHETS`) et
  `routing.for_institution` (sujets à validation institutionnelle où l'institution est désignée) sont écrits une seule
  fois et servent aux tableaux de bord comme aux listes « Sujets à valider » du Lot 1. Secteur inconnu ou aucune
  désignation : la liste montre tout le catalogue concerné plutôt qu'une liste vide.
- Menus : les entrées « Sujets » des espaces du Lot 2a (étudiant, chercheur, professeur, centre de recherche,
  partenaire, suivi du Mémoire-projet) disparaissent quand le module est fermé, comme celles des Lots 1 et 2b.
- Date limite des candidatures (fixée à l'ouverture par le Lot 3a, 30 jours par défaut) : appliquée au dépôt d'une
  MPME, à la création du brouillon d'un étudiant ou d'un chercheur, et de nouveau à la soumission du brouillon, où
  l'âge (moins de 40 ans à la date du dépôt) est aussi revérifié.

### Sécurité (audit du 9 novembre 2026), reliée au module

- Toutes les routes du module déclarent leur permission (refus par défaut, `core.permissions.DeclaredAccess`).
- Retrait d'un rôle : les jetons d'accès déjà émis sont refusés ; la session reste ouverte et le rafraîchissement
  relit les rôles en base.
- Revue et paramétrage de l'assistant plan d'affaires (Foi et Prospérité) : double authentification exigée de
  l'équipe GCL.

### Reste ouvert

- Suivi suspendu ou abandonné : le statut du sujet n'est pas modifié (règle à confirmer avec la direction).
- Montant de l'enveloppe 2026, liste des 13 responsables et composition du comité technique : à fournir par le client.
