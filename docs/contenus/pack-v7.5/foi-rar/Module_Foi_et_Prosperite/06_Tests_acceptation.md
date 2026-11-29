# 06 — Tests d'acceptation du module « Foi et Prospérité »

Chaque scénario doit passer avant la mise en production. Format : Étant donné / Quand / Alors.

## A. Églises et rattachement
- **A1** — Étant donné une Église au statut `EN_ATTENTE`, quand un fidèle cherche son Église dans « Mon Église », alors elle n'apparaît pas.
- **A2** — Étant donné une Église activée par l'Incubateur, quand un fidèle la choisit et coche le consentement, alors le rattachement est enregistré.
- **A3** — Quand un fidèle tente de se rattacher sans cocher le consentement, alors l'enregistrement est refusé.
- **A4** — Quand une Église est `SUSPENDUE`, alors elle ne reçoit plus de fiches-projets et n'apparaît pas dans la levée de fonds suivante.

## B. Projets
- **B1** — Étant donné un fidèle sans Église active, quand il soumet un projet, alors la soumission est refusée (422).
- **B2** — Quand GCL tente d'envoyer à l'Église un projet non `VALIDE`, alors l'envoi est refusé (409).
- **B3** — Quand GCL rend un avis `A_RETRAVAILLER`, alors le fidèle reçoit le motif et peut resoumettre.
- **B4** — Étant donné une levée de fonds le dernier dimanche de mars, quand un projet est envoyé à l'Église après la date de clôture (J-21), alors il est rattaché au trimestre suivant.
- **B5** — Chaque changement de statut crée une ligne d'historique avec auteur et date.

## C. Calendrier
- **C1** — Pour chaque mois de 2027, le rendez-vous mensuel calculé est le dernier dimanche (CHRETIEN_DIMANCHE), le dernier vendredi (MUSULMAN_VENDREDI) ou le dernier samedi (ADVENTISTE_SABBAT) du mois.
- **C2** — Les levées de fonds 2027 tombent le dernier jour de culte de mars, juin, septembre et décembre de chaque tradition.
- **C3** — Une date qui ne correspond pas au jour de culte de la tradition est refusée par la base.
- **C4** — Avec `sabbat_horaire = DIMANCHE`, la levée de fonds adventiste est planifiée le lendemain du dernier samedi ; aucune collecte n'est planifiable pendant les heures du sabbat.
- **C5** — Une levée de fonds d'une tradition n'affiche que les communautés de cette tradition.

## D. Session
- **D1** — Quand un QR code valide est scanné, alors la présence est enregistrée.
- **D2** — Quand un QR code invalide est scanné, alors l'accès est refusé avec proposition d'inscription sur place.
- **D3** — Un même fidèle scanné deux fois au même Dimanche n'est compté qu'une fois.

## E. Comptage et dons
- **E1** — Étant donné un PV avec 3 signatures dont aucune externe, alors le PV n'est pas verrouillé.
- **E2** — Étant donné un PV avec 3 signatures dont 1 externe, alors le PV est verrouillé et ne peut plus être modifié.
- **E3** — Un PV non co-signé après 48 h déclenche l'alerte au référent GCL et au pasteur.
- **E4** — Seuls les montants des PV verrouillés sont comptés dans le montant réuni.
- **E5** — Le montant réuni est publié sur la page de transparence à J+7, pas avant.
- **E6** — Le nom d'un donateur n'apparaît publiquement que si l'affichage est autorisé.
- **E7** — Aucun écran ni point d'accès du module ne permet un paiement à GCL.

## F. Tranches et jalons
- **F1** — Quand le trésorier tente de signer une tranche dont le jalon n'est pas attesté, alors la signature est refusée (409).
- **F2** — Quand GCL atteste le jalon, alors la tranche liée passe `DEBLOCABLE`.
- **F3** — Une tranche ne peut passer `VERSEE` qu'avec les signatures du pasteur et du trésorier.
- **F4** — Le jalon M12 exige une Attestation GCL valide (classe A ou B au diagnostic IVP-PME).
- **F5** — Un projet ne passe `MATURE` que si les 4 conditions de maturité paramétrées sont remplies.

