# 01 — Spécification fonctionnelle du module « Foi et Prospérité »

## 0. Entrée « Foi et Prospérité » et trois sous-entrées

- Menu principal du site et de la plateforme : **Foi et Prospérité**, avec trois sous-entrées : **1. Dimanche du Contenu Local**, **2. Vendredi du Contenu Local**, **3. Sabbat du Contenu Local**.
- Chaque communauté de foi déclare sa `tradition` à l'ouverture du compte ; un croyant ne voit dans « Ma communauté » que les communautés actives, filtrables par tradition.
- Un seul moteur : même parcours de projet, mêmes règles de collecte, même accompagnement, même Prix. Seuls changent le **jour de culte**, les **libellés** et les **contenus spirituels** (kit du responsable religieux).

### 0.1. Libellés selon la tradition

| Clé technique | CHRETIEN_DIMANCHE | MUSULMAN_VENDREDI | ADVENTISTE_SABBAT |
| --- | --- | --- | --- |
| `eglise` | Église | Mosquée / communauté | Église adventiste |
| rôle `PASTEUR` | Pasteur / prêtre | Imam | Pasteur / ancien |
| `dimanche` (rendez-vous) | Dimanche du Contenu Local | Vendredi du Contenu Local | Sabbat du Contenu Local |
| culte | Culte | Prière du vendredi | Culte du sabbat |
| kit | Kit Pasteur | Kit de l'Imam | Kit Pasteur adventiste |
| contribution | Don | Aumône volontaire (sadaqa) | Don |

### 0.2. Règles propres aux traditions
- **MUSULMAN_VENDREDI** : rendez-vous après la prière du vendredi ; aucun instrument ne porte d'intérêt (déjà la règle générale) ; la contribution est une aumône volontaire, distincte de la zakat.
- **ADVENTISTE_SABBAT** : paramètre `sabbat_horaire`. `APRES_COUCHER_SOLEIL` = Session et collecte le samedi soir après le coucher du soleil ; `DIMANCHE` = Session et collecte reportées au lendemain. Aucune collecte n'est planifiable pendant les heures du sabbat.
- Une communauté peut déclarer des **activités exclues** (liste libre) : un projet relevant d'une activité exclue ne peut pas lui être envoyé.

## 0 bis. Parcours « Foi et Prospérité » sur le site

- Le site affiche un **parcours « Foi et Prospérité »** avec trois sous-entrées : **Dimanche du Contenu Local**, **Vendredi du Contenu Local**, **Sabbat du Contenu Local**.
- Chaque sous-entrée propose deux portes :
  1. **« Je représente une communauté »** — ouverture du compte « Foi et Prospérité » par le pasteur, l'imam ou le représentant (voir §2) ;
  2. **« Je suis fidèle, je m'inscris »** — inscription libre du fidèle, qui déclare sa communauté ; le code de l'Église et la validation par le pasteur ou l'Ambassadeur GCL n'interviennent qu'au dépôt du projet (voir §2 bis).
- Un fidèle inscrit accède aux enseignements, à la Session, au Bootcamp et à son tableau de bord. Seul le **dépôt d'un projet** exige le code de l'Église et la validation de la communauté.

## 1. Acteurs et rôles

| Acteur | Type de compte | Rôle dans le module |
| --- | --- | --- |
| Fidèle | Compte utilisateur standard + communauté déclarée | S'inscrit librement, déclare sa communauté, dépose son projet avec le code de son Église, suit son accompagnement |
| Communauté de foi partenaire | **Compte « Foi et Prospérité »** (tradition au choix) | Reçoit les fiches-projets, organise les collectes, enregistre les montants, rend compte |
| → Responsable religieux (pasteur, prêtre, imam, ancien) | Rôle `PASTEUR` dans le compte | Administrateur du compte |
| → Ambassadeur GCL (titulaire et suppléant) | Rôle `AMBASSADEUR`, délégué par le pasteur | Gère le compte de l'Église au quotidien, valide sous 5 jours la qualité de membre des fidèles qui déposent un projet, gère le code de l'Église, le calendrier, les annonces et les rapports |
| → Référent local | Rôle `REFERENT` | Calendrier, annonces, relances |
| → Trésorier | Rôle `TRESORIER` | Saisie des collectes, des PV et des tranches |
| → Membre extérieur du comité de comptage | Rôle `COMPTEUR_EXTERNE` | Co-signe les PV de comptage |
| Donateur | Visiteur ou compte utilisateur | Consulte la page de transparence d'un projet, donne par Mobile Money |
| Équipe GCL | Back-office | Étudie, structure, valide, envoie, atteste les jalons |
| Responsable suivi-évaluation GCL | Back-office | Indicateurs, rapports, score Bon Berger |
| Jury indépendant de la conférence | Accès lecture | Consulte les scores pour le Prix du Bon Berger |

