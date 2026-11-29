# Guide de Test Multi-Profils (Mode Sans Backend / Données Fictives Fidèles)

Ce guide détaille la procédure pour tester **l'ensemble des rôles et interfaces de la plateforme GCL** de manière autonome, **sans avoir besoin de lancer les conteneurs PostgreSQL, Redis ou le backend Django**.

---

## 1. Principe de Fonctionnement

- **Détection automatique** : Lorsque le frontend est lancé (`npm run dev`) et que le backend (`http://127.0.0.1:8000`) n'est pas joignable, le mode simulation s'active automatiquement.
- **Zéro dépendance** : Aucune base de données locale ou Docker n'est requis pour naviguer dans tous les tableaux de bord.
- **Données fidèles au backend** : Les structures d'utilisateurs, droits RBAC, notations d'arbitrage (IVP, PCL, IIAC), bourses, conventions, dossiers KYU et registres de propriété réelle reflètent exactement les modèles Django.
- **Mot de passe universel de test** : Pour tous les comptes ci-dessous, vous pouvez utiliser le mot de passe standard :
  ```text
  Decouverte!2026#GCL
  ```
  *(Ou n'importe quel mot de passe d'au moins 8 caractères lors de la connexion).*

---

## 2. Deux Méthodes pour Tester un Profil

### Méthode A : Connexion via le Formulaire Web (`/connexion`)
1. Rendez-vous sur `http://localhost:3000/connexion`.
2. Lorsque le backend est éteint, un encadré ambré apparaît avec des suggestions de comptes rapides.
3. Saisissez l'e-mail du profil souhaité (voir tableaux ci-dessous) et le mot de passe `Decouverte!2026#GCL`.
4. Vous êtes directement redirigé vers l'espace dédié au rôle.

### Méthode B : Sélecteur Flottant Instantané (Recommandé)
1. Ouvrez n'importe quelle page de l'application (`http://localhost:3000`).
2. En bas à droite de l'écran, cliquez sur la pastille ambrée **"Backend hors-ligne"**.
3. Cliquez sur n'importe lequel des profils de la liste : **la session bascule instantanément sans recharger vos identifiants** et ouvre le tableau de bord du rôle choisi.

---

## 3. Répertoire des Comptes de Test (Au Moins 3 par Profil, sauf Admin)

### 👑 Administration
| Rôle | Libellé | E-mail de Connexion | Espace / URL | Description |
|---|---|---|---|---|
| `ADMIN` | Administrateur Programme | `admin@gcl.cd` | `/admin` | Supervision globale, validation finale, guichets et arbitrage. |

---

