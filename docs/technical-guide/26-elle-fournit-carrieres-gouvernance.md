# 26. Parcours Elle Fournit 2027, Carrières et engagement, Gouvernance, écoute et navigation

Envois des 18 et 19 novembre 2026 (commits `e1f1b88` et `c8b3cf3`). Sources : note au développeur « Parcours Elle
Fournit 2027 » `GCL-SITE-2026-11-EF` (`docs/contenus/mises-a-jour-2026-11-19/txt/Note_Developpeur_Parcours_Elle_Fournit_2027.txt`),
contenu de la page Carrières `GCL-SITE-2026-11-CAR`, contenu de la page Santé mentale `GCL-SITE-2026-11-SM`, formulaire
de déclaration de propriété `GCL-EF-FORM-2026-01`, calculateur TCO Elle Fournit `GCL-EF-CL-2026-03` et demandes du
client du 19 novembre 2026. Ce lot ajoute :

- les **pages publiques Elle Fournit** en français, anglais et chinois, le compte à rebours, le canal `?canal=AFF` du QR
  code de l'affiche, le formulaire « Je deviens partenaire » et son suivi interne (`/admin/elle-fournit`) ;
- le **formulaire de candidature Elle Fournit en huit étapes** (il remplace le formulaire en onze sections du
  13 novembre, chapitre 23), les numéros `EF27-000001`, les statuts de l'annexe C.4, les données sensibles chiffrées et
  le back-office du comité ;
- la rubrique **Elle Fournit des donneurs d'ordre** (calculateur TCO Elle Fournit) ;
- la page **Carrières et engagement** (`/carrieres`) et l'espace de recrutement (`/admin/carrieres`) ;
- les sections **« Le Conseil d'Administration »** et **« Rencontrer notre équipe »** de la page Gouvernance, gérées
  dans `/admin/equipe` ;
- la page **Santé mentale publiée à `/ecoute`**, le **bandeau de la cellule d'écoute** sur toutes les pages publiques et
  le bloc **« À la une »** de l'accueil ;
- des **corrections de navigation**, la **lecture des articles** rétablie, des **illustrations de contexte** et le
  retrait des **bordures colorées décoratives**.

> [!ATTENTION]
> État en production au 20 novembre 2026 : les candidatures Elle Fournit sont ouvertes du **20 novembre 2026 à 00 h 00**
> au **5 février 2027 à 23 h 59** (heure de Kinshasa), contrôle fait par le serveur (`ELLE_FOURNIT_FORCE_OPEN` reste faux
> en production). Les accusés de réception par courriel (candidates, demandes partenaires, candidatures Carrières) sont
> préparés mais **ne partent pas** : l'envoi depuis le serveur est refusé par la messagerie LWS du domaine (§25.9) ; aucun
> agrégateur SMS n'est branché. Le numéro de dossier ou la référence s'affichent toujours à l'écran.

## 26.1 Pages publiques Elle Fournit

### Adresses et langues

`src/lib/elle-fournit-public.ts` (`EF_PATHS`), pages `src/app/(public)/elle-fournit/`, `en/elle-fournit/`,
`zh/elle-fournit/` ; rendu commun `src/components/elle-fournit/public/pages.tsx` et `shell.tsx` ; textes
`src/components/elle-fournit/public/texts/fr.tsx`, `en.tsx`, `zh.tsx` (types `texts/types.ts`).

| Page | Français | Anglais | Chinois simplifié |
|---|---|---|---|
| Elle Fournit (annexe A de la note) | `/elle-fournit` | `/en/elle-fournit` | `/zh/elle-fournit` |
| Devenir partenaire (annexe B) | `/elle-fournit/partenaires` | `/en/elle-fournit/partners` | `/zh/elle-fournit/partners` |
| Acheteurs (Engagements, chapitre 5) | `/elle-fournit/acheteurs` | `/en/elle-fournit/buyers` | `/zh/elle-fournit/buyers` |
| Indice Genre du Contenu Local (chapitre 7) | `/elle-fournit/indice` | `/en/elle-fournit/gender-index` | `/zh/elle-fournit/gender-index` |