Un utilisateur peut avoir plusieurs rôles (ex. un fidèle qui est aussi trésorier de son Église).

## 2. Ouverture d'un compte Église

1. Formulaire « Inscrire ma communauté » : **tradition** (sous-entrée), nom, dénomination, activités exclues éventuelles, ville, commune, adresse, téléphone, courriel, pasteur responsable, référent local, trésorier, membre extérieur du comité de comptage, références du compte « Fonds des Bâtisseurs » (banque ou Mobile Money).
2. Statut initial : `EN_ATTENTE`.
3. Vérification par l'Incubateur (appel du pasteur, contrôle des pièces).
4. Statut `ACTIVE` → l'Église apparaît dans la liste « Mon Église » proposée aux fidèles.
5. Statuts possibles ensuite : `SUSPENDUE` (abus signalé, rapport en retard > 60 jours), `RETIREE`.

Seules les Églises `ACTIVE` reçoivent des projets et participent aux Dimanches de la levée de fonds.

## 2 bis. Inscription du fidèle et validation au dépôt du projet

### Principe
L'inscription est **libre** : le fidèle crée son compte et **déclare** sa communauté, sans code et sans validation. La vérification n'intervient qu'au moment où elle compte, **au dépôt d'un projet** : le fidèle demande alors à son pasteur (imam, ancien) le **code de son Église**, le saisit, et le pasteur ou l'**Ambassadeur GCL** **valide** sous 5 jours qu'il est bien membre de la communauté. Le code rattache le projet à la bonne Église ; la validation en garantit la sincérité.

### Étape 1 — L'inscription (libre)
| Champ | Obligatoire | Remarque |
| --- | --- | --- |
| Sous-entrée et communauté déclarée | Oui | Choix dans la liste des communautés `ACTIVE` de la sous-entrée, ou « Ma communauté n'est pas encore partenaire » |
| Nom, post-nom, prénom | Oui | Doivent correspondre à la pièce d'identité au palier 2 |
| Sexe, année de naissance | Oui | Pour les cibles femmes et jeunes |
| Téléphone | Oui | Confirmé par un code reçu par SMS ; un numéro = un compte |
| Commune, ville | Oui | |
| Membre de cette communauté depuis (année) | Oui | |
| **Responsabilité dans la communauté** | Oui | Choix unique : membre simple, responsable de département, membre d'un comité ou du conseil, serviteur ou ouvrier, responsable religieux adjoint, autre (à préciser) |
| **Département(s) ou ministère(s)** | Non (plusieurs choix) | Liste propre à chaque tradition, modifiable par GCL (voir ci-dessous) |
| Profession ou activité actuelle | Non | Aide à l'orientation |
| Code secret (4 à 6 chiffres) | Oui | |
| Consentement au traitement des données | Oui | Mention de la donnée religieuse sensible |

**Listes de départements par défaut (paramétrables)** :
- **Dimanche du Contenu Local** : jeunesse, mamans / femmes, hommes, chorale et louange, intercession, évangélisation, école du dimanche, protocole et accueil, diaconat et social, finances et trésorerie, communication et médias, autre.
- **Vendredi du Contenu Local** : comité de la mosquée, enseignement (madrasa), association des femmes, jeunesse, appel à la prière, social et entraide, finances, autre.
- **Sabbat du Contenu Local** : anciens, diacres et diaconesses, École du sabbat, jeunesse adventiste, ministère de la femme, ministère des hommes, intendance, santé et tempérance, musique, communication, autre.

