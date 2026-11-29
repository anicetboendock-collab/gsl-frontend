# 1. Architecture fonctionnelle

## 1.1 Deux domaines sur un même socle

La plateforme porte deux ensembles fonctionnels qui partagent l'identité, les
rôles, le stockage des pièces, les notifications et le journal d'audit :

1. **Le parcours « Mémoire-Projet d'Entreprise »** (cahier des charges
   initial) : guichets sectoriels, candidatures des étudiants et des
   chercheurs, encadrement des mémoires (encadreur et centre de recherche),
   problématiques industrielles des entreprises et des donneurs d'ordre,
   publications (page Appels d'offres, chapitre 24), modération, reporting.
2. **Le moteur d'évaluation et d'arbitrage** (MoU Partie III, Cahier
   d'Orientation Technique) : grilles IVP, PCL, IIAC, IAC, décision de Licence
   Sociale d'Opérer (LSO), collecte citoyenne (application des brigades et USSD
   `*404#`), signalements du Baromètre citoyen (anciennes doléances, chapitre 24), auditeurs indépendants, index public. La gestion des
   appels d'offres (dépouillement au prix ajusté par l'IVP) a été retirée le
   11 octobre 2026 à la demande du client ; la comparaison d'offres se fait
   désormais dans les calculateurs TCO.

```mermaid
flowchart LR
    subgraph Parcours["Parcours Mémoire-Projet"]
        ST[Étudiant ou chercheur] -->|candidature| APP[Candidatures]
        CO[Entreprise ou donneur d'ordre] -->|problématique| PB[Problématiques]
        ENC[Encadreur et centre de recherche] -->|acceptent| APP
        APP --- GU[Guichets sectoriels]
        PB --- GU
        ADM1[Admin] -->|modère| APP
        ADM1 -->|modère| PB
    end
    subgraph Arbitrage["Moteur d'arbitrage"]
        SME[MPME] -->|IVP| EV[Évaluations]
        PR[Donneur d'ordre] -->|PCL, RSE| EV
        AU[Auditeur invité] -->|IIAC, avis d'audit| EV
        BR[Brigade] -->|formulaires ménages| COL[Collecte IAC]
        CIT[Citoyen] -->|USSD *404#, Baromètre citoyen| COL
        COL -->|campagne recevable| EV
        REG[Régulateur ARSP] -->|valide, décide| DEC[Décision LSO]
        EV --> DEC
        DEC -->|après 30 j| IDX[Index public]
    end
```

Le détail des règles du moteur est au [chapitre 7](./07-moteur-arbitrage.md).

Un troisième ensemble, transversal, filtre l'entrée des étudiants : le **KYU
Étudiant** (spécification du 6 octobre 2026). Un compte étudiant créé depuis sa
mise en service n'est actif qu'après la vérification humaine de son identité et
de son statut d'étudiant en année terminale ; il est décrit au
[chapitre 8](./08-kyu.md).

Un quatrième ensemble, ajouté à la demande du client le 11 octobre 2026,
regroupe les **calculateurs TCO** (coût total de possession) : calculateur du
donneur d'ordre, argumentaire de la MPME et fiche de viabilité des
étudiants-chercheurs. Chaque dossier est versionné, signé par empreinte et
soumis au **Jury Spécial** ; il est décrit au
[chapitre 9](./09-calculateurs-tco.md).

Le dossier des contenus v1.8 (18 octobre 2026) ajoute plusieurs ensembles :
- le **site public** refondu (fiches B1 à B18) ;
- les **formulaires publics** (contact routé par objet, signalements, lettre
  d'information, demandes d'invitation, Pack Maturité, NMVF, Campus Tour,
  investisseurs, partenariat) ;
- l'**agenda des événements** ;
- le **Guichet international** des détenteurs de technologies (accord de
  confidentialité, fiche FE-GCL-BREVET-2026, revue et appariement avec les verrous) ;
- le **verrou anonyme** ;
- le consentement à l'inscription et le bandeau cookies.

Ils sont décrits au [chapitre 11](./11-site-public-formulaires-technologies.md). Les
tableaux de bord et l'espace « Mes documents » sont décrits au
[chapitre 10](./10-tableaux-de-bord.md).

## 1.2 Rôles et permissions

La matrice est la source de vérité unique `ROLE_PERMISSIONS` de
`backend/core/permissions.py` : toute permission absente de la liste d'un rôle
est refusée, sans héritage implicite. Les permissions d'un utilisateur sont
dérivées des rôles portés par son jeton d'accès (§4.1).