- Le texte français reprend la note mot pour mot (tirets longs rendus autrement). Chaque page déclare ses alternatives
  de langue (`hreflang`, `zh-Hans`, `x-default` en français) ; les douze adresses sont dans `sitemap.xml`
  (`EF_PUBLIC_ROUTES`). Un sélecteur de langue figure en haut de page, comme sur `/en/international-desk`.
- **Aucun montant, aucun nom de partenaire non confirmé, jamais l'adresse interne de l'animatrice** : seuls le
  téléphone et WhatsApp du Programme (`EF_CONTACT`, lien `wa.me` sans paramètre), les réseaux sociaux et la cellule
  d'écoute sont affichés. Le test `src/components/elle-fournit/public/pages.test.ts` vérifie ces interdits dans les
  trois langues.
- **Compte à rebours** (`countdown.tsx`) jusqu'au 5 février 2027 à 23 h 59, heure de Kinshasa : premier rendu calculé
  avec l'heure du serveur (pas d'erreur d'hydratation), mise à jour toutes les 30 secondes, minutes sans secondes,
  phrase complète pour les lecteurs d'écran (`role="timer"`).
- **Bandeau de l'accueil** (`src/components/elle-fournit/home-banner.tsx`) pendant la période de candidature, date
  contrôlée par le serveur à chaque requête ; hors période, rien n'est rendu.
- **Indice** : la page présente la méthode (huit composantes sur 100 points, classes A à D, règle éliminatoire du travail
  des enfants, publication des seules classes A et B à partir du 30 juin 2028) ; aucun résultat n'est publié avant cette
  date et le module de calcul (phase 4 de la note) n'est pas développé.