Le compte est actif dès la confirmation du téléphone. Le fidèle a son tableau de bord, son QR code de Session, les enseignements du mois et les parcours GCL. La communauté **voit ses inscrits déclarés** (nombre, départements) pour la mobilisation, sans avoir à les valider.

### Étape 2 — Le dépôt du projet : code de l'Église et validation
1. Le fidèle rédige son projet (`BROUILLON`). Pour le déposer, il **saisit le code de son Église**, qu'il obtient auprès de son pasteur, de l'Ambassadeur GCL ou du référent.
2. Le code est vérifié (Église `ACTIVE`, de la sous-entrée du fidèle). S'il désigne une autre communauté que celle déclarée, le fidèle confirme le changement.
3. Une **demande de validation** est créée ; le projet passe `ATTENTE_COMMUNAUTE`. Le pasteur et l'Ambassadeur sont notifiés et voient la fiche du fidèle (responsabilité, département, ancienneté) et le titre du projet.
4. Le pasteur ou l'Ambassadeur **valide** (« J'atteste que cette personne est membre de notre communauté ») ou **refuse** avec un motif. Une lettre de recommandation signée et cachetée peut être générée en PDF et versée au dossier.
5. **Délai : 5 jours.** Relance automatique à J+3. Sans réponse à J+5, la demande est signalée au pasteur et au référent GCL ; elle n'est **jamais** validée automatiquement.
6. Validé : le fidèle devient **membre validé** de la communauté ; le projet passe `SOUMIS` et entre dans la file d'étude de GCL. Refusé : le projet revient en `BROUILLON` avec le motif ; le fidèle peut corriger le code ou s'adresser à son pasteur.

La validation vaut pour la suite : un fidèle déjà validé qui dépose un nouveau projet dans la même communauté n'a pas à ressaisir le code. La date de clôture d'un trimestre s'apprécie au passage en `SOUMIS` : un projet encore en attente de validation à la clôture passe au trimestre suivant.

