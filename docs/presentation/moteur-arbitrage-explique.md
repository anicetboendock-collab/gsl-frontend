# Mode d'emploi

Ce document prépare la présentation du **moteur d'évaluation et d'arbitrage**
de la plateforme GCL à la Coordination Générale, au PNUD, à l'ARSP et aux
entreprises minières. Il suit une progression simple : pourquoi le moteur
existe (chapitre 1), qui intervient (2), ce que mesurent les grilles (3), les
concepts un par un (4), une décision calculée de bout en bout (5), comment la
plateforme l'implémente (6), la visite des écrans dans l'ordre de la
démonstration (7), les questions à prévoir (8), les points encore ouverts (9)
et une fiche mémo d'une page (10).

Chaque concept est présenté dans le même ordre : **en langage courant**,
puis **la règle exacte**, puis **comment c'est implémenté**, puis **ce que
montre l'écran**. Les encadrés ont un rôle fixe :

> [!DEFINITION]
> Le sens précis d'un terme, tel que le moteur l'applique.

> [!RETENIR]
> L'idée à garder en tête si l'on ne devait retenir qu'une chose.

> [!DIRE]
> Une formulation prête à l'emploi devant le client.

> [!ATTENTION]
> Un piège, une nuance ou une question qui fâche.

> [!SOURCE]
> D'où vient la règle : tableau ou section du MoU, section du Cahier, classeur.

## Les sources citées

Toutes les règles et tous les nombres de ce document viennent de ces sources ;
chaque règle porte sa référence.

| Abréviation | Document | Ce qu'il fixe |
|---|---|---|
| **MoU** | Mémorandum d'Entente GCL / PNUD, v1.0 du 23 septembre 2026 | Périmètre, séquence du moteur (§10, figure 5), classes (tableau 7), verrous (tableau 8), ICV (§10.4, tableau 9 ; voir §4.11), cas chiffré (tableau 10), collecte (§12, tableau 12), rôles (§13, tableau 13), index public (§13.2) |
| **Cahier** | Cahier d'Orientation Technique & Architecture Fonctionnelle (« V3.6 » dans le MoU ; le PDF fourni porte « V3.5 — corrections appliquées ») | Règles de calcul : §1.1 référentiels, §1.2 flux et barème LSO, §2.1 collecte, §2.2 verrous, §3.1 accès, §3.2 à §3.4 tableaux de bord |
| **Classeurs** | Les quatre classeurs Excel de la Coordination (PCL, IIAC, IAC, IVP) et la grille SIC, du 19 septembre 2026 ; classeurs IVP-PME v3 et Plan de conformité du pack développeur v3.1 (octobre 2026) | Critères, barèmes, points, pièces, organes de contrôle, verrous ; extraits dans `backend/arbitrage/fixtures/grids_v1.json`, révisions IVP et PCL v2 dans `grids_v2_pack_v31.json` |

> [!ATTENTION]
> En cas de contradiction, **le MoU prévaut** pour le périmètre, les
> responsabilités et les conditions financières, et **le Cahier prévaut pour
> les règles de calcul du moteur** (MoU §4.2). Les écarts constatés entre les
> sources, et la décision appliquée pour chacun, sont au chapitre 9.

## Les données de démonstration utilisées

Les exemples chiffrés viennent du jeu de démonstration (`python manage.py
seed_demo`), produit par les vrais services de la plateforme : évaluations
saisies et validées, campagnes de collecte réellement synchronisées, votes
passés par la vraie machine USSD, décisions rendues par le moteur. Toutes les
entreprises et personnes sont fictives.

| Entité | Rôle | Ce qu'elle illustre |
|---|---|---|
| Nzuri Cuivre & Cobalt SA (Kolwezi) | Donneur d'ordre | Licence validée, classe A |
| Kitoko Mining Resources SARL (Likasi) | Donneur d'ordre | Verrou RSE et discordance majeure |
| Mwinda Metals SA (Kambove) | Donneur d'ordre | Instruction conditionnelle, audit forensic, auditeur invité |
| Atelier Mécanique Tshikala, Transports Kayembe & Fils, Kanyama Équipements | PME | Grilles des PME : IVP 90 (classe A), IVP 55, sans IVP validée ; IIAC validées |
| Mbuyu Sécurité & Gardiennage SARL | PME | Disjoncteur d'intégrité : compte bloqué, contestation en cours |

# 1. Pourquoi un moteur d'arbitrage

## 1.1 Le problème : le modèle déclaratif

Dans le modèle habituel, l'entreprise **déclare** ses engagements,
l'administration **enregistre** le dossier et l'attribution **suit la
déclaration**. Personne ne vérifie que l'école construite a des bancs, que le
forage donne de l'eau, ou que les jeunes embauchés n'ont pas payé leur poste.
Aucune source ne vient confronter ce qui est déclaré.

> [!SOURCE]
> MoU §5.2 « Du déclaratif passif à l'arbitrage contradictoire » et figure 2 ;
> Cahier, « Mandat opérationnel & doctrine fondamentale ».

## 1.2 La réponse : trois sources indépendantes, un arbitre

Le Programme GCL renverse cette logique. **Trois sources indépendantes**
alimentent un moteur unique dont la décision est motivée et contrôlable :

1. **Les engagements déclarés** par l'entreprise : le plan de contenu local du
   donneur d'ordre (PCL) et l'indice de valeur partagée de la PME (IVP).
2. **La preuve documentaire certifiée**, contrôlée par l'État (ARSP, DGI,
   CNSS, registre des bénéficiaires effectifs) : l'indice d'intégrité (IIAC).
3. **Le contre-pouvoir citoyen** : enquêtes de terrain auprès des ménages
   riverains et sondage USSD `*404#`, qui donnent l'indice d'acceptabilité
   communautaire (IAC).

Le moteur confronte ces sources, applique des **verrous** qui ne se négocient
pas et rend une **décision motivée** : la Licence Sociale d'Opérer (LSO),
classée de A à D. La comparaison des offres d'un marché, qui récompense
l'ancrage local, relève depuis le 11 octobre 2026 des calculateurs TCO de la
plateforme (§4.11).

```mermaid
%% Figure — Du modèle déclaratif au modèle contradictoire (d'après MoU figure 2)
flowchart TB
    subgraph AVANT["Avant : modèle déclaratif, aucune confrontation des sources"]
        direction LR
        A1["L'entreprise déclare"] --> A2["L'administration enregistre"] --> A3["L'attribution suit la déclaration"]
    end
    subgraph GCL["Modèle GCL : arbitrage contradictoire"]
        direction TB
        S1["Engagements déclarés<br/>PCL et IVP<br/>(l'entreprise)"]
        S2["Preuve certifiée<br/>IIAC<br/>(ARSP, DGI, CNSS, UBO)"]
        S3["Contre-pouvoir citoyen<br/>IAC<br/>(ménages, USSD *404#)"]
        M["Moteur d'arbitrage : sas d'intégrité,<br/>paliers 35 / 60 / 85, verrous, croisement PCL × IAC"]
        D["Décision motivée : LSO classe A à D,<br/>verrous, certificat vérifiable"]
        S1 --> M
        S2 --> M
        S3 --> M
        M --> D
    end
    AVANT ~~~ GCL
```

## 1.3 La phrase à retenir

> [!DIRE]
> « Avant, on croyait l'entreprise sur parole. Avec la plateforme GCL, ce que
> l'entreprise déclare est confronté à ce que l'État a vérifié et à ce que les
> riverains constatent ; un moteur aux règles publiques tranche, motive sa
> décision et la scelle, et aucune moyenne favorable ne peut effacer un verrou. »

Variante courte : **« Déclarer ne suffit plus : la licence se gagne sur
preuve et sur le terrain. »**

## 1.4 Ce que le moteur produit

| Sortie | Pour qui | Où la voir |
|---|---|---|
| **Décision LSO** motivée règle par règle, classe A, B, C ou D, verrous déclenchés | Donneur d'ordre, ARSP | Page de la décision, certificat PDF |
| **Certificat LSO** avec empreinte SHA-256 et QR code de vérification | Donneur d'ordre, tout tiers | PDF téléchargeable, page publique de vérification |
| **Alertes** : rejet au sas, veto, discordance, verrou RSE | ARSP, entité concernée | Tableau de bord régulateur, notifications |
| **Tableaux de bord** : histogramme déclaratif / terrain, analyse d'écart | ARSP, donneur d'ordre | Tableau de bord régulateur, décision |

> [!SOURCE]
> MoU tableau 1 (« Moteur d'arbitrage »), §9 et figure 4 ; MoU tableau 5
> (« Sas IIAC, verrous, score LSO, classification, ICV, onglet TCO »).

> [!ATTENTION]
> Le dépouillement des appels d'offres au prix ajusté ICV (« onglet TCO » du
> MoU tableau 5) a été **retiré de la plateforme le 11 octobre 2026, à la
> demande du client**. Il est remplacé par les **calculateurs TCO** du donneur
> d'ordre, de la PME et des étudiants-chercheurs, hors du moteur d'arbitrage
> (§4.11 ; guide technique, chapitre 9).

# 2. Les acteurs et qui renseigne quoi

## 2.1 Six acteurs

| Acteur | Ce qu'il fait dans le moteur | Son espace |
|---|---|---|
| **PME / sous-traitant** | Remplit son IVP (auto-évaluation), dépose ses pièces ; hors moteur, construit l'argumentaire TCO de ses offres | `/tableau-de-bord/pme` |
| **Donneur d'ordre** (société minière, concessionnaire) | Remplit son PCL, déclare ses bénéficiaires effectifs et sa dotation RSE, traite les doléances de ses concessions ; hors moteur, publie des problématiques et compare des offres avec le calculateur TCO | `/tableau-de-bord/donneur-ordre` |
| **Régulateur** (ARSP, Ministère des Mines) | Note l'IIAC, valide les évaluations, rend les décisions LSO, tranche les contestations, déclenche des audits, invite les auditeurs, publie à l'index | `/tableau-de-bord/regulateur` |
| **Auditeur indépendant** | Sous invitation nominative et limitée dans le temps : consulte les pièces, note l'IIAC, signe une certification | `/tableau-de-bord/auditeur` |
| **Brigades et citoyens** | Les brigades enquêtent les ménages hors ligne ; les citoyens votent par USSD `*404#` et déposent des doléances | Application mobile, `/tableau-de-bord/brigade`, pages publiques `/doleances` et `/index-lso` |
| **Administration** (Coordination Générale) | Paramètre les grilles, les seuils, les campagnes de collecte ; active l'index public | `/admin/arbitrage` |

> [!SOURCE]
> MoU §13.1 et tableau 13 (reprise de la section 3.1 du Cahier) ; MoU
> tableau 5 (« espaces authentifiés par rôle »).

## 2.2 Qui renseigne quelle grille