| Rôle | Auto-inscription | Espace web | Ce que le rôle peut faire |
|---|---|---|---|
| `STUDENT` | oui (parcours KYU) | `/kyu` puis `/etudiant` | Avant validation du dossier KYU : parcours `/kyu` et statut seulement (`kyu:apply` ; toute autre route répond 403 `KYU_PENDING`). Après validation : consulter les problématiques publiées (rubrique « Problématiques »), candidater librement à un guichet ou proposer son mémoire sur une problématique précise, désigner son encadreur et son centre de recherche (§1.4 ter), suivre ses candidatures, déposer et lire ses pièces, établir sa fiche de viabilité TCO (`tco:use-etu`, `/etudiant/viabilite`) ; boursier retenu : suivre son dossier de suivi, sa bourse et ses tranches, déposer ses livrables (`followup:read-own`, `followup:deposit-own`, `/etudiant/suivi`, chapitre 12). Les étudiants inscrits avant le KYU (sans dossier) gardent l'accès complet ; fiche d'enregistrement FE-GCL-ETUDIANT-2026 (`registration:fill-own`, `/etudiant/fiche-enregistrement`, chapitre 15) ; son binôme Co-Research en lecture (`corech:read-own`, `/etudiant/binome`, chapitre 17) |
| `RESEARCHER` | oui (sans KYU) | `/chercheur` | Chercheur, distinct de l'étudiant : profil d'affiliation (`ResearcherProfile` : institution, centre de recherche, grade, diplôme, domaines, ORCID ; `GET/PATCH /auth/profil-chercheur`), même parcours de candidature que l'étudiant avec un formulaire propre (`applicant_profile = RESEARCHER`) ; centre de recherche obligatoire, encadreur facultatif ; fiche de viabilité TCO (`/chercheur/viabilite`) ; suivi de son projet et de sa bourse (`followup:read-own`, `followup:deposit-own`, `/chercheur/suivi`) ; même fiche FE-GCL-ETUDIANT-2026, statut « chercheur indépendant » (`registration:fill-own`, `/chercheur/fiche-enregistrement`, chapitre 15) ; son binôme Co-Research en lecture (`corech:read-own`, `/chercheur/binome`, chapitre 17) |
| `PROFESSOR`, `EXPERT` | oui (ou lien d'invitation pour l'encadreur) | `/professeur` | Vue d'ensemble, problématiques publiées et leur détail (sujets à proposer aux étudiants), profil de mentor et changement de mot de passe. Le professeur reçoit et tranche les demandes d'encadrement (`supervision:respond`, `/professeur/encadrements`) et lit les fiches de viabilité des mémoires qu'il encadre (`tco:read-supervised`, `/professeur/viabilite`) ; il donne son avis sur grille sur les livrables des boursiers qu'il encadre, sans voir les montants (`followup:review-supervised`, `/professeur/suivi`, chapitre 12). Permissions de mentorat définies (`project:read-mentored`, `project:evaluate-mentored`) mais l'application `projects` n'a que des modèles ; `EXPERT` n'a pas accès au suivi des boursiers ; `PROFESSOR` : fiche FE-GCL-ENCADREUR-2026 et ses pièces (`registration:fill-own`, `document:upload-own`, `/professeur/fiche-enregistrement`, chapitre 15) |
| `RESEARCH_CENTER` | oui depuis le 18 octobre 2026 (inscription d'un laboratoire : centre `PENDING` à vérifier), ou lien d'invitation, ou rattachement par l'administration | `/centre-recherche` | Responsable d'un centre de recherche (`ResearchCenterMember`) : accepte ou décline l'accueil des mémoires adressés à ses centres (`supervision:respond`, `/centre-recherche/demandes`), complète la fiche de son centre, lit les fiches de viabilité des mémoires accueillis (`tco:read-supervised`, `/centre-recherche/viabilite`) ; avis facultatif du laboratoire d'accueil sur les livrables des boursiers accueillis, sans montants (`followup:review-supervised`, `/centre-recherche/suivi`) ; fiche FE-GCL-LABORATOIRE-2026 et ses pièces (`registration:fill-own`, `document:upload-own`, `/centre-recherche/fiche-enregistrement`, chapitre 15) |
| `COMPANY` | oui | `/entreprise` | Publier et suivre ses problématiques, déposer des pièces, voir les « candidats retenus » (candidatures validées qui visent ses problématiques, en champs limités), calculateur TCO du donneur d'ordre (`tco:use-do`, `/entreprise/tco`) ; « Projets financés » : livrables, avis du tuteur industriel et montants des projets qu'elle finance (`followup:review-funded`, `/entreprise/suivi`) ; fiche FE-GCL-DONNEUR-ORDRES-2026 (`registration:fill-own`, `/entreprise/fiche-enregistrement`, chapitre 15) |
| `TECH_HOLDER` | oui (`?profil=detenteur` ; organisation, type, pays) | `/detenteur` | Détenteur de technologie ou de brevet (Guichet international) : signer l'accord de confidentialité en vigueur, puis présenter sa technologie (fiche FE-GCL-BREVET-2026, pièces, conditions de licence ; `technology:submit-own`), consulter les verrous publiés et son rapport d'appariement, simuler une production locale avec le calculateur TCO du donneur d'ordre (`tco:use-do`) ; chapitre 11 ; son binôme Co-Research en lecture (`corech:read-own`, `/detenteur/binome`, chapitre 17) |
| `INVESTOR` | oui | `/investisseur` | Consulter les problématiques publiées |
| `PARTNER` | oui | `/partenaire`, `/partenaire/transparence` | Consulter les indicateurs (`reporting:read-scoped`) ; partenaire financier rattaché à une organisation (`finance.PartnerMember`) : espace « Réseau de transparence » de ses seules conventions, niveau 1 ou 2 fixé par la convention, exports et accord aux réaffectations (`finance:transparency-read`, double authentification obligatoire ; chapitre 14) |
| `INSTITUTION` | non : invitation de l'administration uniquement (`/admin/institutions`) | `/institution` | Institution publique (ministère, régulateur, organisme ou entreprise publics ; dossier v3.1, Partie C) : dépose et suit ses propres verrous (`problem:create-own`, `problem:read-own`), le reste uniquement en données agrégées (`institution:read-aggregates`) ; chapitre 10 ; `registration:fill-own` (fiche donneur d'ordres, case « institution publique ») sans page à ce jour (§15.8) ; depuis le 23 novembre 2026, lettres d'accompagnement du Pack Bienvenue (`guichet-brevets:letters`, `/institution/guichet-brevets`, chapitre 27) |
| `FOLLOWUP_OFFICER` | non | `/suivi-memoire` | Responsable du suivi du Mémoire-projet : tous les projets, fil d'échanges, annuaire, indicateurs ; contrôle de conformité et validation des tranches, qui crée la demande de paiement (`followup:read-all`, `followup:officer`, `followup:decide`, `followup:message`) ; jamais `followup:manage` (montants, plan) ni `followup:pay` ; MFA obligatoire (chapitre 13) |
| `PME_OFFICER` | non | `/suivi-pme` | Responsable du suivi-évaluation du Parcours MPME : parcours, clôtures d'étapes sur pièces, plan de mise à niveau, formations, référencements, préparation des dossiers d'Attestation GCL (`pme-followup:read`, `pme-followup:manage`) ; la décision revient à l'Incubateur (`pme-followup:decide`, ADMIN) ; MFA obligatoire |
| `JURY_OFFICER` | non | `/suivi-jurys` | Responsable du suivi-évaluation et des jurys : sessions, composition, convocations, délibération, PV et publication, suivi-évaluation consolidé et rapports (`juries:manage`, `juries:read`, `me:read`) ; MFA obligatoire. Les membres d'un jury (tout compte convoqué) utilisent `/espace-jury` sans permission propre |
| `FINANCE_MANAGER` | non | `/finances` | Gestionnaire financier : recettes, engagements, pièces, paiement, budget, réaffectations, synchronisation comptable (`finance:read-all`, `entry`, `commit`, `pay`, `budget-manage`, `reallocate`, `sync`) ; MFA obligatoire (chapitre 14) |
| `PROJECT_MANAGER` | non | `/chef-projet` | Chef de projet : engagement et tableau de bord de ses seuls projets (`finance:read-own-project`, `finance:commit-own-project`, périmètre `ProjectAssignment`) |
| `FINANCE_VALIDATOR` | non | `/validation-depenses` | Validation des dépenses et seconde signature, avec déclaration de conflit d'intérêts (`finance:read-all`, `finance:validate`) |
| `COORDINATOR` | non | `/coordination` | Coordonnateur : validation finale (signature de la direction au-delà du seuil), paramétrage des conventions, budget, réaffectations, journal et sa vérification, accès par projet et fenêtres d'audit (`finance:validate-final`, `configure`, `budget-*`, `journal-*`, `access-manage`…) |
| `FINANCE_AUDITOR` | non | `/audit-financier` | Lecture complète, journal et vérification d'intégrité, pendant sa seule fenêtre `AuditorAccess` (`finance:read-all`, `journal-read`, `journal-verify`) |
| `SME` | oui | `/tableau-de-bord/pme` | Déclarer son entité, remplir IVP et SIC, suivre ses évaluations, argumentaire TCO de la MPME (`tco:use-pme`, `/tableau-de-bord/pme/tco`) |
| `PRINCIPAL` | oui | `/tableau-de-bord/donneur-ordre` | Déclarer sa concession, remplir PCL et SIC, déclarer ses dotations RSE, traiter les signalements du Baromètre citoyen visant ses concessions, consulter ses décisions ; publier et suivre des problématiques comme une entreprise (`problem:create-own`, `/tableau-de-bord/donneur-ordre/problematiques`) ; calculateur TCO du donneur d'ordre (`tco:use-do`, `/tableau-de-bord/donneur-ordre/tco`) ; « Projets financés » (`followup:review-funded`, `/tableau-de-bord/donneur-ordre/suivi`) ; fiche FE-GCL-DONNEUR-ORDRES-2026 (`registration:fill-own`, `/tableau-de-bord/donneur-ordre/fiche-enregistrement`, chapitre 15) ; rubrique « Elle Fournit » et calculateur TCO Elle Fournit (`elle-fournit:buyer-tools`, chapitre 26) ; lettres d'accompagnement du Pack Bienvenue (`guichet-brevets:letters`, `/tableau-de-bord/donneur-ordre/guichet-brevets`, chapitre 27) |
| `REGULATOR` | non | `/tableau-de-bord/regulateur` | Lecture globale du moteur, IIAC, validation des évaluations, décisions du moteur (sans publication à l'index depuis le 13 novembre 2026), contestations, invitations d'auditeurs ; ne lit plus les signalements du Baromètre citoyen (`grievance:manage-all` réservé à `ADMIN` depuis le 14 novembre 2026). Libellé à l'écran : « Régulateur (ARSP / Mines) », profil d'une autorité, distinct du Programme |
| `AUDITOR` | non | `/tableau-de-bord/auditeur` | Uniquement sur les entités couvertes par une invitation active : IIAC, lecture des pièces, avis d'audit |
| `FIELD_SURVEYOR` | non | `/tableau-de-bord/brigade` et application `mobile/` | Campagnes affectées, synchronisation des formulaires ménages, dépôt de signalements du Baromètre citoyen (canal `APP`) |
| `KYU_VERIFIER` | non | `/kyu-revue` | Prendre le dossier suivant de la file, examiner pièces et vidéo, remplir la grille G1 à G8, demander un complément, valider ou proposer un rejet (`kyu:review`). Actif seulement après approbation par un superviseur et avec une clé de sécurité présentée dans la session |
| `JURY` | non | `/jury` | Membre du Jury Spécial : consulte les dossiers TCO soumis, en correction ou acceptés, les commente, demande une correction motivée ou les accepte (`tco:review`, chapitre 9) |
| `LSO_COMMITTEE` | non | `/comite-lso` | Comité d'évaluation LSO du Programme : dossier LSO, notification du projet de décision, observations, décision motivée et validation (`arbitrage:lso-committee`) ; double authentification obligatoire ; ne publie pas (publication par la Coordination Générale, chapitre 22) |
| `KYU_SUPERVISOR` | non | `/kyu-revue` | Comme le vérificateur, plus contre-validation, réaffectation, révocation, recours, liste d'exclusion, approbation des agents, tableau de bord des 72 h (`kyu:supervise`, `kyu:dashboard`) |
| `RESERVE_ENGINEER` | oui (`?profil=ingenieur`, bouton « Je candidate » de `/reserve-ingenieurs`) | `/ingenieur` | Ingénieur de la Réserve du transfert technologique : sa fiche FE-GCL-INGENIEUR-2026, ses pièces, la soumission, l'export et la demande de suppression de ses données (`reserve-ingenieurs:apply`), « Parler à quelqu'un » (`ecoute:request`) (chapitre 27) |
| `SECRETARIAT_GENERAL` | non | `/documentaire` | Secrétariat Général, gestionnaire du module Documents : fiches, dépôts de versions, cycle de vie, droits, titulaires, accusés de lecture (`gd:manage`, `gd:rights`), espace des administrateurs ; double authentification obligatoire (chapitre 27) |
| `BOARD_MEMBER` | non | `/espace-administrateurs` | Administrateur, membre du Conseil d'Administration : documents soumis au Conseil (projets) et documents adoptés destinés à cet espace ; aucune permission de rôle, accès décidé document par document ; double authentification obligatoire |
| `IT_ADMIN` | non | `/documentaire` | F4, administrateur technique : droits des fiches et journal (`gd:rights`, `gd:journal`) ; **aucun accès au contenu strictement confidentiel** ; double authentification obligatoire |
| `DATA_PROTECTION_OFFICER` | non | `/documentaire/journal` | Référent protection des données : journal du module Documents (`gd:journal`), versions remplacées et abrogées ; double authentification obligatoire |
| `INTERNAL_AUDITOR` | non | `/documentaire/journal` | Audit interne : journal du module Documents (`gd:journal`), versions remplacées et abrogées ; double authentification obligatoire |
| `ADMIN` | non | `/admin` | Tout le back-office : guichets (dont leurs ressources téléchargeables, seul rôle autorisé à téléverser un document PUBLIC), universités, hubs, modération, utilisateurs et rôles, journal d'audit, configuration du moteur (grilles, seuils, index public), campagnes ; paramètres, référentiels et comptes d'agents du KYU (`kyu:configure`), mais jamais les pièces ni les décisions KYU, et jamais un rôle KYU ; centres de recherche (`research-center:manage`, `/admin/centres-recherche`) ; invitations des comptes « Institutions » (`institution:invite`, `/admin/institutions`) ; paramètres de référence et taux de change des calculateurs TCO, lecture des dossiers soumis (`tco:configure`, `tco:read-all`, `/admin/tco`) ; formulaires publics, abonnements, invitations et routage (`contact:manage`), technologies et accords de confidentialité (`technology:review`), agenda (`event:manage`), pièces déposées, bibliothèque et documents officiels (`document:review-pieces`, `document:library-manage`, `official-document:issue`) ; suivi des boursiers : ouverture des dossiers, convention, plan et tranches, contrôle de conformité des livrables, contre-passation des versements enregistrés avant la v3.1, grilles (`followup:manage`, `followup:decide`, `followup:pay`, `followup:read-all`, `/admin/suivi`) ; accès complet aux trois tableaux de bord internes (`followup:officer`, `followup:message`, `pme-followup:*` dont la décision sur l'Attestation GCL, `juries:*`, `me:read`, `me:configure`) ; gestion des accès financiers seulement (`finance:access-manage`, `/admin/acces-financiers`) : **aucun** droit de saisie, de validation ou de paiement, même s'il cumule un rôle financier ; fiches d'enregistrement des profils (`registration:review`, `/admin/fiches-enregistrement`, chapitre 15) ; fiches Contributeur santé et Partenaire/Sponsor (`soutiens:manage`, et `soutiens:bank-details` pour lire les coordonnées de versement déchiffrées, `/admin/contributeurs-sante`, `/admin/partenaires-sponsors`, chapitre 16) ; binômes Co-Research (`technology:review`, `/admin/technologies/binomes`, chapitre 17) ; depuis le 13 novembre 2026 : activation de l'index LSO à double validation, publication, correction et retrait des attestations (`arbitrage:index-activate`, `arbitrage:index-publish`, `/admin/arbitrage/index-lso`), versions de modèle et révocation des classeurs (`classeur:manage`, `/admin/classeurs`), sollicitations suspectes signalées (`/admin/sollicitations`), comité Elle Fournit (`elle-fournit:review`) (chapitres 22 et 23) ; depuis le 19 novembre 2026 : demandes partenaires et acheteurs Elle Fournit et statistiques des canaux (`elle-fournit:partners`, `/admin/elle-fournit`), lecture des données sensibles des candidates (`elle-fournit:sensitive`), calculateur TCO Elle Fournit (`elle-fournit:buyer-tools`), candidatures de la page Carrières (`carriere:review`, `/admin/carrieres`), fiches de la page Gouvernance (`equipe:manage`, `/admin/equipe`) (chapitre 26) ; depuis le 23 novembre 2026 : dossiers de la Réserve des ingénieurs, fiches PME et exclusions (`reserve-ingenieurs:review`, `/admin/reserve-ingenieurs`), statistiques des canaux des QR codes (`reporting:read-all`, `/admin/elle-fournit`), lettres du Pack Bienvenue (`guichet-brevets:letters`) ; profil « Direction » de la matrice du module Documents, sans aucune permission `gd:*` (chapitre 27) |

Rôles auto-inscriptibles : `SELF_REGISTRABLE_ROLES` dans
`backend/accounts/api.py` (dont `RESEARCHER`, `TECH_HOLDER`, `RESEARCH_CENTER` et, depuis le 23 novembre 2026,
`RESERVE_ENGINEER`). Les autres sont attribués par un
administrateur (`POST /api/v1/admin/users/<id>/roles`), à une exception près :
l'inscription par **lien d'invitation** (`POST /auth/register` avec
`invitationToken`) impose le rôle de l'invitation, `PROFESSOR` (encadreur), `INSTITUTION` (invitation de l'administration) ou
`RESEARCH_CENTER` (responsable de centre), et l'acceptation d'une invitation
par un compte existant lui ajoute ce rôle s'il manque (§1.4 ter). L'aiguillage après connexion vers
l'espace du rôle est fait côté front par `src/lib/role-routes.ts` ; il ne
remplace pas le contrôle d'accès de l'API.

Un rôle peut être **restreint à un guichet** (`UserRoleAssignment.guichet`,
porté dans le jeton par `guichetScopes`). Le code sait en tenir compte
(`can_access_guichet`, pour `application:review-scoped` et
`problem:review-scoped`), mais **aucun rôle de la matrice ne porte ces
permissions** : la modération par guichet n'est donc pas utilisable en l'état.

Les URL des espaces du moteur (`/tableau-de-bord/pme`,
`/tableau-de-bord/donneur-ordre`, `/tableau-de-bord/regulateur`) sont celles du
MoU tableau 13 et du Cahier §3.1. La matrice comptait **18 rôles** au 21 octobre 2026 :
`RESEARCHER`, `RESEARCH_CENTER` et `JURY` ont été ajoutés le 11 octobre 2026,
avec les permissions `supervision:respond`, `research-center:manage` et
`tco:*` (`tco:use-do`, `tco:use-pme`, `tco:use-etu`, `tco:read-supervised`,
`tco:review`, `tco:read-all`, `tco:configure`). Le 18 octobre 2026 ont été ajoutés
le rôle `TECH_HOLDER` (`technology:submit-own`) et, pour l'administration,
`contact:manage`, `technology:review`, `official-document:issue`,
`document:review-pieces`, `document:library-manage` et `event:manage`. Le 21 octobre 2026 ont été
ajoutées les permissions du suivi des boursiers (chapitre 12) : `followup:read-own` et
`followup:deposit-own` (`STUDENT`, `RESEARCHER`), `followup:review-supervised` (`PROFESSOR`,
`RESEARCH_CENTER`), `followup:review-funded` (`COMPANY`, `PRINCIPAL`) et, pour l'administration,
`followup:manage`, `followup:decide`, `followup:pay` (distinct, pour pouvoir être confié plus tard à
un rôle finance) et `followup:read-all`. Le 23 octobre 2026 (dossier v3.1) ont été ajoutés les rôles
`INSTITUTION` (`institution:read-aggregates`), `FOLLOWUP_OFFICER` (`followup:officer`, `followup:message`),
`PME_OFFICER` (`pme-followup:*`), `JURY_OFFICER` (`juries:*`, `me:*`) et les cinq rôles financiers
`FINANCE_MANAGER`, `PROJECT_MANAGER`, `FINANCE_VALIDATOR`, `COORDINATOR` et `FINANCE_AUDITOR` (`finance:*`), ainsi
que `finance:transparency-read` pour `PARTNER` ; le 25 octobre, `institution:invite` (administration) et le retrait
d'`INSTITUTION` des rôles auto-inscriptibles. La matrice compte désormais **27 rôles**. Le 28 octobre 2026 ont été ajoutées, sans nouveau rôle, les permissions `registration:fill-own` (`STUDENT`, `RESEARCHER`, `PROFESSOR`, `RESEARCH_CENTER`, `COMPANY`, `PRINCIPAL`, `INSTITUTION`), `registration:review`, `soutiens:manage` et `soutiens:bank-details` (`ADMIN`), `corech:read-own` (`STUDENT`, `RESEARCHER`, `TECH_HOLDER`), et `document:upload-own` pour `PROFESSOR` et `RESEARCH_CENTER` (pièces de leur fiche ; chapitres 15 à 17). Les rôles internes et
financiers exigent la double authentification à chaque appel (`core/internal_access.py`, `finance/access.py` :
403 `MFA_REQUIRED`) et la séparation des tâches est imposée par le serveur (chapitres 13 et 14).

## 1.3 Guichets sectoriels

Un guichet (`guichets.Guichet`) est une donnée administrable, pas une page
codée en dur : un administrateur le crée, l'active ou le modifie sans
déploiement, y compris son formulaire de candidature
(`application_form_schema`, interprété par `backend/applications/dynamic_form.py`)
et ses **ressources téléchargeables** (termes de référence, guides, modèles :
`guichets.GuichetResource`), gérées depuis la fiche du guichet dans le
back-office (§1.4 bis).

La page publique d'un guichet (`/guichets/<slug>`) affiche des compteurs
**publics** : candidatures *soumises* (les brouillons ne sont jamais comptés) et
problématiques *publiées* (PUBLISHED + PUBLIC) ; un appelant `guichet:manage`
reçoit les comptes complets (`guichets.services._count_annotations`). Le
compteur de projets (`_count.projects`) reste dans l'API pour compatibilité
mais n'est plus affiché : aucun flux de la plateforme ne crée de
`projects.Project`. La page liste aussi les problématiques publiées du guichet
(`problems` du détail, même source que le catalogue public) avec l'invitation
« Se connecter pour proposer son mémoire ».

La plateforme porte **12 guichets** (MoU §5.3, tableau 3, « douze guichets » ;
fiche B14 du dossier des contenus v1.8, `backend/guichets/catalogue.py`), créés par
le jeu de démonstration sur une base vide et alignés par la migration
`guichets/0004_dossier_v18_guichets` sur une base existante :
- quatre sigles sont renommés (ACBA, SSGH, MSPS, TREVT) ;
- IHGE et WASH sont archivés et rattachés à GIC et HCRC ;
- BLAS et RAIT sont ajoutés.

`GCL-DSEC` (Défense, sécurité et ingénierie tactique), marqué `is_sensitive`, est
présenté publiquement avec ses dispositions particulières. On n'y dépose ni
candidature ni problématique en ligne (contact préalable avec l'Incubateur), ses
problématiques restent hors catalogue et ses compteurs publics valent zéro (§4.3,
§11.2). Les termes de référence (ressource de type `TDR`) d'un guichet sont
téléchargeables depuis sa fiche.

## 1.4 Parcours « Mémoire-Projet d'Entreprise »

Ce qui fonctionne de bout en bout : une entreprise (ou un donneur d'ordre)
publie une problématique industrielle dans un guichet ; après modération,
l'étudiant ou le chercheur la découvre dans sa rubrique « Problématiques » et
propose son mémoire dessus ; la candidature est rattachée à la problématique
(`Application.problem`) ; son encadreur et son centre de recherche acceptent
de travailler sur ce mémoire (§1.4 ter) ; le candidat la soumet ; quand le
programme la valide, l'entreprise est prévenue et voit le candidat parmi ses
« candidats retenus ».

**Donneurs d'ordre.** Un donneur d'ordre (`PRINCIPAL`) est d'abord une
entreprise : il publie et suit des problématiques avec les mêmes routes et les
mêmes règles qu'une `COMPANY` (`problem:create-own`, `problem:read-own`). Ses
problématiques sont rattachées à son profil entreprise (`CompanyProfile`),
aligné sur l'entité évaluée qu'il a déclarée dans l'espace d'arbitrage
(raison sociale, RCCM, NIF, secteur recopiés par
`arbitrage.services.ensure_company_profile`). Un compte sans profil entreprise
(créé hors inscription publique) en reçoit un à sa première problématique ; la
migration `problems/0002_company_profiles_for_organizations` a créé ceux qui
manquaient.

```mermaid
sequenceDiagram
    participant C as Entreprise
    participant E as Étudiant
    participant API as API Django
    participant W as Worker Celery
    participant A as Admin
    C->>API: POST /problematiques (SUBMITTED)
    A->>API: POST /problematiques/{id}/review (PUBLISHED)
    E->>API: GET /problematiques?scope=public puis GET /problematiques/{id}
    E->>API: POST /candidatures {problemId, supervisorId, researchCenterId} (brouillon)
    API-->>W: send_notification « Demande d'encadrement » (encadreur, centre)
    E->>API: POST /documents (pièce : MIME réel, neutralisation, chiffrement)
    API-->>W: scan_document (ClamAV)
    Note over E,API: l'encadreur et le centre acceptent (POST /encadrements/{id}/decision)
    E->>API: POST /candidatures/{id}/submit (accords et pièces analysées requis)
    A->>API: POST /candidatures/{id}/review (VALIDATED | REJECTED | INCOMPLETE)
    API-->>W: send_notification (e-mail au candidat)
    API-->>W: send_notification « Un candidat retenu pour votre problématique » (entreprise)
    C->>API: GET /problematiques/{id} → candidatures (candidats retenus)
```

Règles du rattachement (`applications/services.py`) :

- la problématique doit être visible du public : PUBLISHED, PUBLIC, guichet non
  sensible (`problems.services.published_problems_queryset`, source unique du
  catalogue, du compteur public et du rattachement) ; sinon 404, sans révéler
  son existence ;
- elle doit relever du guichet de la candidature (400 sinon) ; à la création,
  `guichetId` est facultatif si `problemId` est fourni ;
- une seule candidature **non rejetée** par étudiant et par problématique :
  contrôle du service (409) doublé de la contrainte partielle
  `uniq_active_application_per_problem` ; une candidature rejetée libère la
  problématique, et la reprise d'une candidature rejetée est refusée (409) si
  une autre est active ;
- sans `problemId`, la « candidature libre » au guichet reste possible ; un
  brouillon peut être rattaché ou détaché (`PATCH`, `problemId: null`) ;
- l'entreprise propriétaire voit, dans le détail de sa problématique, la liste
  `candidatures` : candidatures **VALIDATED** seulement, réduites au nom de
  l'étudiant, à l'université, à la faculté, à la filière, au niveau, à la
  lettre de motivation et à la date de validation, jamais les documents, les
  coordonnées, le score ni le commentaire du programme
  (`problems.services.list_retained_candidates`) ; aucune autre entreprise,
  aucun administrateur ni étudiant ne reçoit ce champ ;
- la validation (première transition vers VALIDATED) d'une candidature
  rattachée envoie à l'entreprise la notification
  `PROBLEM_CANDIDATE_RETAINED` (canal e-mail, donc aussi dans la cloche) :
  titre de la problématique et nom de l'étudiant seulement.

- Statuts de candidature (`core.enums.ApplicationStatus`) : `DRAFT`,
  `SUBMITTED`, `UNDER_REVIEW`, `INCOMPLETE`, `VALIDATED`, `REJECTED`.
- Problématiques (`problems`) : `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`,
  `PUBLISHED`, `CLOSED`, `REJECTED` ; confidentialité `PUBLIC`, `RESTRICTED`,
  `CONFIDENTIAL`.
- Le modèle `projects.Project` et l'énumération `ProjectStatus` couvrent les
  étapes suivantes du parcours (accompagnement, prototype, incubation, MPME,
  financement), avec mentors, évaluations, historique de statut, MPME, demandes
  de financement, intérêts d'investisseurs, dons et événements
  (`backend/projects/models.py`). **Aucune API ni interface ne les exploite
  encore**. Depuis le 21 octobre 2026, une candidature retenue se prolonge par le
  dossier de suivi du boursier (application `followup`, chapitre 12) : convention,
  livrables, avis, décisions et versements de la bourse par tranche.

### 1.4 bis Ressources téléchargeables d'un guichet

L'administrateur (`guichet:manage`) téléverse le fichier par `POST /documents`
en confidentialité **PUBLIC** (seul un gestionnaire de guichets peut publier
un document PUBLIC ; les autres rôles retombent sur INTERNAL), puis le rattache
par `POST /guichets/{id}/resources`. Le public le télécharge par
`GET /guichets/{id}/ressources/{resourceId}/telechargement`, sans session ni
jeton, uniquement si le guichet est ACTIVE et non sensible et si le document
est PUBLIC et sain (`Document.is_usable`) ; sinon 404. L'URL est fournie par
`resources[].downloadUrl` du détail du guichet (null tant que l'analyse
antivirale n'est pas passée). Le retrait (`DELETE
/guichets/{id}/ressources/{resourceId}`, audit `guichet.resource_removed`)
supprime le lien mais conserve le document. Le public ne reçoit que les
ressources dont le document est PUBLIC.

### 1.4 ter Encadrement des mémoires

Un mémoire déposé sur la plateforme doit être accepté par son **encadreur**
(professeur) et par le **centre de recherche** qui l'accueille. Code :
`backend/applications/endorsements.py` (accords, règles de soumission, espace
des encadreurs), `backend/research/` (centres, recherche, invitations).

**Choix du candidat, dans le brouillon** (`POST /candidatures` ou
`PATCH /candidatures/{id}`), un choix par type :

| Champ | Effet |
|---|---|
| `supervisorId` | Professeur actif trouvé par `GET /encadreurs?q=` (recherche sur le nom, l'organisation et le département, 2 caractères au moins, 20 résultats au plus, **jamais l'adresse e-mail**) ; `null` retire l'encadreur |
| `supervisorInvite {email, fullName}` | Encadreur absent de la recherche : invitation par e-mail ; si l'adresse appartient déjà à un compte non désactivé, il est rattaché directement, sans inscription (le rôle `PROFESSOR` lui est ajouté s'il manque) |
| `researchCenterId` | Centre **vérifié** (`ACTIVE`) trouvé par `GET /centres-recherche?q=` (nom, sigle, université, ville) ; `null` retire le centre |
| `researchCenterInvite {name, acronym?, email, contactName?}` | Centre absent : invitation de son responsable, qui crée le centre en l'acceptant (statut `PENDING`, à vérifier par l'administration) ; une adresse déjà inscrite est rattachée directement (rôle `RESEARCH_CENTER` ajouté s'il manque) |

`supervisorId` et `supervisorInvite` (comme `researchCenterId` et
`researchCenterInvite`) sont exclusifs. L'enregistrement du brouillon crée la
demande (`ApplicationEndorsement`, `PENDING`) et la notifie aux destinataires
(`SUPERVISION_REQUESTED`, e-mail et cloche) ; une invitation part par e-mail
avec le lien `APP_URL/inscription?invitation=<jeton>`.

**Réponse.** Le professeur désigné, ou tout membre du centre
(`ResearchCenterMember`), consulte ses demandes (`GET /encadrements`,
`GET /encadrements/{id}` ; espaces `/professeur/encadrements` et
`/centre-recherche/demandes`) et répond
(`POST /encadrements/{id}/decision {decision: ACCEPTED | DECLINED, comment}`).
Le résumé de candidature qu'il reçoit se limite au nom et au profil du
candidat, à ses informations académiques déclarées, à la problématique, au
guichet, à la motivation et aux noms des pièces : jamais ses coordonnées. Le
candidat est notifié (`SUPERVISION_ACCEPTED` ou `SUPERVISION_DECLINED`, avec le
commentaire).

**Règles** :

- soumission (`POST /candidatures/{id}/submit`, vérifiée sous verrou) :
  **étudiant** → encadreur **et** centre ayant accepté ; **chercheur** →
  centre ayant accepté, encadreur facultatif mais, s'il a été désigné, il doit
  avoir accepté ; sinon 409 `ENDORSEMENT_REQUIRED` avec la liste des manques
  (`error.details.missing`) ; le détail d'une candidature porte
  `endorsementRequirements` pour l'afficher à l'avance ;
- au plus une demande en cours (`PENDING` ou `ACCEPTED`) par type et par
  candidature (contrainte partielle `uniq_active_endorsement_per_kind`) ;
  remplacer un choix annule (`CANCELLED`) la demande précédente et révoque son
  invitation ;
- un refus reste affiché jusqu'au choix d'un autre encadreur ou centre ;
  redésigner celui qui a décliné répond 409 ;
- changer de problématique **redemande** les accords en cours pour le nouveau
  sujet (`restart_after_problem_change`) ;
- une demande ne se tranche qu'une fois, et seulement tant que la candidature
  est en brouillon (409 sinon) ; hors de ses destinataires, elle répond 404 ;
- le candidat ne peut être son propre encadreur, ni indiquer sa propre adresse
  comme responsable de centre (400).

**Invitations** (`research.PlatformInvitation`) : jeton opaque à usage unique,
valable **30 jours**, dont seule l'empreinte SHA-256 est stockée. La page
d'inscription lit l'invitation par `GET /invitations/{token}` (public, adresse
masquée) ; le compte est créé par `POST /auth/register` avec `invitationToken` :
rôle imposé (`PROFESSOR` ou `RESEARCH_CENTER`), adresse obligatoirement celle
invitée, compte actif d'emblée (la réception du lien vaut vérification de
l'adresse), demandes en attente rattachées et notifiées. Un compte déjà inscrit
accepte par `POST /invitations/{token}/accepter` (adresse identique, 403
sinon) ; à la vérification de son e-mail, un compte reçoit aussi les
invitations encore valides adressées à cette adresse.

**Centres de recherche** (`research.ResearchCenter`) : `ACTIVE` (vérifié par
l'administration, visible dans la recherche) ou `PENDING` (créé par
invitation : il peut déjà répondre aux demandes reçues, mais n'apparaît pas
dans la recherche). Le responsable complète la fiche de son centre
(`GET /centres-recherche/mes-centres`, `PATCH /centres-recherche/{id}` ; nom et
université non modifiables une fois le centre vérifié). L'administration
(`research-center:manage`, écran `/admin/centres-recherche`) liste les centres,
leurs membres et les invitations en cours, crée un centre vérifié, vérifie ou
retire un centre et rattache ou invite un responsable
(`GET/POST /admin/centres-recherche`, `PATCH /admin/centres-recherche/{id}`).

La fiche de viabilité TCO rattachée à une candidature est lisible et
commentable par l'encadreur et le centre ayant accepté (chapitre 9).

## 1.5 Parcours du moteur d'arbitrage

### Donneur d'ordre (concession)

1. S'inscrit avec le rôle `PRINCIPAL`, déclare son entité (RCCM, NIF, numéro
   ARSP, territoire) et ses bénéficiaires effectifs (total ≤ 100 %).
2. Remplit son **PCL** (auto-déclaration, pièces justificatives par critère),
   le soumet ; déclare ses dotations RSE 0,3 % avec preuve de paiement.
3. Le régulateur ou un auditeur invité renseigne l'**IIAC** ; une campagne de
   collecte produit l'**IAC**.
4. Le régulateur valide les trois évaluations puis rend la **décision LSO** ;
   le donneur d'ordre reçoit la décision motivée et son document PDF (non public). Le dossier LSO est ensuite instruit par le Comité d'évaluation LSO du Programme (chapitre 22).
5. Il peut contester une évaluation (motif ≥ 10 caractères) ; le régulateur
   tranche.
6. Il publie des problématiques industrielles (§1.4) et compare des offres
   de fournisseurs avec le calculateur TCO du donneur d'ordre, dont il soumet
   les dossiers au Jury Spécial (chapitre 9).
7. Il traite les signalements du Baromètre citoyen visant ses concessions
   (menu « Baromètre citoyen »).

### MPME soumissionnaire

Déclare son entité, remplit son **IVP** (et le SIC) et suit ses évaluations ;
son IIAC peut bloquer son compte (disjoncteur d'intégrité). Elle construit
l'argumentaire TCO de son offre face à l'offre importée avec le calculateur de
la MPME (chapitre 9).

### Régulateur (ARSP, Ministère des Mines)

Vue consolidée (`/tableau-de-bord/regulateur`) : entités, verrous, écarts
PCL/IAC, validations et contestations en attente, invitations d'auditeurs,
indicateurs du MoU tableau 4 (délai de décision, part des campagnes recevables). Depuis la
décision du client du 14 novembre 2026, ce profil ne lit plus les signalements du Baromètre
citoyen ni leurs photos : le Programme les traite seul dans `/admin/barometre` (chapitre 24). La publication à l'index public ne relève plus de ce profil (chapitre 22).

### Brigade de collecte et citoyens

- La brigade (`FIELD_SURVEYOR`) est affectée à une campagne par un
  administrateur ; l'application Flutter `mobile/` télécharge la campagne,
  fonctionne hors ligne, capture GPS et photos, puis synchronise
  (`POST /collecte/synchronisation`). Voir le
  [guide d'intégration mobile](../api/mobile-integration-guide.md).
- Le citoyen vote par USSD (`*404#`, via l'agrégateur de l'opérateur) et, sans
  compte, fait entendre sa voix dans le Baromètre citoyen de l'acceptabilité
  (`/barometre/faire-entendre-votre-voix`), puis suit son dossier avec son code
  sur `/barometre/suivi` (chapitre 24).
- La page publique `/index-lso` présentera les attestations LSO publiées (pas
  avant le 30 juin 2028, chapitre 22) ; la page `/lso/verifier/<numero>` vérifie
  une attestation par son numéro.

### Auditeur indépendant

Invité nominativement par l'ADMIN ou un régulateur, jamais par l'entité
auditée (MoU §13.1). Il ne voit que les entités de ses invitations actives,
renseigne l'IIAC et rend un avis d'audit sur les évaluations.

## 1.6 Pages publiques

Le détail des pages du site (fiches B1 à B18), de la navigation, du référencement et
des redirections est au [chapitre 11](./11-site-public-formulaires-technologies.md),
§11.1.

| Page | Fichier | Données |
|---|---|---|
| Site institutionnel : accueil, à propos, Guichet international (FR et EN), bootcamps, piliers, commande ferme, Cash-Flow Direct, IS-Santé, gouvernance, parcours par profil (`/etudiants-chercheurs`, `/pme`, `/entreprises`, `/investisseurs`), Campus Tour, pages légales | `src/app/(public)/…` | Statique, sauf les trois derniers articles de l'accueil (`/actualites`) et les événements du Campus Tour (`/evenements`) |
| Guichets et catalogue des verrous | `src/app/(public)/guichets/`, `src/app/(public)/verrous/page.tsx` | `/guichets`, `/guichets/<slug>`, `/problematiques?scope=public` |
| Appels d'offres (remplace Actualités, `/actualites` redirigée en 301) | `src/app/(public)/appels-d-offres/` | `/appels-d-offres`, `/appels-d-offres/<id>/dossier` |
| Elle Fournit 2027 (FR, EN, ZH), Carrières et engagement, Santé mentale, article d'actualité (chapitre 26) | `src/app/(public)/elle-fournit/`, `en/elle-fournit/`, `zh/elle-fournit/`, `carrieres/`, `ecoute/`, `actualites/[slug]/` | `/elle-fournit/demandes`, `/elle-fournit/canal/*`, `/carrieres/candidatures`, `/equipe`, `/actualites/<slug>` |
| Guichet Brevets Clé en Main (FR, EN), Réserve des ingénieurs et accès à sa candidature, adresses stables et vérification des documents du module Documents (chapitre 27) | `src/app/(public)/guichet-brevets/`, `en/guichet-brevets/`, `reserve-ingenieurs/`, `documents/[...reference]/`, `verifier/[code]/[version]/[empreinte]/` | `POST /canaux/visite`, `/documentaire/fiches/<référence>`, `/documentaire/verifier/<référence>/<version>/<code>` |
| Agenda des événements | `src/app/(public)/agenda/` | `/evenements`, `/evenements/<id>` |
| Contact et formulaires publics | `src/app/(public)/contact/page.tsx`, `src/app/(public)/formulaires/` | `POST /contact/messages`, `/formulaires/*` |
| Vérification d'un document officiel (QR code) | `src/app/(public)/verifier/` | `/verification/<code>` |
| Baromètre citoyen de l'acceptabilité (remplace l'ancienne page des doléances, `/doleances` redirigée en 301) | `src/app/(public)/barometre/` | `/doleances/concessions`, `POST /doleances`, `/doleances/suivi/<code>` |
| Index LSO | `src/app/(public)/index-lso/page.tsx` | `/arbitrage/index` |
| Vérification d'une attestation LSO | `src/app/(public)/lso/verifier/[numero]/page.tsx` | `/arbitrage/verification/<numero>` |
| Vérification d'un dossier TCO (QR code du PDF) | `src/app/(public)/tco/verification/[fingerprint]/page.tsx` | `/tco/verification/<empreinte>` |
| Inscription (dont invitation d'un encadreur ou d'un centre, `?invitation=<jeton>`, et présélection du profil, `?profil=`) | `src/app/(auth)/inscription/page.tsx` | `/invitations/<jeton>`, `POST /auth/register` (`acceptTerms` obligatoire) |
| Documentation de l'API | `src/app/api-docs/page.tsx` | `/api/docs/openapi.json` |

L'ancienne page `/parcours` est supprimée et redirigée (301) vers
`/etudiants-chercheurs`. La page d'accueil n'affiche plus de compteurs (`/stats/home`
reste servi par l'API mais n'est plus appelé par le portail).