### Le code de l'Église
- **Un code par Église**, attribué à l'activation du compte, par exemple `FP-DIM-KIN-0042` (`FP` = Foi et Prospérité ; `DIM` / `VEN` / `SAB` = sous-entrée ; `KIN` = ville ; `0042` = numéro de l'Église).
- Il est **remis par le pasteur** (ou l'Ambassadeur, ou le référent) au fidèle qui veut déposer un projet. Il n'est pas affiché publiquement : l'affiche de la communauté invite à l'inscription, sans le code.
- Le code seul ne valide rien : il rattache la demande à l'Église, qui doit encore valider.
- **Renouvellement** : le pasteur ou l'Ambassadeur peut changer le code à tout moment. Les membres déjà validés ne sont pas touchés ; les demandes en attente restent valables.

### L'Ambassadeur GCL
- **Désignation** par le pasteur depuis son tableau de bord ; un titulaire et un suppléant au plus. Révocable à tout moment par le pasteur.
- **Conditions** : être membre validé de l'Église, identité vérifiée par GCL (palier 2), accepter la charte de l'Ambassadeur.
- **Ce qu'il peut faire** : valider ou refuser la qualité de membre des fidèles qui déposent un projet, gérer et renouveler le code de l'Église, gérer le calendrier, les annonces, les relances, les rapports trimestriels, suivre les projets des fidèles.
- **Ce qu'il ne peut pas faire** : désigner un autre Ambassadeur, signer les tranches ou les procès-verbaux de comptage (réservés au pasteur et au trésorier), valider sa propre demande, modifier ses propres données de membre.
- **Conflit d'intérêts** : il se déclare et s'abstient pour un proche ; la demande est alors traitée par le pasteur ou le suppléant.
- **Traçabilité** : chaque décision est enregistrée avec son auteur ; le pasteur voit un récapitulatif hebdomadaire.
- **Responsabilité** : le pasteur reste responsable des validations faites en son nom. Une validation de complaisance (non-membre, prête-nom) peut entraîner la suspension de l'Ambassadeur, voire de l'Église.

### Règles générales
- **Un numéro, un compte, une communauté déclarée** à la fois.
- **Changement de communauté** : libre pour la communauté déclarée ; pour un membre validé, une nouvelle validation par la nouvelle Église est nécessaire au prochain dépôt. Un projet déjà présenté ou financé reste rattaché à l'Église qui l'a financé.
- **Retrait** : l'Église peut retirer un membre validé avec motif ; s'il porte un projet en cours, la décision est soumise à GCL.
- **Prix du Bon Berger** : seuls les **membres validés** sont comptés (voir §8.1) ; les inscrits simplement déclarés ne le sont pas.
- **Anti-abus** : 5 essais de code d'Église erronés → blocage de 30 minutes ; alerte si de nombreuses demandes viennent d'un même appareil ou si une Église valide un nombre anormal de membres en peu de temps.
- **Paliers suivants inchangés** : vérification de la pièce d'identité par GCL pour déposer un projet (palier 2) ; correspondance entre le nom du porteur et le titulaire du compte de l'entreprise pour recevoir des fonds (palier 3).
- **Changement de téléphone** : jamais en libre-service ; confirmation de l'Église et vérification par GCL, puis 48 heures sans versement.

## 2 ter. Tableau de bord du fidèle

Chaque fidèle inscrit dispose d'un tableau de bord, comme le pasteur ou le représentant de la communauté.

| Bloc | Contenu |
| --- | --- |
| Ma communauté | Nom, sous-entrée, pasteur / imam, statut (déclarée ou membre validé), prochains rendez-vous (mensuel et levée de fonds) |
| Mon QR code | Accès à la Session après le culte ou la prière |
| Mon parcours | Parcours GCL suivi (Parcours PME, Bootcamp, Mémoire-Projet), étapes franchies |
| Mon projet | Frise des statuts, avis de GCL, fiche-projet, date de présentation prévue |
| Mon financement | Montant visé, montant réuni publié, tranches versées et à venir |
| Mon accompagnement | Mentor, prochains jalons (M3 à M24), pièces à déposer, cellule SOS-Dirigeant |
| Mes contributions | Dons faits aux projets de ma communauté, reçus téléchargeables |
| Projets à soutenir | Projets validés de ma communauté, avec lien vers leur page de transparence |
| Enseignement du mois | Thème biblique ou coranique du mois, ressources |
| Messages | Échanges avec l'équipe GCL et avec ma communauté |

## 3. Parcours d'un projet

| Étape | Statut du projet | Qui agit | Règle |
| --- | --- | --- | --- |
| 1 | `BROUILLON` | Fidèle | Formulaire : idée, marché visé, besoin estimé, pièces ; palier 2 (identité vérifiée) requis pour déposer |
| 1 bis | `ATTENTE_COMMUNAUTE` | Fidèle puis Église | Dépôt avec le code de l'Église ; validation de la qualité de membre sous 5 jours (§2 bis) ; sauté si le fidèle est déjà membre validé de cette Église |
| 2 | `SOUMIS` | Système | Membre validé ; le projet entre dans la file d'étude de GCL |
| 3 | `EN_ETUDE` | GCL | Viabilité, marché, conformité, absence de prête-nom |
| 4 | `EN_STRUCTURATION` | GCL + fidèle | Plan d'affaires, forme juridique, budget détaillé, jalons |
| 5a | `VALIDE` | GCL | Avis écrit ; génération de la fiche-projet |
| 5b | `A_RETRAVAILLER` | GCL | Retour écrit motivé ; le fidèle peut resoumettre |
| 6 | `ENVOYE_EGLISE` | GCL | Fiche-projet transmise au compte Église, au plus tard J-7 |
| 7 | `EN_COLLECTE` | Église | Présenté au Dimanche de la levée de fonds |
| 8a | `FINANCE` | Système | Montant cible atteint |
| 8b | `PARTIELLEMENT_FINANCE` | Système | Reporté au trimestre suivant ou réorganisé par phases |
| 9 | `EN_ACCOMPAGNEMENT` | GCL | 24 mois, jalons M3, M6, M12, M18, M24 |
| 10 | `MATURE` | GCL | Les 4 conditions de maturité sont remplies |
| — | `ABANDONNE` | GCL | Projet arrêté ; fonds non versés réaffectés selon §6.5 |

Transitions interdites : un projet ne peut pas passer en `ENVOYE_EGLISE` sans statut `VALIDE` ; aucune tranche ne peut être enregistrée hors `EN_ACCOMPAGNEMENT` (sauf la première tranche, déclenchée au passage `FINANCE`).

## 4. Calendrier

### 4.1. Rendez-vous mensuel
- Date : **dernier jour de culte de chaque mois** selon la tradition : dernier dimanche, dernier vendredi ou dernier samedi (calcul automatique, voir §9).
- Une communauté hôte par mois **et par tradition**, choisie dans le planning annuel.
- Contenu : culte thématique, Session réservée aux fidèles inscrits, stand d'inscription.

### 4.2. Levée de fonds trimestrielle
- Date : **dernier jour de culte de mars, juin, septembre et décembre**, selon la tradition.
- **Simultanée dans toutes les communautés `ACTIVE` de la même tradition** ; chacune présente les projets validés de ses propres croyants.
- ADVENTISTE_SABBAT : horaire selon `sabbat_horaire` (§0.2).
- Clôture des soumissions éligibles : **21 jours avant** le Dimanche de la levée de fonds (paramètre `delai_cloture_jours`, défaut 21).
- Envoi des fiches-projets aux Églises : au plus tard **J-7**.
- Un projet validé après la clôture passe automatiquement au trimestre suivant.

## 5. Session après le culte : contrôle d'accès

- Réservée aux fidèles **inscrits sur la plateforme**.
- Contrôle à l'entrée par **QR code** du compte (scan au stand) ; un non-inscrit peut créer son compte sur place puis entrer.
- La présence est enregistrée (`dcl.presence_session`) ; elle alimente les indicateurs de l'Église.

## 6. Collecte, comptage et décaissement

### 6.1. Références de collecte
- Chaque projet `ENVOYE_EGLISE` reçoit une **référence de collecte unique** (ex. `DCL-KIN-CMP-2027T1-004`) utilisée sur l'urne et pour le Mobile Money.

### 6.2. Procès-verbal de comptage
- Saisi par le trésorier le jour même : montant en espèces par projet, en USD et en CDF.
- **Signature électronique obligatoire de 3 personnes au moins, dont le membre extérieur** (`COMPTEUR_EXTERNE`).
- Un PV non co-signé sous 48 h déclenche une alerte au référent GCL.
- Après signature, le PV est **verrouillé** (aucune modification ; correction uniquement par PV rectificatif motivé).

### 6.3. Dons Mobile Money et virements
- Enregistrés par projet, avec la référence de collecte.
- Intégration aux opérateurs Mobile Money : à préciser selon les opérateurs retenus ; à défaut, import CSV des relevés par le trésorier.

### 6.4. Publication
- Montant réuni par projet **publié automatiquement à J+7** sur la page de transparence du projet et dans le compte Église.
- Nom des donateurs affiché uniquement si case « J'accepte que mon nom soit affiché » cochée.

### 6.5. Excédent et insuffisance
- **Excédent** : affecté au prochain projet validé de la même Église (affichage préalable de cette règle avant la collecte).
- **Insuffisance** : projet `PARTIELLEMENT_FINANCE`, représenté au trimestre suivant, ou plan réorganisé par phases par GCL.
- **Abandon** : solde non versé affecté au prochain projet validé de la même Église.

### 6.6. Décaissement par tranches
- Le plan de financement validé contient des tranches liées à des jalons.
- **Une tranche ne peut être marquée « versée » qu'après une attestation de jalon par GCL** (horodatée, signée électroniquement).
- Paiement direct au fournisseur recommandé : champ `beneficiaire_paiement` (porteur ou fournisseur).
- Double signature côté Église (pasteur + trésorier) pour chaque tranche.

## 7. Accompagnement de 24 mois

| Jalon | Échéance | Contenu attendu | Pièce |
| --- | --- | --- | --- |
| M3 | 3 mois après la 1re tranche | Entreprise formalisée, compte de l'entreprise ouvert | Statuts, RCCM, attestation bancaire |
| M6 | 6 mois | Activité démarrée, premiers clients | Factures, registre des ventes |
| M12 | 12 mois | Diagnostic IVP-PME classe A ou B → Attestation GCL | Attestation GCL (QR code) |
| M18 | 18 mois | Référencement chez un donneur d'ordres, 1er marché | Bon de commande ou contrat |
| M24 | 24 mois | Bilan de maturité | Rapport de maturité |

Classe C au diagnostic IVP-PME → plan de mise à niveau puis nouveau diagnostic (jalon M12 prolongé).

### 7.1. Conditions de maturité (paramétrables)
1. entreprise formalisée et active ;
2. Attestation GCL en cours de validité ;
3. au moins un client régulier ;
4. couverture des charges sans nouveau soutien de l'Église sur les 3 derniers mois.

## 8. Classement du Prix du Bon Berger du Contenu Local

Le classement est **calculé uniquement à partir des données de la plateforme**, jamais à partir de déclarations. **Un classement par sous-entrée** (Dimanche, Vendredi, Sabbat) : un lauréat par sous-entrée.

### 8.1. Édition 2027 : nombre de fidèles inscrits et validés
- **Valeur** : nombre de **membres validés** par la communauté au dépôt d'un projet, encore rattachés à la date d'arrêt (`fidele_eglise.jusqu_au IS NULL`, issus d'une demande `RECOMMANDE`).
- **Exclus** : inscrits simplement déclarés, demandes en attente ou refusées, membres retirés ou partis, comptes annulés pour fraude.
- **Date d'arrêt** : 30 juin 2027, 23 h 59, heure de Kinshasa (paramètre `prix_date_arret`).
- **Départage** : 1) projets validés par GCL ; 2) projets entièrement financés ; 3) date d'atteinte du total (la plus ancienne l'emporte).

