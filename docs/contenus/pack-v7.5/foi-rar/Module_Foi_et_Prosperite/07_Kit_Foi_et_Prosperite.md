# 07 — Kit Foi et Prospérité : catalogue des ressources à charger

Source éditoriale : document « Kit Foi et Prospérité — Contenu local » (Claude Docs, version du 26 octobre 2026). Le contenu est **chargé dans la table `dcl.ressource_kit`** par l'équipe éditoriale GCL depuis le back-office ; il n'est jamais codé en dur. Ce fichier fixe les codes, les catégories et les champs attendus.

## 1. Kit commun (`categorie = KIT_COMMUN`, `tradition = NULL`)

| Code | Titre | Visible du fidèle |
| --- | --- | --- |
| KC-00 | Présentation du kit | Non |
| KC-01 | Le projet en une page et les trois messages clés | Oui |
| KC-02 | Le parcours du fidèle et le rôle de chacun | Oui |
| KC-03 | Conduire le rendez-vous mensuel | Non |
| KC-04 | Conduire la levée de fonds trimestrielle (introduction d'une minute en version Église et mosquée, règles du comptage) | Non |
| KC-05 | Ce qu'il faut dire et ne pas dire | Non |
| KC-06 | Foire aux questions | Oui |

## 2. Modèles (`categorie = MODELE`, `tradition = NULL`, libellés adaptés à la tradition)

| Code | Modèle | Champs pré-remplis |
| --- | --- | --- |
| MOD-ANN | Annonce au culte ou à la prière | Rendez-vous, date, thème du mois, lieu de la Session, horaire (Sabbat) |
| MOD-WA | Message WhatsApp | Rendez-vous, date, lieu, thème, date de clôture, Ambassadeur et téléphone (le code se demande au pasteur) |
| MOD-AFF | Affiche d'inscription (A3) | Sous-entrée, nom de la communauté, QR code vers l'inscription, Ambassadeur (sans le code de la communauté) |
| MOD-PV | Procès-verbal de comptage | Communauté, code, ville, date, trimestre, références de collecte et porteurs des projets présentés |
| MOD-RT | Rapport trimestriel à afficher | Communauté, trimestre, indicateurs calculés par la plateforme |
| MOD-LR | Lettre de recommandation | Voir le document « Charte de l'Ambassadeur GCL et lettre de recommandation » |
| MOD-CH | Charte de l'Ambassadeur GCL | Idem |

Remplacements de libellés pour les modèles : `Église` → `mosquée` ; `culte` → `prière du vendredi` ; `pasteur` → `imam` (tradition `MUSULMAN_VENDREDI`), selon la table du §0.1 de la spécification.

## 3. Guides mensuels (`categorie = GUIDE_MENSUEL`)

Structure du `contenu_md` de chaque guide : **Textes** (ou **Références**), **Idée centrale**, **Plan** (3 points), **Illustration**, **Appel à l'action**, **Session**. Pour le Sabbat, **Illustration** et **Appel à l'action** sont remplacés par **Pendant le sabbat** et **Après le sabbat**.

Champs courts à renseigner pour la version fidèle : `references_txt`, `idee_centrale`, `theme_session`.

### 3.1. Dimanche du Contenu Local (`CHRETIEN_DIMANCHE`, codes GM-DIM-01 à 12)

| Mois | Thème | Textes | Session |
| --- | --- | --- | --- |
| 1 | Dieu et l'argent : ce que dit vraiment la Bible | Deutéronome 8.18 ; Ecclésiaste 5.18-19 | Présentation du Programme GCL |
| 2 | La loi qui ouvre la porte | Néhémie 2.20 ; Néhémie 3 | Loi n° 26/018 : ce qu'est le contenu local |
| 3 | Le Congo et ses richesses | Deutéronome 8.7-10 | Neuf pôles stratégiques, cinq zones économiques |
| 4 | La femme vertueuse et prospère | Proverbes 31.10-31 ; Actes 16.14-15 ; Nombres 27.1-11 | Femmes entrepreneures |
| 5 | La main diligente | Proverbes 10.4 ; 2 Thessaloniciens 3.10 | Bootcamp (gratuit) |
| 6 | L'héritage des pères, transmis aux enfants | 1 Rois 21.3 ; Proverbes 13.22 | Étudiants : Mémoire-Projet, Triade d'Innovation (loi n° 26/031) |
| 7 | La parabole des talents | Matthieu 25.14-30 | Loi n° 26/017 : sous-traitance ; Parcours PME |
| 8 | La richesse amassée peu à peu | Proverbes 13.11 | Intégrité, refus du prête-nom |
| 9 | Le Jubilé : ne pas céder son héritage | Lévitique 25.10-13 | Capital congolais des PME |
| 10 | Riches en bonnes œuvres | 1 Timothée 6.17-19 | Emploi des jeunes, mentorat |
| 11 | Ne pas amasser des trésors périssables | Matthieu 6.19-21 | Commande publique et marchés des grandes entreprises |
| 12 | Chercher d'abord le Royaume | Matthieu 6.33 | Préparation de la Conférence |

### 3.2. Vendredi du Contenu Local (`MUSULMAN_VENDREDI`, codes GM-VEN-01 à 12)

**Statut initial : `A_VALIDER`.** Publication seulement après validation religieuse (§12.3 de la spécification).

| Mois | Thème | Références | Session |
| --- | --- | --- | --- |
| 1 | Le khalîfa sur la terre | 2:30 ; 11:61 ; 67:15 | Présentation du Programme GCL |
| 2 | « Dispersez-vous sur la terre » | 62:9-10 | Loi n° 26/018 : ce qu'est le contenu local |
| 3 | Que la richesse ne circule pas entre quelques-uns | 59:7 | Neuf pôles stratégiques, cinq zones économiques |
| 4 | La part des femmes | 4:32 ; Khadîdja | Femmes entrepreneures |
| 5 | Le travail de ses mains | 53:39 ; al-Bukhârî 2072, 1471 | Bootcamp (gratuit) |
| 6 | Yûsuf, gardien compétent | 12:55 ; 28:26 | Étudiants : Mémoire-Projet, Triade d'Innovation (loi n° 26/031) |
| 7 | Le commerce licite par consentement mutuel | 2:275 ; 4:29 | Loi n° 26/017 : sous-traitance ; Parcours PME |
| 8 | La juste mesure | 11:84-85 ; 83:1-3 ; Muslim 102 ; al-Bukhârî 2079 | Intégrité, refus du prête-nom |
| 9 | Écrire les engagements | 2:282 | Contrats, comptabilité, formalisation |
| 10 | Le chemin du marché | 49:10 ; al-Bukhârî 2048 | Financement de croyant à croyant |
| 11 | Le beau prêt et l'aumône qui fait croître | 2:245 ; 2:261 ; 2:264 | Commande publique et marchés des grandes entreprises |
| 12 | Belle part ici-bas, belle part dans l'au-delà | 2:201 ; 28:77 | Préparation de la Conférence |

### 3.3. Sabbat du Contenu Local (`ADVENTISTE_SABBAT`, codes GM-SAB-01 à 12)

| Mois | Thème | Textes | Session (après le sabbat) |
| --- | --- | --- | --- |
| 1 | Tu travailleras six jours | Exode 20.8-11 | Présentation du Programme GCL |
| 2 | Intendants de Dieu | Genèse 1.26-28 ; 2.15 ; 1 Chroniques 29.14 | Loi n° 26/018 : ce qu'est le contenu local |
| 3 | La terre donnée pour en vivre | Deutéronome 8.7-18 | Neuf pôles stratégiques, cinq zones économiques |
| 4 | La femme vertueuse et prospère | Proverbes 31.10-31 ; Actes 16.14-15 | Femmes entrepreneures |
| 5 | La main diligente | Proverbes 10.4 ; 2 Thessaloniciens 3.10 | Bootcamp (gratuit) |
| 6 | Daniel, fidèle et excellent | Daniel 1 ; 6.3 | Étudiants : Mémoire-Projet, Triade d'Innovation (loi n° 26/031) |
| 7 | La parabole des talents | Matthieu 25.14-30 | Loi n° 26/017 : sous-traitance ; Parcours PME |
| 8 | La richesse amassée peu à peu | Proverbes 13.11 | Intégrité, refus du prête-nom |
| 9 | L'année de relâche | Deutéronome 15.1-11 | Financement de fidèle à fidèle, sans intérêt |
| 10 | Le Jubilé : ne pas perdre l'héritage | Lévitique 25.8-17 | Capital congolais des PME |
| 11 | Le vrai culte et la justice | Ésaïe 58.6-14 | Commande publique et marchés des grandes entreprises |
| 12 | Une année de grâce du Seigneur | Luc 4.16-21 | Préparation de la Conférence |

## 4. Règles d'affichage à respecter

- Le guide du mois suit le **calendrier des thèmes** (`dcl.cycle_calendrier`) et non le numéro du mois civil.
- La **version fidèle** ne montre que `titre`, `references_txt`, `idee_centrale` et `theme_session`.
- Pendant les heures du sabbat, aucune notification de collecte ni d'inscription n'est envoyée aux membres d'une communauté `ADVENTISTE_SABBAT`.
- Les citations portent leur source : Louis Segond pour la Bible, traduction de Muhammad Hamidullah pour le Coran ; la mention « sens » est conservée.
- Pied de page de tout PDF généré : « Génération Contenu Local est une initiative portée par l'Incubateur Génération Contenu Local. » et +243 82 999 0005.

## 5. Exemple de chargement

```sql
INSERT INTO dcl.ressource_kit (code, categorie, tradition, mois_cycle, titre, references_txt,
  idee_centrale, theme_session, contenu_md, statut)
VALUES ('GM-SAB-01', 'GUIDE_MENSUEL', 'ADVENTISTE_SABBAT', 1, 'Tu travailleras six jours',
  'Exode 20.8-11',
  'Le commandement du sabbat est aussi un commandement du travail : six jours de travail fidèle, un jour de repos consacré.',
  'Présentation du Programme GCL et du parcours Foi et Prospérité',
  '(contenu Markdown complet du guide)', 'A_VALIDER');

INSERT INTO dcl.cycle_calendrier VALUES ('ADVENTISTE_SABBAT', 2027, 1, 1);
```