- `/elle-fournit/candidature` redirige vers le formulaire de l'espace connecté `/candidatures/elle-fournit-2027`
  (connexion ou inscription d'abord, `?canal=` transmis). La page `/agenda/elle-fournit-2027`, déjà imprimée sur des
  supports, reste en ligne et renvoie vers `/elle-fournit`.
- Tests : `tests/e2e/elle-fournit-pages.spec.ts`.

![Figure : Page publique Elle Fournit (/elle-fournit) : en-tête, boutons « Je dépose ma candidature » et « Je suis acheteur », compte à rebours jusqu'à la clôture](images/elle-fournit-page.png)

### Canal d'accès `?canal=` et QR code de l'affiche

Le QR code de l'affiche trilingue pointe vers `/elle-fournit?canal=AFF` (adresse de référence :
`https://www.generationcontenulocal.cd/elle-fournit?canal=AFF` ; l'adresse imprimée sans `www` est redirigée en 301 en
gardant la chaîne de requête, §25.6).

- `canal-recorder.tsx` envoie `POST /elle-fournit/canal/visite` (canal, page) : compteur agrégé **par canal, page et
  jour** (`ElleFournitCanalVisit`), sans adresse IP ni donnée personnelle. Un code bien formé mais inconnu est compté
  quand même (nouvelle affiche) ; `CANAUX` donne les libellés connus (`AFF` : « Affiche (QR code) »).
- Le canal reste attaché au navigateur 90 jours (`localStorage`, clé `gcl_ef_canal`) et suit la visiteuse de page en
  page (`withCanal`). À l'ouverture du formulaire de candidature, `canal-sync.tsx` appelle
  `POST /elle-fournit/canal/rattacher` : le **premier canal** est rattaché au compte pour la campagne
  (`ElleFournitCanalAttribution`). Le canal est aussi enregistré sur les demandes partenaires et acheteurs.
- Statistiques : `GET /admin/elle-fournit/canaux` (visites par page, candidates rattachées, candidatures soumises,
  demandes partenaires et acheteurs par canal), affichées dans `/admin/elle-fournit`.

### Formulaire « Je deviens partenaire » et demandes des acheteurs

`src/components/elle-fournit/public/partner-form.tsx`, sur `/elle-fournit/partenaires` (type `PARTENAIRE`) et
`/elle-fournit/acheteurs` (type `ACHETEUR`, réservé aux entreprises privées ou publiques). Champs du chapitre 6 de la
note : organisation, secteur, type d'organisation, contact (nom, fonction, téléphone, WhatsApp, courriel), formule
envisagée (officiel, activité à préciser, pavillon Kolwezi ou Kinshasa, en nature, média, à discuter), activité
soutenue, message, consentement.

- Route `POST /elle-fournit/demandes`, protections des formulaires publics (`guard_public_submission` : limite par IP,
  ALTCHA, champ piège). Référence `EFP-AAAA-XXXXXX`, empreinte de l'IP, horodatage du consentement, langue.
- L'équipe est prévenue à l'adresse interne Elle Fournit (jamais affichée) ; le demandeur reçoit un accusé dans sa
  langue, qui ne reprend jamais son texte. Ces courriels ne partent pas tant que l'envoi est bloqué (§25.9).
- Modèle `ElleFournitPartnerRequest` (`backend/elle_fournit/partenariats.py`, migration
  `elle_fournit/0002_pages_publiques_partenaires_canaux.py`, table `elle_fournit_partner_requests`), services
  `partenariats_services.py`, API `partenariats_api.py`. Tests : `backend/elle_fournit/tests/test_partenariats.py`.

![Figure : Onglet « Devenir partenaire » (/elle-fournit/partenaires) : formules de partenariat et formulaire « Je deviens partenaire »](images/elle-fournit-partenaires.png)

### Suivi interne des demandes (`/admin/elle-fournit`)

Permission `elle-fournit:partners`, accordée au seul rôle `ADMIN` (aucun rôle « animatrice Elle Fournit » n'existe
encore) ; vues `InternalApiView` (double authentification imposée si la permission est un jour confiée à un rôle
interne, `core/internal_access.py`).

| Route | Usage |
|---|---|
| `GET /admin/elle-fournit/demandes` | Liste (filtres type et statut, 500 demandes au plus) |
| `GET /admin/elle-fournit/demandes.csv` | Export CSV « ; », UTF-8 avec BOM, formules neutralisées, journalisé |
| `PATCH /admin/elle-fournit/demandes/<id>` | Statut, notes internes, date et référence de la convention, case « supports validés », nom public |
| `GET /admin/elle-fournit/canaux` | Statistiques par canal |

Statuts de l'annexe C.5 : Nouvelle, Contactée, Dossier envoyé, En négociation, Convention signée, Refusée. Un logo ne
peut être publié que si la demande est au statut « Convention signée » avec sa date, que la case « supports validés »
est cochée et qu'un logo est joint (`logo_publishable`). Aucun logo n'est publié à ce jour : le champ existe, le
téléversement est prévu en phase 2.

![Figure : Administration Elle Fournit (/admin/elle-fournit), onglet « Demandes » : demandes partenaires et acheteurs, statut, référence et canal ; l'onglet « Canaux d'accès » donne les statistiques par canal ; donnée de démonstration](images/admin-elle-fournit.png)

## 26.2 Candidature Elle Fournit en huit étapes

Le formulaire du 13 novembre (onze sections, modèle `GCL-EF-2027-FC`, §23.1) est remplacé par la structure du
chapitre 2 de la note. Les questions de l'ancien modèle absentes de la note (capacités, références, normes, acheteurs
visés, motivation) restent proposées, **facultatives**, pour que le dossier complet tienne en moins de quinze minutes
sur téléphone (critère de recette).

### Étapes (`catalog.STEPS`) et règles (`validation.py`)