## G. Prix du Bon Berger
- **G1** — En 2027, la valeur d'une communauté est le nombre de ses membres validés au dépôt d'un projet et encore rattachés au 30 juin 2027 à 23 h 59 ; les inscrits simplement déclarés et les demandes en attente, refusées, retirées ou annulées ne sont pas comptés.
- **G2** — En 2028, la valeur est le nombre d'entreprises créées (projet validé, financé par la communauté, jalon M3 attesté, entreprise active) ; une entreprise n'est comptée qu'une fois.
- **G3** — Le classement est produit séparément pour chaque sous-entrée.
- **G4** — Les règles de départage s'appliquent dans l'ordre prévu.
- **G5** — Une communauté dont le sondage dépasse 10 % de cas non confirmés est retirée du classement de l'édition.
- **G6** — Le jury a un accès en lecture seule ; aucune saisie manuelle du score n'est possible.

## J. Inscription libre, validation au dépôt, Ambassadeur et tableau de bord du fidèle
- **J1** — Un fidèle s'inscrit sans code d'Église ; son compte est actif après confirmation du téléphone et il accède aux enseignements, à la Session et à son tableau de bord.
- **J2** — Le téléphone doit être confirmé par code SMS ; un numéro déjà utilisé est refusé.
- **J3** — La fiche exige la communauté déclarée et la responsabilité ; les départements proposés correspondent à la tradition.
- **J4** — Le dépôt d'un projet exige le code d'une Église ACTIVE ; sans code valide, le projet reste en BROUILLON.
- **J5** — Au dépôt avec un code valide, le projet passe ATTENTE_COMMUNAUTE ; une relance part à J+3 et un signalement au pasteur et au référent GCL à J+5 ; la demande n'est jamais validée automatiquement.
- **J6** — Le pasteur ou l'Ambassadeur valide ou refuse (motif obligatoire) ; validé, le projet passe SOUMIS ; refusé, il revient en BROUILLON avec le motif.
- **J7** — Un fidèle déjà membre validé d'une Église dépose un nouveau projet dans cette Église sans ressaisir le code.
- **J8** — Un Ambassadeur ne peut ni valider sa propre demande, ni désigner un autre Ambassadeur, ni signer une tranche ou un procès-verbal de comptage.
- **J9** — Seul le pasteur peut désigner ou révoquer l'Ambassadeur ; un membre non validé ou non vérifié ne peut pas être désigné ; au plus deux Ambassadeurs.
- **J10** — Chaque validation ou refus est inscrit au journal avec son auteur et son rôle.
- **J11** — Le renouvellement du code de l'Église ne touche aucun membre déjà validé ni aucune demande en attente.
- **J12** — Le Prix du Bon Berger 2027 ne compte que les membres validés ; les inscrits déclarés n'entrent pas dans le score.
- **J13** — Un projet encore en ATTENTE_COMMUNAUTE à la date de clôture passe au trimestre suivant.
- **J14** — Le tableau de bord du fidèle n'affiche que ses propres données et les projets validés de son Église.

## H. Sécurité et données
- **H1** — Un trésorier d'une Église ne voit pas les données d'une autre Église.
- **H2** — Le membre extérieur ne voit que les PV qu'il doit signer.
- **H3** — Le signalement d'un abus crée un ticket visible du back-office GCL.
- **H4** — L'export des données personnelles d'un fidèle est possible sur demande (protection.donnees@generationcontenulocal.cd).

## K. Kit Foi et Prospérité
- **K1** — Une ressource `BROUILLON` ou `A_VALIDER` n'est visible ni des communautés ni des fidèles.
- **K2** — Un guide du Vendredi ne peut pas passer `VALIDE` sans validation religieuse enregistrée (réponse 422).
- **K3** — Étant donné le calendrier des thèmes (Vendredi, mois civil → mois du cycle 7), quand une mosquée ouvre son tableau de bord, alors le bloc « Ressources » affiche le guide du Vendredi n° 7.
- **K4** — Une Église du Dimanche ne voit jamais un guide du Vendredi ou du Sabbat dans le bloc « Guide du mois » ; elle voit le kit commun et les modèles.
- **K5** — Le fidèle voit le thème, les références, l'idée centrale et le thème de la Session, mais ni le plan de prédication ni les consignes de collecte.
- **K6** — Le guide du Sabbat affiche les parties « Pendant le sabbat » et « Après le sabbat » ; la seconde indique l'horaire du paramètre `sabbat_horaire`.
- **K7** — Le modèle « Affiche d'inscription » téléchargé contient le nom de la communauté, le QR code vers l'inscription et le nom de l'Ambassadeur, mais jamais le code de la communauté.
- **K8** — La validation d'une nouvelle version archive l'ancienne ; une seule version `VALIDE` existe par code.
- **K9** — Chaque téléchargement ou partage WhatsApp est enregistré dans `ressource_usage`.