### 🎓 Bénéficiaires & Académique
| Rôle | Libellé | E-mail de Connexion | Espace / URL | Contexte & Données Fictives |
|---|---|---|---|---|
| `STUDENT` | Étudiant (Génie Procédés) | `grace.kalala@etu.unikin.ac.cd` | `/etudiant` | UNIKIN - Sujet : Valorisation rejets cupro-cobaltifères (GCL-CEIDA). Bourse active. |
| `STUDENT` | Étudiant (Génie Minier) | `patrick.mukendi@etu.unilu.ac.cd` | `/etudiant` | UNILU - Sujet : Abattage souterrain Katanga (GCL-MIN). |
| `STUDENT` | Étudiante (Agro-Industrie) | `chantal.ilunga@etu.unikin.ac.cd` | `/etudiant` | UNIKIN - Sujet : Silos solaires de stockage thermique maïs (GCL-AGRO). |
| `PROFESSOR` | Professeur Encadreur (Polytech) | `albert.mbaya@unikin.ac.cd` | `/professeur` | UNIKIN - Secrétaire général académique, encadrement de 4 mémoires. |
| `PROFESSOR` | Professeur Encadreur (Mines) | `polytechnique@unilu.ac.cd` | `/professeur` | UNILU - Doyen Faculté Polytechnique, géomécanique minière. |
| `PROFESSOR` | Professeure Encadreuse (Info) | `informatique@unigom.ac.cd` | `/professeur` | UNIGOM - Doyenne Sciences Informatiques, systèmes distribués. |
| `EXPERT` | Expert Industriel (Métallurgie) | `p.ntumba@expert.demo.cd` | `/professeur` | Consultante internationale, tuteur industriel de mémoire. |
| `EXPERT` | Expert Industriel (Mines) | `jp.kalonji@consultmines.cd` | `/professeur` | Directeur ConsultMines RDC, tuteur RSE minière. |
| `EXPERT` | Experte Industrielle (Fintech) | `mc.odia@fintech-rdc.cd` | `/professeur` | Spécialiste interopérabilité bancaire & paiements déconnectés. |
| `RESEARCHER` | Chercheur Senior (CRGM) | `p.kanku@crgm.demo.cd` | `/chercheur` | CRGM Kinshasa - Projet bilatéral Co-Research minéraux critiques. |
| `RESEARCHER` | Chercheur Associé (INERA) | `f.mutombo@inera.demo.cd` | `/chercheur` | INERA Yangambi - Valorisation dérivés du manioc et biofertilisants. |
| `RESEARCHER` | Chercheuse (CGEA) | `a.lukusa@cgea.demo.cd` | `/chercheur` | CGEA Kinshasa - Analyse activation neutronique terres rares. |
| `RESEARCH_CENTER` | Centre de Recherche (CRGM) | `direction@crgm.demo.cd` | `/centre-recherche` | Laboratoire national d'analyse géochimique et minérale. |
| `RESEARCH_CENTER` | Centre de Recherche (INERA) | `direction@inera.demo.cd` | `/centre-recherche` | Station agronomique d'innovation semencière. |
| `RESEARCH_CENTER` | Centre de Recherche (CRES) | `direction@cres.demo.cd` | `/centre-recherche` | Pôle d'homologation des turbines solaires et hydroélectriques. |
| `RESERVE_ENGINEER` | Ingénieur Réserve (Métallurgie) | `c.ilunga@rit.demo.cd` | `/ingenieur` | Fiche FE-GCL-INGENIEUR-2026, statut Mobilisable (Kolwezi). |
| `RESERVE_ENGINEER` | Ingénieur Réserve (Automatisme) | `d.kasongo@rit.demo.cd` | `/ingenieur` | Superviseur SCADA usines de concentration (Likasi). |
| `RESERVE_ENGINEER` | Ingénieure Réserve (Électrique) | `s.mwanza@rit.demo.cd` | `/ingenieur` | Réseaux moyenne tension et transformateurs industriels. |

---