| Étape | Contenu | Règles |
|---|---|---|
| 1. Catégorie | A (entreprise de femmes) ou B (jeune entrepreneure de 18 à 35 ans) | Obligatoire ; conditionne les étapes suivantes |
| 2. Candidate | Nom, prénom, date de naissance, sexe, nationalité, téléphone, WhatsApp, courriel, province et ville | Sexe féminin, nationalité congolaise, 18 ans au moins ; catégorie B : **de 18 à 35 ans au 8 mars 2027** (date fixe de la campagne) |
| 3. Entreprise ou projet | Raison sociale ou nom du projet, forme juridique (coopérative comprise), date de création, secteur (onze catégories d'achats de l'annexe C.1), activités, effectif dont femmes, chiffre d'affaires par tranche | Catégorie B : projet accepté, champs de l'entreprise facultatifs ; activité de moins de deux ans si l'entreprise existe |
| 4. Propriété et direction | Part du capital et des droits de vote détenue par des femmes, dirigeantes, associés, déclaration de contrôle et d'indépendance ; modèle Word de la déclaration GCL-EF-FORM-2026-01 à télécharger | Catégorie A : entreprise constituée, un an d'activité au moins, **51 % au moins** du capital et des votes, sinon message d'inéligibilité (renvoi vers la catégorie B si l'âge le permet) |
| 5. Documents | Pièce d'identité ; RCCM, numéro d'impôt, CNSS, attestation ARSP, quitus fiscal ; déclaration de propriété signée ; statuts, produits, références, normes | PDF, JPEG ou PNG, 10 Mo au plus, cinq fichiers par rubrique ; pour chaque document de conformité absent, case « je m'engage à l'obtenir avec la **clinique de conformité** » |
| 6. Profil d'inclusion | Riveraine (site voisin à préciser), coopérative minière artisanale, zone rurale, handicap, peuple autochtone | Tout facultatif ; la question « peuple autochtone » n'apparaît qu'après un consentement spécifique |
| 7. Bootcamp | Kolwezi (8 au 12 mars 2027), Kinshasa (29 au 31 mars 2027) ou les deux ; besoins particuliers | Participation à tout le Bootcamp ; transport et hébergement à la charge des candidates des autres provinces |
| 8. Engagements et consentement | « Zéro travail des enfants », exactitude, traitement des données, vérification, gratuité | Cases obligatoires, non précochées, **horodatées** (`answers["horodatage"]`) |

- Catégorie A : chaque document de conformité est **déposé ou couvert par l'engagement clinique** (la CNSS seulement si
  l'entreprise emploie du personnel) ; la déclaration de propriété est déposée signée, ou son dépôt est promis avant la
  clôture (`ENGAGEMENT_DECLARATION_TEXT`). La pièce d'identité est toujours exigée.
- Modèle de la déclaration : `public/telechargements/Declaration_Propriete_Direction_Controle_Elle_Fournit_GCL-EF-FORM-2026-01.docx`
  (téléchargement à l'étape 4, dépôt signé à l'étape 5).
- Enregistrement à chaque étape (« Enregistrer et continuer ») ; la liste de ce qui reste à compléter est recalculée à
  chaque enregistrement. Les réponses de l'ancien formulaire sont ignorées (`catalog.LEGACY_KEYS`).

### Soumission, numéro, modification jusqu'à la clôture

- « Soumettre ma candidature » attribue le numéro **`EF27-000001`** (préfixe de campagne et six chiffres,
  `ElleFournitCounter`). La migration `elle_fournit/0003_formulaire_huit_etapes_statuts.py` a renuméroté les dossiers de
  démonstration `GCL-EF-2027-NNNNN` (aucune candidature réelle n'existait avant l'ouverture).
- La candidate **peut modifier son dossier soumis jusqu'à la clôture**, tant que l'équipe ne l'a pas fait avancer au-delà
  du statut « Éligible » (`EDITABLE` : brouillon, soumise, incomplète, éligible). Chaque enregistrement est journalisé
  (champs modifiés, jamais les valeurs sensibles) et doit laisser le dossier complet, sinon rien n'est changé (400).
- **Doublons** entre dossiers soumis de la campagne : téléphone, courriel, numéros RCCM, d'identification nationale et
  d'impôt normalisés (contrôle explicite, puis contraintes partielles en base).
- **Accusé de réception** après validation de la transaction : courriel (numéro, catégorie, Bootcamp, date limite de
  modification, date des résultats, gratuité ; pied « Besoin de parler ? » avec la cellule d'écoute) et SMS (tâche
  `elle_fournit.tasks.send_ack_sms`). Ni l'un ni l'autre ne part en production pour l'instant.
