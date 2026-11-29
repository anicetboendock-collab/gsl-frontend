# Guide technique : Plateforme GCL

Documentation technique de la plateforme numérique du programme **Génération
Contenu Local (GCL)** : parcours « Mémoire-Projet d'Entreprise » (dont
l'encadrement des mémoires), moteur d'évaluation et d'arbitrage de la valeur
partagée, calculateurs TCO, tableaux de bord, site public et ses formulaires,
Guichet international des détenteurs de technologies, suivi des boursiers et
paiement de la bourse par livrable, tableaux de bord internes de l'Incubateur,
transparence financière, fiches d'enregistrement des profils, fiches Contributeur santé et
Partenaire/Sponsor, binômes Co-Research du Guichet international, écoute et soutien,
« Signaler », Particuliers et Parrains, Registre de la propriété réelle, module
**Foi et Prospérité** (Dimanche, Vendredi et Sabbat du Contenu Local) avec son assistant
plan d'affaires, Manifeste et documents de référence vérifiables, messagerie d'encadrement
et matching explicable, index public des Licences Sociales d'Opérer et Comité d'évaluation LSO,
contrôle des classeurs, cellule d'écoute, candidature Elle Fournit, signalement des sollicitations
suspectes, budget réservé aux partenaires validés, agenda et documents par code, Baromètre citoyen
de l'acceptabilité et page Appels d'offres, architecture de déploiement, parcours Elle Fournit 2027 (pages publiques
en trois langues, formulaire en huit étapes, partenaires), page Carrières et engagement et fiches de la page
Gouvernance, Guichet Brevets Clé en Main, Réserve des ingénieurs du transfert technologique et module Documents.

Public : référent technique du Commanditaire et équipes chargées de maintenir,
faire évoluer ou auditer la plateforme. Chaque affirmation renvoie à un
fichier du dépôt ; les chemins sont relatifs à la racine du dépôt.

## Sommaire