### 🏢 Entreprises, Industrie & Marché
| Rôle | Libellé | E-mail de Connexion | Espace / URL | Contexte & Données Fictives |
|---|---|---|---|---|
| `COMPANY` | Entreprise (Katanga Agro) | `contact@agrocongo-transformation.cd` | `/entreprise` | Dépose des problématiques industrielles de séchage de grains. |
| `COMPANY` | Entreprise (Kivu Mining) | `contact@kivuminingservices.cd` | `/entreprise` | Prestataire mécanique lourde et concassage. |
| `COMPANY` | Entreprise (Virunga Énergie) | `contact@virunga-energie.cd` | `/entreprise` | Opérateur d'énergie hydroélectrique décentralisée. |
| `SME` | MPME (Tshikala Services) | `dg@tshikala-pme.demo.cd` | `/tableau-de-bord/pme` | Score IVP : 84/100 (Classe A). Attestation GCL en cours. |
| `SME` | MPME (MbotePay Solutions) | `contact@mbotepay.cd` | `/tableau-de-bord/pme` | Start-up fintech incubée, terminaux solaires. |
| `SME` | MPME (SanoKin Santé) | `contact@sanokin-sante.cd` | `/tableau-de-bord/pme` | Laboratoire de consommables médicaux d'urgence. |
| `PRINCIPAL` | Donneur d'Ordre (Nzuri Cuivre) | `dg@nzuri-cuivre.demo.cd` | `/tableau-de-bord/donneur-ordre` | IIAC 92, PCL 92, LSO validée avec félicitations (Kolwezi). |
| `PRINCIPAL` | Donneur d'Ordre (Kitoko Mining) | `direction@kitoko-mining.demo.cd` | `/tableau-de-bord/donneur-ordre` | IIAC 71, PCL 82 (dotation RSE 2025 en régularisation). |
| `PRINCIPAL` | Donneur d'Ordre (Mwinda Metals) | `compliance@mwinda-metals.demo.cd` | `/tableau-de-bord/donneur-ordre` | Fonderie - IIAC 48 (audit forensic d'alignement requis). |
| `INVESTOR` | Investisseur (Congo Impact) | `contact@congo-impact-capital.cd` | `/investisseur` | Fonds d'impact soutenant les MPME sous-traitantes (Ticket : $50k-$500k). |
| `INVESTOR` | Investisseur (Fondation G.L.) | `contact@fondation-grandslacs.org` | `/investisseur` | Amorçage start-ups greentech et écologiques. |
| `INVESTOR` | Investisseur (SOFIDE) | `invest@sofide.demo.cd` | `/investisseur` | Société financière de développement, crédit-bail matériel. |
| `PARTNER` | Partenaire (PNUD RDC) | `partenaire@undp.demo.cd` | `/partenaire` | Observateur du Réseau de Transparence et des versements. |
| `PARTNER` | Partenaire (Chambre Commerce) | `contact@ccirdc.cd` | `/partenaire` | Recensement patronal des besoins de sous-traitance. |
| `PARTNER` | Partenaire (ANAPI) | `contact@anapi.cd` | `/partenaire` | Facilitateur des agréments au Code des Investissements. |
| `TECH_HOLDER` | Détenteur Brevet (HydroClean) | `licensing@hydroclean.demo.cd` | `/detenteur` | Brevet séparation catalytique cuivre en milieu acide. |
| `TECH_HOLDER` | Détenteur Brevet (SolarGrain) | `patents@solargrain.demo.cd` | `/detenteur` | Brevet capteur thermo-solaire à déshydratation pulsée. |
| `TECH_HOLDER` | Détenteur Brevet (BioMat) | `p.tshishimbi@biomat.demo.cd` | `/detenteur` | Inventeur indépendant, liants géopolymères écologiques. |
| `INSTITUTION` | Institution (Ministère Industrie) | `cellule@industrie.demo.cd` | `/institution` | Suivi des zones économiques spéciales (ZES). |
| `INSTITUTION` | Institution (Ministère Mines) | `mines@gouv.demo.cd` | `/institution` | Contrôle de la transformation locale légale du Code minier. |
| `INSTITUTION` | Institution (Conseil Jeunesse) | `jeunesse@cnj.demo.cd` | `/institution` | Mobilisation nationale des jeunes diplômés. |
| `PUBLIC_BUYER` | Acheteur Public (ARMP) | `acheteur@armp.demo.cd` | `/institution` | Quotas obligatoires de sous-traitance dans la commande publique. |
| `PUBLIC_BUYER` | Acheteur Public (SNEL) | `achats@snel.demo.cd` | `/institution` | Appels d'offres restreints aux fabricants locaux de matériel. |
| `PUBLIC_BUYER` | Acheteur Public (REGIDESO) | `marches@regideso.demo.cd` | `/institution` | Commandes publiques en tuyauterie et traitement d'eau. |

---

### ⚖️ Arbitrage, Enquêtes & LSO
| Rôle | Libellé | E-mail de Connexion | Espace / URL | Contexte & Données Fictives |
|---|---|---|---|---|
| `REGULATOR` | Régulateur ARSP (Direction) | `regulateur@arsp.demo.cd` | `/tableau-de-bord/regulateur` | Instruction des dossiers LSO, arbitrage des discordances PCL/IIAC. |
| `REGULATOR` | Régulateur ARSP (Antenne Kolwezi) | `antenne.kolwezi@arsp.demo.cd` | `/tableau-de-bord/regulateur` | Contrôle direct des contrats miniers sur le terrain. |
| `REGULATOR` | Régulateur ARSP (Contentieux) | `contentieux@arsp.demo.cd` | `/tableau-de-bord/regulateur` | Recours juridiques et contestations de notations. |
| `AUDITOR` | Auditeur Forensic (Tshiala) | `auditeur@cabinet.demo.cd` | `/tableau-de-bord/auditeur` | Audits d'alignement IIAC et certification UBO. |
| `AUDITOR` | Auditeur Financier (Kivu Audit) | `m.kamwanya@kivuaudit.cd` | `/tableau-de-bord/auditeur` | Contrôle des flux RSE vers les communautés locales. |
| `AUDITOR` | Auditeur Indépendant (EAC) | `j.mutombo@eacaudit.cd` | `/tableau-de-bord/auditeur` | Vérification de la part de valeur locale exportée. |
| `FIELD_SURVEYOR` | Brigade Citoyenne (Kolwezi) | `brigade1@collecte.demo.cd` | `/tableau-de-bord/brigade` | Collecte d'Indice d'Acceptabilité Communautaire (IAC). |
| `FIELD_SURVEYOR` | Brigade Citoyenne (Likasi) | `brigade2@collecte.demo.cd` | `/tableau-de-bord/brigade` | Suivi des doléances riveraines et baromètre citoyen. |
| `FIELD_SURVEYOR` | Brigade Citoyenne (Kambove) | `brigade3@collecte.demo.cd` | `/tableau-de-bord/brigade` | Enquêtes d'impact auprès des chefferies coutumières. |
| `LSO_COMMITTEE` | Comité LSO (Président) | `comite.lso@gcl.demo.cd` | `/comite-lso` | Délibérations contradictoires et délivrance des labels LSO. |
| `LSO_COMMITTEE` | Comité LSO (Rapporteur) | `rapporteur.lso@gcl.demo.cd` | `/comite-lso` | Rédaction des avis motivés et procès-verbaux LSO. |
| `LSO_COMMITTEE` | Comité LSO (Société Civile) | `civil.society.lso@gcl.demo.cd` | `/comite-lso` | Veille sur la transparence extractive et l'impact social. |