- Brouillons non soumis : jamais pris en compte (ni liste, ni compteurs, ni export) ; clôture automatique le
  5 février 2027 à 23 h 59.

### Données sensibles

Handicap et appartenance à un peuple autochtone (chapitre 9 de la note) : `ElleFournitApplication.sensitive_data`,
JSON **chiffré AES-256-GCM** (`core.crypto.encrypt_text`), jamais dans `answers`. Ils sont rendus à la candidate et aux
seuls comptes qui ont `elle-fournit:sensitive` (rôle `ADMIN` seul à ce jour), ne figurent jamais dans l'export par
dossier et ne sont comptés que dans la synthèse agrégée pour ces comptes. Les autres profils d'inclusion (riveraine,
coopérative minière, zone rurale) sont copiés en clair dans `inclusion` pour les filtres.

![Figure : Formulaire de candidature Elle Fournit en huit étapes (/candidatures/elle-fournit-2027) sur le poste de développement, compte de démonstration](images/elle-fournit-formulaire.png)

### Back-office du comité (`/suivi-jurys/elle-fournit`)

Permission `elle-fournit:review` (rôles `JURY_OFFICER`, double authentification obligatoire, et `ADMIN`). Composant
`src/components/elle-fournit/committee.tsx`.

| Route | Usage |
|---|---|
| `GET /comite/elle-fournit/<campagne>/candidatures` | Dossiers soumis, effectifs par statut, par catégorie et par site ; filtres statut, catégorie, Bootcamp, province, secteur, profil d'inclusion, recherche |
| `GET …/candidatures/<id>` | Réponses par étape, pièces, historique des statuts ; données sensibles pour `elle-fournit:sensitive` seulement |
| `POST …/candidatures/<id>/statut` | Statuts de l'annexe C.4 (sauf Brouillon), **motif obligatoire** ; historique `ElleFournitStatusChange` et journal |
| `GET …/candidatures/<id>/pieces/<piece_id>` | Pièce déchiffrée, lecture journalisée |
| `GET …/candidatures.csv` | Export par dossier, mêmes filtres, sans données sensibles |
| `GET …/candidatures-synthese.csv` | Synthèse agrégée (catégorie et site, statut, province, secteur, profils) |

Statuts : Brouillon, Soumise, Incomplète, Éligible, Diagnostiquée, Sélectionnée, Liste d'attente, Non retenue, Exclue.
Ils sont changés **à la main** par l'équipe : la grille de diagnostic, les quotas automatiques et les notifications par
statut relèvent de la phase 2 de la note (6 février 2027) et ne sont pas développés.

![Figure : Vue du comité de sélection Elle Fournit (/suivi-jurys/elle-fournit) : effectifs, tableau par catégorie et par site, filtres et exports ; candidature de démonstration](images/comite-elle-fournit.png)

### Rubrique Elle Fournit des donneurs d'ordre

Menu « Elle Fournit » de l'espace donneur d'ordre (`/tableau-de-bord/donneur-ordre/elle-fournit`, chapitre 8.2 de la
note). Permission `elle-fournit:buyer-tools` (`PRINCIPAL`, `ADMIN`), route `GET /donneur-ordre/elle-fournit/documents`.
Elle propose le **Calculateur TCO Elle Fournit** (`GCL-EF-CL-2026-03`, classeur Excel publié à l'identique, déclaré
dans `documents.library_files`, rubrique `elle-fournit-donneurs`) : comparer le coût total d'un fournisseur actuel et
d'une fournisseuse Elle Fournit et estimer les points gagnés à l'Indice Genre. Le fichier est servi chiffré par la
bibliothèque protégée, jamais sous `public/`. Les autres rubriques du chapitre 8.2 (Engagements signés, consultations,
répertoire, Indice) relèvent des phases 2 à 4.

![Figure : Rubrique « Elle Fournit » de l'espace donneur d'ordre : calculateur TCO Elle Fournit ; compte de démonstration](images/do-elle-fournit.png)