### 8.2. Édition 2028 : nombre d'entreprises créées
- **Valeur** : nombre d'entreprises dont le porteur était rattaché à la communauté à la présentation du projet, dont le projet a été validé par GCL et financé en tout ou partie par la levée de fonds de la communauté, dont le jalon M3 (formalisation) est attesté par GCL, et qui sont toujours actives à la date d'arrêt.
- **Période** : depuis le lancement du projet jusqu'au 30 juin 2028, 23 h 59.
- **Une entreprise compte une seule fois**, pour la communauté qui l'a financée.
- **Départage** : 1) emplois déclarés ; 2) entreprises ayant l'Attestation GCL ; 3) part des entreprises portées par des femmes.

### 8.3. Contrôles avant publication des finalistes
- Vérification par sondage d'un échantillon de fidèles (2027) ou d'entreprises (2028) des communautés finalistes ; au-delà de 10 % de cas non confirmés, la communauté est retirée du classement de l'édition.
- Alerte sur les hausses anormales de validations dans les semaines précédant la date d'arrêt.
- Publication des trois finalistes par sous-entrée environ deux semaines avant la conférence ; réclamations sous 5 jours ; contrôle de régularité par le jury.

## 9. Calcul des dates

```
jour_culte(tradition) = { CHRETIEN_DIMANCHE: dimanche (7), MUSULMAN_VENDREDI: vendredi (5), ADVENTISTE_SABBAT: samedi (6) }   -- ISO

dernier_jour(annee, mois, jour_iso) :
    d = dernier jour du mois
    tant que jour_iso(d) ≠ jour_iso : d = d - 1 jour
    retourner d

rendez_vous_mensuel(annee, mois, tradition) = dernier_jour(annee, mois, jour_culte(tradition))
levee_fonds(annee, trimestre, tradition)    = dernier_jour(annee, 3 × trimestre, jour_culte(tradition))
   -- ADVENTISTE_SABBAT avec sabbat_horaire = DIMANCHE : + 1 jour
cloture_soumissions(annee, trimestre, tradition) = levee_fonds(annee, trimestre, tradition) - delai_cloture_jours
```