---

### 🚀 Incubateur, Vérification & Jurys
| Rôle | Libellé | E-mail de Connexion | Espace / URL | Contexte & Données Fictives |
|---|---|---|---|---|
| `KYU_VERIFIER` | Vérificateur KYU (Kinshasa) | `verificateur1@kyu.demo.cd` | `/kyu-revue` | Contrôle des pièces d'identité et cartes d'étudiant. |
| `KYU_VERIFIER` | Vérificateur KYU (Lubumbashi) | `verificateur2@kyu.demo.cd` | `/kyu-revue` | Validation des vidéos de présence et selfies de contrôle. |
| `KYU_VERIFIER` | Vérificatrice KYU (Goma) | `verificateur3@kyu.demo.cd` | `/kyu-revue` | Examen prioritaire des dossiers académiques Est. |
| `KYU_SUPERVISOR` | Superviseur KYU (Coordination) | `superviseur1@kyu.demo.cd` | `/kyu-revue` | Supervision générale de la file et habilitation des agents. |
| `KYU_SUPERVISOR` | Superviseur KYU (Fraude) | `superviseur2@kyu.demo.cd` | `/kyu-revue` | Détection des fraudes documentaires et rejets motivés. |
| `KYU_SUPERVISOR` | Superviseur KYU (Systèmes) | `superviseur3@kyu.demo.cd` | `/kyu-revue` | Paramétrage des seuils de conformité OCR. |
| `JURY` | Membre Jury Spécial (Présidente) | `jury1@gcl.demo.cd` | `/jury` | Soutenances de mémoires et attribution des tranches. |
| `JURY` | Membre Jury Spécial (Industrie) | `jury2@gcl.demo.cd` | `/jury` | Évaluation du potentiel d'industrialisation des prototypes. |
| `JURY` | Membre Jury Spécial (Finances) | `jury3@gcl.demo.cd` | `/jury` | Analyse des budgets prévisionnels d'amorçage. |
| `FOLLOWUP_OFFICER` | Responsable Suivi Boursiers (Kin) | `suivi.memoire@gcl.demo.cd` | `/suivi-memoire` | Conventions tripartites, calendrier des livrables et alertes. |
| `FOLLOWUP_OFFICER` | Responsable Suivi Boursiers (Kat) | `suivi.memoire.katanga@gcl.demo.cd` | `/suivi-memoire` | Suivi rapproché universités et entreprises Katanga/Lualaba. |
| `FOLLOWUP_OFFICER` | Responsable Suivi Boursiers (Est) | `suivi.memoire.est@gcl.demo.cd` | `/suivi-memoire` | Point focal Kivu et province Orientale. |
| `PME_OFFICER` | Responsable Parcours MPME | `suivi.pme@gcl.demo.cd` | `/suivi-pme` | Diagnostic de maturité et délivrance Attestation GCL. |
| `PME_OFFICER` | Responsable Diagnostic PME | `pme.maturite@gcl.demo.cd` | `/suivi-pme` | Évaluation du Pack Maturité PME. |
| `PME_OFFICER` | Responsable Financement PME | `pme.finance@gcl.demo.cd` | `/suivi-pme` | Intermédiation bancaire et lignes de garantie. |
| `JURY_OFFICER` | Responsable Jurys (Sessions) | `suivi.jurys@gcl.demo.cd` | `/suivi-jurys` | Convocations des jurys et formalisation des procès-verbaux. |
| `JURY_OFFICER` | Secrétaire de Séance Jurys | `secretaire.jurys@gcl.demo.cd` | `/suivi-jurys` | Gestion des grilles de notation dématérialisées. |
| `JURY_OFFICER` | Responsable Jury (Elle Fournit) | `jury.ellefournit@gcl.demo.cd` | `/suivi-jurys` | Sélection des 100 entrepreneures du Bootcamp 2027. |
| `TECH_COMMITTEE` | Comité Technique (Président) | `comite.technique@gcl.demo.cd` | `/comite-technique` | Validation des 464 cahiers des charges de mémoires-projets. |
| `TECH_COMMITTEE` | Comité Technique (Mines & Énergie) | `comite.tech.mines@gcl.demo.cd` | `/comite-technique` | Examen des verrous techniques miniers et solaires. |
| `TECH_COMMITTEE` | Comité Technique (Agro & Bio) | `comite.tech.bio@gcl.demo.cd` | `/comite-technique` | Validation scientifique des procédés agro-industriels. |