| Grille | Évalué | Qui la renseigne | Qui la valide |
|---|---|---|---|
| **IVP** | PME | La PME elle-même (auto-déclaration, pièces à l'appui) | Régulateur |
| **PCL** | Donneur d'ordre | Le donneur d'ordre (auto-déclaration, pièces à l'appui) | Régulateur |
| **IIAC** | PME et donneur d'ordre | Le régulateur, ou un auditeur invité sur cette entité — **jamais l'entité évaluée** | Régulateur |
| **IAC** | Donneur d'ordre, vu par les riverains | **Personne** : elle est **calculée** à partir d'une campagne de collecte recevable | Régulateur |
| **SIC** (sur 30) | PME et donneur d'ordre | L'entité (auto-déclaration) | Régulateur |

> [!RETENIR]
> Chaque grille a un auteur différent. L'entreprise déclare (PCL, IVP),
> l'État contrôle (IIAC), le terrain constate (IAC). C'est précisément ce qui
> rend le croisement utile (MoU §8 : les grilles « ne sont pas renseignées par
> les mêmes personnes, ce qui est précisément ce qui rend le croisement utile »).

## 2.3 Pourquoi l'entité évaluée ne note jamais son intégrité

L'IIAC est le **sas d'entrée** : une note insuffisante arrête le dossier
avant toute autre évaluation (MoU tableau 6). Si l'entreprise pouvait se noter
elle-même, elle déclarerait toujours des bénéficiaires effectifs transparents
et zéro paiement de facilitation. La plateforme l'interdit techniquement :
même si le compte de l'entité détient par ailleurs un autre rôle, la grille
IIAC lui est refusée (`services._can_score` : « jamais par l'entité
évaluée »). De la même façon, un auditeur ne peut pas être invité sur une
entité dont il est propriétaire, et une entreprise ne peut pas inviter son
propre auditeur.

> [!DIRE]
> « L'entreprise ne note jamais son intégrité : c'est le régulateur, ou un
> auditeur que le régulateur a choisi, qui le fait. Et l'IAC, personne ne le
> saisit : il sort du calcul sur les réponses des ménages. »

## 2.4 Les autorités d'appui

Chaque verrou relève d'une autorité distincte, « de sorte qu'aucun acteur ne
maîtrise seul le résultat » (MoU §10.3).

| Verrou | Autorité d'appui |
|---|---|
| Disjoncteur IIAC | CENAREF, IGF |
| Veto communautaire | Chefferies, société civile |
| Alerte de discordance | ARSP, Ministère des Mines |
| Verrou RSE 0,3 % | Ministère des Mines et Ministère d'État aux Affaires sociales |
| Verrou de contenu local (classeur PCL) | ARSP |

> [!SOURCE]
> MoU tableau 8 ; Cahier §2.2. Le verrou de contenu local vient de la formule
> de verdict du classeur PCL (voir §4.3) ; son autorité (ARSP) est celle que
> la plateforme lui associe.

# 3. Les quatre référentiels (et le SIC)

## 3.1 Vue d'ensemble

Quatre grilles de cent points, plus une grille complémentaire de trente
points. Elles ne mesurent pas la même chose et n'ont pas le même rôle dans la
décision.

| Grille | Mesure | Rôle dans la décision | Piliers (points) |
|---|---|---|---|
| **IIAC** — Intégrité, transparence, anti-corruption (ISO 37001) | La probité de l'entreprise | **Sas d'entrée** : un score insuffisant arrête le dossier | 25 · 20 · 20 · 20 · 15 |
| **PCL** — Plan de conformité au contenu local & diaspora | Les engagements du donneur d'ordre | **Flux A**, 50 % de la LSO | 25 · 25 · 20 · 15 · 15 |
| **IAC** — Baromètre citoyen d'acceptabilité communautaire | La réalité perçue par les riverains | **Flux B**, 50 % de la LSO ; porte le **veto** | 25 · 25 · 20 · 20 · 10 |
| **IVP** — Indice de valeur partagée | L'ancrage local de la PME | **Évaluation de la PME** (classe, verrous) ; hors LSO. Son score sert d'hypothèse à la bonification de comparaison des calculateurs TCO | 20 · 25 · 20 · 20 · 15 |
| **SIC** — Score international complémentaire | Standards internationaux (IFC, ICMM, UNGP) | **Aucun** : renseigné, mais n'entre dans aucune décision | 10 · 10 · 10 (sur 30) |

> [!SOURCE]
> MoU §8, tableau 6 et figure 3 ; Cahier §1.1 ; classeurs (piliers et points
> maximum, extraits dans `grids_v1.json`).

Chaque critère de chaque grille porte : un **libellé**, un **barème** (comment
on attribue les points), un **maximum**, la **pièce justificative** attendue et
l'**organe de contrôle**. La plateforme conserve aussi la pièce qui justifie la
note, l'auteur de la saisie, la date, et la contestation éventuelle (MoU §8).

## 3.2 IIAC — Indice d'intégrité, de transparence et d'anti-corruption

**Ce qu'il mesure** : l'entreprise sait-elle qui la possède vraiment, paie-t-elle
tout par virement, refuse-t-elle les pots-de-vin, protège-t-elle les lanceurs
d'alerte ? Aligné sur la norme ISO 37001.
**Qui le renseigne** : le régulateur ou un auditeur invité. **Évalué** : PME et
donneur d'ordre.

| Pilier | Points | Contenu |
|---|---|---|
| P1 | 25 | Bénéficiaires effectifs (UBO), personnes politiquement exposées, conflits d'intérêts |
| P2 | 20 | Passation dématérialisée des marchés, lutte contre les ententes |
| P3 | 20 | Piste d'audit bancaire, zéro paiement de facilitation |
| P4 | 20 | Dispositif d'alerte éthique (ISO 37002), protection du dénonciateur |
| P5 | 15 | Historique judiciaire, vérification forensic, régularité |

**Critères verrous** (une note de 0 disqualifie la grille) :

| Critère | Barème du classeur | Pièce attendue | Organe de contrôle |
|---|---|---|---|
| **AC1.1** Déclaration certifiée des bénéficiaires effectifs (8 pts) | Registre transparent jusqu'aux personnes physiques ultimes : 8 ; prête-nom avéré : 0 (VERROU) | Attestation notariée de transparence actionnariale, déclaration Guichet unique / CENAREF | CENAREF, Greffe & Commission anti-fraude ARSP |
| **AC3.2** Traque des paiements de facilitation (5 pts) | Interdiction stricte des gratifications : 5 ; infraction : 0 | Grand livre des dépenses diverses audité | Brigade financière & auditeurs forensic |

Autre critère parlant : **AC3.1** « Politique Zero Cash » (8 pts : 100 % des
décaissements par virement bancaire), pièce : relevés bancaires certifiés,
contrôle : commissaires aux comptes & IGF.

> [!SOURCE]
> Classeur IIAC : formule de verdict `IF(OR(E12=0,E23=0), …)` (lignes 12 et 23
> = AC1.1 et AC3.2) ; Cahier §1.1 point 4 et §1.2 étape 1.

## 3.3 PCL — Plan de conformité au contenu local & diaspora

**Ce qu'il mesure** : les engagements contractuels du donneur d'ordre :
cadres nationaux, quotas inclusifs, règle 51/49, délais de paiement, vigilance
sociale. **Qui le renseigne** : le donneur d'ordre, pièces à l'appui.

| Pilier | Points | Contenu |
|---|---|---|
| P1 | 25 | Cadres nationaux, mobilisation de la diaspora, compagnonnage |
| P2 | 25 | Quotas de marchés inclusifs (jeunes de moins de 35 ans, femmes, personnes vivant avec handicap, PME diaspora) |
| P3 | 20 | Plan triennal homologué, règle 51/49, consortiums |
| P4 | 15 | Délotissement des marchés et délais de paiement (protection du fonds de roulement des PME) |
| P5 | 15 | Vigilance sociale, SMIG minier, interdiction du paiement en espèces |

**Critères verrous** :

| Critère | Barème du classeur | Pièce attendue | Organe de contrôle |
|---|---|---|---|
| **PCL3.2** Achats auprès de PME congolaises 51/49 certifiées (7 pts) | ≥ 60 % : 7 ; 40-59 % : 4 ; < 40 % : 0 | Grand livre fournisseurs audité, attestations ARSP 51/49 | Brigade de contrôle ARSP & DGI |
| **PCL5.1** Audit du SMIG et interdiction du paiement en cash (6 pts) | Salaire bancarisé chez 100 % des sous-traitants du site : 6 | Rapports d'audits inopinés aux barrières, fiches de virement | Inspection générale du travail |

Exemple de critère : **PCL4.2** « Délais de paiement effectifs » (6 pts) :
règlement sous 30 jours : 6 ; 31 à 60 jours : 2 ; plus de 60 jours : 0 ; pièce :
rapprochement bancaire date de validation / date de virement. Le Cahier
§1.1 fixe les quotas visés : jeunes ≥ 10 %, femmes ≥ 8 %, PVH ≥ 2 %, cadres
nationaux ≥ 75 %, diaspora ≥ 5 %, délais ≤ 30 jours.

> [!ATTENTION]
> Le libellé de **PCL3.1** (homologation du plan triennal) porte la mention
> « (Clause Verrou) », mais la formule de verdict du classeur ne teste que
> PCL3.2 et PCL5.1. La plateforme suit la formule : PCL3.1 n'est pas un
> verrou. Point à faire confirmer (chapitre 9).

## 3.4 IAC — Baromètre citoyen d'acceptabilité communautaire

**Ce qu'il mesure** : ce que les riverains constatent réellement : les
ouvrages fonctionnent-ils, la dotation de 0,3 % profite-t-elle aux villages,
l'embauche est-elle juste, les nuisances sont-elles maîtrisées ? **Qui le
renseigne** : personne ; il est **calculé** sur les réponses des ménages
(échelle de 0 à 4) et sur le sondage USSD.

| Axe | Points | Contenu |
|---|---|---|
| P1 | 25 | Climat de confiance, respect coutumier, consentement |
| P2 | 25 | Contrôle citoyen des réalisations RSE (écoles avec bancs, robinets d'eau, dotation 0,3 %) |
| P3 | 20 | Emploi des jeunes riverains et équité du recrutement |
| P4 | 20 | Nuisances, terres, pollution de l'eau, tirs de mines |
| P5 | 10 | Mécanisme citoyen des griefs, prévention des conflits |

L'IAC n'a **pas de critère verrou** : son verrou est global (le veto
communautaire, IAC < 35). Deux critères à connaître :

- **AC1.3** « Indice de perception générale (sondage USSD) » (6 pts) : ≥ 75 %
  d'opinions favorables : 6 ; 50 à 74 % : 3 ; < 50 % : 0. C'est le seul
  critère alimenté par l'USSD.
- **AC5.1** « Accessibilité et efficacité du traitement des doléances » (4 pts) :
  traitement effectif sous 30 jours des plaintes déposées au registre.

> [!SOURCE]
> Classeur IAC ; Cahier §1.1 point 3 ; MoU tableau 6.

## 3.5 IVP — Indice de valeur partagée

**Ce qu'il mesure** : l'empreinte nationale de la PME soumissionnaire :
actionnariat congolais, salaires bancarisés et cotisations sociales, ateliers
et outillage en RDC, achats locaux, RSE. **Qui le renseigne** : la PME,
pièces à l'appui.

| Pilier | Points | Contenu |
|---|---|---|
| P1 | 20 | Actionnariat, capital et gouvernance nationale |
| P2 | 25 | Travail décent, salaires justes, dialogue social |
| P3 | 20 | Capacité industrielle, ateliers locaux, transfert de technologie |
| P4 | 20 | Chaîne de valeur et intégration économique locale |
| P5 | 15 | HSE, passeport minier, RSE communautaire |

**Verrous** :

- **P2.1** « Couverture sociale CNSS & mutuelle santé famille (Critère
  Verrou) » (6 pts) : 100 % déclarés avec cotisations à jour et mutuelle : 6 ;
  irrégularités : 0. Pièce : attestation de régularité CNSS de moins de 3 mois ;
  contrôle : audit CNSS et validation anonyme par les travailleurs.
- **Clause de veto social** : le pilier P2 doit atteindre **au moins 15 points
  sur 25** depuis la grille IVP version 2 (classeur v3 du pack v3.1, 23 octobre
  2026 ; 12 points dans la version 1), sinon la grille est disqualifiée (voir §4.4).
  La version 2 précise aussi les barèmes (paliers à 0 point explicites, palier
  intermédiaire à 2 points en P2.4 et P2.5) ; maximums, pondérations et paliers de
  classe 85 / 60 / 35 sont inchangés.

Exemple de critère : **P1.1** « Détention du capital par des nationaux » (12 pts) :
51 à 70 % : 6 ; 71 à 90 % : 9 ; plus de 90 % : 12 ; pièces : statuts notariés,
registre d'actionnaires, certificat ARSP.

> [!SOURCE]
> Classeur IVP (« Critère Verrou » de P2.1, « Clause de veto social (Pilier 2
> ≥ 12 / 25) ») ; classeur IVP-PME v3 du pack v3.1 (seuil porté à 15 / 25,
> cellule D57) ; MoU tableau 6 ; Cahier §1.1 point 1.

## 3.6 SIC — Score international complémentaire (sur 30)

Trois piliers de 10 points : consultation et consentement des communautés du
terroir (IFC PS7), gestion environnementale (IFC PS1, PS3, PS6), vérification
indépendante, mécanisme de griefs et transparence (UNGP, GRI). La grille est
chargée et peut être renseignée, mais **n'entre dans aucune décision** : ni le
MoU ni le Cahier ne lui donnent de rôle dans la LSO.

> [!DIRE]
> « Le SIC est là pour les partenaires internationaux qui veulent un score
> aligné sur l'IFC ; il est informatif, il ne change pas la licence. »

![Figure — Une grille dans l'écran d'administration (IVP version 2) : chaque critère porte son barème, ses points, la pièce attendue, l'organe de contrôle ; P2.1 est marqué « Verrou »](images/admin-grille-ivp.png)

# 4. Les concepts clés

## 4.1 Barème et critère

> [!DEFINITION]
> Un **critère** est une question notée (ex. AC1.1, PCL4.2) ; son **barème**
> dit comment attribuer les points, de 0 au **maximum** du critère. La note d'un
> **pilier** est la somme de ses critères ; la note de la grille est la somme
> des piliers.

**Analogie** : un barème de correction d'examen. Le correcteur ne choisit pas
librement la note ; il applique la grille et justifie chaque point.

**Règle exacte** : chaque note doit être renseignée pour **tous** les critères,
comprise entre 0 et le maximum du critère ; total arrondi au centième.
**Exemple** : PCL4.2 a un maximum de 6. Un donneur d'ordre qui règle sous 30
jours obtient 6 ; une note de 7 est refusée (« Note hors barème »).

**Implémenté** : `engine.score_grid` (refus des notes manquantes, inconnues ou
hors barème) ; contrôle repris à la saisie par `services.save_scores`.

## 4.2 La note sur 100 et les paliers unifiés 35 / 60 / 85

> [!DEFINITION]
> Les **paliers unifiés** sont les seuils 35, 60 et 85 points, communs aux
> quatre référentiels et aux classeurs. Ils servent à classer une grille et la
> LSO, et à placer les verrous.

| Score | Classe | Conséquence réglementaire (LSO) |
|---|---|---|
| 85 à 100 | **A** | Licence validée sans réserve |
| 60 à 84 | **B** | Licence validée sous condition ; plan correctif exigé dans les 90 jours |
| 35 à 59 | **C** | Licence en sursis ; audit contradictoire renforcé avant renouvellement |
| moins de 35 | **D** | Ne survient qu'après un veto ou un disjoncteur (la moyenne de deux scores ≥ 35 ne peut pas être < 35) |

**Exemple** : LSO 88,0 → A ; 62,01 → B ; 59,99 → C.

> [!SOURCE]
> MoU tableau 1 (« Paliers unifiés »), §10.2, figure 6, tableau 7 ; Cahier
> §1.2 (barème du score LSO consolidé) et note de révision V3.5.

> [!ATTENTION]
> Le classeur IAC affiche « CLASSE A » pour un total de 84 : c'est un texte
> fixe dans la cellule de verdict. Selon les paliers, 84 est une **classe B**,
> et c'est ce que la plateforme calcule. La classe n'est **jamais recopiée**
> d'un classeur : elle est toujours calculée (`engine.classify`).

## 4.3 Le critère verrou

> [!DEFINITION]
> Un **critère verrou** est un critère qui, noté 0, **disqualifie la grille
> entière**, quel que soit le total par ailleurs.

**Analogie** : une note éliminatoire. Avoir 19/20 partout ne sert à rien si
l'on a 0 à l'épreuve éliminatoire.

**Règle exacte** :

| Grille | Critères verrous | Effet |
|---|---|---|
| IIAC | AC1.1 (bénéficiaires effectifs), AC3.2 (paiements de facilitation) | IIAC disqualifiée → rejet au sas d'intégrité |
| PCL | PCL3.2 (achats locaux 51/49), PCL5.1 (SMIG, interdiction du cash) | Plan disqualifié → décision « Plan de contenu local disqualifié », classe D |
| IVP | P2.1 (CNSS et mutuelle) | IVP disqualifiée (classement « disqualifié » au lieu d'une classe A à D) |

**Mini-exemple (démonstration)** : Mbuyu Sécurité & Gardiennage n'a déclaré
aucun bénéficiaire effectif : AC1.1 = 0. Son IIAC totalise **79 / 100** mais
est **disqualifiée** (« Critère verrou AC1.1 à zéro ») : la PME est bloquée,
alors que 79 aurait suffi à débloquer l'instruction.

**Implémenté** : `Criterion.is_lock` (donnée de la grille, modifiable par
révision) ; `engine.score_grid` ajoute « Critère verrou … à zéro » aux motifs.

> [!SOURCE]
> Formules de verdict des classeurs PCL (`IF(OR(E23=0,E30=0), "DISQUALIFICATION
> AUTOMATIQUE…")`) et IIAC (`IF(OR(E12=0,E23=0), …)`) ; mention « Critère
> Verrou » de P2.1 dans le classeur IVP.

## 4.4 Le minimum de pilier (veto social de l'IVP)

> [!DEFINITION]
> Un **minimum de pilier** impose qu'un pilier atteigne un plancher ; en
> deçà, la grille est disqualifiée comme pour un critère verrou.

**Règle exacte** : IVP, pilier P2 « Travail décent » **≥ 15 / 25** (grille IVP
version 2, en vigueur depuis le 23 octobre 2026 ; ≥ 12 / 25 dans la version 1, qui
reste celle des évaluations remplies avant). Seul minimum de pilier des grilles
actuelles.

**Mini-exemple** : une PME notée au maximum partout sauf P2.2 à P2.5 (0 point
chacun) n'a que 6 points en P2 (P2.1) : IVP disqualifiée, « Pilier P2 sous le
minimum requis (15) », même avec 81 / 100 au total. Avec la version 2, une PME à
14 points en P2 est aussi disqualifiée, alors qu'elle passait en version 1.

**Implémenté** : `GridTemplate.pillar_minimums` (`{"P2": 15}` pour l'IVP
version 2, `{"P2": 12}` pour la version 1) ;
contrôle dans `engine.score_grid` ; test `test_ivp_social_veto_when_pillar_two_below_twelve`.

> [!SOURCE]
> Classeur IVP : « Clause de veto social (Pilier 2 ≥ 12 / 25) » ; classeur
> IVP-PME v3 du pack v3.1 : seuil porté à 15 / 25.

## 4.5 Le sas d'intégrité IIAC

> [!DEFINITION]
> Le **sas d'intégrité** (ou disjoncteur, *kill-switch*) est la **première**
> étape du moteur : selon l'IIAC, le dossier est rejeté, instruit sous
> condition ou débloqué, avant que rien d'autre ne soit regardé.

**Analogie** : le contrôle de sécurité à l'aéroport. On ne discute pas du
siège tant qu'on n'a pas passé le portique.

| IIAC | Issue | Conséquence |
|---|---|---|
| **< 35**, ou IIAC disqualifiée par un verrou | **Rejet immédiat** | Élimination d'office des appels d'offres, blocage du compte et suspension des agréments ; classe D ; aucune LSO calculée |
| **35 à 59** | **Instruction conditionnelle** | Le dossier est instruit, mais un **audit forensic** complémentaire est exigé avant toute commande ferme |
| **≥ 60** | **Instruction débloquée** | La suite du moteur s'applique normalement |

**Mini-exemples** : IIAC 34,99 → rejet ; 35 → conditionnelle ; 59,99 →
conditionnelle ; 60 → débloquée (aucune zone non définie, test
`test_integrity_gate_thresholds_have_no_undefined_zone`). Mwinda Metals :
IIAC 48 → instruction conditionnelle, audit forensic requis.

**Implémenté** : `engine.integrity_gate` ; seuils `iiac_reject_below` (35) et
`iiac_clear_from` (60) du jeu de seuils. Le blocage (`is_blocked`) est posé
par la décision LSO d'un donneur d'ordre rejeté au sas, et, pour une **PME**,
dès la **validation** d'un IIAC sous le seuil ou disqualifiée
(`services.validate_evaluation`). Une entité bloquée ne peut plus ouvrir
d'évaluation. L'« élimination d'office des appels d'offres » est la sanction
prévue par le MoU (tableau 8) ; la plateforme, qui ne gère plus d'appels
d'offres, la matérialise par le blocage du compte.

> [!SOURCE]
> MoU §10.1, figure 5, tableau 8 ; Cahier §1.2 étape 1, §2.2 et encadré
> « Harmonisation appliquée » (seuil 35 au lieu de « l'ancien seuil isolé à
> 50 pts »).

## 4.6 Le veto communautaire

> [!DEFINITION]
> Le **veto communautaire** gèle la licence quand le baromètre citoyen est
> trop bas : **IAC < 35**, quelle que soit la qualité du plan déclaré.

**Règle exacte** : IAC < 35 → issue « Veto communautaire », classe D, rejet
de la licence, interdiction de signer des avenants miniers, blocage des
dérogations. Autorité d'appui : chefferies et société civile.

**Mini-exemple (test du moteur)** : PCL 99, IAC 34 → **veto**, classe D. La
discordance (99 − 34 = 65) est aussi consignée, mais l'issue est le veto.

**Implémenté** : `engine.decide_lso`, seuil `iac_veto_below` (35).

> [!SOURCE]
> MoU tableau 8 ; Cahier §1.2 étape 3 (« seuil aligné sur la Classe D du
> classeur Baromètre citoyen ») et §2.2.

## 4.7 La discordance (détecteur de *greenwashing*)

> [!DEFINITION]
> Il y a **discordance majeure** quand ce que l'entreprise déclare dépasse ce
> que le terrain constate d'**au moins 30 points** : **PCL − IAC ≥ 30**.

**Analogie** : une note de frais qui annonce un dîner pour vingt alors que le
restaurant n'a servi que cinq couverts.

**Règle exacte** : l'écart est **signé** : seul un déclaratif *supérieur* au
constat déclenche l'alerte. Conséquences : rapport de discordance, suspension
temporaire des dérogations, audit contradictoire IGF. La LSO et la classe
**sont tout de même calculées** et affichées ; l'issue de la décision devient
« Discordance majeure ».

**Mini-exemples** : PCL 95, IAC 65 → écart 30 → discordance, LSO 80,00 ;
PCL 50, IAC 85 → écart −35 → **pas** de discordance (les riverains jugent
mieux que le plan : ce n'est pas du *greenwashing*). Kitoko : PCL retenu 82,
IAC 42,02 → écart 39,98 → discordance (chapitre 5).

**Implémenté** : `engine.decide_lso` et `engine.compare_axes` (alerte aussi
par axe de l'histogramme), seuil `discordance_min_gap` (30).

> [!SOURCE]
> MoU tableau 8 (« PCL − IAC ≥ 30 ») ; Cahier §1.2 étape 3 et §2.2
> (« Δ(PCL − IAC) ≥ 30 », « Détecteur Greenwashing »). Lecture signée : voir
> chapitre 9.

## 4.8 Le verrou RSE 0,3 %

> [!DEFINITION]
> Le Code minier (art. 258 bis) impose une **dotation de 0,3 % du chiffre
> d'affaires** aux projets de développement communautaire. Si une dotation
> due est **en retard de plus de 6 mois**, le **verrou RSE** ramène à zéro un
> pilier du PCL **avant tout calcul**.

**Règle exacte (telle qu'implémentée)** : le verrou joue si une dotation de
l'entité est **payée partiellement ou pas du tout** (`montant versé <
montant dû`) et que son **échéance est antérieure à aujourd'hui − 6 × 30
jours**. Le pilier ramené à zéro est celui du jeu de seuils (`P4` par
défaut). La note saisie est conservée ; seule la note **retenue** change.

**Mini-exemple (Kitoko)** : dotation 2025, 540 000 dus, 150 000 versés,
échéance le 31/03/2026. À la décision du 30/09/2026, la limite est le
03/04/2026 : l'échéance est antérieure → verrou. Le pilier P4 (15 points
déclarés) est ramené à zéro : **PCL déclaré 97 → PCL retenu 82**.

> [!ATTENTION]
> **Point ouvert** : le Cahier §2.2 dit « mise à zéro immédiate du **Pilier 4
> PCL** » ; le MoU tableau 8 dit « le pilier **concerné** ». Or le pilier 4 du
> classeur PCL porte sur le délotissement et les délais de paiement, sans
> rapport avec la dotation RSE. La plateforme applique P4 (lecture littérale du
> Cahier) mais le pilier est **paramétrable** (`rse_zeroed_pcl_pillar`) en
> attendant l'arbitrage de la Coordination (chapitre 9).

**Implémenté** : `services.rse_overdue` (examine toutes les dotations de
l'entité, toutes périodes) ; `engine.decide_lso` (paramètre `zeroed_pillars`
de `score_grid`) ; la dotation se déclare dans « Profil, bénéficiaires, RSE ».

> [!SOURCE]
> MoU tableau 2 et tableau 8 ; Cahier §2.2 ; Loi n° 18/001 (Code minier
> révisé), art. 258 bis.

## 4.9 Le score LSO : 50 % institutionnel, 50 % citoyen

> [!DEFINITION]
> **Score LSO = 0,50 × PCL + 0,50 × IAC**, arrondi au centième, puis classé
> sur les paliers 35 / 60 / 85.

**Pourquoi 50/50** : c'est la « parité institutionnel / citoyen » du Cahier
(§1.2, étape 2) : ce que l'entreprise a promis et prouvé sur pièces pèse
autant que ce que les riverains constatent. Aucune des deux voix ne peut, à
elle seule, faire la licence.

**Mini-exemple** : PCL 92,5 et IAC 83,5 → 46,25 + 41,75 = **88,0**, classe A
(MoU tableau 10). Le PCL utilisé est le PCL **retenu** (après verrou RSE).

**Implémenté** : `engine.decide_lso` ; pondérations `lso_weight_pcl` et
`lso_weight_iac` du jeu de seuils (leur somme doit valoir 1).

> [!SOURCE]
> MoU §10.1, figure 5, tableau 6 (« pondéré à 50 % ») ; Cahier §1.2 (« Score_LSO
> = (Score PCL × 0,50) + (Score IAC × 0,50) ») et chiffre clé « 50/50 ».

## 4.10 L'ordre de priorité des verrous : jamais une moyenne

> [!DEFINITION]
> Le moteur applique une **séquence fixe**. Un verrou déclenché fixe l'issue ;
> aucune moyenne favorable ne peut l'effacer.

**Ordre** : (1) sas d'intégrité → (2) verrou RSE → (3) verrou de contenu local
(PCL disqualifié) → (4) veto communautaire → (5) discordance → (6) score LSO
et classe. **Précédence de l'issue** : intégrité > contenu local > veto >
discordance. Tous les verrous applicables sont **consignés** dans la décision,
même quand un verrou de rang supérieur fixe l'issue.

**Mini-exemple** : PCL 99 et IAC 34 donneraient une moyenne de 66,5 (classe B).
Le moteur rend pourtant **« Veto communautaire », classe D**, avec les deux
verrous (veto et discordance) consignés.

> [!DIRE]
> « Le moteur n'est pas une moyenne. C'est une suite de portes : si une porte
> est fermée, on ne calcule pas de moyenne pour l'ouvrir. »

> [!SOURCE]
> MoU §10.1 (« l'ordre compte : un dossier qui échoue au sas d'intégrité n'est
> pas évalué plus loin, et aucune moyenne favorable ne peut effacer un verrou
> déclenché ») ; Cahier §1.2.

## 4.11 ICV et TCO : désormais dans les calculateurs TCO

> [!DEFINITION]
> L'**ICV** est la bonification de comparaison que le MoU accorde à une offre
> selon l'IVP de la PME. Le **TCO** (coût total de possession) compare des
> offres sur l'ensemble de leurs coûts, pas seulement sur leur prix facial.

**Ce que dit le MoU** : prix de comparaison = Offre × (1 − IVP / 100 × 0,20),
soit au plus −20 % pour un IVP de 100 ; il sert à classer, jamais à facturer
(§10.4, tableau 9, rappelé au §5.6).

**Ce que fait la plateforme** : le dépouillement des appels d'offres au prix
ajusté a été **retiré le 11 octobre 2026 à la demande du client** (appels,
offres, coefficient ICV des seuils). Le principe est repris dans les
**calculateurs TCO**, hors du moteur d'arbitrage :

- le **calculateur du donneur d'ordre** compare trois offres d'équipement (ou
  deux offres de service) sur leur coût total de possession et affiche le
  **TCO évalué IVP = TCO × (1 − IVP / 100 × coefficient / 100)**, coefficient de
  20 % par défaut (paramètre de référence versionné) ; « cet abattement sert
  uniquement à comparer les offres : le montant contractuel reste le prix
  réel » ;
- l'**argumentaire de la PME** chiffre son offre face à l'offre importée ;
- la **fiche de viabilité** des étudiants-chercheurs teste un projet de
  substitution locale.

L'IVP y est une **hypothèse saisie pour chaque offre**, et non la dernière
évaluation IVP validée du moteur. Les dossiers sont versionnés, signés par
empreinte et examinés par le **Jury Spécial**.

Depuis le 23 octobre 2026, la plateforme suit les **calculateurs TCO version
2026.10** du pack développeur v3.1, reproduits au centime : deux taux d'inflation
(coûts importés et coûts locaux, ce dernier appliqué à l'offre locale), taux
d'apprentissage par défaut de 90 %, aide au calcul de f₂ (droits à
l'importation), robustesse du classement face à neuf scénarios de sensibilité.
Le coefficient de la bonification IVP y est présenté comme une « préférence GCL,
base légale à confirmer ».

> [!DIRE]
> « Le moteur dit qui a le droit d'opérer. Pour choisir entre des offres, la
> plateforme fournit désormais des calculateurs de coût total : on compare ce
> que chaque offre coûtera réellement, et l'ancrage local reçoit sa
> bonification de comparaison, sans jamais changer le prix payé. »

> [!SOURCE]
> MoU tableau 1 (« ICV et TCO »), §10.4, tableau 9 ; Cahier §1.1 (« Algorithme
> TCO ») ; calculateurs du Programme, version 2026.10 (pack v3.1). Implémentation :
> `backend/tco` (guide technique, chapitre 9 ; `docs/tco/moteur-tco.md`).

## 4.12 Le calcul de l'IAC

> [!DEFINITION]
> L'IAC est **calculé**, jamais saisi : chaque ménage note chaque critère sur
> une **échelle de 0 à 4** ; le critère AC1.3 vient du **sondage USSD**.

**Règle exacte** :

- **Note d'un critère = moyenne des réponses acceptées / 4 × maximum du
  critère**, arrondie au centième ; un critère sans réponse vaut 0.
- **AC1.3** (6 pts) : part de votes USSD favorables **≥ 75 % → 6 points** ;
  **50 à 74 % → 3 points** ; **< 50 % → 0**.
- Le calcul n'est possible que sur une campagne **close** et **recevable**
  (quorum atteint, §4.13). L'IAC obtenu doit ensuite être **validé** par le
  régulateur avant d'entrer dans une décision.

**Mini-exemple (campagne Nzuri, 110 ménages acceptés)** :

| Critère | Calcul | Note |
|---|---|---|
| AC2.1 Fonctionnalité des ouvrages (max 10) | somme des réponses 371, moyenne 371 / 110 = 3,3727 ; 3,3727 / 4 × 10 | **8,43** |
| AC4.2 Préservation des rivières (max 5) | moyenne 340 / 110 = 3,0909 ; 3,0909 / 4 × 5 | **3,86** |
| AC1.3 Perception (USSD) | 52 favorables sur 64 votes = 81,25 % ≥ 75 % | **6** |
| IAC (19 critères) | somme des notes | **84,39** |

Pour Kitoko : 26 favorables sur 45 = 57,78 % → 3 points ; Mwinda : 31 sur 50 =
62 % → 3 points.

**Implémenté** : `collecte/engine.iac_scores` et `ussd_points` (barème
`USSD_BANDS`), `collecte/services.compute_iac`.

> [!SOURCE]
> MoU §12 et figure 9 ; Cahier §2.1 ; classeur IAC (barème d'AC1.3).
> L'échelle de 0 à 4 est un choix de mise en œuvre documenté dans
> `collecte/engine.py`.

## 4.13 La chaîne de preuve et la recevabilité de la collecte

> [!DEFINITION]
> La **chaîne de preuve** est l'ensemble des contrôles qui rendent une donnée
> de terrain **opposable** : chiffrement, heure du serveur, position GPS,
> photos prises dans l'application, empreinte numérique, quorum.

**Pourquoi c'est vital** : l'IAC pèse la moitié de la licence et porte le
veto ; il « sera donc contesté par les entreprises qu'il pénalise. Sa valeur
tient entièrement à la solidité de la collecte » (MoU §12).

Chaque formulaire synchronisé est **accepté** ou **rejeté avec son motif**
(et conservé dans les deux cas) :

| Exigence | Contrôle | Motif de rejet affiché |
|---|---|---|
| Position fiable | Précision GPS **≤ 10 m** et point **dans le polygone** de la concession | « Précision GPS insuffisante (23,50 m > 10 m) », « Position hors du périmètre » |
| Heure inviolable | L'heure retenue est **celle du serveur** ; rejet si le terminal est en avance de plus de 5 min ou si la réception arrive plus de 24 h après la saisie | « Horodatage incohérent » |
| Photos | Au moins **2 photos prises dans l'application** (galerie désactivée, métadonnées incrustées), empreintes SHA-256 vérifiées | « Au moins 2 photos … sont requises » |
| Consentement | Le ménage a été informé de l'objet de l'enquête (MoU ch. 26) | « Consentement éclairé du ménage non recueilli » |
| Doublons | Même identifiant de ménage déjà accepté ; formulaire à moins de 3 m d'un autre de la même chefferie ; USSD : un vote par numéro haché | « Ménage déjà enquêté : doublon écarté » |
| Cohérence | Chefferie rattachée à la campagne, réponses complètes, chacune de 0 à 4 | « Réponses manquantes », « hors échelle » |

**Quorum** : la campagne n'est **recevable** qu'avec **au moins 100 ménages
distincts répartis sur au moins 3 chefferies**. En deçà, l'IAC ne peut pas
être calculé.

**Mini-exemple** : la campagne Nzuri compte 114 formulaires : **110
acceptés** sur 4 chefferies et **4 rejetés** (précision GPS de 23,5 m,
ménage en double, position hors périmètre, une seule photo).

**Implémenté** : `collecte/engine.check_submission` et `quorum` ;
`collecte/services._sync_one` (photos, empreintes, doublons) ; application
mobile `mobile/` (SQLCipher, géorepérage, appareil photo seul).

> [!SOURCE]
> MoU §12, figure 9, tableau 12, chapitre 26 ; Cahier §2.1 (« Quorum
> d'échantillonnage valide »).

## 4.14 La non-répudiation : une note scellée ne bouge plus

> [!DEFINITION]
> **Non-répudiation** : une fois soumise, une note ne peut plus être modifiée
> ni niée. Toute correction laisse une trace motivée.

**Ce que fait la plateforme à la soumission** :

1. Elle **fige** le total, la classe, les notes par pilier, les motifs de verrou.
2. Elle calcule une **empreinte SHA-256** de la note (entité, grille et
   version, période, notes de chaque critère). Changer une seule note change
   l'empreinte.
3. Elle calcule la **somme de contrôle SUMPRODUCT** : somme de (note ×
   numéro de ligne du critère dans le classeur). C'est la valeur que les
   classeurs affichent sous la grille ; elle permet de **rapprocher une
   évaluation de la plateforme d'un classeur Excel signé**.
4. Elle consigne le tout dans le **journal d'audit à empreintes chaînées**.

**Mini-exemple** : le PCL d'exemple du classeur totalise 94, somme de
contrôle **2009** (valeurs identiques dans la plateforme et le classeur).
Déplacer un point de PCL1.1 (ligne 12) vers PCL2.1 (ligne 17) laisse le total à
94, mais la somme de contrôle passe à 2009 − 12 + 17 = **2014** : la
manipulation est détectée (test `test_checksum_detects_a_moved_point_that_keeps_the_total`).

**Corriger une note** : on crée une **révision motivée** (10 caractères au
moins) qui recopie notes et pièces ; l'original reste intact et passe
« remplacé » quand la révision est validée. **Contester une note** : l'entité
dépose une **contestation motivée** ; tant qu'elle est ouverte, la note ne peut
pas être validée ; le régulateur la tranche (acceptée : une révision est
attendue ; rejetée : l'évaluation revient à son état antérieur).

**Implémenté** : `services.submit_evaluation`, `_finalize`,
`revise_evaluation`, `contest_evaluation`, `resolve_contestation` ;
`engine.score_grid` (`sumproduct_checksum`).

> [!SOURCE]
> MoU §8 (« la plateforme conserve … la contestation qui l'a suivie »),
> tableau 14 (traçabilité : journal en ajout seul, empreintes chaînées) ;
> classeurs (somme de contrôle SUMPRODUCT sous chaque grille).

![Figure — Une évaluation scellée (IVP de l'Atelier Tshikala) : statut « Validée », total 90, somme de contrôle 1919 et empreinte SHA-256 ; les notes sont en lecture seule](images/evaluation-scellee.png)

## 4.15 La certification par un auditeur invité

> [!DEFINITION]
> Un **auditeur indépendant** accède aux données d'**une seule entité**,
> **pendant la durée de sa mission**, sur **invitation nominative** de la
> Coordination ou de l'ARSP — **jamais de l'entité auditée**.

**Règle exacte** : l'invitation exige un compte portant déjà le rôle
d'auditeur (attribué par un administrateur, non auto-inscriptible) ; elle dure
de 1 à 180 jours (30 par défaut), est révocable, et borne tout accès.
L'auditeur peut noter l'IIAC de l'entité et **signer une certification** :
avis (conforme, conforme avec réserves…), rapport, et empreinte signée
`SHA-256(empreinte de l'évaluation, avis, rapport, horodatage)` ;
l'évaluation passe « en audit » puis doit être revalidée par le régulateur.

**Mini-exemple** : Mwinda Metals (IIAC 48) : le régulateur invite Patrice
Tshiala (cabinet d'audit forensic) pour 90 jours ; mission : vérifier le
registre des bénéficiaires effectifs et le filtrage PPE de l'actionnaire
majoritaire, revoir les flux de paiement 2025-2026.

**Implémenté** : `services.invite_auditor`, `active_invitation`, `certify`,
`revoke_invitation`.

> [!SOURCE]
> MoU §13.1, tableau 13 et encadré « Règle d'invitation des auditeurs » ;
> Cahier §1.2 étape 1 (audit forensic complémentaire).

## 4.16 L'audit déclenché par le régulateur

Le régulateur peut à tout moment mettre en audit une évaluation **soumise ou
validée**, avec un motif d'au moins 10 caractères : l'évaluation passe « en
audit », l'entité est notifiée par e-mail, le motif est tracé ; elle devra
être revalidée. C'est l'action « Déclencher un audit » de la page
d'évaluation.

> [!SOURCE]
> MoU tableau 13 (ARSP : « déclenchement manuel d'audit ») ; Cahier §3.1.
> Implémenté par `services.trigger_audit`.

## 4.17 Le blocage et le déblocage motivé

Une entité est **bloquée** par le disjoncteur d'intégrité (décision LSO
rejetée au sas, ou validation de l'IIAC d'une PME sous 35 ou disqualifiée).
Bloquée, elle ne peut plus ouvrir d'évaluation ; une **révision** reste
possible. Le **déblocage** est une **décision motivée du
régulateur** (au moins 10 caractères), journalisée avec le motif du blocage
et celui du déblocage (`services.unblock_entity`, bouton sur la fiche de
l'entité).

**Mini-exemple** : Mbuyu Sécurité & Gardiennage est bloquée (AC1.1 = 0) et a
déposé une contestation : « le registre des bénéficiaires effectifs a été
déposé au Guichet unique le 12/08/2026 ; le certificat de dépôt était en cours
de délivrance ». Le régulateur peut l'accepter, faire réviser AC1.1, puis
débloquer avec motif.

> [!SOURCE]
> MoU tableau 8 (« blocage du compte ») ; Cahier §1.2 étape 1 (« blocage de
> toute transaction »). Le déblocage motivé est une règle de mise en œuvre.

## 4.18 Le certificat LSO et la vérification par QR code

Après chaque décision, la plateforme produit un **certificat PDF** : page 1,
entité, période, issue, classe, scores, état du sas, jeu de seuils appliqué,
verrous, motivation règle par règle, **empreinte SHA-256 de la décision** et
**QR code** ; page 2, le tableau de bord exécutif (histogramme PCL / IAC). Le
QR code ouvre la page publique `/lso/verification/<empreinte>` qui affiche
« Certificat authentique » et les mêmes informations ; une empreinte modifiée
d'un seul caractère donne « Certificat inconnu ».

L'empreinte de la décision couvre : entité, période, version des seuils,
empreintes des trois évaluations utilisées, issue, LSO, classe.

> [!SOURCE]
> Cahier §3.2 (histogramme « injecté dans le rapport PDF certifié ») et §3.4 ;
> MoU tableau 14 (traçabilité). Implémenté par `arbitrage/tasks.py`
> (`build_certificate_pdf`, tâche Celery `generate_certificate`).

## 4.19 L'index public

> [!DEFINITION]
> L'**index public** est une page sans compte, en lecture seule, qui liste les
> décisions publiées : nom de l'entité, période, classe, issue, codes des
> verrous, date, empreinte.

**Règles** : **désactivé par défaut** ; activation réservée à la Coordination
Générale (administration) ; publication d'une décision par l'ARSP ou
l'administration, **jamais par l'entité** ; **pas avant 30 jours** après la
décision (délai de contradiction) ; jamais de réponse individuelle, de photo,
de position ni d'identité d'enquêteur.

**Mini-exemple** : les décisions de démonstration du 30/09/2026 sont
publiables à partir du 30/10/2026 — si l'index est activé.

> [!ATTENTION]
> Le Cahier §3.1 laisse la question **ouverte** ; l'index est une
> **recommandation du Prestataire** (MoU §13.2). La plateforme est prête, mais
> l'activer est une décision de la Coordination.

> [!SOURCE]
> MoU §13.2 ; Cahier §3.1. Implémenté par `services.set_public_index`,
> `publish_decision` (`CONTRADICTION_DELAY` = 30 jours), `public_index`.

## 4.20 Le versionnement des grilles et des seuils

> [!DEFINITION]
> **Les grilles sont des données, pas du code** : critères, barèmes, points et
> seuils sont stockés en base, **versionnés**, et chaque décision conserve la
> version qui l'a produite.

**Règles** : une grille publiée n'est **jamais modifiée** ; une révision crée
la version N + 1 (le total doit rester celui de la grille) et retire
l'ancienne, qui reste attachée aux évaluations qui l'ont utilisée. Un seul jeu
de seuils est actif ; une modification crée la version suivante, motivée,
contrôlée (C < B < A ≤ 100, rejet IIAC ≤ déblocage, pondérations LSO de
somme 1, délai RSE de 1 à 36 mois). **Une
nouvelle version ne modifie jamais une décision passée** : la décision garde
son jeu de seuils (protégé en base).

> [!SOURCE]
> MoU §9 (« les grilles sont des données, pas du code … Une révision des
> barèmes ne modifie jamais rétroactivement une décision passée »).
> Implémenté par `services.publish_grid_revision` et
> `create_threshold_version` ; test
> `test_threshold_and_grid_versions_never_rewrite_history`.

## 4.21 Les doléances citoyennes et le critère AC5.1

Un riverain dépose une **doléance** sans créer de compte (page `/doleances`,
preuve anti-robot) ou par une brigade (application). Il reçoit un **code de
suivi** `DOL-XXXX-XXXX`. La concession la prend en compte et la clôt avec une
**réponse motivée** ; le régulateur voit toutes les doléances. Le contact
éventuel est chiffré et n'est jamais affiché.

**Lien avec AC5.1** : les indicateurs de traitement (taux de résolution,
accusés de réception en retard au-delà de 72 h, délais médians de prise en
compte et de clôture) **documentent** le critère IAC AC5.1 « traitement
effectif sous 30 jours des plaintes ».

> [!ATTENTION]
> Ces indicateurs **n'alimentent pas automatiquement** la note AC5.1 : comme
> les autres critères IAC (sauf AC1.3), AC5.1 est calculé à partir des
> réponses des ménages. Les statistiques de doléances sont un élément de
> contrôle pour le régulateur.

> [!SOURCE]
> MoU tableau 13 (citoyens : « saisie des doléances ») ; classeur IAC (AC5.1).
> Distinct du portail de signalement anonyme (GlobaLeaks, MoU §14.1). Implémenté
> par `backend/doleances/services.py` (`submit`, `handle`, `statistics`).

# 5. Une décision LSO, pas à pas

## 5.1 La séquence

La décision est rendue par le régulateur (`POST /arbitrage/entites/<id>/decisions`)
pour un donneur d'ordre et une période. Préconditions : un **IIAC validé** et
un **PCL validé** pour la période ; l'**IAC validé** de la période est
nécessaire dès que le dossier n'est pas arrêté avant.

La décision aboutit à l'une de cinq issues :

| Issue (code) | Libellé à l'écran | Classe |
|---|---|---|
| `INTEGRITY_REJECTED` | Rejet : disjoncteur d'intégrité | D |
| `PCL_DISQUALIFIED` | Rejet : verrou contenu local | D |
| `COMMUNITY_VETO` | Veto communautaire | D |
| `DISCORDANCE` | Discordance majeure | A, B ou C (calculée) |
| `LICENSED` | LSO validée | A, B ou C |

```mermaid
%% Figure — Séquence de décision du moteur (MoU §10.1, figure 5 ; Cahier §1.2)
%%{init: {"flowchart": {"rankSpacing": 28, "nodeSpacing": 22, "padding": 6}}}%%
flowchart TD
    START(["Dossier complet : IIAC, PCL, IAC validés"]) --> G{{"1. IIAC ?"}}
    G -->|"< 35 ou verrou"| REJ["Rejet, classe D,<br/>entité bloquée"]
    G -->|"35 à 59 : audit forensic"| RSE{{"2. RSE en retard > 6 mois ?"}}
    G -->|"≥ 60"| RSE
    RSE -->|"oui : P4 du PCL = 0"| L{{"3. PCL3.2 ou PCL5.1 = 0 ?"}}
    RSE -->|non| L
    L -->|oui| PD["PCL disqualifié,<br/>classe D"]
    L -->|non| V{{"4. IAC < 35 ?"}}
    V -->|oui| VETO["Veto communautaire,<br/>classe D"]
    V -->|non| DIS{{"5. PCL − IAC ≥ 30 ?"}}
    DIS -->|oui| DM["Discordance majeure,<br/>LSO et classe calculées"]
    DIS -->|non| LIC["6. LSO = 0,5 PCL + 0,5 IAC<br/>A ≥ 85 · B ≥ 60 · C ≥ 35"]
```

Quelle que soit l'issue, la décision est enregistrée avec sa motivation, son
empreinte SHA-256 et un certificat PDF à QR code. À chaque étape, le moteur écrit une ligne de **motivation** (« Sas
d'intégrité : IIAC 71.00, instruction débloquée. », « Verrou RSE : pilier PCL
P4 ramené à zéro. »…), reprise sur la page de la décision et sur le certificat.

## 5.2 Exemple 1 : le cas d'illustration du MoU (tableau 10)

| Étape | Donnée | Calcul et résultat |
|---|---|---|
| Sas d'intégrité | IIAC = 100 | 100 ≥ 60 → instruction **débloquée** |
| Verrou RSE | aucune dotation en retard | PCL retenu = PCL déclaré |
| Flux A | PCL = 92,5 | pas de verrou de contenu local → **92,5** retenu |
| Flux B | IAC = 83,5 | 83,5 ≥ 35 → veto **levé** |
| Discordance | 92,5 − 83,5 = **9** | 9 < 30 → **pas d'alerte** |
| Score LSO | 0,50 × 92,5 + 0,50 × 83,5 = 46,25 + 41,75 | **88,00** |
| Classe | 88,00 ≥ 85 | **A** — licence validée sans réserve, aucun verrou |

Le moteur rend exactement ces valeurs (test
`test_memorandum_table_10_illustration_case`, recalcul vérifié pour ce
document). La dernière ligne du tableau 10 du MoU (dépouillement : IVP de la
PME = 90 → abattement de comparaison de 18 %) n'est plus calculée par le
moteur depuis le retrait des appels d'offres (§4.11).

> [!SOURCE]
> MoU §10.5, figure 7, tableau 10 ; Cahier §3.4 (jauges 92,5 / 83,5 / 88,0).

## 5.3 Exemple 2 : Kitoko Mining Resources (verrou RSE et discordance)

Données du jeu de démonstration, décision du 30/09/2026 :

| Étape | Donnée | Calcul et résultat |
|---|---|---|
| Sas d'intégrité | IIAC = **71** (P1 20, P2 12, P3 16, P4 13, P5 10) | 71 ≥ 60 → **débloquée** |
| Verrou RSE | Dotation 2025 : 540 000 dus, 150 000 versés, échéance 31/03/2026 | 30/09/2026 − 180 j = 03/04/2026 ; échéance antérieure et dotation incomplète → **verrou RSE** |
| PCL déclaré | **97** (P1 24, P2 23, P3 20, **P4 15**, P5 15) | pilier P4 ramené à zéro : 97 − 15 = **PCL retenu 82** |
| Verrou contenu local | PCL3.2 = 7, PCL5.1 = 6 | aucun à zéro → pas de disqualification |
| IAC | 104 ménages sur 3 chefferies ; USSD 26 / 45 = 57,78 % → AC1.3 = 3 | **IAC = 42,02** ≥ 35 → pas de veto |
| Discordance | 82 − 42,02 = **39,98** | 39,98 ≥ 30 → **discordance majeure** |
| Score LSO | 0,5 × 82 + 0,5 × 42,02 = 41 + 21,01 | **62,01** |
| Classe et issue | 62,01 ≥ 60 | classe **B**, issue **« Discordance majeure »**, verrous `VERROU_RSE` et `DISCORDANCE` |

Histogramme bi-axial (part déclarée / part constatée, en %) :

| Axe | PCL | IAC | Écart | Statut |
|---|---|---|---|---|
| Emploi et recrutement des jeunes (PCL P2 ↔ IAC P3) | 23 / 25 = 92 % | 8,27 / 20 = 41,35 % | 50,65 | Sous surveillance, discordant |
| Réalisations RSE et vigilance (PCL P5 ↔ IAC P2) | 15 / 15 = 100 % | 10,13 / 25 = 40,52 % | 59,48 | Sous surveillance, discordant |
| Ensemble | 82 % | 42,02 % | 39,98 | Sous surveillance, discordant |

> [!DIRE]
> « Kitoko déclare un plan presque parfait, 97 sur 100. Mais elle a versé
> 150 000 sur 540 000 de sa dotation RSE : son pilier 4 tombe à zéro, 82. Et
> sur le terrain, 104 ménages lui donnent 42. Quarante points d'écart : c'est
> une discordance majeure. La licence reste classée B, mais les dérogations
> sont suspendues et l'audit contradictoire de l'IGF est convoqué. »

> [!ATTENTION]
> Une discordance **ne met pas en classe D** : la classe est calculée et
> affichée, mais l'issue de la décision est « Discordance majeure », qui
> déclenche les conséquences du MoU tableau 8. Sans le verrou RSE, l'écart
> aurait été 97 − 42,02 = 54,98 : le verrou RSE réduit le PCL **et donc**
> l'écart.

## 5.4 Exemple 3 : Mwinda Metals (instruction conditionnelle)

| Étape | Donnée | Calcul et résultat |
|---|---|---|
| Sas d'intégrité | IIAC = **48** (UBO déposés mais non certifiés : AC1.1 = 4 / 8 ; actionnaire majoritaire PPE, filtrage incomplet : AC1.2 = 2 / 7) | 35 ≤ 48 < 60 → **instruction conditionnelle**, audit forensic requis avant toute commande ferme |
| Verrou RSE | aucune dotation déclarée | pas de verrou |
| PCL | **72**, PCL3.2 = 7 et PCL5.1 = 6 | retenu 72 |
| IAC | 102 ménages sur 3 chefferies ; USSD 31 / 50 = 62 % → AC1.3 = 3 | **61,96** → pas de veto |
| Discordance | 72 − 61,96 = **10,04** | < 30 → pas d'alerte |
| Score LSO | 0,5 × 72 + 0,5 × 61,96 = 36 + 30,98 | **66,98** |
| Classe et issue | 66,98 ≥ 60 | classe **B**, issue **« LSO validée »**, mention **audit forensic requis** |

Suite donnée : le régulateur invite un auditeur forensic pour 90 jours (§4.15).

> [!DIRE]
> « Mwinda n'est pas rejetée : 48, c'est au-dessus de 35. Mais en dessous de
> 60, le dossier n'avance que sous condition : avant toute commande ferme, un
> auditeur choisi par l'ARSP vérifie les bénéficiaires effectifs et les flux
> de paiement. »

## 5.5 Les autres cas, vérifiés par les tests

| Cas | Données | Résultat du moteur |
|---|---|---|
| Rejet au sas | IIAC 34 | `INTEGRITY_REJECTED`, classe D, LSO non calculée, seul verrou `DISJONCTEUR_IIAC` |
| Rejet par verrou | IIAC avec AC1.1 ou AC3.2 à 0 | IIAC disqualifiée → rejet, quel que soit le total |
| Veto | PCL 99, IAC 34 | `COMMUNITY_VETO`, classe D, verrous veto et discordance consignés |
| Discordance | PCL 95, IAC 65 | `DISCORDANCE`, LSO 80,00 |
| Pas de discordance | PCL 50, IAC 85 | `LICENSED` (écart négatif) |
| Paliers | 85/85 ; 60/60 ; 40/40 | A ; B ; C |
| Verrou de contenu local | PCL5.1 = 0 | `PCL_DISQUALIFIED`, classe D |
| Verrou RSE | PCL d'exemple 94, dotation en retard | PCL retenu 94 − 14 (pilier P4) = 80 |

> [!SOURCE]
> `backend/arbitrage/tests/test_engine.py` ; les valeurs attendues viennent
> des sources (classeurs, MoU), « pour qu'une erreur d'implémentation ne puisse
> pas se valider elle-même ».

## 5.6 Le tableau 9 du MoU et le calculateur TCO

Le MoU illustre l'ICV par trois offres pour un même marché, classées au
**prix ajusté = offre × (1 − IVP / 100 × 0,20)** :

| Soumissionnaire | Offre faciale | IVP | Abattement = IVP / 100 × 20 % | Calcul | Prix ajusté | Rang |
|---|---|---|---|---|---|---|
| A. PME congolaise, atelier en propre, CNSS à jour | 1 000 000 | 90 | 18,0 % | 1 000 000 × 0,82 | **820 000** | **1** |
| B. PME congolaise, ancrage partiel | 930 000 | 55 | 11,0 % | 930 000 × 0,89 | **827 700** | 2 |
| C. Entreprise sans évaluation IVP | 870 000 | 0 | 0,0 % | 870 000 × 1 | **870 000** | 3 |

L'offre A, **plus chère de 130 000 en valeur faciale**, arrive en tête : c'est
« exactement l'effet recherché par le législateur : rémunérer l'ancrage local
réel sans renoncer à la concurrence par les prix » (MoU §10.4).

La plateforme ne dépouille plus d'appels d'offres (retrait du 11 octobre 2026,
à la demande du client). Le même calcul s'obtient dans le **calculateur TCO du
donneur d'ordre**, appliqué au coût total de possession de chaque offre et non
à son seul prix facial : en saisissant les IVP 90, 55 et 0 avec le coefficient
de 20 %, chaque offre reçoit l'abattement de 18 %, 11 % et 0 % ci-dessus, et
le calculateur indique si la bonification change le classement.

> [!SOURCE]
> MoU §10.4 et tableau 9 ; calculateur TCO du donneur d'ordre
> (`backend/tco/engine/equip_do.py`, guide technique §9.1).

# 6. Comment c'est implémenté

## 6.1 L'architecture en une image

```mermaid
%% Figure — Où vivent les règles : écrans, API, services, moteur pur, données
%%{init: {"flowchart": {"rankSpacing": 40, "nodeSpacing": 24}}}%%
flowchart TB
    W1["ÉCRANS<br/>Espaces PME, donneur d'ordre,<br/>régulateur, auditeur, brigade"]:::ui
    W2["ÉCRANS<br/>Administration : grilles,<br/>seuils, campagnes, index"]:::ui
    W3["ÉCRANS<br/>Pages publiques, application<br/>des brigades (hors ligne)"]:::ui
    API["API REST /api/v1<br/>contrôle d'accès par rôle et par objet"]:::api
    S1["SERVICES<br/>arbitrage/services.py<br/>arbitrage/tasks.py"]:::svc
    S2["SERVICES<br/>collecte/services.py<br/>ussd/services.py"]:::svc
    S3["SERVICES<br/>doleances/services.py"]:::svc
    E1["MOTEUR PUR<br/>arbitrage/engine.py"]:::eng
    E2["MOTEUR PUR<br/>collecte/engine.py"]:::eng
    D1["DONNÉES<br/>grilles et seuils versionnés,<br/>évaluations, décisions, journal"]:::dat
    W1 --> API
    W2 --> API
    W3 --> API
    API --> S1
    API --> S2
    API --> S3
    S1 <-->|"notes, seuils / résultat"| E1
    S2 <-->|"réponses / IAC"| E2
    S1 --> D1
    S2 --> D1
    S3 --> D1
    classDef ui fill:#eef1fb,stroke:#1c2d9c
    classDef api fill:#ffffff,stroke:#1c2d9c
    classDef svc fill:#fff4e0,stroke:#f39c0e
    classDef eng fill:#ecfdf3,stroke:#15803d
    classDef dat fill:#f1f5f9,stroke:#64748b
```

Le **moteur** est un ensemble de fonctions **pures** : elles reçoivent des
notes et des seuils, rendent un résultat, et ne lisent ni n'écrivent rien en
base. C'est ce qui permet de les tester exhaustivement contre les classeurs et
le MoU. Les **services** chargent les données, vérifient les droits, appellent
le moteur, enregistrent le résultat et le journalisent.

## 6.2 Le modèle de données en termes simples

| Objet | Ce qu'il représente |
|---|---|
| **Grille** (`GridTemplate`) et **critère** (`Criterion`) | Un référentiel dans une version donnée ; chaque critère porte barème, maximum, pièce, organe de contrôle, ligne du classeur, indicateur « verrou » |
| **Jeu de seuils** (`ThresholdSet`) | Les nombres du moteur (35/60/85, 30, 0,5, 6 mois, pilier RSE), versionnés, un seul actif |
| **Entité évaluée** | Une PME ou un donneur d'ordre, ses bénéficiaires effectifs, ses dotations RSE, son état « bloquée » |
| **Évaluation** et **note de critère** | Une grille remplie pour une entité et une période, avec ses pièces ; brouillon, soumise (scellée), en audit, validée, contestée, remplacée |
| **Campagne**, **formulaire**, **vote USSD** | La collecte citoyenne d'une concession |
| **Décision** | La LSO rendue : les trois évaluations utilisées, le jeu de seuils, les scores, la classe, l'issue, les verrous, la motivation, l'empreinte, le certificat |
| **Invitation d'auditeur**, **certification**, **contestation**, **doléance** | Le contrôle et la contradiction |

## 6.3 Où vit chaque règle

| Règle | Fichier et fonction |
|---|---|
| Notation, verrous de critère, minimum de pilier, somme de contrôle | `arbitrage/engine.py` · `score_grid` |
| Classe A/B/C/D | `arbitrage/engine.py` · `classify` |
| Sas d'intégrité | `arbitrage/engine.py` · `integrity_gate` |
| Séquence LSO, veto, discordance, score, verrous et motivation | `arbitrage/engine.py` · `decide_lso` |
| Retard RSE | `arbitrage/services.py` · `rse_overdue` |
| Décision, empreinte, blocage, notifications, certificat | `arbitrage/services.py` · `render_decision` |
| Histogramme bi-axial et analyse d'écart | `arbitrage/engine.py` · `compare_axes`, `DEFAULT_AXES` |
| Qui peut noter quelle grille | `arbitrage/services.py` · `_can_score` |
| Scellement, révision, contestation | `arbitrage/services.py` · `submit_evaluation`, `_finalize`, `revise_evaluation`, `contest_evaluation`, `resolve_contestation` |
| Blocage d'une PME, déblocage, audit déclenché | `arbitrage/services.py` · `validate_evaluation`, `unblock_entity`, `trigger_audit` |
| Auditeurs | `arbitrage/services.py` · `invite_auditor`, `active_invitation`, `certify` |
| Index public | `arbitrage/services.py` · `set_public_index`, `publish_decision` |
| Versions de grilles et de seuils | `arbitrage/services.py` · `publish_grid_revision`, `create_threshold_version` |
| Recevabilité d'un formulaire, quorum | `collecte/engine.py` · `check_submission`, `quorum` |
| Calcul de l'IAC, barème USSD | `collecte/engine.py` · `iac_scores`, `ussd_points` ; `collecte/services.py` · `compute_iac` |
| Sondage USSD *404# | `ussd/services.py` · `handle`, `verify_signature`, `hash_msisdn` |
| Certificat PDF | `arbitrage/tasks.py` · `build_certificate_pdf` |
| Doléances | `doleances/services.py` · `submit`, `handle`, `statistics` |

## 6.4 Comment on prouve que c'est juste

1. **Les totaux et sommes de contrôle des classeurs** : le moteur recalcule,
   sur les notes d'exemple des quatre classeurs, exactement les valeurs
   calculées par Google Sheets : PCL **94** / somme de contrôle **2009** ;
   IIAC **100** / **2215** ; IAC **84** / **1816** ; IVP **94** / **1991**.
2. **Les tableaux du MoU** : tableau 10 (LSO 88,0, classe A).
3. **Chaque règle** : un test par verrou, par seuil (dont les bornes 34,99 /
   35 / 59,99 / 60), par issue, pour l'écart signé, le verrou RSE, le blocage
   d'une PME rejetée.
4. **Les parcours complets par l'API** : de la saisie au certificat, règles
   des auditeurs, index public et délai de 30 jours, versions qui ne
   réécrivent pas l'histoire, PME bloquée qui ne peut plus ouvrir
   d'évaluation.
5. **La collecte** : GPS, polygone, photos, horloge, doublons, quorum, barème
   USSD, moyenne de Likert.

Les tests du moteur pur (`arbitrage/tests/test_engine.py`,
`collecte/tests/test_engine.py`) vérifient chacune de ces valeurs ; les tests
d'API (`arbitrage/tests/test_api.py`, `collecte/tests/test_api.py`) couvrent
les parcours. Les valeurs attendues sont tirées des sources, jamais
recalculées par le test.

## 6.5 Ce qui se règle sans écrire de code

| Réglage | Où | Effet sur le passé |
|---|---|---|
| Seuils 35/60/85, rejet et déblocage IIAC, veto, discordance, pondérations LSO, délai et pilier RSE | Administration · « Seuils du moteur » (nouvelle version motivée) | Aucun : chaque décision garde sa version |
| Libellé, barème, points, pièce, organe de contrôle, statut verrou d'un critère | Administration · « Grilles d'évaluation » · « Préparer une nouvelle version » | Aucun : les évaluations gardent leur version |
| Campagne IAC : périmètre, chefferies, ménages minimum, chefferies minimum, précision GPS, photos minimum | Administration · « Campagnes IAC » | Propre à chaque campagne |
| Activation de l'index public | Administration · « Moteur d'arbitrage » · « Activer l'index public » | Les décisions restent à publier une par une |
| Axes de l'histogramme PCL / IAC (`lso_axes`) | Paramètre en base, sans écran (shell d'administration, à journaliser) | Les décisions gardent les axes calculés à leur date |

> [!ATTENTION]
> Restent **dans le code** : l'écart signé de la discordance, le barème USSD
> (75 / 50 %), le seuil de 75 % des statuts d'axes, le minimum de pilier
> d'une grille publiée (recopié tel quel par une révision), le délai de 30
> jours de l'index.

# 7. Visite guidée des écrans

## 7.1 Ordre de démonstration et comptes

Ordre conseillé (45 à 60 minutes) : **PME → donneur d'ordre → régulateur →
auditeur → collecte → administration → citoyen**. Il suit le chemin d'un
dossier : la déclaration, la décision, le contrôle, la preuve de terrain, le
paramétrage, la transparence.

| Acteur | Compte de démonstration |
|---|---|
| PME (classée) | `contact@tshikala-mecanique.demo.cd` |
| PME (bloquée) | `contact@mbuyu-gardiennage.demo.cd` |
| Donneur d'ordre (classe A) | `dg@nzuri-cuivre.demo.cd` |
| Donneur d'ordre (discordance) | `dg@kitoko-mining.demo.cd` |
| Donneur d'ordre (conditionnelle) | `dg@mwinda-metals.demo.cd` |
| Régulateur ARSP | `regulateur@arsp.demo.cd` |
| Auditeur | `auditeur@cabinet.demo.cd` |
| Administration | `admin@gcl.cd` (mot de passe d'administration propre) |

Mot de passe commun des comptes de démonstration : `Decouverte!2026#GCL`.
La connexion est limitée à 5 tentatives par minute et par adresse : préparez
les sessions dans des fenêtres séparées avant la réunion.

> [!ATTENTION]
> Ne présentez que les données de démonstration (Nzuri, Kitoko, Mwinda,
> Tshikala, Kayembe, Kanyama, Mbuyu, et la concession Bilanga des parcours du
> guide utilisateur). Les entités nommées « E2E … », « PME Alpha / Beta » ou
> « Concession auditée … » sont créées par les tests automatisés.

## 7.2 PME

![Figure — Tableau de bord de la PME (Atelier Tshikala) : IVP 90 / 100 validé, classe A, piliers et paliers unifiés](images/pme-tableau-de-bord.png)

> [!DIRE]
> « La PME voit sa note, sa classe et le détail de ses piliers. Son IVP mesure
> son ancrage local ; dans le calculateur TCO de l'acheteur, il lui vaut une
> bonification de comparaison, sans qu'elle ait à baisser ses prix. »

![Figure — Saisie d'une grille (IVP) : pour chaque critère, le barème, la pièce attendue, l'organe de contrôle, la note, un commentaire et les pièces justificatives ; le critère verrou P2.1 est signalé](images/grille-saisie-ivp.png)

> [!DIRE]
> « Le barème est sous les yeux de celui qui saisit : il ne choisit pas sa
> note, il applique la grille et joint la preuve. Le critère verrou est marqué
> en rouge, et la règle du pilier 2 est rappelée en haut. »

![Figure — PME bloquée par le disjoncteur d'intégrité (Mbuyu) : bannière de blocage, impossibilité d'ouvrir une évaluation](images/pme-bloquee.png)

> [!DIRE]
> « Mbuyu a 68 en IVP, ce serait une classe B. Mais elle n'a déclaré aucun
> bénéficiaire effectif : le critère verrou AC1.1 est à zéro, son IIAC est
> disqualifiée, son compte est bloqué. Elle a contesté : c'est au régulateur
> de trancher, avec motif. »

> [!ATTENTION]
> La bannière indique « IIAC < 35 », alors que l'IIAC de Mbuyu totalise 79 et
> que le blocage vient du **verrou AC1.1**. Si la question est posée : le
> disjoncteur joue pour une IIAC sous 35 **ou** disqualifiée par un verrou.

## 7.3 Donneur d'ordre

![Figure — Tableau de bord du donneur d'ordre (Nzuri) : PCL 92, IIAC 92, IAC 84,39, dernière décision LSO 88,2 classe A et histogramme déclaré / constaté](images/do-tableau-de-bord.png)

![Figure — Décision LSO de Nzuri : classe A, 88,2 ; sas débloqué ; aucun verrou ; motivation règle par règle ; téléchargement du certificat et page de vérification](images/decision-nzuri.png)

> [!DIRE]
> « Chaque décision dit pourquoi : la motivation reprend les étapes du moteur
> dans l'ordre. Ici, sas d'intégrité franchi avec 92, aucun verrou, 0,5 × 92
> + 0,5 × 84,39 = 88,20 : classe A. »

![Figure — Histogramme bi-axial et analyse d'écart de Nzuri : pour chaque axe, engagement déclaré (PCL) et constat des ménages (IAC) ; la ligne pointillée marque le seuil de veto de 35 %](images/decision-histogramme-nzuri.png)

> [!DIRE]
> « Le tableau de bord n'affiche jamais une note seule : chaque engagement est
> confronté au terrain (Cahier §3.2). L'axe RSE est déclaré à 100 %, constaté à
> 84,6 % : écart de 15 points, sous le seuil de discordance. »

> [!ATTENTION]
> La correspondance des axes (emploi des jeunes : PCL P2 ↔ IAC P3 ; RSE et
> vigilance : PCL P5 ↔ IAC P2) est une **proposition** du Prestataire, à
> valider par la Coordination (chapitre 9).

![Figure — Décision de Kitoko : classe B 62,01, issue « Discordance majeure » ; verrous RSE et discordance avec leur autorité d'appui ; PCL retenu 82 (déclaré 97) ; histogramme très déséquilibré](images/decision-kitoko.png)

> [!DIRE]
> « Voilà le moteur au travail : le plan dit 97, le moteur retient 82 parce
> que la dotation RSE n'est pas versée, et les riverains disent 42. Deux
> verrous, chacun avec son autorité : les Ministères pour la RSE, l'ARSP et
> les Mines pour la discordance. »

![Figure — Certificat LSO (décision de Nzuri) : page 1, décision motivée, empreinte SHA-256 et QR code ; page 2, tableau de bord exécutif et histogramme PCL / IAC](images/certificat-lso.png)

![Figure — Page publique ouverte par le QR code : « Certificat authentique », avec les mêmes informations que le certificat](images/verification-certificat.png)

![Figure — La même page avec une empreinte modifiée d'un caractère : « Certificat inconnu »](images/verification-falsifie.png)

> [!DIRE]
> « N'importe qui, un banquier, un journaliste, un bailleur, scanne le QR code
> et voit si le certificat est authentique. Changez un seul caractère : le
> certificat est inconnu. »

![Figure — Doléances reçues par la concession : prise en compte et réponse motivée ; indicateurs de traitement (critère AC5.1)](images/doleances-traitement.png)

## 7.4 Régulateur (ARSP)

![Figure — Tableau de bord consolidé du régulateur : entités, comptes bloqués, évaluations à valider, contestations ; délai médian dossier complet → décision (cible 15 jours ouvrables) ; campagnes recevables ; répartition par classe et par issue](images/regulateur-tableau-de-bord.png)

> [!DIRE]
> « L'ARSP voit tout le portefeuille : qui est classé où, qui est bloqué, ce
> qui attend une validation, et deux indicateurs du MoU : le délai entre
> dossier complet et décision, et la part des campagnes recevables. »

![Figure — Analyse des écarts PCL / IAC : pour chaque concession, PCL retenu, IAC, écart, classe et issue ; Kitoko ressort avec 39,98 points d'écart](images/regulateur-ecarts.png)

![Figure — Fiche d'une entité (Mwinda) : évaluations, décision LSO, bénéficiaires effectifs (actionnaire majoritaire PPE) et dotation RSE ; « Inviter un auditeur »](images/regulateur-fiche-mwinda.png)

![Figure — IIAC de Mwinda notée par le régulateur : 48 / 100, classe C ; commentaires sur AC1.1 (UBO non certifiés) et AC1.2 (actionnaire PPE) ; somme de contrôle et empreinte](images/regulateur-iiac-mwinda.png)

![Figure — Décision de Mwinda : classe B 66,98 et bandeau « Instruction conditionnelle : IIAC entre 35 et 59 : un audit forensic est requis avant toute commande ferme »](images/decision-mwinda.png)

![Figure — File « Validations et contestations » : la contestation de Mbuyu sur AC1.1 attend d'être tranchée](images/regulateur-file.png)

![Figure — Trancher une contestation : décision motivée, acceptée ou rejetée](images/contestation-tranchee.png)

> [!DIRE]
> « Une contestation bloque la validation tant qu'elle est ouverte. Le
> régulateur tranche avec un motif ; si elle est fondée, l'entité dépose une
> révision, et l'ancienne note reste au dossier. »

![Figure — Auditeurs invités : invitation nominative, mission et durée ; invitations actives et révocables](images/regulateur-auditeurs.png)

![Figure — Déclencher un audit sur une évaluation, avec un motif obligatoire](images/declencher-audit.png)

![Figure — Traçabilité d'une décision : empreinte et publication à l'index possible à partir du 25 novembre 2026 (délai de contradiction de 30 jours)](images/decision-publication.png)

## 7.5 Auditeur

![Figure — Missions de l'auditeur : seules les entités couvertes par une invitation active sont visibles](images/auditeur-missions.png)

![Figure — Certification signée dans le cadre de la mission : avis et rapport ; l'empreinte signée lie l'avis à la note scellée](images/auditeur-certification.png)

> [!DIRE]
> « L'auditeur ne voit que l'entité pour laquelle il est invité, et seulement
> pendant sa mission. Sa certification est signée par une empreinte qui la lie
> à la note exacte qu'il a examinée. »

## 7.6 Collecte citoyenne

![Figure — Campagne IAC de Nzuri : quorum (110 / 100 ménages, 4 / 3 chefferies), 4 formulaires refusés, USSD 64 votes à 81,25 % favorables → 6 points à AC1.3 ; périmètre ; brigades ; questionnaire](images/campagne-iac-nzuri.png)

![Figure — Avancement et recevabilité d'une campagne (parcours Bilanga) : « Quorum atteint : campagne recevable »](images/quorum-atteint.png)

![Figure — Espace web de la brigade : campagne ouverte, avancement et quorum ; la saisie se fait dans l'application mobile hors ligne](images/brigade-avancement.png)

![Figure — Écrans du sondage USSD *404# : textes exacts de la plateforme (ussd/services.py) ; reconstitution, la plateforme ne fournit pas d'écran web pour l'USSD](images/ussd-ecrans.png)

> [!DIRE]
> « Le ménage n'a pas besoin de smartphone ni d'internet : il compose *404#.
> Son numéro n'est jamais stocké, seulement une empreinte ; il ne peut voter
> qu'une fois par campagne. Seule la première question compte dans l'IAC, au
> critère AC1.3 ; les deux autres sont conservées comme indicateurs. »

> [!ATTENTION]
> Le code `*404#` doit être loué auprès des opérateurs et un contrat
> d'agrégateur signé (engagement du Commanditaire). En démonstration, les
> votes passent par un simulateur de l'API, désactivé en production.

## 7.7 Administration (Coordination Générale)

![Figure — Moteur d'arbitrage côté administration : grilles, seuils, campagnes ; index public désactivé par défaut ; seuils actifs (version 1)](images/admin-moteur.png)

![Figure — Seuils du moteur : formulaire de la version suivante (motif obligatoire) et historique des versions](images/admin-seuils.png)

> [!DIRE]
> « Si la Coordination décide demain que le veto passe à 40, c'est un
> formulaire, pas un développement. La version 2 s'applique aux nouvelles
> décisions ; les décisions rendues avec la version 1 ne bougent pas. »

## 7.8 Citoyen

![Figure — Déposer une doléance sans compte : concession, chefferie, catégorie, description, contact facultatif chiffré](images/doleance-formulaire.png)

![Figure — Le code de suivi remis au citoyen](images/doleance-code.png)

![Figure — Doléances vues par le régulateur, toutes concessions, avec les indicateurs de traitement](images/doleances-regulateur.png)

![Figure — Index public des licences : « Index non publié » tant que la Coordination ne l'a pas activé](images/index-public.png)

# 8. Questions qu'on vous posera

**1. Une entreprise peut-elle tricher sur son auto-évaluation ?**
Elle peut déclarer trop, mais cela se voit. Chaque note exige une pièce et
désigne l'organe qui la contrôle ; le régulateur valide ; il peut déclencher un
audit. Surtout, le PCL est confronté à l'IAC : un plan gonflé de 30 points par
rapport au terrain déclenche la discordance (MoU tableau 8). Et l'entreprise ne
note jamais son intégrité ni son IAC.

**2. Pourquoi 50/50 entre le plan et le terrain ?**
C'est la parité « institutionnel / citoyen » voulue par le Cahier (§1.2) et
reprise par le MoU (tableau 6) : ni la preuve sur pièces ni la perception des
riverains ne doivent à elles seules faire la licence. La pondération est un
paramètre versionné ; la changer est une décision de la Coordination.

**3. Que se passe-t-il si les communautés sont manipulées ?**
La collecte est faite par des brigades affectées par la Coordination, sous la
supervision d'un organisme indépendant désigné pour la campagne ; chaque
formulaire est géolocalisé (≤ 10 m, dans le périmètre), horodaté par le
serveur, photographié dans l'application, scellé par empreinte ; les doublons
sont rejetés ; il faut au moins 100 ménages sur 3 chefferies. L'USSD est
limité à un vote par numéro. Le bourrage d'une seule chefferie ne suffit donc
pas. Enfin, la décision est contestable et un audit peut être déclenché.

**4. La bonification IVP change-t-elle le montant payé ?**
Non. Dans le calculateur TCO du donneur d'ordre, le « TCO évalué IVP » sert
uniquement à comparer les offres ; le montant contractuel reste le prix réel
(MoU §10.4). La plateforme ne gère plus d'appels d'offres depuis le
11 octobre 2026, à la demande du client.

**5. Qui peut modifier un seuil, et est-ce que ça change les anciennes décisions ?**
Seule l'administration (Coordination Générale), en créant une nouvelle version
motivée et contrôlée. Les décisions passées gardent la version qui les a
produites (MoU §9).

**6. Pourquoi 35 et pas 50, comme dans le courriel de la Coordination ?**
Le MoU (tableau 8) et le Cahier (§1.2, §2.2) fixent 35, et le Cahier explique
avoir abandonné « le seuil isolé à 50 pts qui ne correspondait à aucune
classification existante » pour s'aligner sur la classe D des classeurs. Le MoU
dit que le Cahier prévaut pour les règles de calcul. Si la Coordination
confirme 50 par écrit, c'est un réglage de seuil, sans développement.

**7. Comment prouver qu'une note n'a pas été modifiée ?**
Par son empreinte SHA-256, figée à la soumission et consignée dans le journal
d'audit chaîné, et par la somme de contrôle SUMPRODUCT, comparable à celle du
classeur Excel signé. Pour une décision : l'empreinte imprimée sur le
certificat se vérifie publiquement par le QR code.

**8. Et sans réseau sur le terrain ?**
L'application des brigades fonctionne entièrement hors ligne : base chiffrée,
GPS, photos ; elle synchronise au retour du réseau, et c'est alors l'heure du
serveur qui fait foi (une saisie reçue plus de 24 h après est rejetée). Côté
habitants, l'USSD fonctionne sur tout téléphone, sans internet.

**9. Et si une PME est bloquée à tort ?**
Elle conteste (motif obligatoire) ; tant que la contestation est ouverte, la
note ne peut pas être validée. Le régulateur tranche avec motif ; une
révision corrige la note sans effacer l'originale ; le déblocage est une
décision motivée et journalisée du régulateur.

**10. Un très bon plan peut-il compenser un mauvais IAC ?**
Non. Sous 35 d'IAC, c'est le veto, quelle que soit la qualité du plan ; au-delà,
un écart de 30 points ou plus déclenche la discordance. Aucune moyenne ne
lève un verrou (MoU §10.1).

**11. Pourquoi la discordance ne joue-t-elle que dans un sens ?**
Parce qu'elle détecte le *greenwashing* : un plan qui promet plus que ce que
le terrain constate. Si les riverains jugent mieux que le plan, il n'y a rien
à suspecter (lecture du MoU tableau 8 ; voir chapitre 9).

**12. Qui choisit les auditeurs ? L'entreprise peut-elle payer « son » auditeur ?**
L'invitation est émise par la Coordination ou l'ARSP, jamais par l'entité
auditée ; la plateforme le refuse techniquement (MoU §13.1). L'invitation est
nominative, limitée à une entité et dans le temps, révocable.

**13. Les réponses des ménages sont-elles publiques ?**
Non. Ni réponses individuelles, ni photos, ni positions, ni identité des
enquêteurs ne sont publiées (MoU §13.2, ch. 26). Les numéros USSD ne sont
jamais stockés en clair.

**14. Une décision peut-elle être publiée immédiatement ?**
Non : l'index est désactivé par défaut, et une décision n'est publiable que 30
jours après avoir été rendue, sur décision de l'ARSP ou de la Coordination.

**15. Que se passe-t-il si une entreprise n'a pas encore d'IAC ?**
Pas de LSO : le moteur refuse de rendre la décision (« Aucune campagne IAC
recevable »), sauf si le dossier est déjà arrêté au sas d'intégrité ou par un
verrou de contenu local.

**16. Une PME sans IVP est-elle pénalisée ?**
Pas par le moteur : l'IVP n'entre pas dans la LSO. Dans le calculateur TCO,
une offre saisie sans IVP (0) ne reçoit simplement aucune bonification de
comparaison (cas C du MoU tableau 9).

**17. Que veut dire « instruction conditionnelle » concrètement ?**
IIAC entre 35 et 59 : le dossier avance et la LSO est calculée, mais la
décision porte « audit forensic requis avant toute commande ferme ». Le
régulateur invite un auditeur.

**18. Le verrou RSE efface-t-il la note du pilier ?**
Non : la note saisie est conservée ; seule la note retenue pour le calcul est
mise à zéro, et la décision affiche les deux (PCL déclaré 97, retenu 82 pour
Kitoko).

**19. Le moteur peut-il se tromper de calcul ?**
Ses résultats sont testés contre les valeurs calculées par les classeurs
officiels et contre les tableaux chiffrés du MoU, et ces tests tournent en
intégration continue à chaque modification. Chaque décision enregistre ses entrées, sa version de seuils et
sa motivation : elle est recalculable.

**20. Les grilles peuvent-elles évoluer ?**
Oui, par nouvelle version publiée par l'administration ; la validation
formelle des grilles par le Commanditaire est d'ailleurs un engagement du
MoU (tableau 18, chapitre 23).

# 9. Points encore ouverts

Ces points sont présentés tels quels au client. Pour chacun, la plateforme
applique déjà une règle, et le réglage peut évoluer sans remettre en cause les
décisions passées (sources : `docs/mou/rapport-ecarts.md` §7, guide technique
§7.9).

> [!DIRE]
> « Sur chacun de ces points, la plateforme a pris la lecture la plus fidèle
> aux documents contractuels, et chaque réglage est versionné. Ce que nous
> vous demandons, c'est une décision écrite, pas un développement. »

| N° | Point | Sources en tension | Règle appliquée aujourd'hui | Qui tranche |
|---|---|---|---|---|
| 1 | Seuil du disjoncteur IIAC et du veto : 35 ou 50 | MoU tableau 8 et Cahier §2.2 : 35 ; courriel de la Coordination : 50 | **35** (jeu de seuils v1), modifiable sans code | Coordination, par écrit |
| 2 | Discordance signée ou absolue | MoU : « PCL − IAC ≥ 30 » ; Cahier : « Δ(PCL − IAC) ≥ 30 » ; courriel : \|PCL − IAC\| | **Écart signé** (détecteur de *greenwashing*) ; non paramétrable | Coordination |
| 3 | Pilier ramené à zéro par le verrou RSE | Cahier §2.2 : « Pilier 4 PCL » ; MoU : « pilier concerné » ; P4 = délais de paiement | **P4**, paramétrable (`rse_zeroed_pcl_pillar`) | Coordination |
| 4 | Axes de l'histogramme PCL / IAC | Les grilles n'ont pas de correspondance pilier à pilier ; Cahier §3.2 donne trois axes d'exemple | Proposition : emploi des jeunes (P2 ↔ P3), RSE et vigilance (P5 ↔ P2), ensemble ; paramètre `lso_axes` | Coordination |
| 5 | PCL3.1 libellé « Clause Verrou » | Libellé du critère vs formule de verdict du classeur | **Pas un verrou** (la formule fait foi) | Coordination (révision de grille) |
| 6 | Classeur IAC : « CLASSE A » pour 84 | Texte fixe du classeur vs paliers | La classe est **calculée** : 84 → **B** | Information |
| 7 | Formule TCO | Cahier §1.1 : « Offre × [1 − (IVP × 0,20)] » (prix négatif dès IVP > 5) ; MoU §10.4 : IVP / 100 | Formule du **MoU**, appliquée par la bonification IVP du calculateur TCO du donneur d'ordre (dépouillement retiré le 11/10/2026) | Information |
| 8 | Dépouillement et licence du donneur d'ordre | MoU §10.4 : dépouillement « lorsque la licence du donneur d'ordre est validée » | Sans objet depuis le retrait des appels d'offres (11/10/2026) ; les calculateurs TCO ne sont pas conditionnés à la LSO | Coordination, si elle souhaite ce conditionnement |
| 9 | Index public | Cahier §3.1 : question ouverte ; MoU §13.2 : recommandation | Prêt, **désactivé par défaut** | Coordination / ARSP |
| 10 | Version du Cahier | MoU : « V3.6 » ; PDF fourni : « V3.5 — corrections appliquées » | Règles du PDF fourni (identiques à celles que le MoU attribue à la V3.6) | Information |
| 11 | Durée de « 6 mois » du verrou RSE | « Retard de plus de 6 mois » (MoU, Cahier) | Approximée par 6 × 30 = **180 jours** ; toutes les dotations de l'entité, toutes périodes | Coordination |
| 12 | Doléances et AC5.1 | MoU tableau 13 ; classeur IAC | Statistiques de doléances fournies au régulateur ; **pas** de report automatique dans la note AC5.1 | Coordination |
| 13 | Rôle du SIC | Ni le MoU ni le Cahier ne lui donnent de rôle | Renseignable, **hors décision** | Coordination |
| 14 | Validation formelle des grilles | MoU tableau 18 et chapitre 23 | Grilles v1 extraites des classeurs du 19/09/2026 | Commanditaire |

# 10. Fiche mémo

| Concept | Règle | Source |
|---|---|---|
| Grilles | IIAC, PCL, IAC, IVP sur 100 ; SIC sur 30 (hors décision) | MoU tab. 6, fig. 3 |
| Classes | **A ≥ 85 · B 60–84 · C 35–59 · D < 35** (D seulement après verrou) | MoU tab. 7 ; Cahier §1.2 |
| Sas IIAC | **< 35** ou verrou AC1.1 / AC3.2 → rejet + blocage · **35–59** conditionnelle + audit forensic · **≥ 60** débloquée | MoU §10.1, tab. 8 ; Cahier §1.2 |
| Verrous de grille | PCL3.2, PCL5.1 (PCL) · AC1.1, AC3.2 (IIAC) · P2.1 et **P2 ≥ 15** (IVP version 2 ; 12 en version 1) | Classeurs (pack v3.1 pour l'IVP version 2) |
| Verrou RSE | Dotation 0,3 % en retard **> 6 mois** (180 j) → pilier PCL **P4** à zéro avant calcul | MoU tab. 8 ; Cahier §2.2 |
| Veto | **IAC < 35** → classe D | MoU tab. 8 ; Cahier §1.2 |
| Discordance | **PCL retenu − IAC ≥ 30** (signé) → suspension, audit IGF ; classe calculée | MoU tab. 8 ; Cahier §2.2 |
| Score LSO | **0,5 × PCL + 0,5 × IAC**, arrondi au centième | MoU §10.1 ; Cahier §1.2 |
| Ordre | Sas → RSE → contenu local → veto → discordance → LSO ; jamais une moyenne | MoU §10.1 |
| Bonification IVP | **TCO × (1 − IVP / 100 × 0,20)** dans le calculateur TCO du donneur d'ordre, comparaison seulement, montant contractuel inchangé ; appels d'offres retirés le 11/10/2026 | MoU §10.4, tab. 9 |
| IAC | Critère = **moyenne (0–4) / 4 × max** ; AC1.3 USSD : **≥ 75 % → 6 · 50–74 % → 3 · < 50 % → 0** | Classeur IAC ; MoU §12 |
| Collecte | GPS **≤ 10 m** dans le polygone · heure serveur · **2 photos** in-app · consentement · doublons (ménage, 3 m, numéro haché) | MoU tab. 12 |
| Quorum | **100 ménages distincts, 3 chefferies** | MoU tab. 12 ; Cahier §2.1 |
| Non-répudiation | Note scellée à la soumission · SHA-256 · SUMPRODUCT (note × ligne) · révision et contestation motivées | MoU §8, tab. 14 |
| Auditeur | Invité par Coordination / ARSP, jamais par l'entité ; 1 entité, 1–180 j, révocable | MoU §13.1 |
| Index public | Désactivé par défaut · publication **≥ 30 j** après décision · ARSP / Coordination | MoU §13.2 |
| Versions | Grilles et seuils versionnés ; une décision garde sa version | MoU §9 |
| MoU tab. 10 | IIAC 100 · PCL 92,5 · IAC 83,5 · écart 9 · **LSO 88,0 · A** | MoU §10.5 |
| MoU tab. 9 | 1 000 000 / IVP 90 → **820 000** · 930 000 / 55 → **827 700** · 870 000 / — → **870 000** (illustration du MoU, reproductible dans le calculateur TCO) | MoU §10.4 |
| Démo | Nzuri 92 / 92 / 84,39 → **88,20 A** · Kitoko 71 / 97→82 / 42,02 → **62,01 B, discordance + RSE** · Mwinda 48 / 72 / 61,96 → **66,98 B, audit forensic** | Jeu de démonstration |