1. [Architecture fonctionnelle](./01-architecture-fonctionnelle.md). Domaines, rôles, parcours, pages publiques
2. [Architecture technique](./02-architecture-technique.md). Composants, pile, organisation du code, cycle d'une requête, tâches asynchrones, front (conventions responsive, identité visuelle et système de design)
3. [Modèle de données](./03-modele-donnees.md). Tables par application, journal d'audit, versionnement et non-répudiation
4. [Sécurité](./04-securite.md). Identité, contrôle d'accès, anti-robot, pièces, chiffrement, traçabilité, limites connues
5. [Déploiement](./05-deploiement.md). Environnement local, variables d'environnement, production (vue d'ensemble)
6. [Exploitation](./06-exploitation.md). Supervision, sauvegarde et restauration, export de réversibilité, vérification de la chaîne d'audit, rotation des clés, données de démonstration, incidents, tâches courantes du moteur, du KYU, du site public et des tableaux de bord, vérification de la plateforme avant une démonstration
7. [Moteur d'arbitrage](./07-moteur-arbitrage.md). Chaque règle avec sa source, ses seuils et sa configuration, cas chiffrés du MoU, collecte, USSD, signalements du Baromètre citoyen (anciennes doléances), écarts entre les sources
8. [KYU Étudiant](./08-kyu.md). Vérification d'identité et de légitimité des étudiants : cycle de vie, porte d'accès, téléversement, contrôles automatiques, revue humaine et délai de 72 h, WebAuthn, paramètres, conservation, opérations, points ouverts
9. [Calculateurs TCO](./09-calculateurs-tco.md). Calculateurs des donneurs d'ordre, des MPME et des étudiants-chercheurs : rôles, modèle de données en ajout seul, cycle de vie et Jury Spécial, empreinte et vérification publique, routes, exports CSV et PDF, paramètres de référence, taux de change BCC, parité avec les prototypes, points à valider juridiquement
10. [Tableaux de bord](./10-tableaux-de-bord.md). Messages de bienvenue et leur moteur de règles, espace « Mes documents » (bibliothèque, pièces à déposer, documents officiels en ajout seul, vérification publique), modèles Word D1 et D2, outils intégrés par profil
11. [Site public, formulaires et détenteurs de technologies](./11-site-public-formulaires-technologies.md). Pages B1 à B18, navigation, sitemap et redirections, 12 guichets et leur migration, formulaires publics (routage, anti-abus, double consentement, invitations, purge à deux ans), agenda, Guichet international (accord de confidentialité, fiche FE-GCL-BREVET-2026, appariement), verrou anonyme, consentement à l'inscription, bandeau cookies
12. [Suivi des boursiers et versements par livrable](./12-suivi-boursiers.md). Dossier de suivi ouvert depuis une candidature retenue, convention tripartite, plan de livrables et tranches de la bourse, dépôts, avis (grille versionnée), validation de la tranche par le directeur de mémoire et le tuteur puis contrôle de conformité, demande de paiement dans le circuit de la dépense (dossier v3.1), contre-passations en ajout seul, confidentialité des montants, rappels, règles à valider par la direction
13. [Tableaux de bord internes de l'Incubateur](./13-tableaux-de-bord-internes.md). Règles communes (double authentification obligatoire, séparation des tâches, journal), suivi du Mémoire-projet (`FOLLOWUP_OFFICER`), suivi-évaluation du Parcours MPME et Attestation GCL (`PME_OFFICER`), organisation des jurys, espace des membres de jury et suivi-évaluation consolidé (`JURY_OFFICER`), comptes de démonstration et secrets TOTP
14. [Transparence financière](./14-transparence-financiere.md). Partie E, lot 1 : rôles financiers et partenaires, référentiels, budget versionné, recettes, circuit de la dépense et ses contrôles bloquants, une seule formule par chiffre, espace partenaire niveaux 1 et 2, connecteur du logiciel comptable d'Achile (import de fichiers en attendant l'API), journal infalsifiable, contrat avec le suivi des boursiers
15. [Fiches d'enregistrement des profils](./15-fiches-enregistrement.md). Fiches FE-GCL-ETUDIANT, ENCADREUR, LABORATOIRE et DONNEUR-ORDRES-2026 : définitions versionnées et serializer strict, valeurs liées jamais recopiées, brouillon automatique, pièces, déclarations et signature, N° de dossier, Cadre réservé à GCL et décisions, resoumission après ajournement, permissions `registration:fill-own` et `registration:review`, valeurs à confirmer
16. [Contributeurs santé et partenaires/sponsors](./16-soutiens-contributeurs-partenaires.md). Fiches publiques FE-GCL-CONTRIBUTEUR-SANTE-2026 (sans paiement) et FE-GCL-PARTENAIRE-2026 : seuil des sections 4 et 5 fixé par l'administration, coordonnées bancaires chiffrées, pièces par lien signé, attestation de don, permissions `soutiens:manage` et `soutiens:bank-details`, conservation
17. [Guichet Co-Research & Tech Transfer](./17-co-research.md). Binômes détenteur de technologie et jeune chercheur congolais : modèle, cinq étapes conditionnées, règle des 51 / 49, plan de compagnonnage, bourse de R&D dans des bornes paramétrables, Welcoming Package, permission `corech:read-own`
18. [Écoute et soutien, « Signaler » (RUP), politiques, Particuliers, Parrains, institutions](./18-ecoute-signalements-particuliers-parrains.md). Dispositif d'écoute cloisonné et chiffré (`LISTENING_TEAM`), registre unique des plaintes routé vers les cellules Éthique et anticorruption, acceptation horodatée des politiques GCL-POL-COR-2026-05 et GCL-POL-ETH-2026-02, profils Particuliers et Parrains, autorités et acheteurs publics, comptes de démonstration et secrets TOTP
19. [Registre GCL de la propriété réelle des MPME](./19-registre-propriete-reelle.md). Partie F et règlement GCL-RPR-2026-01 : déclaration DBE-GCL en neuf étapes, calcul des trois indicateurs (cas de l'Annexe 4), instruction et signaux d'alerte, procédure contradictoire, consultation des donneurs d'ordres, journal chaîné, conservation ; module fermé en production (`OWNERSHIP_REGISTRY_ENABLED`)
20. [Foi et Prospérité et assistant plan d'affaires](./20-foi-et-prosperite.md). Dimanche, Vendredi et Sabbat du Contenu Local (`backend/dcl`) : rôles globaux et rôles dans une communauté, dépôt avec le code de l'Église et validation de la qualité de membre, avis de GCL, levée de fonds trimestrielle, PV de comptage co-signés, dons enregistrés (GCL ne reçoit aucun fonds), tranches à double signature après attestation des jalons, transparence, kit, Prix du Bon Berger, calendrier, paramètres, tâches planifiées ; assistant plan d'affaires (`backend/dcl_assistant`) : questionnaire en 8 étapes, calculettes en parité Python / TypeScript, 27 métiers, PDF, contrôle anti-copie ; comptes de démonstration et secrets TOTP
21. [Manifeste, documents de référence, messagerie d'encadrement et matching](./21-manifeste-messagerie-matching.md). Registre des documents de référence vérifiables par numéro (GCL-NT-2026-01, GCL-MAN-2026-01, empreinte SHA-256 du fichier authentique, `/verification?ref=`), signatures du Manifeste (confirmation par courriel, validation par l'Incubateur, coordonnées chiffrées, première signature permanente), classeurs du modèle économique (annexe bailleurs, version interne) et rôle `CHIEF_ECONOMIST`, messagerie étudiant ou chercheur et professeur référent (ajout seul, chiffrement, notifications sans contenu, signalement au RUP, aucun accès administrateur), matching explicable (référentiel unique des domaines, poids par critère, suggestions seulement), tests
22. [Index public LSO, contrôle des classeurs, écoute et vocabulaire](./22-index-lso-classeurs-ecoute.md). Index des Licences Sociales d'Opérer (cinq piliers, classes A à D, contradiction de 30 jours, décision motivée du Comité, numéros GCL-LSO, activation à double validation jamais avant le 30 juin 2028, répétition), rôle `LSO_COMMITTEE` et espace `/comite-lso`, contrôle des classeurs GCL-CLS (exemplaires numérotés, empreintes GCL-EMP-1, dépôt contrôlé en processus isolé, recalcul, vérification publique ; fermé en production), garde d'énumération et modules fermés, page Santé mentale (publiée à `/ecoute` depuis le 19 novembre 2026) et bouton « Parler à quelqu'un », libellés MPME et attestation, Cash-Flow Direct au 31 décembre 2027
23. [Elle Fournit, Transparence et équité, agenda, documents par code et Foi et Prospérité](./23-elle-fournit-transparence-agenda.md). Candidature en ligne au Bootcamp Elle Fournit 2027 et comité de sélection, page Transparence sans montant et signalement des sollicitations suspectes, budget et documents chiffrés réservés aux comptes validés, grands rendez-vous de l'agenda, pages `/ressources/<code>` des QR codes, choix du volet et désignation du responsable religieux (Prix du Bon Berger), corrections de la note COR v2 (organes, Jury Spécial, TRL et DTI, bourses)
24. [Baromètre citoyen de l'acceptabilité et page Appels d'offres](./24-barometre-appels-d-offres.md). Rubrique `/barometre` (formulaire « Faire entendre votre voix », ancien formulaire de doléances renommé, dix catégories et correspondance des anciennes, « Autre entreprise ou site », photo jamais transmise à l'entreprise visée, suivi en quatre étapes, enquête et résultats en attente, redirections 301 depuis `/doleances`), page `/appels-d-offres` à la place d'Actualités (offres d'emploi, de stage et de volontariat, achats du Programme, statut calculé, dossier PDF public, questions et réponses, attribution, alerte aux MPME selon leur secteur, offre GCL-AC-PIONNIERS-2026 chargée par `load_appels_offres`)
25. [Architecture de déploiement](./25-architecture-deploiement.md). Serveur de production `192.162.71.153` (conteneur LXC, 16 Go) : schéma d'ensemble, services et ports, mise en ligne par `deploy-sudo.sh` (compte `jlucas` et `sudo`), dimensionnement par variables d'environnement, correctifs propres aux conteneurs LXC, disposition sur le disque, reprise des données du serveur de test du 18 novembre 2026, sécurité du réseau, exploitation courante, écarts avec une production complète, bascule du domaine (adresse de référence `https://www.generationcontenulocal.cd`, l'adresse sans `www` redirigée en 301 avec sa chaîne de requête) et état de la messagerie (courrier entrant rétabli, envoi depuis le serveur refusé par LWS).
26. [Parcours Elle Fournit 2027, Carrières et engagement, Gouvernance, écoute et navigation](./26-elle-fournit-carrieres-gouvernance.md). Pages publiques Elle Fournit en français, anglais et chinois (compte à rebours, `?canal=AFF` du QR code de l'affiche et statistiques des canaux, formulaire « Je deviens partenaire », suivi `/admin/elle-fournit`), formulaire de candidature en huit étapes (âge au 8 mars 2027, 51 % en catégorie A, engagement « clinique de conformité », déclaration de propriété GCL-EF-FORM-2026-01, numéros `EF27-000001`, modification jusqu'à la clôture, statuts de l'annexe C.4, données sensibles chiffrées, exports), calculateur TCO Elle Fournit des donneurs d'ordre, page `/carrieres` et espace de recrutement (purge à douze mois), fiches « Le Conseil d'Administration » et « Rencontrer notre équipe » (`/admin/equipe`, accord écrit daté), page `/ecoute`, bandeau de la cellule d'écoute, « À la une », navigation, articles, illustrations et retrait des bordures décoratives
27. [Guichet Brevets Clé en Main, Réserve des ingénieurs et module Documents](./27-guichet-brevets-reserve-documents.md). Page `/guichet-brevets` en français et en anglais et ses onze fichiers en quatre langues, compteur commun des canaux `?canal=` des QR codes (`backend/canaux`, statistiques et colonne « Dossiers Réserve »), lettres d'accompagnement du Pack Bienvenue des donneurs d'ordre et des institutions (`guichet-brevets:letters`) ; Réserve des ingénieurs (`backend/reserve_ingenieurs`) : page `/reserve-ingenieurs`, fiche FE-GCL-INGENIEUR-2026 en huit étapes avec recommandation de la PME par RCCM, pièces PDF chiffrées, numéros `RIT-000001`, ouverture le 30 novembre 2026, PME exclues, espace `/ingenieur`, écran `/admin/reserve-ingenieurs` ; sous-rubrique « Appels à candidatures » et bandeau d'accueil ; module Documents (`backend/gestion_documentaire`) : fiches et versions figées par la base, cycle de vie, droits par niveau et par espace, filigranes, QR code de vérification, accusés de lecture, journal, cinq rôles internes, chargement initial `charger_documents_gcl` ; Note technique GCL-NT-2026-01 de nouveau publique

Documents associés :

- [Guide d'intégration mobile](../api/mobile-integration-guide.md) : contrat de l'API pour l'application des brigades
- [Matrice de conformité sécurité](../security/security-controls-mapping.md) : 64 contrôles du catalogue, MoU tableaux 14 et 15
- [Moteur de calcul TCO](../tco/moteur-tco.md) : formules onglet par onglet, conventions numériques, blocs du rapport, schéma des formulaires, écarts relevés dans les prototypes
- [KYU : contrat d'API](../kyu/contrat-api.md) et [tableau de conformité](../kyu/conformite.md) : spécification fonctionnelle du KYU Étudiant (6 octobre 2026), exigence par exigence
- [`mobile/README.md`](../../mobile/README.md) : application Flutter
- [`infra/README.md`](../../infra/README.md) : infrastructure OVHcloud (Ansible, Docker)
- Contrat OpenAPI : `GET /api/docs/openapi.json` (généré par drf-spectacular), rendu par la page `/api-docs`

## Architecture en bref

| Partie | Répertoire | Technologie |
|---|---|---|
| API et moteur | `backend/` | Django 5.2, Django REST Framework, PostgreSQL 17, Redis, Celery, stockage S3, ClamAV |
| Portail web | `src/` | Next.js 15 (React 19), appels `/api/v1` sur la même origine |
| Application de collecte | `mobile/` | Flutter, hors ligne, SQLCipher |
| Infrastructure | `infra/` | Ansible, Docker, OVHcloud |

## Sources contractuelles

| Document | Utilisation |
|---|---|
| Mémorandum d'Entente GCL / PNUD v1.0 (23 septembre 2026) | Règles du moteur (ch. 10, tableaux 7 à 10), architecture (ch. 11), collecte (ch. 12, tableau 12), rôles (ch. 13), sécurité (ch. 14, tableau 14), plan de consolidation (ch. 15, tableau 15), réversibilité (ch. 22) |
| Cahier d'Orientation Technique & Architecture Fonctionnelle (PDF fourni : « V3.5, corrections appliquées », cité « V3.6 » par le MoU) | Pipeline du moteur (§1.2), protocole terrain (§2.1), verrous (§2.2), accès par rôle (§3.1), restitution (§3.2 à 3.4) |
| Classeurs PCL, IIAC, IAC, IVP de la Coordination | Critères, barèmes, verrous, extraits dans `backend/arbitrage/fixtures/grids_v1.json` |
| Dossier « GCL Infrastructure Hébergement » v2.0 (27 septembre 2026) | Hébergement OVHcloud, sauvegardes, exigences de disponibilité |
| Spécification fonctionnelle du KYU : Profil Étudiant (6 octobre 2026) | Vérification d'identité et de légitimité des étudiants (chapitre 8) |
| Dossier complet développeur v3.1 et son pack (`docs/contenus/dossier-v3.1.txt`, `docs/contenus/pack-v3.1/`) | Site public B19 à B22, tableaux de bord (Partie C), tableaux de bord internes, transparence financière (Partie E, lot 1), calculateurs TCO v2026.10 (chapitres 10 à 14) |
| Dossier complet développeur v7.5 (30 octobre 2026) et son pack (`docs/contenus/dossier-v7.5.txt`, `docs/contenus/pack-v7.5/`) | Textes publics et tableaux de bord v7.5, écoute et RUP, Particuliers et Parrains (chapitre 18), Registre de la propriété réelle (Partie F, chapitre 19), module Foi et Prospérité et assistant plan d'affaires (chapitre 20) |
| Plan d'intégration du 6 novembre 2026 et ses pièces (`docs/contenus/integration-2026-11-06/`) | Note technique et Manifeste, modèle économique, messagerie d'encadrement et matching (chapitre 21) |
| Mises à jour des 12 et 13 novembre 2026 (`docs/contenus/mises-a-jour-2026-11-12/`) : spécifications GCL-LSO-2026-01-DEV et GCL-CLS-2026-01-DEV, notes GCL-SITE-2026-11-SM, -TRA et -COR, appel et formulaire Elle Fournit 2027 | Index LSO, classeurs, écoute (chapitre 22) ; Elle Fournit, Transparence, budget, agenda, documents par code, Foi et Prospérité, corrections (chapitre 23) |
| Mises à jour du 14 novembre 2026 (`docs/contenus/mises-a-jour-2026-11-14/`) : notes GCL-SITE-2026-11-BAR et GCL-SITE-2026-11-AO, appel GCL-AC-PIONNIERS-2026 | Baromètre citoyen de l'acceptabilité et page Appels d'offres (chapitre 24) |
| Mises à jour du 19 novembre 2026 (`docs/contenus/mises-a-jour-2026-11-19/`) : note GCL-SITE-2026-11-EF, contenus GCL-SITE-2026-11-CAR et -SM, formulaire GCL-EF-FORM-2026-01, calculateur GCL-EF-CL-2026-03 | Parcours Elle Fournit 2027, Carrières, Gouvernance, écoute (chapitre 26) |
| Mises à jour du 23 novembre 2026 (`docs/contenus/mises-a-jour-2026-11-23/`) : notes GCL-SITE-2026-11-RIT et GCL-SITE-2026-11-DOC, Pack Bienvenue GCL-GBC-2026-01 et ses versions, note GCL-GBC-2026-04, lettres GCL-GBC-2026-03, documents GCL-RIT-2026-01 à -03, politiques GCL-ARC-2026-01 et GCL-PDS-2026-01 | Guichet Brevets, Réserve des ingénieurs, module Documents (chapitre 27) |
| Protocole de transparence financière PTF-GCL-2026 | Règles du circuit de la dépense et de l'espace partenaire ; fait foi en cas de doute (chapitre 14) |

## État au 23 novembre 2026

Livré et testé : identité (JWT RS256, argon2id, MFA TOTP, verrouillage,
rotation des jetons), RBAC (50 rôles au 23 novembre 2026, `core/enums.py`, `RoleName`), guichets, candidatures à formulaires
dynamiques, problématiques, articles, pièces chiffrées avec analyse
antivirale, notifications, journal d'audit chaîné et vérifiable, contrat
OpenAPI, moteur d'arbitrage complet (grilles et seuils versionnés, décision
LSO, auditeurs, index public), collecte citoyenne
(application Flutter, USSD), signalements citoyens (Baromètre citoyen depuis le 14 novembre 2026), export de réversibilité. Depuis le
8 octobre 2026 : KYU Étudiant (vérification humaine de l'identité et du statut
d'étudiant avant activation du compte, agents nominatifs à clé de sécurité,
tâches planifiées Celery beat) ; candidature rattachée à une problématique
d'entreprise (l'étudiant découvre les problématiques publiées et propose son
mémoire sur l'une d'elles, l'entreprise voit ses candidats retenus) ;
ressources téléchargeables des guichets gérées depuis le back-office.

Depuis le 11 octobre 2026, à la demande du client :

- **calculateurs TCO** (`backend/tco`, chapitre 9) : calculateur du donneur
  d'ordre, argumentaire de la MPME et fiche de viabilité des
  étudiants-chercheurs, en parité exacte avec les prototypes du Programme ;
  dossiers versionnés en ajout seul, signés par empreinte SHA-256 et examinés
  par le **Jury Spécial** (rôle `JURY`) ;
- **retrait des appels d'offres** du moteur d'arbitrage (appels, offres,
  dépouillement au prix ajusté par l'IVP, coefficient ICV des seuils) : la
  comparaison d'offres se fait désormais dans les calculateurs TCO ;
- **encadrement des mémoires** (`backend/research`,
  `backend/applications/endorsements.py`) : le candidat désigne son encadreur
  et son centre de recherche, inscrits ou invités par e-mail, qui doivent
  accepter avant la soumission ; rôle `RESEARCH_CENTER` (responsable de centre)
  et administration des centres ;
- **profil chercheur** (rôle `RESEARCHER`, sans KYU, profil d'affiliation
  distinct de l'étudiant) ;
- **problématiques des donneurs d'ordre** : un `PRINCIPAL` publie des
  problématiques comme une entreprise, avec un profil entreprise aligné sur son
  entité évaluée.

Depuis le 18 octobre 2026, dossier des contenus v1.8 du client :

- **site public** refondu (fiches B1 à B18, chapitre 11) :
  - pages, dont le Guichet international en français et en anglais et les parcours
    par profil ;
  - menus déroulants, pied de page, catalogue public des verrous ;
  - `sitemap.xml`, `robots.txt` et redirections 301 (`/parcours`, anciens sigles
    de guichets) ;
  - retrait des compteurs et des actualités fictives (archivées) ; ambitions
    présentées comme des projections ;
- **12 guichets** :
  - renommages et ajouts (BLAS, RAIT) ;
  - IHGE et WASH archivés et rattachés à GIC et HCRC, sans suppression ;
  - GCL-DSEC affiché avec ses dispositions particulières (candidatures par contact
    préalable seulement) ;
  - termes de référence téléchargeables ;
- **formulaires publics** (`backend/contact`) :
  - contact routé par objet, signalement d'abus et de manquement ;
  - lettre d'information en double consentement, demandes d'invitation ;
  - Pack Maturité 2027, NMVF, Campus Tour, investisseurs, partenariat ;
  - ALTCHA, champ piège, limites de débit, anonymisation à deux ans ;
- **agenda des événements** public et son administration ;
- **tableaux de bord** (chapitre 10) :
  - messages de bienvenue ;
  - « Mes documents » : bibliothèque, pièces à déposer, documents officiels
    numérotés, vérification publique `/verifier`, modèles D1 et D2 ;
- **calculateurs TCO** : mention « Outil indicatif », exemples réservés à la
  démonstration, pré-remplissage, duplication, comparaison, partage d'un
  argumentaire MPME avec un donneur d'ordre (§9.13) ;
- **détenteurs de technologies** (rôle `TECH_HOLDER`, `backend/technologies`) :
  - espace `/detenteur` ;
  - accord de confidentialité préalable ;
  - fiche FE-GCL-BREVET-2026, revue et appariement manuel avec les verrous ;
- **verrou anonyme** avec accès à l'identité sous engagement journalisé ;
- **consentement** obligatoire et journalisé à l'inscription ; inscription libre
  des laboratoires (`RESEARCH_CENTER`) ;
- **bandeau cookies** (cookies strictement nécessaires seulement).

Depuis le 21 octobre 2026 :

- **suivi et évaluation des boursiers** (`backend/followup`, chapitre 12) : dossier
  de suivi ouvert depuis une candidature retenue, convention tripartite, plan de
  livrables dont chaque tranche est versée après validation du livrable par le
  Programme, avis de l'encadreur et du tuteur industriel sur grille, versements
  enregistrés et contre-passations, montants confidentiels, attestations de
  livrable, rappels J-14, J-3 et J+1 ; règles par défaut à valider par la
  direction (§12.6) ;
- **nouvelle charte graphique** (§2.7.2), limitée depuis le 26 octobre 2026 aux
  couleurs du logo officiel (bandeaux bleu `#0050B8`, accents jaune et rouge, texte
  en gris neutres, aucun bleu nuit), titres en Lora, texte en Public Sans, motifs géométriques, sections
  numérotées, animations discrètes respectant le mouvement réduit ;
- **vérification avant une démonstration** : `scripts/smoke-demo.ts` (§6.12) ;
- libellé des entreprises accompagnées harmonisé dans tous les écrans et accents des noms des comptes de
  démonstration.

Depuis le 23 octobre 2026, dossier développeur v3.1 du client (`docs/contenus/dossier-v3.1.txt`,
décisions d'intégration dans `docs/contenus/decisions-v3.1.md`) :

- **site public** : pages Transparence et équité (B19), Universités, encadreurs et
  laboratoires (B20), Ressources à télécharger (B21), infographies (B22) avec une version
  mobile sous 768 px, contacts partenariats@ et sponsoring@, 12 TDR officiels publiés
  (`load_guichet_tdr`) et trois boutons par guichet, logo officiel et couleurs du logo ;
- **tableaux de bord** (chapitre 10) : messages de présentation des sept profils ; profil
  **Institutions** (rôle `INSTITUTION`), comptes ouverts uniquement par invitation de
  l'administration (`/admin/institutions`, 25 octobre 2026), verrous « institution
  publique » et indicateurs agrégés (cases de moins de 3 éléments masquées) ; classeurs v3
  (grilles IVP et PCL v2, parité Excel) ; bibliothèque (note méthodologique TCO, classeurs
  vierges, D1 et D2 officiels, `load_library_documents`) ;
- **calculateurs TCO v2026.10** : inflation des coûts locaux distincte de celle des coûts
  importés, taux d'apprentissage par défaut 90 %, aide au calcul de f₂, parité au centime
  avec les résultats de référence du Programme (`docs/tco/moteur-tco.md`) ;
- **tableaux de bord internes** (chapitre 13) : suivi du Mémoire-projet (`FOLLOWUP_OFFICER`),
  Parcours MPME (`PME_OFFICER`, `backend/pme_followup`), jurys et espace des membres
  (`JURY_OFFICER`, `backend/juries`), **double authentification obligatoire** ;
- **tranches de bourse** (chapitre 12) : validées par le directeur de mémoire et le tuteur,
  puis par le responsable du suivi ; la demande de paiement entre dans le circuit de la
  dépense (aucun versement saisi sur la plateforme) ;
- **transparence financière, lot 1** (chapitre 14, `backend/finance`) : rôles
  `FINANCE_MANAGER`, `PROJECT_MANAGER`, `FINANCE_VALIDATOR`, `COORDINATOR`,
  `FINANCE_AUDITOR`, partenaires niveaux 1 et 2 ; circuit de la dépense à contrôles
  bloquants (séparation des tâches, pièces, double signature, plafonds) ; journal chaîné
  vérifiable (`verify_finance_journal`) ; connecteur comptable par import de fichiers en
  attendant l'intégration avec le logiciel d'Achile ;
- session renouvelée au rechargement d'une page après expiration du jeton d'accès (§2.7).

Depuis le 28 octobre 2026 (fiches d'octobre du client, `docs/contenus/fiches-octobre-2026/`) :

- **fiches d'enregistrement des profils** (`backend/registration`, chapitre 15) : inscription légère, puis « Ma
  fiche d'enregistrement » dans chaque espace (étudiant et chercheur indépendant, encadreur, laboratoire,
  entreprise et donneur d'ordre), examen par l'administration dans un Cadre réservé à GCL ;
- **fiches Contributeur santé** (sans paiement) **et Partenaire/Sponsor** (chapitre 16) : formulaires publics en
  plusieurs étapes, seuil d'origine des fonds fixé par l'administration, coordonnées bancaires chiffrées, pièces par
  lien signé, attestation de don ;
- **binôme Co-Research** du Guichet international (chapitre 17) : section publique `#co-research`, pages des deux
  membres, suivi des cinq étapes par l'administration ;
- **page Transparence et équité** : seul le graphique du budget affichait alors des montants ; il a été retiré du site le
  13 novembre 2026 (chapitre 23).

Depuis le 1er novembre 2026, dossier développeur v7.5 (`docs/contenus/dossier-v7.5.txt`, pack `docs/contenus/pack-v7.5/`) :

- **site public** (§11.11) : « PME » devient « MPME », page À propos, Ressources en huit rubriques avec les documents validés
  sous `/telechargements`, page Cash-Flow Direct (dépôt de facture désactivé jusqu'à l'ouverture du service, reportée au 31 décembre 2027 le
  13 novembre 2026, et l'arrivée de l'établissement de crédit partenaire), section et formulaire investisseurs Cash-Flow Direct, encadré « Besoin de parler ? »
  et ligne d'écoute dans le pied de page, pages publiques Foi et Prospérité ;
- **tableaux de bord** (§10.7) : messages de présentation et de bienvenue v7.5, « Mes documents » (encadré « À quoi sert ce
  document ? », documents validés réservés aux tableaux de bord), rubrique « Vos outils » et glossaire ; types de documents
  officiels `LABEL_GCL`, `CASH_FLOW_DIRECT_PME` et `CASH_FLOW_DIRECT_DO` (migration `documents/0006`) ;
- **écoute et soutien, « Signaler » (RUP), politiques, Particuliers, Parrains, institutions** (chapitre 18) : rôles
  cloisonnés `LISTENING_TEAM`, `ETHICS_CELL`, `ANTICORRUPTION_CELL`, profils `PARTICULIER` et `PARRAIN`, acheteurs publics
  (`PUBLIC_BUYER`), acceptation horodatée des politiques ;
- **Registre GCL de la propriété réelle des MPME** (chapitre 19, `backend/ownership_registry`) : Partie F et règlement
  GCL-RPR-2026-01, rôles `REGISTRY_AGENT`, `REGISTRY_MANAGER`, `APPEALS_COMMITTEE` ; fermé en production tant que le
  règlement n'est pas adopté ;
- **Foi et Prospérité** (chapitre 20, `backend/dcl`) : Dimanche, Vendredi et Sabbat du Contenu Local, rôles `FIDELE`,
  `DCL_COMMUNITY`, `DCL_OFFICER`, `DCL_RELIGIOUS_VALIDATOR`, `DCL_JURY` et rôles dans une communauté, levée de fonds
  enregistrée sans aucun paiement à GCL, tranches à double signature, kit et Prix du Bon Berger ;
- **assistant plan d'affaires** (chapitre 20, `backend/dcl_assistant`) : questionnaire en 8 étapes, calculettes en parité
  Python / TypeScript, plan et fiche financière en PDF ; aide automatique à la rédaction désactivée
  (`DCL_ASSISTANT_REWORDING_ENABLED`).

Depuis le 6 novembre 2026, plan d'intégration (`docs/contenus/integration-2026-11-06/`, chapitre 21) :

- **documents de référence vérifiables** : Note technique GCL-NT-2026-01 (réservée aux partenaires validés depuis le
  13 novembre 2026) et Manifeste GCL-MAN-2026-01 téléchargeable sans inscription, registre figé par la base, page `/verification?ref=` (empreinte SHA-256 du fichier authentique,
  « Document inconnu ») ;
- **Manifeste des Transformateurs et Pionniers Industriels du Congo** (`backend/manifeste`) : signature confirmée par
  courriel, validée par l'Incubateur (`/admin/manifeste`), signataires par catégorie et compteur ;
- **modèle économique** : classeur « annexe bailleurs » dans « Documents du Programme » (partenaires, investisseurs),
  classeur interne réservé à l'administration et au rôle `CHIEF_ECONOMIST` (double authentification) ;
- **messagerie d'encadrement** (`backend/messagerie`) : historique en ajout seul, chiffrement, notifications sans
  contenu, signalement au RUP lisible du seul responsable du suivi ;
- **matching explicable** (`backend/matching`) : référentiel unique des domaines de compétence dans les fiches
  d'enregistrement, suggestions de professeurs, problématiques et guichets avec leurs raisons.

Depuis le 13 novembre 2026 (commits `bf9de3d` et `5e60d65`, chapitres 22 et 23) :

- **index public des Licences Sociales d'Opérer** : Comité d'évaluation LSO (rôle `LSO_COMMITTEE`, double
  authentification), contradiction de 30 jours, publication des seules classes A et B sous un numéro
  `GCL-LSO-AAAA-NNNNN`, activation à double validation par la Coordination Générale **jamais avant le 30 juin 2028**
  (constante du code), répétition sans publication ; le rôle `REGULATOR` ne publie plus ;
- **contrôle des classeurs** (`backend/classeurs`) : exemplaires numérotés, empreintes, dépôt contrôlé, recalcul,
  vérification publique ; **fermé en production** (`CLASSEURS_ENABLED`) ;
- **cellule d'écoute** : bouton « Parler à quelqu'un » dans les espaces des bénéficiaires ; page « Santé mentale et
  bien-être » **publiée à `/ecoute`** depuis le 19 novembre 2026 (espace de l'équipe d'écoute : `/espace-ecoute`) ;
- libellés **MPME** et **attestation** partout ; **Cash-Flow Direct** ouvre le **31 décembre 2027** ;
- **Elle Fournit 2027** : candidature en ligne (dépôts du 20 novembre 2026 au 5 février 2027, contrôlés par le serveur)
  et comité de sélection (`JURY_OFFICER`) ;
- **Transparence et équité** sans aucun montant, signalement des sollicitations suspectes (`/admin/sollicitations`) ;
  **budget du Programme** et documents chiffrés réservés aux comptes validés par la Coordination Générale ;
- **agenda** : grands rendez-vous et pages à adresse stable ; **`/ressources/<code>`** pour les QR codes ;
- **Foi et Prospérité** : choix du volet, rubriques, désignation du responsable religieux et témoignages lus par le
  Comité du Prix ;
- corrections de la note COR v2 : Conseil d'Administration et Coordination Générale, composition du Jury Spécial,
  maturité TRL et DTI, bourses.

Depuis le 14 novembre 2026 (commit `f0092f3`, chapitre 24) :

- **Baromètre citoyen de l'acceptabilité** (`/barometre`) : le formulaire de doléances devient « Faire entendre votre
  voix » (dix catégories, « Autre entreprise ou site », photo jamais transmise à l'entreprise visée, suivi en quatre étapes) ;
  enquête et résultats annoncés par des messages d'attente ; `/doleances` redirigée en 301 ; le canal d'alerte éthique
  sécurisé n'est pas encore en ligne (lien vers `/contact?objet=manquement`) ;
- **page Appels d'offres** (`/appels-d-offres`, `backend/appels_offres`) à la place d'Actualités : offres d'emploi, de
  stage et de volontariat, achats du Programme, administration `/admin/appels-d-offres`, alerte aux MPME par courriel,
  offre `GCL-AC-PIONNIERS-2026` chargée à chaque mise en production ; `/actualites` redirigée en 301.

Depuis le 19 novembre 2026 (commits `e1f1b88` et `c8b3cf3`, chapitre 26) :

- **parcours Elle Fournit 2027** : pages publiques `/elle-fournit` (et partenaires, acheteurs, Indice) en français,
  anglais (`/en/elle-fournit/…`) et chinois (`/zh/elle-fournit/…`), compte à rebours, canal `?canal=AFF` du QR code de
  l'affiche et statistiques des canaux, formulaire « Je deviens partenaire » et suivi `/admin/elle-fournit` ;
  formulaire de candidature en **huit étapes** (numéros `EF27-000001`, modification jusqu'à la clôture, statuts de
  l'annexe C.4, données sensibles chiffrées, déclaration de propriété GCL-EF-FORM-2026-01) ; calculateur TCO Elle
  Fournit des donneurs d'ordre ;
- **page Carrières et engagement** (`/carrieres`, `backend/carrieres`) et espace de recrutement `/admin/carrieres`
  (purge à douze mois) ;
- **page Gouvernance** : « Le Conseil d'Administration » et « Rencontrer notre équipe » (`backend/equipe`,
  `/admin/equipe`, aucun nom ni photo sans accord écrit daté) ;
- **santé mentale** publiée à `/ecoute` (espace de l'équipe d'écoute à `/espace-ecoute`), bandeau de la cellule
  d'écoute sur toutes les pages publiques, bloc « À la une » de l'accueil ;
- navigation corrigée (Elle Fournit dans le menu principal, « Événements » relié à `/agenda`, « Index public des
  Licences Sociales d'Opérer » en toutes lettres, guichets de l'accueil listés une fois), articles lisibles à
  `/actualites/<slug>`, illustrations de contexte (carte de la RDC Natural Earth, dessins au trait), bordures colorées
  décoratives retirées.

Depuis le 23 novembre 2026 (commit `234faf2`, chapitre 27 ; version `20261123-115454` en production) :

- **Guichet Brevets Clé en Main** : pages `/guichet-brevets` et `/en/guichet-brevets`, Pack Bienvenue et ses versions en
  français, anglais, arabe et chinois, note « Le transfert de technologie expliqué », compteur commun des canaux
  `?canal=` des QR codes (`backend/canaux`) ; lettres d'accompagnement du Pack Bienvenue dans les espaces des donneurs
  d'ordre et des institutions ;
- **Réserve des ingénieurs du transfert technologique** (`backend/reserve_ingenieurs`, rôle `RESERVE_ENGINEER`) : page
  `/reserve-ingenieurs`, fiche FE-GCL-INGENIEUR-2026 en huit étapes avec la recommandation d'une PME, pièces PDF
  chiffrées, numéros `RIT-000001`, accusé de réception, espace `/ingenieur` (export et demande de suppression des
  données), écran `/admin/reserve-ingenieurs` ; soumission ouverte le **30 novembre 2026** à 0 h, heure de Kinshasa ;
  sous-rubrique « Appels à candidatures » de `/appels-d-offres` et bandeau d'accueil du 30 novembre 2026 au
  31 janvier 2027 ;
- **module Documents** (`backend/gestion_documentaire`) : registre, fiches et versions figées par des déclencheurs
  PostgreSQL, cycle de vie, droits par niveau et par espace, espace des administrateurs, filigranes, QR code de
  vérification `/verifier/<référence>/<version>/<code>`, accusés de lecture, journal ; rôles internes
  `SECRETARIAT_GENERAL`, `BOARD_MEMBER`, `IT_ADMIN` (F4), `DATA_PROTECTION_OFFICER`, `INTERNAL_AUDITOR` ; 28 fiches
  chargées par `manage.py charger_documents_gcl` à chaque mise en production ;
- **Note technique GCL-NT-2026-01** de nouveau publique (lien « modèle économique » de `/a-propos`), sur décision du
  propriétaire.

Adresse de référence du site : **`https://www.generationcontenulocal.cd`** ; l'adresse sans `www` redirige en 301 en
gardant le chemin et la chaîne de requête (chapitre 25).

Modules **fermés en production** à ce jour (`infra/vps-mono/release.sh`) : Sujets (`SUJETS_ENABLED=false`, livré le
9 novembre 2026 et non décrit en détail dans ce guide), contrôle des classeurs, Registre de la propriété réelle
(`OWNERSHIP_REGISTRY_ENABLED=false`) ; index LSO non publié avant le 30 juin 2028 ; dépôt Cash-Flow Direct avant le
31 décembre 2027 ; enquête et résultats du Baromètre citoyen ; phases 2 à 6 du parcours Elle Fournit (espace
participante, répertoire, Engagements des acheteurs, Indice Genre) ; circuit de vérification de la Réserve des
ingénieurs (prévu le 15 janvier 2027). **Messagerie** : le courrier entrant du domaine
fonctionne (enregistrement de messagerie ajouté chez Cloudflare), mais l'envoi depuis le serveur reste bloqué, la
messagerie LWS refusant l'authentification SMTP depuis `192.162.71.153` : aucun courriel automatique ne part (accusés,
vérification d'adresse, alerte des appels d'offres aux MPME, accusé de la Réserve des ingénieurs). Aucun agrégateur SMS n'est branché. L'existence des boîtes
`carriere@`, `appels.offres@` et `protection.donnees@generationcontenulocal.cd` est à faire confirmer par la direction.

Non réalisé ou partiel, et documenté comme tel dans les chapitres concernés :
suivi des projets d'entreprise après la bourse (modèles `projects` sans API), élévation
administrateur *just-in-time*, MFA obligatoire pour les profils externes (elle l'est pour
les étudiants KYU, les rôles internes et financiers), Partie E au-delà du lot 1
(rapprochement bancaire, rapports, alertes notifiées, comité, connecteur API du logiciel
comptable, Mobile Money et banques), envoi réel
des SMS (le KYU utilise un code affiché à l'écran sur les serveurs de
démonstration), épinglage de certificat et durcissements de l'application mobile,
intégration continue de la nouvelle pile (en cours de réécriture).