---

### 💰 Finance, Pilotage & Gouvernance
| Rôle | Libellé | E-mail de Connexion | Espace / URL | Contexte & Données Fictives |
|---|---|---|---|---|
| `FINANCE_MANAGER` | Directeur Financier GCL | `finances@gcl.demo.cd` | `/finances` | Pilotage budgétaire global et décaissements des fonds. |
| `FINANCE_MANAGER` | Trésorier GCL | `tresorier@gcl.demo.cd` | `/finances` | Rapprochements bancaires et flux de trésorerie. |
| `FINANCE_MANAGER` | Comptable Bourses | `compta.bourses@gcl.demo.cd` | `/finances` | Exécution des virements vers les boursiers. |
| `PROJECT_MANAGER` | Chef de Projet National | `chef.projet@gcl.demo.cd` | `/chef-projet` | Suivi d'avancement des lots et jalons contractuels. |
| `PROJECT_MANAGER` | Cheffe de Projet Opérations | `chef.projet.operations@gcl.demo.cd` | `/chef-projet` | Déploiements opérationnels en province. |
| `PROJECT_MANAGER` | Chef de Projet Digital | `chef.projet.digital@gcl.demo.cd` | `/chef-projet` | Maîtrise d'ouvrage de la plateforme logicielle. |
| `FINANCE_VALIDATOR` | Contrôleur Validation Dépenses | `validation.depenses@gcl.demo.cd` | `/validation-depenses` | Visa préalable sur tout engagement supérieur aux seuils. |
| `FINANCE_VALIDATOR` | Validatrice Dépenses Bourses | `validation.bourses@gcl.demo.cd` | `/validation-depenses` | Contrôle des PV de jury avant paiement de tranche. |
| `FINANCE_VALIDATOR` | Validateur Achats & Logistique | `validation.achats@gcl.demo.cd` | `/validation-depenses` | Vérification des commandes prestataires. |
| `COORDINATOR` | Coordonnateur National GCL | `coordination@gcl.demo.cd` | `/coordination` | Arbitrage de haut niveau et relations gouvernementales. |
| `COORDINATOR` | Coordonnateur Adjoint Partenariats | `coordination.adjoint@gcl.demo.cd` | `/coordination` | Partenariats institutionnels et bailleurs. |
| `COORDINATOR` | Coordonnatrice Adjointe Régions | `coordination.provinces@gcl.demo.cd` | `/coordination` | Équité territoriale et décentralisation du programme. |
| `FINANCE_AUDITOR` | Auditeur Financier Externe | `audit.financier@gcl.demo.cd` | `/audit-financier` | Certification d'audit financier indépendant des comptes. |
| `FINANCE_AUDITOR` | Mission Contrôle Bailleurs | `auditeur.bailleur@gcl.demo.cd` | `/audit-financier` | Audit de conformité des fonds alloués par les bailleurs. |
| `FINANCE_AUDITOR` | Conseiller Cour des Comptes | `cour.comptes@gcl.demo.cd` | `/audit-financier` | Contrôle régalien de l'utilisation des subventions publiques. |
| `CHIEF_ECONOMIST` | Économiste en Chef du Projet | `economiste@gcl.demo.cd` | `/economiste-en-chef` | Modélisation de la substitution aux importations. |
| `CHIEF_ECONOMIST` | Économiste Minier | `economiste.mines@gcl.demo.cd` | `/economiste-en-chef` | Analyse de la captation de valeur ajoutée locale. |
| `CHIEF_ECONOMIST` | Économétricien Modélisateur | `economiste.modelisation@gcl.demo.cd` | `/economiste-en-chef` | Projections macro-économiques de l'emploi industriel. |
| `BOARD_MEMBER` | Président du Conseil (CA) | `administrateur.conseil@gcl.demo.cd` | `/espace-administrateurs` | Délibérations du CA et décisions d'orientation stratégique. |
| `BOARD_MEMBER` | Administrateur Représentant État | `admin.finances.ca@gcl.demo.cd` | `/espace-administrateurs` | Représentation du Ministère des Finances au CA. |
| `BOARD_MEMBER` | Administratrice Secteur Privé | `admin.fec.ca@gcl.demo.cd` | `/espace-administrateurs` | Représentation patronale (Fédération des Entreprises). |