### Ce qui n'est pas développé

Espace participante, répertoire des fournisseuses, inscription acheteur et signature des Engagements, rencontres
d'affaires du Bootcamp, module de calcul de l'Indice Genre, espace partenaire Elle Fournit et profil « Candidate Elle
Fournit » propre (chapitres 4, 5, 7 et 8 de la note) : phases 2 à 6 du phasage de la note. Aucun fournisseur SMS n'est
choisi (point à valider de la note).

## 26.3 Page Carrières et engagement (`/carrieres`)

Note `GCL-SITE-2026-11-CAR` (18 novembre 2026), texte de la section 1 repris à l'identique :
`src/app/(public)/carrieres/page.tsx`, formulaire `src/components/carrieres/candidature-form.tsx`, client
`src/lib/carrieres.ts`. Lien dans le menu « Participer » et le pied de page (colonne « Le Programme »).

- Trois volets (emplois, stages, Corps des Pionniers GCL), « Pourquoi nous rejoindre », candidatures spontanées,
  « Nos engagements envers les candidats ». Les **offres en cours** sont les publications de la rubrique A
  (`CARRIERES`) de la page Appels d'offres (chapitre 24), lues par `GET /appels-d-offres?rubrique=CARRIERES&statut=EN_COURS`.
- Sur `/appels-d-offres`, chaque offre en cours de la rubrique A porte le bouton « Postuler sur la page Carrières »
  (`/carrieres?offre=<id>#formulaire-de-candidature`), et la partie A renvoie vers `/carrieres`.