Fuseau horaire de référence : Africa/Kinshasa ; prévoir Africa/Lubumbashi pour les Églises de l'Est.

## 10. Notifications

| Événement | Destinataire | Canal |
| --- | --- | --- |
| Église activée | Pasteur | Courriel + SMS |
| Nouvelle demande de validation (dépôt d'un projet) | Pasteur, Ambassadeur | Tableau de bord + SMS |
| Demande sans réponse à J+3 | Ambassadeur, pasteur | SMS |
| Demande sans réponse à J+5 | Pasteur, référent GCL | Courriel + tableau de bord |
| Qualité de membre validée ou refusée | Fidèle | SMS |
| Ambassadeur désigné ou révoqué | Ambassadeur, pasteur | Courriel + SMS |
| Projet soumis | Fidèle (accusé) ; GCL | Courriel |
| Projet validé / à retravailler | Fidèle | Courriel + SMS |
| Fiche-projet envoyée | Pasteur, référent, trésorier | Courriel + tableau de bord |
| J-7 avant un Dimanche | Église hôte ou toutes les Églises (levée de fonds) | SMS |
| PV non co-signé à H+48 | Référent GCL, pasteur | Courriel |
| Montant publié (J+7) | Porteur, donateurs ayant laissé un contact | Courriel |
| Jalon à échéance dans 15 jours | Porteur, mentor | Courriel + SMS |
| Jalon attesté → tranche déblocable | Trésorier, pasteur | Courriel |
| Rapport trimestriel en retard | Pasteur | Courriel |

## 11. Signalement

Bouton « Signaler un abus » sur chaque page de projet et dans le compte Église (pression sur les fidèles, faux agent GCL, détournement) → ticket au back-office GCL ; contact téléphonique affiché : +243 82 999 0005.

## 12. Kit Foi et Prospérité (bibliothèque de ressources)

Source éditoriale : document « Kit Foi et Prospérité — Contenu local » (onglets Kit commun, Guides — Dimanche, Guides — Vendredi, Guides — Sabbat). Le détail du catalogue est dans `07_Kit_Foi_et_Prosperite.md`.

### 12.1. Contenu
- **Kit commun** (toutes traditions) : le projet en une page, le parcours et les rôles, le rendez-vous mensuel, la levée de fonds trimestrielle, ce qu'il faut dire et ne pas dire, la foire aux questions.
- **Modèles** (toutes traditions, libellés adaptés) : annonce, message WhatsApp, affiche d'inscription, PV de comptage, rapport trimestriel, lettre de recommandation, charte de l'Ambassadeur GCL.
- **Guides mensuels** : 12 par tradition (Dimanche, Vendredi, Sabbat), un par mois du cycle.

### 12.2. Calendrier des thèmes
- GCL fixe, dans le planning annuel (back-office), le **mois du cycle** (1 à 12) correspondant à chaque mois civil, par tradition. Toutes les communautés d'une même tradition traitent le même thème le même mois.
- Le **guide du mois** d'une communauté est le guide de sa tradition dont le mois du cycle correspond au mois du prochain rendez-vous mensuel.

### 12.3. Validation et publication
- Statuts d'une ressource : `BROUILLON` → `A_VALIDER` → `VALIDE` → `ARCHIVE`.
- Seule une ressource `VALIDE` est visible des communautés et des fidèles.
- Les guides du Vendredi exigent une validation enregistrée par un **validateur religieux** désigné par GCL (rôle back-office `VALIDATEUR_RELIGIEUX`), avec son nom et la date ; les autres ressources sont validées par l'équipe éditoriale GCL.
- Toute modification d'une ressource `VALIDE` crée une nouvelle version `A_VALIDER` ; l'ancienne version reste visible jusqu'à la validation de la nouvelle.

### 12.4. Affichage
- **Tableau de bord de la communauté**, bloc « Ressources » : guide du mois de sa tradition, kit commun, modèles pré-remplis (nom, code de la communauté, Ambassadeur, prochaine date), téléchargement PDF et partage WhatsApp.
- **Tableau de bord du fidèle**, bloc « Enseignement du mois » : thème, textes ou références, idée centrale et thème de la Session ; le plan de prédication et les consignes de collecte ne sont pas affichés au fidèle.
- **Sabbat** : le guide affiche séparément « Pendant le sabbat » et « Après le sabbat » ; la partie « Après le sabbat » indique l'horaire retenu (`sabbat_horaire`).
- Les mentions « sens » (citation reformulée) et la source de la traduction sont conservées à l'affichage.