---

### 🛡️ Modules Spécialisés (RPR, Éthique, Écoute, Citoyens & DCL)
| Rôle | Libellé | E-mail de Connexion | Espace / URL | Contexte & Données Fictives |
|---|---|---|---|---|
| `REGISTRY_AGENT` | Agent Registre RPR (Kolwezi) | `registre.agent@gcl.demo.cd` | `/registre` | Examen des déclarations de bénéficiaires effectifs PME. |
| `REGISTRY_AGENT` | Agent Registre RPR (Kinshasa) | `registre.agent2@gcl.demo.cd` | `/registre` | Enquêtes et vérification croisée avec le RCCM. |
| `REGISTRY_AGENT` | Agente Registre RPR (Lubumbashi) | `registre.agent3@gcl.demo.cd` | `/registre` | Détection des montages d'actionnaires prête-noms. |
| `REGISTRY_MANAGER` | Responsable Registre RPR | `registre.responsable@gcl.demo.cd` | `/registre` | Validation finale et délivrance des certificats officiels RPR. |
| `REGISTRY_MANAGER` | Responsable Adjoint RPR | `registre.responsable2@gcl.demo.cd` | `/registre` | Gestion des suspensions et astreintes réglementaires. |
| `REGISTRY_MANAGER` | Auditrice Conformité RPR | `registre.audit@gcl.demo.cd` | `/registre` | Veille anti-blanchiment et liaisons CENAREF/GAFI. |
| `APPEALS_COMMITTEE` | Président Recours RPR | `registre.recours@gcl.demo.cd` | `/registre` | Examen des litiges sur le refus d'inscription RPR. |
| `APPEALS_COMMITTEE` | Assesseur Fiscal Recours RPR | `recours.fiscal@gcl.demo.cd` | `/registre` | Expertise cessions de parts et déclarations fiscales. |
| `APPEALS_COMMITTEE` | Assesseur Notarial Recours RPR | `recours.notarial@gcl.demo.cd` | `/registre` | Authentification des actes notariés d'actionnariat. |
| `LISTENING_TEAM` | Psychologue Référente Écoute | `ecoute@gcl.demo.cd` | `/espace-ecoute` | Espace confidentiel d'accompagnement psychosocial des étudiants. |
| `LISTENING_TEAM` | Médiateur Académique Écoute | `ecoute.mediateur@gcl.demo.cd` | `/espace-ecoute` | Gestion bienveillante des tensions de stage ou recherche. |
| `LISTENING_TEAM` | Assistante Sociale Écoute | `ecoute.sociale@gcl.demo.cd` | `/espace-ecoute` | Aides de secours et orientation sociale. |
| `ETHICS_CELL` | Responsable Cellule Éthique | `ethique@gcl.demo.cd` | `/cellule-ethique` | Instruction confidentielle des signalements de harcèlement. |
| `ETHICS_CELL` | Enquêtrice Éthique | `ethique.enquete@gcl.demo.cd` | `/cellule-ethique` | Auditions protégées des lanceurs d'alerte. |
| `ETHICS_CELL` | Juriste Conseil Éthique | `ethique.juriste@gcl.demo.cd` | `/cellule-ethique` | Recommandations de sanctions disciplinaires. |
| `ANTICORRUPTION_CELL` | Responsable Anticorruption | `anticorruption@gcl.demo.cd` | `/cellule-anticorruption` | Enquêtes sur les pots-de-vin et pressions sur notations. |
| `ANTICORRUPTION_CELL` | Enquêteur Fraude Financière | `anticorruption.enqueteur@gcl.demo.cd` | `/cellule-anticorruption` | Traçage des tentatives d'influence sur les grilles IVP. |
| `ANTICORRUPTION_CELL` | Officier de Liaison APLC | `anticorruption.liaison@gcl.demo.cd` | `/cellule-anticorruption` | Signalements aux autorités judiciaires et parquet. |
| `PARTICULIER` | Particulier (Briqueterie) | `jp.mbala@particulier.demo.cd` | `/particulier` | Porteur de projet de briques en terre stabilisée au Kasaï. |
| `PARTICULIER` | Particulier (Pisciculture) | `m.kasongo@particulier.demo.cd` | `/particulier` | Bassins piscicoles automatisés périurbains. |
| `PARTICULIER` | Particulière (Recyclage) | `n.kabeya@particulier.demo.cd` | `/particulier` | Pavés écologiques en plastique recyclé. |
| `PARRAIN` | Parraine Citoyenne (Cheffe d'Entreprise) | `s.kabedi@parrain.demo.cd` | `/parrain` | Mentorat bénévole de candidates du Bootcamp féminin. |
| `PARRAIN` | Parrain Citoyen (Retraité Minier) | `a.tshisekedi@parrain.demo.cd` | `/parrain` | Transmission d'expérience pratique de maintenance minière. |
| `PARRAIN` | Parrain Citoyen (Diaspora) | `d.mukendi@parrain.demo.cd` | `/parrain` | Mentorat technique à distance par un ingénieur de la diaspora. |
| `FIDELE` | Fidèle DCL (Plan d'Affaires) | `s.lukusa@fidele.demo.cd` | `/foi-et-prosperite/espace` | Parcours Foi & Prospérité, création d'une boulangerie. |
| `FIDELE` | Fidèle DCL (Candidat Micro-Crédit) | `m.kalonji@fidele.demo.cd` | `/foi-et-prosperite/espace` | Projet d'atelier de couture soutenu par sa paroisse. |
| `FIDELE` | Fidèle DCL (Formation Éthique) | `e.mwanza@fidele.demo.cd` | `/foi-et-prosperite/espace` | Suivi des cours de gestion financière chrétienne/éthique. |
| `DCL_COMMUNITY` | Communauté de Foi (Paroisse Catholique) | `matete@communaute.demo.cd` | `/foi-et-prosperite/communaute` | Organisation paroissiale du Dimanche du Contenu Local. |
| `DCL_COMMUNITY` | Communauté de Foi (Église Protestante) | `cbco.gombe@communaute.demo.cd` | `/foi-et-prosperite/communaute` | Cellule d'amorçage pour jeunes chrétiens entrepreneurs. |
| `DCL_COMMUNITY` | Communauté de Foi (Mosquée Centrale) | `comico.kin@communaute.demo.cd` | `/foi-et-prosperite/communaute` | Fonds de commerce solidaire islamique. |
| `DCL_OFFICER` | Chargé de Programme DCL | `dcl.equipe@gcl.demo.cd` | `/foi-et-prosperite/gcl` | Coordination nationale Foi et Prospérité. |
| `DCL_OFFICER` | Chargé DCL Régions | `dcl.provinces@gcl.demo.cd` | `/foi-et-prosperite/gcl` | Déploiement provincial des ateliers de formation. |
| `DCL_OFFICER` | Support DCL Assistant | `dcl.assistant@gcl.demo.cd` | `/foi-et-prosperite/gcl` | Assistance technique sur l'outil de plan d'affaires PDF. |
| `DCL_RELIGIOUS_VALIDATOR` | Validateur Religieux (Pasteur) | `dcl.validateur@gcl.demo.cd` | `/foi-et-prosperite/gcl` | Attestation morale et ancrage communautaire des dossiers. |
| `DCL_RELIGIOUS_VALIDATOR` | Validateur Religieux (Abbé Caritas) | `dcl.caritas@gcl.demo.cd` | `/foi-et-prosperite/gcl` | Validation de l'impact solidaire et humain des projets. |
| `DCL_RELIGIOUS_VALIDATOR` | Validateur Religieux (Imam) | `dcl.islam@gcl.demo.cd` | `/foi-et-prosperite/gcl` | Conformité éthique au commerce équitable. |
| `DCL_JURY` | Président Jury Prix DCL | `dcl.jury@gcl.demo.cd` | `/foi-et-prosperite/jury` | Délibération et dotation financière aux projets lauréats DCL. |
| `DCL_JURY` | Membre Jury DCL (Entrepreneure) | `dcl.jury.prive@gcl.demo.cd` | `/foi-et-prosperite/jury` | Évaluation du réalisme commercial des micro-projets. |
| `DCL_JURY` | Membre Jury DCL (Microfinance) | `dcl.jury.mfi@gcl.demo.cd` | `/foi-et-prosperite/jury` | Capacité de gestion des flux de trésorerie des boursiers. |

---

### 📂 Administration Technique & Module Documentaire
| Rôle | Libellé | E-mail de Connexion | Espace / URL | Contexte & Données Fictives |
|---|---|---|---|---|
| `SECRETARIAT_GENERAL` | Secrétariat Général (Titulaire) | `secretariat.general@gcl.demo.cd` | `/documentaire` | Numérotation officielle des actes et filigranage de sécurité. |
| `SECRETARIAT_GENERAL` | Secrétaire Adjoint Registre | `secretariat.adjoint@gcl.demo.cd` | `/documentaire` | Tenue des classeurs physiques et archivage légal. |
| `SECRETARIAT_GENERAL` | Archiviste en Chef | `secretariat.archives@gcl.demo.cd` | `/documentaire` | Scellement numérique des versions publiées. |
| `IT_ADMIN` | F4 Administrateur Système | `f4.technique@gcl.demo.cd` | `/documentaire` | Clés de chiffrement des documents, rotation JWT et logs. |
| `IT_ADMIN` | Administrateur Sécurité Réseau | `secops@gcl.demo.cd` | `/documentaire` | Règles WAF, pare-feu nftables et certificats TLS. |
| `IT_ADMIN` | Administratrice Base de Données | `dba@gcl.demo.cd` | `/documentaire` | Sauvegardes chiffrées pgBackRest et monitoring. |
| `DATA_PROTECTION_OFFICER` | Référent Données DPO (Titulaire) | `referent.donnees@gcl.demo.cd` | `/documentaire/journal` | Contrôle d'accès aux pièces sensibles et conformité vie privée. |
| `DATA_PROTECTION_OFFICER` | DPO Adjoint | `dpo.adjoint@gcl.demo.cd` | `/documentaire/journal` | Traitement des demandes d'effacement et de rectification. |
| `DATA_PROTECTION_OFFICER` | Auditrice Confidentialité | `dpo.audit@gcl.demo.cd` | `/documentaire/journal` | Études d'impact (AIPD) sur les biométries d'identification. |
| `INTERNAL_AUDITOR` | Audit Interne (Chef de Mission) | `audit.interne@gcl.demo.cd` | `/documentaire/journal` | Piste d'audit immuable signée numériquement (HMAC). |
| `INTERNAL_AUDITOR` | Réviseur Interne Processus | `audit.processus@gcl.demo.cd` | `/documentaire/journal` | Contrôle du respect des délégations de signature. |
| `INTERNAL_AUDITOR` | Auditrice Systèmes d'Information | `audit.si@gcl.demo.cd` | `/documentaire/journal` | Traçabilité des accès aux documents confidentiels. |

---

### Parcours Elle Fournit 2027 (`ELLE_FOURNIT`)
| Rôle | Libellé | E-mail de Connexion | Espace / URL | Contexte & Données Fictives |
|---|---|---|---|---|
| `ELLE_FOURNIT` | Elle Fournit — Cat. A (Kolwezi) | `ellefournit.catA@gcl.demo.cd` | `/elle-fournit-espace` | Entreprise de femmes (80 % capital féminin) · Textile & EPI · Kolwezi (`EF27-000142`, Sélectionnée). |
| `ELLE_FOURNIT` | Elle Fournit — Coop. Minière Riveraine | `ellefournit.coop@gcl.demo.cd` | `/elle-fournit-espace` | Coopérative minière artisanale et services riverains · Lualaba (`EF27-000189`, Diagnostiquée). |
| `ELLE_FOURNIT` | Elle Fournit — Cat. B Jeune Entrepreneure | `ellefournit.jeune@gcl.demo.cd` | `/elle-fournit-espace` | Jeune entrepreneure 26 ans · Alimentation et restauration · Kinshasa (`EF27-000218`, Éligible). |