- **Entité, service et zone** des offres (migration `appels_offres/0002_entite_service_zone.py`) : entité `IGCL_ASBL`
  ou `GCL_GROUP_SAS` (l'Incubateur conduit tous les recrutements, y compris pour GCL Group SAS), service de
  rattachement, zone (les cinq zones du Programme ou « Toutes les zones »), saisis dans `/admin/appels-d-offres`.

### Formulaire de candidature (public, sans compte)

Route `POST /carrieres/candidatures` (multipart), protections des formulaires publics. Voie : emploi (offre publiée,
obligatoirement rattachée à une offre ouverte), emploi spontané, stage, Corps des Pionniers ; identité, téléphone,
WhatsApp, courriel, ville, province, zone, domaine de compétence, disponibilité ; **CV et lettre de motivation en PDF**
(obligatoires, 10 Mo au plus, lettre d'une page au plus), résumé du sujet de recherche facultatif ; consentement
obligatoire. Pièces : `documents.services.upload_document` (type réel, PDF reconstruit, chiffrement, antivirus).

- Référence `CAR-AAAA-XXXXXX` à l'écran ; accusé par courriel au candidat (réponse sous quinze jours ouvrés pour une
  offre, vivier de douze mois sinon ; rappel « aucun frais, jamais ») ; alerte à l'adresse de routage `FORM` /
  `CANDIDATURE_CARRIERE` (par défaut `carriere@generationcontenulocal.cd`, sans l'identité du candidat) et
  notification dans l'application aux comptes autorisés. Les courriels ne partent pas tant que l'envoi est bloqué.
- Modèle `carrieres.Candidature` (migration `carrieres/0001_initial.py`, table `carrieres_candidatures`) ; l'intitulé et
  la référence de l'offre sont recopiés pour rester lisibles si la publication change.

### Espace de recrutement (`/admin/carrieres`)

Permission `carriere:review`, rôle `ADMIN` seul (aucun rôle « recrutement » n'existe encore), jamais visible des autres
utilisateurs.
Routes `GET /admin/carrieres/candidatures[.csv]`, `GET|PATCH /admin/carrieres/candidatures/<id>` (statut Reçue, En cours
d'examen, Retenue, Non retenue ; notes internes ; renouvellement de l'accord du candidat),
`GET …/pieces/<piece>` (CV, lettre, résumé). Chaque consultation, téléchargement et export est journalisé.

**Conservation** : tâche quotidienne `carrieres.tasks.retention_purge` (`config/celery.py`, `carrieres-conservation`).
Douze mois après le dépôt, ou après le dernier accord renouvelé, CV, lettre et résumé sont supprimés et les données
personnelles anonymisées ; voie, offre, domaine, zone, statut et dates restent pour les statistiques. Tests :
`backend/carrieres/tests/test_carrieres.py`, `tests/e2e/carrieres.spec.ts`.

![Figure : Page « Carrières et engagement » (/carrieres) : en-tête, candidatures spontanées et trois volets](images/carrieres.png)

![Figure : Espace de recrutement (/admin/carrieres) : candidatures, statuts et export ; candidature de démonstration](images/admin-carrieres.png)

## 26.4 Gouvernance : « Le Conseil d'Administration » et « Rencontrer notre équipe »

Demande du client du 19 novembre 2026. En haut de `/gouvernance` : « Le Conseil d'Administration », puis « La
Coordination » et « Rencontrer notre équipe », puis les autres volets (Collège des Parrains, Jury Spécial…).

- Application `backend/equipe` : modèle `FicheEquipe` (migration `equipe/0001_initial.py`, table `equipe_fiches`) :
  section (`CONSEIL` ou `EQUIPE`), groupe (sous-titre), **intitulé de la fonction**, nom, présentation, photo, case
  « accord écrit reçu » et **date de l'accord**, visibilité, ordre.
- **Règle du client** : aucun nom, aucune photo, aucune présentation sans l'accord écrit de la personne, enregistré
  (case cochée **et** date) ; sinon seul l'intitulé de la fonction est publié, sans silhouette ni « nom à venir ». Aucun
  numéro de téléphone ni adresse électronique personnelle (refusés à l'enregistrement) ; le seul contact affiché est
  `contact@generationcontenulocal.cd`.
- La migration `equipe/0002_fonctions_initiales.py` charge une seule fois les intitulés donnés par le client (Président
  et membre du Conseil ; Coordination Générale, Vice-Coordinations, Secrétariat Général et Trésorerie Générale,
  fonctions d'expertise, pôles, antennes provinciales), **sans aucun nom**. Les fiches modifiées ensuite ne sont jamais
  réécrites.
- Photo : téléversement sécurisé (type réel, image réencodée, chiffrement, antivirus), JPEG ou PNG de 5 Mo au plus,
  confidentialité `INTERNAL` ; servie publiquement par `GET /equipe/fiches/<id>/photo` seulement si la fiche est visible
  et l'accord enregistré.
- Routes : `GET /equipe` (public), `GET|POST /admin/equipe`, `PATCH|DELETE /admin/equipe/<id>`,
  `POST /admin/equipe/<id>/deplacer`, `POST|DELETE /admin/equipe/<id>/photo` (permission `equipe:manage`, `ADMIN`).
  Administration : `/admin/equipe` (« Gouvernance : Conseil et équipe »). Si l'API ne répond pas, la page garde ses
  textes sans fiches. Tests : `backend/equipe/tests/test_equipe.py`, `src/lib/equipe.test.ts`,
  `tests/e2e/gouvernance-navigation.spec.ts`.

![Figure : Page Gouvernance : « Le Conseil d'Administration », « La Coordination » et « Rencontrer notre équipe » (intitulés des fonctions, aucun nom publié faute d'accord écrit)](images/gouvernance-equipe.png)

![Figure : Administration des fiches de la page Gouvernance (/admin/equipe) : fonctions, accord écrit daté, visibilité, ordre et photo](images/admin-equipe.png)

## 26.5 Santé mentale à `/ecoute`, bandeau de la cellule d'écoute, « À la une »

- **Page `/ecoute`** (`src/app/(public)/ecoute/page.tsx`) : texte de la note `GCL-SITE-2026-11-SM`, publié le
  19 novembre 2026 ; plus de drapeau `NEXT_PUBLIC_ECOUTE_PAGE_ENABLED` (supprimé de `release.sh` et de `.env.example`).
  `/sante-mentale` redirige en 301 (`next.config.ts`). L'**espace de l'équipe d'écoute** a déménagé de `/ecoute` à
  **`/espace-ecoute`** (`src/app/(dashboard)/espace-ecoute/`, rôle `LISTENING_TEAM`, `src/lib/role-routes.ts`). Détail
  au §22.4.
- **Bandeau de la cellule d'écoute** (`src/components/layout/ecoute-bar.tsx`, inséré par `src/app/(public)/layout.tsx`)
  en tête de **toutes les pages publiques** : « Besoin de parler ? », numéro WhatsApp (0999 900 057), lien « Santé
  mentale et bien-être ». Lien simple, sans paramètre ni suivi des clics (note EF, chapitre 10.2).
- **« À la une »** de l'accueil (`src/components/public/home-a-la-une.tsx`) : deux cartes, Elle Fournit 2027 (« Je
  dépose ma candidature », « Découvrir Elle Fournit ») et Santé mentale et bien-être (« Écrire sur WhatsApp », « En savoir
  plus »).

![Figure : Haut de la page d'accueil : bandeau de la cellule d'écoute, bandeau Elle Fournit pendant la période de candidature et bloc « À la une »](images/accueil-a-la-une.png)

![Figure : Page « Santé mentale et bien-être » publiée à /ecoute](images/ecoute-page.png)

## 26.6 Navigation, articles, illustrations et bordures

| Sujet | Où | Changement |
|---|---|---|
| Elle Fournit | `src/components/layout/navbar.tsx`, `footer.tsx` | Lien « Elle Fournit » mis en avant dans la barre principale (losange jaune), et dans « Participer » et le pied de page |
| Participer | `navbar.tsx` | Entrées « Santé mentale et bien-être » (`/ecoute`, toujours visible) et « Carrières et engagement » (`/carrieres`) |
| Événements | `navbar.tsx` | L'intitulé « Événements » est un lien vers `/agenda` ; la flèche voisine ouvre le sous-menu (Campus Tour, Agenda) |
| Index LSO | `navbar.tsx`, `footer.tsx`, pages qui le citent | « Index public des Licences Sociales d'Opérer » en toutes lettres |
| Guichets de l'accueil | `src/components/public/guichets-marquee.tsx` | Liste fixe unique des 12 guichets ; l'ancien défilement affichait une seconde copie visible |
| Articles | `src/app/(public)/actualites/[slug]/page.tsx`, `next.config.ts` | Les articles publiés se lisent de nouveau à `/actualites/<slug>` (`GET /actualites/<slug>`, 404 hors statut « Publié ») ; seule la liste `/actualites` reste redirigée vers `/appels-d-offres` |
| Sitemap | `src/app/sitemap.ts` | Pages Elle Fournit (trois langues), `/carrieres`, `/ecoute` et articles publiés |

**Illustrations de contexte** (`src/components/public/visuels/`) : dessins au trait (`dessins.tsx` : carte de la RDC,
chaîne de valeur, triade, engrenages, attestation, santé, communauté, femmes) et composants `SideIllustration` et
`Watermark` (`index.tsx`). Elles sont décoratives (`aria-hidden`, aucun texte lu), rendues côté serveur sans JavaScript,
masquées à l'impression et sous 1024 px. La **carte de la RDC** est tirée de Natural Earth (domaine public) par
`scripts/generer-carte-rdc.py` (contour du pays, grands cours d'eau, lacs, villes ; pas de limites de provinces, Natural
Earth n'ayant pas encore les 26 provinces), qui écrit `src/components/public/visuels/carte-rdc-data.ts` et
`public/images/visuels/carte-rdc.svg`. Tests : `tests/e2e/illustrations.spec.ts`.

**Bordures colorées décoratives retirées** (commit `c8b3cf3`, environ 75 fichiers) : barres de couleur en haut des
cartes, filets épais sur le côté et contours colorés des encadrés (avertissement, information, succès) sont supprimés ;
le fond teinté des encadrés reste. Les états actifs (onglet ou menu courant), l'anneau de focus et le contour rouge des
champs en erreur sont **conservés** : ce sont des repères fonctionnels et d'accessibilité.
