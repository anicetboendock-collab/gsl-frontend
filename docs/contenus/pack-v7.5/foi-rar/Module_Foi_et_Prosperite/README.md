# Module « Foi et Prospérité » (DCL) — Pack développeur du site GCL

Sous-entrées : 1. Dimanche du Contenu Local · 2. Vendredi du Contenu Local · 3. Sabbat du Contenu Local

Version : 2026-10-26 20h26 (heure de Kinshasa)
Éditeur : Incubateur Génération Contenu Local (IGCL-ASBL)
Référence fonctionnelle : TDR « Foi et Prospérité : Dimanche, Vendredi et Sabbat du Contenu Local » (document de travail du 25 octobre 2026)

> Génération Contenu Local est une initiative portée par l'Incubateur Génération Contenu Local.

## 1. Objet du module

Le module ajoute à la plateforme GCL une **entrée « Foi et Prospérité »**, ouverte à tous les croyants, avec trois sous-entrées qui partagent le même moteur :

| Sous-entrée | Tradition (`tradition`) | Jour de culte | Rendez-vous mensuel | Levée de fonds |
| --- | --- | --- | --- | --- |
| Dimanche du Contenu Local | `CHRETIEN_DIMANCHE` | dimanche | dernier dimanche du mois | dernier dimanche du trimestre |
| Vendredi du Contenu Local | `MUSULMAN_VENDREDI` | vendredi | dernier vendredi du mois, après la prière | dernier vendredi du trimestre |
| Sabbat du Contenu Local | `ADVENTISTE_SABBAT` | samedi | dernier samedi du mois (horaire paramétrable) | dernier samedi du trimestre (horaire paramétrable) |

Dans le code et dans ce pack, « Église » (`eglise`) désigne toute **communauté de foi** partenaire (église, mosquée, église adventiste) et « Dimanche » (`dimanche`) tout **jour de rendez-vous**, quelle que soit la tradition. Les libellés affichés s'adaptent à la tradition (voir `01_Specification_fonctionnelle.md`, §0).

Le module couvre :

1. un nouveau **type de compte « Foi et Prospérité »**, ouvert par chaque communauté de foi partenaire, qui choisit sa sous-entrée ;
2. le **parcours « Foi et Prospérité »** du site, avec ses trois sous-entrées : le fidèle **s'inscrit librement** en déclarant sa communauté ; c'est **au dépôt de son projet** qu'il saisit le **code de son Église**, demandé à son pasteur, et que sa qualité de membre est **validée par le pasteur ou l'Ambassadeur GCL** dans un délai de 5 jours ;
2 bis. un **tableau de bord du fidèle**, au même titre que celui du pasteur ou du représentant de la communauté ;
3. la **soumission d'un projet d'entreprise** par le fidèle, puis son étude, sa structuration et sa validation par GCL ;
4. l'**envoi de la fiche-projet validée** à l'Église ;
5. le **rendez-vous mensuel** (dernier jour de culte du mois, communauté hôte tournante dans chaque tradition) et la **levée de fonds** (dernier jour de culte du trimestre, simultanée dans toutes les communautés partenaires de la même tradition) ;
6. l'enregistrement des **collectes par projet**, des **procès-verbaux de comptage** co-signés et des **dons Mobile Money** ;
7. le **décaissement par tranches** après attestation de jalon par GCL ;
8. l'**accompagnement de 24 mois** jusqu'à la maturité ;
9. la **transparence** (page publique de chaque projet pour les donateurs, rapports trimestriels) ;
10. le calcul du **score du Prix du Bon Berger du Contenu Local** ;
11. la **bibliothèque du Kit Foi et Prospérité** : kit commun, modèles et 12 guides mensuels par tradition, avec le guide du mois affiché dans les tableaux de bord.

## 2. Contenu du pack

| Fichier | Contenu |
| --- | --- |
| `01_Specification_fonctionnelle.md` | Acteurs, rôles, parcours, règles métier, calendrier, notifications |
| `02_Modele_de_donnees.sql` | Schéma PostgreSQL du module (tables, contraintes, vues) |
| `03_API_DCL.yaml` | Contrat OpenAPI 3.0 des points d'accès du module |
| `04_Ecrans_et_tableaux_de_bord.md` | Écrans par profil, contenu de chaque tableau de bord |
| `05_Contenus_page_site_DCL.md` | Textes de la page publique « Dimanche du Contenu Local » du site |
| `06_Tests_acceptation.md` | Scénarios d'acceptation à faire passer avant mise en production |
| `07_Kit_Foi_et_Prosperite.md` | Structure du kit, catalogue des ressources à charger, calendrier des thèmes, règles d'affichage et de validation |

## 3. Intégration au pack existant

- Le module est **indépendant de l'architecture** retenue (monolithe modulaire ou microservices, décision en cours) : il se branche comme un module « dcl » dans un monolithe, ou comme un service « dcl-service » exposant l'API décrite ici.
- Il **réutilise** les briques communes de la plateforme : authentification, comptes utilisateurs, profil PME, Parcours PME, diagnostic IVP-PME et Attestation GCL, génération des attestations avec QR code et code-barres, notifications, tableau de bord.
- Les tables existantes supposées sont `utilisateur`, `projet_pme` (ou équivalent), `attestation`. Adapter les clés étrangères aux noms réels du pack.
- Les tables du module sont regroupées dans le schéma PostgreSQL `dcl` (ex. `dcl.projet`). Préfixe des routes : `/api/dcl/`.

## 4. Règles à ne pas enfreindre

- **GCL ne détient jamais les fonds.** La plateforme enregistre et affiche les flux ; l'argent est sur le compte « Fonds des Bâtisseurs » de chaque Église.
- **Aucun paiement à GCL** n'est possible dans le module : l'étude du projet, le Parcours PME et l'inscription sont gratuits.
- **L'accès au dépôt de projet ne dépend jamais des dons** du fidèle.
- **Données personnelles** : responsable du traitement = l'Incubateur IGCL-ASBL ; contact protection.donnees@generationcontenulocal.cd. Consentement explicite à l'inscription.
- Les montants et la liste nominative des donateurs ne sont **jamais publics sans accord** du donateur.

## 5. Points encore ouverts (à ne pas figer dans le code)

Rendre paramétrables, sans redéploiement :
- la règle du Prix du Bon Berger par édition (2027 : fidèles inscrits ; 2028 : entreprises créées) et la date d'arrêt des chiffres ;
- les quatre conditions de maturité ;
- le délai de clôture des soumissions avant la fin du trimestre (3 semaines par défaut) ;
- l'option « prise de participation » des fidèles (désactivée par défaut, en attente de revue juridique) ;
- l'abondement par les partenaires de l'Incubateur (désactivé par défaut) ;
- l'horaire du Sabbat du Contenu Local (`sabbat_horaire` : `APRES_COUCHER_SOLEIL` par défaut, ou `DIMANCHE`), à trancher avec les responsables adventistes ;
- le nom du Prix (Bon Berger ou nom commun aux trois traditions) et la devise affichée ;
- le contenu des guides du kit : il est chargé et modifié dans la bibliothèque, jamais codé en dur ; les guides du Vendredi restent `A_VALIDER` tant que les imams partenaires ne les ont pas validés.
