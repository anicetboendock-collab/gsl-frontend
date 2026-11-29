/**
 * Contenu de la partie « Parcours de démonstration » du guide utilisateur.
 * Les captures (s<N>-*.png) sont produites par scripts/capture-guide-scenarios.ts
 * (parcours KYU : scripts/capture-guide-kyu.ts), qui execute reellement chaque etape
 * avec le compte de l'acteur.
 *
 * Correspondance cle / fichiers de capture : s1 (memoire-projet et encadrement), s7 (problematique
 * d'un donneur d'ordre), s8 (chercheur), s6 (KYU), s2 (LSO), s4 (doleance), s5 (integrite),
 * s9 (TCO du donneur d'ordre et Jury Special), s10 (MPME importatrice), s11 (fiche de viabilite),
 * s12 (administration TCO et verification), s13 (detenteur de technologie, Guichet international ;
 * captures de scripts/capture-guide-v18.ts). Le numero affiche (« Parcours N ») suit l'ordre de
 * SCENARIO_SECTIONS, pas la cle.
 */

export type Actor =
  | "Admin"
  | "Entreprise"
  | "Étudiant"
  | "Chercheur"
  | "Professeur"
  | "Centre de recherche"
  | "Jury Spécial"
  | "Détenteur"
  | "Investisseur"
  | "Public"
  | "Donneur d'ordre"
  | "Régulateur"
  | "Brigade"
  | "Citoyen"
  | "Auditeur"
  | "Vérificateur"
  | "Superviseur"
  // Dossier v7.5 : écoute et RUP, nouveaux profils, Registre de la propriété réelle, Foi et Prospérité.
  | "MPME"
  | "Équipe d'écoute"
  | "Cellule"
  | "Particulier"
  | "Parrain"
  | "Agent du Registre"
  | "Responsable du Registre"
  | "Comité de recours"
  | "Fidèle"
  | "Communauté"
  | "Équipe Foi et Prospérité"
  | "Jury indépendant";

export interface ContextBlock {
  type: "context";
  who: string;
  shows: string;
  accounts: string[];
  duration: string;
}

export interface StepBlock {
  type: "step";
  actor: Actor;
  title: string;
  actions: string[];
  file: string;
  happens: string;
  maxHeight?: number;
}

export interface HighlightsBlock {
  type: "highlights";
  items: string[];
}

export interface ScenarioNote {
  type: "note";
  title: string;
  text: string;
}

export interface ScenarioTable {
  type: "table";
  heading?: string;
  columns: string[];
  widths: number[];
  rows: string[][];
}

export interface ScenarioText {
  type: "text";
  heading?: string;
  paragraphs?: string[];
  bullets?: string[];
}

export type ScenarioBlock = ContextBlock | StepBlock | HighlightsBlock | ScenarioNote | ScenarioTable | ScenarioText;

/** Capture commentee d'un chapitre (meme forme que le bloc « shot » de scripts/generate-user-guide-pdf.ts). */
export interface ShotBlock {
  type: "shot";
  file: string;
  caption: string;
  body?: string;
  steps?: string[];
  maxHeight?: number;
}

/**
 * Chapitre ou parcours fourni par un module de contenu (scripts/guide-content-*.ts, dossier v7.5) : blocs des parcours
 * et captures commentees des chapitres.
 */
export interface GuideSection {
  key: string;
  part?: string;
  title: string;
  intro?: string;
  blocks: (ScenarioBlock | ShotBlock)[];
}

export interface ScenarioSection {
  key: string;
  part?: string;
  title: string;
  intro?: string;
  blocks: ScenarioBlock[];
}

const step = (actor: Actor, title: string, actions: string[], file: string, happens: string, maxHeight?: number): StepBlock => ({
  type: "step",
  actor,
  title,
  actions,
  file,
  happens,
  maxHeight,
});

const DEMO_PASSWORD = "Decouverte!2026#GCL";
const DEMO_PASSWORD_NOTE = `${DEMO_PASSWORD} (mot de passe de démonstration commun)`;
const CREATED = "créé pendant le parcours";

/** Comptes utilises par les parcours : e-mail, profil et nom, parcours (cles resolues au rendu). */
const ACCOUNTS_TABLE: string[][] = [
  ["admin@gcl.cd", "Administrateur (Coordination Générale) ; mot de passe administrateur remis séparément (jamais écrit dans ce guide)", "[[s1]], [[s7]], [[s2]], [[s4]], [[s12]], [[s13]] ; chapitres {{suivi}}, {{institutions}}"],
  ["contact@virunga-energie.cd", "Entreprise : Virunga Énergie SARL (tuteur industriel du dossier de suivi de Grace Kalala)", "[[s1]] ; chapitre {{suivi}}"],
  ["grace.kalala@etu.unikin.ac.cd", "Étudiante : Grace Kalala (Université de Kinshasa) ; boursière, dossier de suivi ouvert pour ce guide", "[[s1]] ; chapitre {{suivi}}"],
  ["albert.mbaya@unikin.ac.cd", "Professeur : Prof. Albert Mbaya (encadreur de Grace Kalala et de Chantal Ilunga)", "[[s1]] ; chapitre {{suivi}}"],
  ["lha.unikin@recherche.demo.cd", `Centre de recherche invité : Dr. Aimée Kabasele, LHA-UNIKIN ; ${CREATED}, mot de passe Hydraulique!2026#LHA`, "[[s1]]"],
  ["contact@congo-impact-capital.cd", "Investisseur : Congo Impact Capital (facultatif)", "[[s1]]"],
  ["dg@nzuri-cuivre.demo.cd", "Donneur d'ordre : Nzuri Cuivre & Cobalt SA", "[[s7]], [[s9]]"],
  ["sylvie.mujinga@recherche.demo.cd", `Chercheuse : Dr. Sylvie Mujinga ; ${CREATED}, mot de passe Mujinga!2026#Recherche`, "[[s8]], [[s11]]"],
  ["crh.unilu@recherche.demo.cd", "Centre de recherche : Dr. Josué Mwilambwe, CRH-UNILU", "[[s8]], [[s11]]"],
  ["beatrice.nsimba@unilu.ac.cd", "Professeure : Prof. Beatrice Nsimba (encadreur facultatif)", "[[s8]], [[s11]]"],
  ["merveille.tshibola@etu-ispl.demo.cd", `Étudiante : Merveille Tshibola ; ${CREATED}, mot de passe Lufira!2026#Merveille`, "[[s6]]"],
  ["verificateur.kyu@kyu.demo.cd", "Vérificateur KYU : Patrick Ilunga (clé de sécurité)", "[[s6]]"],
  ["superviseur.kyu@kyu.demo.cd", "Superviseure KYU : Esther Mbuyi (clé de sécurité)", "[[s6]]"],
  ["dg@bilanga-cuivre.demo.cd", `Donneur d'ordre : Bilanga Cuivre SARL ; ${CREATED}, mot de passe Bilanga!2026#Concession`, "[[s2]], [[s5]]"],
  ["regulateur@arsp.demo.cd", "Régulateur : Mireille Kapinga, Direction de la régulation (ARSP)", "[[s2]], [[s5]]"],
  ["brigade1@collecte.demo.cd", "Enquêtrice de brigade : Aline Mwepu", "[[s2]]"],
  ["dg@kitoko-mining.demo.cd", "Donneur d'ordre : Kitoko Mining Resources SARL (Direction Générale)", "[[s4]]"],
  ["auditeur@cabinet.demo.cd", "Auditeur invité : Patrice Tshiala, Cabinet Tshiala & Associés", "[[s5]]"],
  ["contact@kayembe-transports.demo.cd", "MPME : Transports Kayembe & Fils SARL (Gérance)", "[[s5]]"],
  ["jury@gcl.demo.cd", "Jury Spécial : Me Henriette Mukeba ; aussi membre convoqué aux sessions de jury (espace /espace-jury)", "[[s9]] ; chapitre {{jurys}}"],
  ["contact@tshikala-mecanique.demo.cd", "MPME : Atelier Mécanique Tshikala SARL (Gérance)", "[[s10]]"],
  ["r.salinas@quimica-verde.demo.cd", `Détentrice de technologie : Rosa Salinas, Química Verde Andina SpA ; ${CREATED}, mot de passe Salinas!2026#Andes`, "[[s13]]"],
  ["detenteur@technologie.demo.cd", "Détentrice de technologie : Ana Quispe, Laser Andes SAC (fiche déjà appariée ; binôme Co-Research COR-2026-0001)", "Chapitres {{detenteur}}, {{binome}} (exemple)"],
  ["binome.chercheur@recherche.demo.cd", "Jeune chercheuse congolaise : Grâce Mbuyi (profil fictif), membre du binôme Co-Research COR-2026-0001", "Chapitre {{binome}}"],
  ["sarah.kayembe@etu.unikin.ac.cd", "Étudiante : Sarah Kayembe (UNIKIN), fiche d'enregistrement au brouillon", "Chapitre {{fiches}}"],
  ["dr.kalombo@recherche.demo.cd", "Chercheur indépendant : Dr. Pascal Kalombo (CRH-UNILU), fiche d'enregistrement recevable", "Chapitres {{chercheur}}, {{fiches}} (exemple)"],
  ["chantal.ilunga@etu.unikin.ac.cd", "Étudiante boursière : Chantal Ilunga (UNIKIN) ; dossier de suivi en cours, 4 000 USD fictifs (DEMO-CONV-2026-001)", "Chapitre {{suivi}}"],
  ["institution@ministere.demo.cd", "Institution publique : Direction de l'Industrie (démonstration), un verrou « institution publique »", "Chapitre {{institutions}}"],
  ["cabinet@industrie.demo.cd", `Institution invitée : Jean-Pierre Mbala, Ministère de l'Industrie (démonstration) ; créé pour ce guide par invitation, mot de passe Industrie!2026#Cabinet`, "Chapitre {{institutions}}"],
  ["suivi.memoire@gcl.demo.cd", "Responsable du suivi du Mémoire-projet (double authentification)", "Chapitres {{memoire}}, {{suivi}}"],
  ["suivi.pme@gcl.demo.cd", "Responsable du suivi-évaluation du Parcours MPME (double authentification)", "Chapitre {{suivipme}}"],
  ["suivi.jurys@gcl.demo.cd", "Responsable du suivi-évaluation et des jurys (double authentification)", "Chapitre {{jurys}}"],
  ["finances@gcl.demo.cd, paiements@gcl.demo.cd", "Gestionnaires financiers : saisie et pièces ; paiements (double authentification)", "Chapitres {{finances}}, {{suivi}}"],
  ["chef.projet1@gcl.demo.cd", "Chef de projet EX-PRJ-01, Mémoire-projet (double authentification)", "Chapitre {{finances}}"],
  ["validation@gcl.demo.cd", "Validateur des dépenses (double authentification)", "Chapitres {{finances}}, {{suivi}}"],
  ["coordination@gcl.demo.cd", "Coordonnateur : signature de la direction, paramétrage, journal (double authentification)", "Chapitre {{finances}}"],
  ["audit.financier@gcl.demo.cd", "Auditeur financier, fenêtre de 180 jours (double authentification)", "Chapitre {{finances}}"],
  ["ingenieur@gcl.demo.cd", "Ingénieur de la Réserve : Patrick Kabeya, dossier soumis RIT-000001", "Chapitres {{lot23-ingenieur}}, {{lot23-admin}}"],
  ["ingenieur.brouillon@gcl.demo.cd", "Ingénieure de la Réserve : Esther Mbuyi, aucun dossier commencé (pour essayer la fiche)", "Chapitre {{lot23-ingenieur}}"],
  ["secretariat.general@gcl.demo.cd", "Secrétariat Général, gestionnaire du module Documents (double authentification)", "Chapitre {{lot23-documents}}"],
  ["administrateur.conseil@gcl.demo.cd", "Administrateur du Conseil d'Administration : espace des administrateurs (double authentification)", "Chapitre {{lot23-documents}}"],
  ["f4.technique@gcl.demo.cd", "F4, administrateur technique : droits des fiches et journal (double authentification)", "Chapitre {{lot23-documents}}"],
  ["referent.donnees@gcl.demo.cd", "Référent protection des données : journal du module Documents (double authentification)", "Chapitre {{lot23-documents}}"],
  ["audit.interne@gcl.demo.cd", "Audit interne : journal du module Documents (double authentification)", "Chapitre {{lot23-documents}}"],
  ["partenaire.kivu@gcl.demo.cd, partenaire.katanga@gcl.demo.cd", "Partenaires financiers, niveaux 1 et 2 (double authentification)", "Chapitre {{transparence}}"],
  ["contact@anapi.cd", "Partenaire (indicateurs agrégés du Programme)", "Chapitre {{partenaire}}"],
  ["contact@agrocongo-transformation.cd", "Entreprise financeuse : AgroCongo Transformation (Direction Générale) ; tuteur du dossier de Chantal Ilunga", "Chapitre {{suivi}}"],
  ["ler.unikin@recherche.demo.cd", "Laboratoire d'accueil : LER-UNIKIN (Dr. Clarisse Mbuyi) ; dossier de Chantal Ilunga", "Chapitre {{suivi}}"],
  ["crss.unikis@recherche.demo.cd", "Centre de recherche : CRSS-UNIKIS (Dr. Benoît Lofembe)", "Démonstration libre"],
  // Dossier v7.5 (backend/core/demo/v75_seed.py, ownership_registry_seed.py, dcl_seed.py).
  ["ecoute.equipe@gcl.demo.cd", "Équipe d'écoute et de soutien (double authentification)", "Chapitre {{ecoute}}"],
  ["cellule.ethique@gcl.demo.cd, cellule.anticorruption@gcl.demo.cd", "Cellule Éthique et Équité ; Cellule anticorruption (double authentification)", "Chapitre {{signaler}}"],
  ["particulier@gcl.demo.cd", "Particulier : Grâce Mukendi (démonstration)", "Chapitre {{particulier}}"],
  ["parrain@gcl.demo.cd", "Parrain institutionnel : Albert Kalonji (démonstration)", "Chapitre {{parrain}}"],
  ["acheteur.public@gcl.demo.cd", "Institution « acheteur public » : Direction des achats, SNEL (démonstration)", "Chapitre {{institutions}}"],
  ["registre.agent@gcl.demo.cd, registre.responsable@gcl.demo.cd, registre.comite@gcl.demo.cd", "Cellule de vérification, Responsable du Registre, Comité de recours (double authentification)", "[[s14]] ; chapitre {{rpr-registre}}"],
  ["fidele.dcl@gcl.demo.cd, pasteur.dcl@gcl.demo.cd, tresorier.dcl@gcl.demo.cd, compteur.dcl@gcl.demo.cd", "Foi et Prospérité : fidèle, pasteur, trésorier et membre extérieur du comptage (Paroisse Saint-Paul, démonstration)", "[[s15]] ; chapitres {{fp-fidele}}, {{fp-communaute}}"],
  ["equipe.dcl@gcl.demo.cd, jury.dcl@gcl.demo.cd", "Équipe Foi et Prospérité de GCL (double authentification) ; membre du jury indépendant", "[[s15]] ; chapitre {{fp-gcl}}"],
];

export const SCENARIO_SECTIONS: ScenarioSection[] = [
  {
    key: "parcours",
    part: "PARCOURS DE DÉMONSTRATION",
    title: "Les parcours de démonstration et leurs comptes",
    intro:
      "Les parcours de démonstration enchaînent, écran par écran, les actions de plusieurs acteurs pour montrer comment une action produit la suivante. Chaque capture provient d'une exécution réelle sur la plateforme, faite avec le compte de l'acteur concerné ; les entreprises, personnes et contenus sont fictifs. Pour une présentation en direct, suivez les étapes dans l'ordre en changeant de compte quand le badge d'acteur change.",
    blocks: [
      {
        type: "text",
        heading: "Mode d'emploi",
        bullets: [
          "Chaque parcours commence par un cadre « Contexte du parcours » : acteurs, ce que l'on montre, comptes utilisés et durée.",
          "Chaque étape porte un numéro, le badge de l'acteur (le compte à utiliser), les actions à faire, la capture obtenue et « Ce qui se passe ».",
          `${DEMO_PASSWORD} : mot de passe commun des comptes de démonstration, sauf mention contraire. Le mot de passe du compte administrateur est remis séparément ; il n'est jamais écrit dans ce guide.`,
          "Comptes à double authentification (tableaux de bord internes, fonctions financières, partenaires de la transparence) : le code à 6 chiffres est produit par une application d'authentification réglée avec la clé de démonstration du compte (chapitre {{internes}}).",
          "Les comptes marqués « créé pendant le parcours » n'existent pas dans le jeu de démonstration : ils sont créés par l'inscription montrée dans le parcours. Pour rejouer celui-ci, utilisez une autre adresse.",
          "Toutes les captures de ce guide ont été prises le 1er novembre 2026, sur une base de démonstration neuve, avec la plateforme du dossier v7.5, en rejouant chaque parcours de bout en bout par l'interface, avec la charte en vigueur (logo officiel GCL, couleurs du logo seulement : bandeaux bleu, accents jaune et rouge, titres en Lora). Les personnes, entreprises et données montrées sont fictives.",
          "Les parcours se suivent : le parcours [[s8]] utilise la problématique publiée au parcours [[s7]] ; le parcours [[s11]] la candidature du parcours [[s8]] ; le parcours [[s12]] le dossier signé au parcours [[s9]] ; le parcours [[s5]] l'entité créée au parcours [[s2]] ; le parcours [[s13]] rapproche une technologie de la problématique publiée au parcours [[s7]].",
        ],
      },
      {
        type: "text",
        heading: "Vérifier la plateforme avant une démonstration",
        paragraphs: [
          "Avant une présentation, un script vérifie en quelques minutes qu'aucun écran n'est cassé. Il ouvre toutes les pages du site public, puis se connecte avec un compte de démonstration par espace (administrateur, boursière du suivi, étudiante, chercheur, encadreur, laboratoire, entreprise, donneur d'ordre, MPME, détenteur de technologie, Jury Spécial, régulateur, auditeur, brigade, investisseur, partenaire) et ouvre chaque page de son menu. Les espaces à double authentification (tableaux de bord internes, fonctions financières, transparence des partenaires) ne sont pas parcourus par le script : ouvrez-les à la main avant la présentation. Il ne remplit et n'envoie aucun formulaire : rien n'est modifié sur la plateforme.",
          "Il signale toute page en erreur (page introuvable, « Application error », erreur du serveur), toute erreur du navigateur et tout appel à la plateforme en échec, puis affiche « N pages visitées, M problème(s) » et la liste des problèmes. Aucun problème : la démonstration peut commencer.",
        ],
        bullets: [
          "Commande, depuis le dossier du projet : SMOKE_BASE_URL=<adresse de la plateforme> npx tsx scripts/smoke-demo.ts (par exemple SMOKE_BASE_URL=http://localhost:3000 sur un poste local).",
          "SMOKE_BASE_URL : adresse de la plateforme à vérifier (par défaut http://localhost:3000).",
          "SMOKE_ADMIN_PASSWORD : mot de passe du compte administrateur ; obligatoire sur un serveur de démonstration, dont le mot de passe administrateur n'est jamais celui par défaut. Sans cette variable, seul un poste local est vérifié correctement.",
          "SMOKE_DEMO_PASSWORD : à fournir seulement si le mot de passe commun des comptes de démonstration a été changé.",
          "Les connexions sont limitées à 10 par minute : le script attend une minute quand la limite est atteinte. Lancez-le au moins dix minutes avant la présentation.",
          "Les appels à la plateforme sont aussi limités par utilisateur (50 par minute sur un serveur) : si une page n'échoue que pour cette raison (réponses 429), le script fait automatiquement une pause d'une minute et la visite de nouveau ; ce n'est pas un problème de la plateforme.",
        ],
      },
      {
        type: "table",
        heading: "Comptes utilisés, par parcours",
        columns: ["Compte", "Profil et nom", "Parcours"],
        widths: [175, 220, 80],
        rows: ACCOUNTS_TABLE,
      },
    ],
  },
  {
    key: "s1",
    part: "PARCOURS : MÉMOIRE-PROJET D'ENTREPRISE",
    title: "Parcours 1 : du besoin industriel au candidat retenu, encadrement compris",
    blocks: [
      {
        type: "context",
        who: "Une entreprise, l'administrateur du programme, une étudiante, son encadreur, un centre de recherche invité par e-mail (et, en spectateurs, le public et un investisseur).",
        shows:
          "Le programme Mémoire-Projet d'Entreprise de bout en bout : publication d'une problématique industrielle, modération, proposition d'un mémoire par une étudiante, accord de son encadreur et du centre de recherche qui l'accueille (ce dernier rejoint la plateforme par le lien reçu), soumission, évaluation, puis mise en relation : l'entreprise voit l'étudiante parmi ses candidats retenus.",
        accounts: [
          "Entreprise : contact@virunga-energie.cd",
          "Administrateur : admin@gcl.cd (mot de passe administrateur)",
          "Étudiante : grace.kalala@etu.unikin.ac.cd",
          "Encadreur : albert.mbaya@unikin.ac.cd (Prof. Albert Mbaya)",
          `Centre de recherche : lha.unikin@recherche.demo.cd, ${CREATED} par le lien d'invitation (mot de passe Hydraulique!2026#LHA)`,
          "Investisseur (facultatif) : contact@congo-impact-capital.cd",
          `Autres comptes : ${DEMO_PASSWORD_NOTE}`,
        ],
        duration: "20 à 25 minutes.",
      },
      step(
        "Admin",
        "Point de départ : les compteurs du programme",
        ["Connectez-vous en administrateur ; restez sur « Tableau de bord »."],
        "s1-00-admin-compteurs-avant.png",
        "Notez les compteurs avant la démonstration (candidatures reçues, validées, problématiques à réviser) : ils bougeront à la fin du parcours.",
      ),
      step(
        "Entreprise",
        "Rédiger une problématique industrielle",
        [
          "Menu « Nouvelle problématique ».",
          "Guichet : GCL-GIC (Innovation verte) ; titre, description et défi à résoudre.",
          "Facultatif mais conseillé : contraintes, compétences, livrables, localisation, budget indicatif (22 000 USD), date limite, confidentialité « Publique ».",
          "Cliquez sur « Publier la problématique ».",
        ],
        "s1-01-entreprise-formulaire.png",
        "La problématique est enregistrée avec le statut « Soumise » : elle n'est pas encore visible du public ni des candidats.",
        560,
      ),
      step(
        "Entreprise",
        "La problématique attend la modération",
        ["La page de la problématique s'ouvre automatiquement."],
        "s1-02-entreprise-problematique-soumise.png",
        "Badge « Soumise ». La section « Candidats retenus » est déjà là, vide : elle se remplira quand des candidats auront proposé leur mémoire et que le programme les aura retenus.",
      ),
      step(
        "Admin",
        "La file de modération",
        ["Menu « Problématiques »."],
        "s1-03-admin-file-problematiques.png",
        "La nouvelle problématique de Virunga Énergie est en tête de file, au statut « Soumise ».",
      ),
      step(
        "Admin",
        "Mettre en revue",
        [
          "Cliquez sur la problématique.",
          "Décision « Mettre en revue », commentaire facultatif, puis « Enregistrer la décision ».",
        ],
        "s1-04-admin-mise-en-revue.png",
        "Le statut passe à « En revue » ; l'entreprise reçoit une notification avec le commentaire.",
      ),
      step(
        "Admin",
        "Publier",
        ["Sur la même page, décision « Publier », commentaire, puis « Enregistrer la décision »."],
        "s1-05-admin-publication.png",
        "Le statut passe à « Publiée ». La problématique devient visible des étudiants et des chercheurs (rubrique « Problématiques »), des professeurs, des investisseurs et du public (page du guichet) ; l'entreprise est notifiée.",
      ),
      step(
        "Entreprise",
        "L'entreprise est notifiée",
        ["Cliquez sur la cloche en haut à droite."],
        "s1-07-entreprise-notification.png",
        "« Problématique publiée » puis « Mise à jour de votre problématique » (mise en revue), avec le commentaire de l'administrateur. Les notifications sont aussi envoyées par e-mail.",
      ),
      step(
        "Public",
        "Le guichet sur le portail public",
        ["Sans compte : « Guichets sectoriels » puis GCL-GIC."],
        "s1-08-guichet-public.png",
        "Le compteur « Problématiques publiées » augmente d'une unité (seules les problématiques publiées sont comptées) et la problématique apparaît dans la liste « Problématiques des entreprises », avec le lien « Se connecter pour proposer son mémoire ».",
        560,
      ),
      step(
        "Investisseur",
        "La problématique dans la vitrine des opportunités",
        ["Compte investisseur : menu « Problématiques publiées »."],
        "s1-09-investisseur-problematique-visible.png",
        "La problématique apparaît en tête de liste, avec son guichet, son entreprise, son échéance et son budget indicatif.",
      ),
      step(
        "Étudiant",
        "Découvrir la problématique",
        [
          "Compte étudiante : menu « Problématiques ».",
          "Filtre « Guichet » : GCL-GIC (ou recherchez « crues » dans « Rechercher »).",
        ],
        "s1-10-etudiant-problematiques.png",
        "Chaque carte présente l'entreprise, le guichet, un extrait, l'échéance, le budget et les compétences recherchées. Les problématiques sont aussi rappelées sur la « Vue d'ensemble » (« Problématiques récentes de vos guichets »).",
        520,
      ),
      step(
        "Étudiant",
        "Lire la problématique en entier",
        ["Cliquez sur la carte de Virunga Énergie."],
        "s1-11-etudiant-problematique-detail.png",
        "Description, défi à résoudre, livrables attendus, compétences et contraintes. Le bandeau propose « Proposer mon mémoire sur cette problématique ».",
        560,
      ),
      step(
        "Étudiant",
        "Proposer son mémoire",
        ["Cliquez sur « Proposer mon mémoire sur cette problématique », vérifiez le résumé puis « Créer ma candidature »."],
        "s1-12-etudiant-proposer-memoire.png",
        "La candidature est pré-remplie : problématique visée et guichet (GCL-GIC) sont verrouillés. Un brouillon est créé et s'ouvre aussitôt.",
      ),
      step(
        "Étudiant",
        "Remplir le brouillon et joindre le CV",
        [
          "Le champ « Problématique d'entreprise visée » est déjà renseigné (il peut être changé pour une autre problématique du guichet, ou vidé pour une candidature libre).",
          "Lettre de motivation : expliquez en quoi votre mémoire répond au besoin de l'entreprise.",
          "Université, faculté, filière, niveau, compétences, expérience.",
          "CV (PDF) : « Choisir un fichier » ; le document est analysé par l'antivirus.",
        ],
        "s1-13-etudiant-brouillon.png",
        "Le brouillon peut être enregistré à tout moment (« Enregistrer le brouillon ») et repris plus tard. Plus bas, la section « Encadrement » attend le choix de l'encadreur et du centre de recherche.",
        560,
      ),
      step(
        "Étudiant",
        "Choisir son encadreur",
        [
          "Section « Encadrement », champ « Rechercher l'encadreur » : tapez « Mbaya ».",
          "Cliquez sur « Prof. Albert Mbaya » dans la liste.",
        ],
        "s1-14-etudiant-choix-encadreur.png",
        "Seuls les professeurs inscrits sur la plateforme apparaissent, avec leur titre, leur faculté et leur université, jamais leur adresse e-mail. Un encadreur absent s'invite par « Inviter cet encadreur par e-mail ».",
      ),
      step(
        "Étudiant",
        "Inviter le centre de recherche par e-mail",
        [
          "Champ « Rechercher le centre de recherche » : « Hydraulique Appliquée » ; aucun centre trouvé.",
          "« Inviter ce centre par e-mail » : nom du centre, sigle (LHA-UNIKIN), e-mail du responsable (lha.unikin@recherche.demo.cd), puis « Inviter ce centre ».",
        ],
        "s1-15-etudiant-invitation-centre.png",
        "Seuls les centres vérifiés par l'administration sont proposés. Le laboratoire de l'étudiante n'est pas encore sur la plateforme : son responsable recevra un lien pour s'inscrire et répondre.",
      ),
      step(
        "Étudiant",
        "Enregistrer le brouillon : les demandes partent",
        ["Cliquez sur « Enregistrer le brouillon »."],
        "s1-16-etudiant-demandes-envoyees.png",
        "Le professeur reçoit une notification et un e-mail ; le responsable du centre, un e-mail d'invitation (« Invitation envoyée à ... »). Les deux demandes sont « En attente » : l'encadré rappelle ce qui manque et « Soumettre ma candidature » reste inactif.",
      ),
      step(
        "Professeur",
        "Le professeur est prévenu",
        ["Compte du Prof. Albert Mbaya : « Vue d'ensemble », puis la cloche."],
        "s1-17-professeur-notification.png",
        "Notification « Demande d'encadrement d'un mémoire » ; la vue d'ensemble compte les demandes en attente (ici deux : le jeu de démonstration en contient déjà une de la même étudiante).",
      ),
      step(
        "Professeur",
        "Les demandes d'encadrement",
        ["Menu « Demandes d'encadrement »."],
        "s1-18-professeur-demandes.png",
        "Chaque carte donne le candidat, son profil, la problématique et la date de la demande. Le filtre « Afficher » montre aussi les demandes acceptées ou refusées.",
      ),
      step(
        "Professeur",
        "Accepter d'encadrer le mémoire",
        [
          "Ouvrez la demande de Grace Kalala sur la problématique de Virunga Énergie.",
          "Lisez le sujet, la motivation, le parcours et le CV ; rédigez un commentaire pour l'étudiante, puis « Accepter ».",
        ],
        "s1-19-professeur-reponse.png",
        "Message « Réponse enregistrée ». L'étudiante est notifiée et voit le commentaire ; l'accord du centre reste attendu (« Autre accord demandé »). « Décliner » obligerait l'étudiante à choisir un autre encadreur.",
        560,
      ),
      step(
        "Centre de recherche",
        "Le responsable du centre s'inscrit par le lien reçu",
        [
          "Ouvrez le lien de l'e-mail d'invitation (/inscription?invitation=..., valable 30 jours, utilisable une fois).",
          "Le profil « Centre de recherche » est imposé : saisissez votre nom, l'adresse invitée et un mot de passe, puis « Créer mon compte ».",
        ],
        "s1-20-centre-inscription-invitation.png",
        "Le bandeau rappelle qui invite et pour quel mémoire. Le compte est actif d'emblée (l'invitation prouve l'adresse) et le centre est créé « à vérifier » ; le message « Votre compte est prêt » invite à se connecter.",
        520,
      ),
      step(
        "Centre de recherche",
        "L'espace du centre",
        ["Connectez-vous avec le nouveau compte."],
        "s1-21-centre-tableau-de-bord.png",
        "Une demande attend une réponse. Le centre est « À vérifier » : il n'apparaît pas encore dans la recherche des autres candidats, mais peut déjà répondre aux demandes qui lui sont adressées.",
      ),
      step(
        "Centre de recherche",
        "Accepter d'accueillir le mémoire",
        ["Menu « Demandes d'accueil », ouvrez la demande, rédigez un commentaire, puis « Accepter »."],
        "s1-22-centre-reponse.png",
        "La demande montre que l'encadreur a déjà accepté. Après « Accepter », l'étudiante est notifiée : ses deux accords sont acquis.",
        560,
      ),
      step(
        "Étudiant",
        "Les deux accords sont acquis",
        ["Compte étudiante : rouvrez la candidature."],
        "s1-23-etudiant-accords.png",
        "Les deux cartes sont « Accepté », avec le commentaire de chacun ; l'encadré d'avertissement a disparu et « Soumettre ma candidature » est actif.",
      ),
      step(
        "Étudiant",
        "Soumettre",
        ["Cliquez sur « Soumettre ma candidature »."],
        "s1-24-etudiant-candidature-soumise.png",
        "Statut « Soumise » ; la candidature n'est plus modifiable et rappelle la problématique visée et l'encadrement qui l'a acceptée. L'administrateur la voit dans « Candidatures ».",
        560,
      ),
      step(
        "Admin",
        "La file des candidatures",
        ["Menu « Candidatures »."],
        "s1-25-admin-file-candidatures.png",
        "La candidature de Grace Kalala sur GCL-GIC est en tête, avec, dans la colonne « Problématique », le titre et l'entreprise visés (lien vers la problématique).",
      ),
      step(
        "Admin",
        "Examiner puis valider avec une note",
        [
          "Ouvrez la candidature : problématique visée, motivation, formulaire, encadrement et CV joint.",
          "Première décision « Mettre en revue » (commentaire « Dossier complet... »), puis « Enregistrer la décision ».",
          "Seconde décision « Valider », score 86, commentaire motivé, puis « Enregistrer la décision ».",
        ],
        "s1-26-admin-validation-candidature.png",
        "La candidature passe « En revue » puis « Validée » avec le score 86. Chaque décision notifie l'étudiante et est tracée au journal d'audit ; la validation prévient aussi l'entreprise porteuse de la problématique.",
        560,
      ),
      step(
        "Admin",
        "Les compteurs ont bougé",
        ["Revenez au « Tableau de bord »."],
        "s1-27-admin-compteurs-apres.png",
        "Candidatures reçues et candidatures validées ont augmenté d'une unité.",
      ),
      step(
        "Admin",
        "Vérifier le centre invité",
        ["Menu « Centres de recherche », filtre « Statut » : « À vérifier » ; contrôlez le centre, puis « Vérifier »."],
        "s1-28-admin-verification-centre.png",
        "Le centre devient « Vérifié » : il apparaît désormais dans la recherche des autres candidats. La vérification est tracée au journal d'audit.",
      ),
      step(
        "Entreprise",
        "Un candidat retenu",
        ["Compte entreprise : cliquez sur la cloche."],
        "s1-29-entreprise-notification-candidat.png",
        "Notification « Un candidat retenu pour votre problématique » (aussi envoyée par e-mail) : titre de la problématique et nom de l'étudiante, rien de plus.",
      ),
      step(
        "Entreprise",
        "Les candidats retenus",
        ["Ouvrez la problématique depuis « Mes problématiques »."],
        "s1-30-entreprise-candidats-retenus.png",
        "La section « Candidats retenus » présente l'étudiante : nom, université, faculté, filière, niveau, lettre de motivation et date de validation. Ni ses documents, ni ses coordonnées, ni le score, ni le commentaire du programme : la mise en relation passe par l'équipe du programme.",
      ),
      step(
        "Étudiant",
        "Le tableau de bord de l'étudiante",
        ["Compte étudiante : « Vue d'ensemble »."],
        "s1-31-etudiant-tableau-de-bord.png",
        "La candidature apparaît « Validée », avec la problématique visée ; le compteur « Validées » augmente.",
      ),
      step(
        "Étudiant",
        "Les notifications",
        ["Cliquez sur la cloche."],
        "s1-32-etudiant-notification.png",
        "« Candidature validée » (avec le commentaire), « Candidature en cours d'évaluation », « Candidature soumise », et les réponses de l'encadreur et du centre.",
      ),
      step(
        "Étudiant",
        "La décision détaillée",
        ["Ouvrez la candidature depuis « Mes candidatures »."],
        "s1-33-etudiant-decision.png",
        "La problématique visée, puis le résumé avec le score (86), le commentaire du guichet et l'encadrement.",
        560,
      ),
      {
        type: "highlights",
        items: [
          "Aucune problématique n'est visible sans modération : soumise, en revue, puis publiée.",
          "Un mémoire n'est soumis qu'avec l'accord de son encadreur et du centre de recherche qui l'accueille ; un absent de la plateforme est invité par e-mail et répond après son inscription.",
          "L'étudiant ne voit jamais l'adresse e-mail d'un professeur ; un centre inscrit par invitation n'est proposé aux autres candidats qu'après sa vérification par l'administration.",
          "Une seule candidature en cours par candidat et par problématique.",
          "L'entreprise ne voit un étudiant qu'après la validation du programme, et seulement sa présentation (jamais ses documents ni ses coordonnées).",
          "Chaque décision notifie l'acteur concerné (cloche et e-mail) et est tracée au journal d'audit.",
        ],
      },
    ],
  },
  {
    key: "s7",
    title: "Parcours 2 : un donneur d'ordre soumet une problématique",
    blocks: [
      {
        type: "context",
        who: "Le donneur d'ordre Nzuri Cuivre & Cobalt, l'administrateur.",
        shows:
          "Un donneur d'ordre est aussi une entreprise : depuis son espace, il soumet ses défis industriels aux étudiants et aux chercheurs du programme, avec la même modération que pour une entreprise. La problématique publiée ici sert au parcours [[s8]].",
        accounts: ["Donneur d'ordre : dg@nzuri-cuivre.demo.cd", "Administrateur : admin@gcl.cd", `Donneur d'ordre : ${DEMO_PASSWORD_NOTE}`],
        duration: "5 minutes.",
      },
      step(
        "Donneur d'ordre",
        "Le cadre « Problématiques » de la vue d'ensemble",
        ["Espace donneur d'ordre, « Vue d'ensemble »."],
        "s7-01-do-vue-ensemble.png",
        "Le cadre compte les problématiques publiées et en cours d'examen ; il mène à la liste (« Voir mes problématiques ») et au formulaire (« Nouvelle problématique »).",
      ),
      step(
        "Donneur d'ordre",
        "Rédiger la problématique",
        [
          "Menu « Nouvelle problématique ».",
          "Guichet GCL-MVCS (Chaîne de valeur minière et approvisionnement local), titre, description, défi, contraintes, compétences, livrables, localisation, budget indicatif (120 000 USD), date limite.",
          "« Publier la problématique ».",
        ],
        "s7-02-do-formulaire.png",
        "Même formulaire que pour une entreprise ; le nom affiché aux candidats est la raison sociale de l'entité déclarée (Nzuri Cuivre & Cobalt SA).",
        560,
      ),
      step(
        "Donneur d'ordre",
        "La problématique est soumise",
        ["La page de la problématique s'ouvre."],
        "s7-03-do-problematique-soumise.png",
        "Statut « Soumise » : la problématique attend la modération du programme ; la section « Candidats retenus » est encore vide.",
      ),
      step(
        "Admin",
        "Publier",
        ["Menu « Problématiques », ouvrez celle de Nzuri ; décision « Publier », commentaire, « Enregistrer la décision »."],
        "s7-04-admin-publication.png",
        "La problématique devient visible des étudiants, des chercheurs, des professeurs et des investisseurs ; le donneur d'ordre est notifié.",
        560,
      ),
      step(
        "Donneur d'ordre",
        "Mes problématiques",
        ["Menu « Problématiques »."],
        "s7-05-do-problematiques.png",
        "La liste donne le statut de chaque problématique (« Publiée ») ; chaque problématique ouvre sa page et ses candidats retenus.",
      ),
      step(
        "Donneur d'ordre",
        "Les compteurs",
        ["Revenez à la « Vue d'ensemble »."],
        "s7-06-do-compteurs.png",
        "Le compteur « Publiées » a augmenté d'une unité.",
      ),
      {
        type: "highlights",
        items: [
          "Le donneur d'ordre soumet ses problématiques depuis son propre espace, sans compte entreprise séparé.",
          "Même modération que pour une entreprise : rien n'est visible avant la publication par le programme.",
          "Pour ses achats, le donneur d'ordre compare le coût complet des offres avec le calculateur TCO (parcours [[s9]]).",
        ],
      },
    ],
  },
  {
    key: "s8",
    title: "Parcours 3 : un chercheur, de l'inscription à la candidature",
    blocks: [
      {
        type: "context",
        who: "Une chercheuse qui s'inscrit, le centre de recherche qui l'accueille, une professeure qu'elle choisit comme encadreuse facultative.",
        shows:
          "Le profil « Chercheur indépendant », distinct du profil « Étudiant » : inscription sans vérification KYU, profil de chercheur, candidature sur la problématique publiée au parcours [[s7]], avec l'accord obligatoire du centre de recherche et celui, facultatif, d'un encadreur.",
        accounts: [
          `Chercheuse : sylvie.mujinga@recherche.demo.cd, ${CREATED} (mot de passe Mujinga!2026#Recherche)`,
          "Centre de recherche : crh.unilu@recherche.demo.cd (CRH-UNILU, Dr. Josué Mwilambwe)",
          "Encadreuse : beatrice.nsimba@unilu.ac.cd (Prof. Beatrice Nsimba)",
          `Comptes existants : ${DEMO_PASSWORD_NOTE}`,
        ],
        duration: "10 à 12 minutes.",
      },
      step(
        "Chercheur",
        "S'inscrire comme chercheur",
        [
          "« Rejoindre le programme », « Je suis » : « Chercheur indépendant ».",
          "Nom complet, e-mail, téléphone (facultatif), mot de passe ; « Créer mon compte ».",
        ],
        "s8-01-inscription.png",
        "L'aide sous le profil le précise : aucune vérification d'inscription universitaire pour un chercheur indépendant ; une seconde ligne annonce la fiche d'enregistrement FE-GCL-ETUDIANT-2026, à compléter ensuite dans l'espace (chapitre {{fiches}}). Le compte est créé et un e-mail de confirmation envoyé ; la première connexion active déjà le compte.",
        480,
      ),
      step(
        "Chercheur",
        "L'espace chercheur",
        ["Connectez-vous : l'espace /chercheur s'ouvre directement."],
        "s8-02-chercheur-vue-ensemble.png",
        "Mêmes services que l'espace étudiant : problématiques, candidatures, calculateur de viabilité. Aucun dossier KYU n'est demandé.",
      ),
      step(
        "Chercheur",
        "Compléter le profil de chercheur",
        [
          "Menu « Mon profil », cadre « Profil chercheur ».",
          "Institution (Université de Lubumbashi), centre de recherche (recherche « Hydrométallurgie », puis CRH-UNILU), grade (Chef de travaux), diplôme (Doctorat), domaines, années d'expérience, présentation.",
          "« Enregistrer mon profil chercheur ».",
        ],
        "s8-03-chercheur-profil.png",
        "Le profil est présenté au centre de recherche et à l'encadreur avec chaque candidature.",
        520,
      ),
      step(
        "Chercheur",
        "Trouver la problématique",
        ["Menu « Problématiques », « Rechercher » : « flottation »."],
        "s8-04-chercheur-problematiques.png",
        "La problématique de Nzuri Cuivre & Cobalt publiée au parcours [[s7]] apparaît.",
      ),
      step(
        "Chercheur",
        "Lire puis proposer ses travaux",
        ["Ouvrez la carte, puis « Proposer mon mémoire sur cette problématique » et « Créer ma candidature »."],
        "s8-05-chercheur-problematique-detail.png",
        "Le brouillon est créé, problématique et guichet (GCL-MVCS) verrouillés.",
        520,
      ),
      step(
        "Chercheur",
        "Le formulaire du chercheur",
        [
          "Lettre de motivation.",
          "Institution de rattachement, grade ou fonction, diplôme le plus élevé, domaines de recherche, ORCID (facultatif), compétences, expérience, CV (PDF).",
        ],
        "s8-06-chercheur-brouillon.png",
        "Le formulaire du chercheur remplace université, faculté, filière et niveau d'études par l'affiliation et le parcours scientifique.",
        560,
      ),
      step(
        "Chercheur",
        "Encadrement : centre obligatoire, encadreur facultatif",
        [
          "Centre de recherche : recherche « Hydrométallurgie », puis le CRH-UNILU.",
          "Encadreur (facultatif) : recherche « Nsimba », puis Prof. Beatrice Nsimba.",
        ],
        "s8-07-chercheur-encadrement.png",
        "Pour un chercheur, le texte de la section et la mention « (facultatif) » le rappellent : seul l'accord du centre est exigé. Un encadreur désigné doit toutefois accepter, lui aussi.",
      ),
      step(
        "Chercheur",
        "Enregistrer : les demandes partent",
        ["« Enregistrer le brouillon »."],
        "s8-08-chercheur-demandes-envoyees.png",
        "Les deux demandes sont « En attente » ; la soumission reste bloquée tant qu'elles n'ont pas été acceptées.",
      ),
      step(
        "Centre de recherche",
        "Les demandes d'accueil du centre",
        ["Compte du CRH-UNILU : menu « Demandes d'accueil »."],
        "s8-09-centre-demandes.png",
        "La demande de la chercheuse est en tête, badge « Chercheur ».",
      ),
      step(
        "Centre de recherche",
        "Accepter",
        ["Ouvrez la demande, commentaire, « Accepter »."],
        "s8-10-centre-reponse.png",
        "La page présente le profil de chercheur (institution, grade, diplôme, domaines) et l'autre accord demandé. Puis l'encadreuse accepte à son tour depuis « Demandes d'encadrement » (compte de la Prof. Beatrice Nsimba), comme au parcours [[s1]].",
        560,
      ),
      step(
        "Chercheur",
        "Les accords sont acquis",
        ["Compte chercheuse : rouvrez la candidature."],
        "s8-11-chercheur-accords.png",
        "Centre et encadreuse ont accepté : « Soumettre ma candidature » est actif.",
      ),
      step(
        "Chercheur",
        "Soumettre",
        ["« Soumettre ma candidature »."],
        "s8-12-chercheur-candidature-soumise.png",
        "Statut « Soumise » : la candidature suit ensuite le même examen que celle d'un étudiant (parcours [[s1]]).",
        560,
      ),
      {
        type: "highlights",
        items: [
          "« Étudiant » et « Chercheur » sont deux profils distincts : le chercheur n'a pas de dossier KYU et son formulaire décrit son affiliation et son parcours scientifique.",
          "Pour un chercheur, l'accord du centre de recherche est obligatoire, celui d'un encadreur facultatif (mais exigé s'il en a désigné un).",
          "Le chercheur dispose lui aussi du calculateur de viabilité (parcours [[s11]]).",
        ],
      },
    ],
  },
  {
    key: "s6",
    title: "Parcours 4 : un étudiant, de l'inscription au compte validé",
    blocks: [
      {
        type: "context",
        who: "Une étudiante qui s'inscrit, un vérificateur KYU, une superviseure KYU.",
        shows:
          "La vérification d'identité et de légitimité (KYU) de bout en bout : inscription, 7 étapes, soumission, revue humaine avec alertes, contre-validation par une superviseure, puis compte actif et candidature possible.",
        accounts: [
          `Étudiante : merveille.tshibola@etu-ispl.demo.cd, ${CREATED} (mot de passe Lufira!2026#Merveille)`,
          "Vérificateur : verificateur.kyu@kyu.demo.cd ; superviseure : superviseur.kyu@kyu.demo.cd",
          `Agents : ${DEMO_PASSWORD_NOTE} ; chacun enregistre sa clé de sécurité à la première connexion`,
          "Serveur de démonstration : le code SMS s'affiche à l'écran (aucun SMS envoyé)",
        ],
        duration: "15 à 20 minutes. Prévoir un téléphone avec une application d'authentification et, pour les agents, une clé de sécurité USB.",
      },
      {
        type: "note",
        title: "Données et caméra de la démonstration",
        text: "L'étudiante, son université (Institut Supérieur Polytechnique de la Lufira) et ses documents sont fictifs. Pour la capture du guide, la caméra a été simulée : elle filme des spécimens marqués « document fictif » et une illustration à la place d'un visage. En direct, utilisez la caméra d'un téléphone et de vrais documents de démonstration.",
      },
      step("Étudiant", "S'inscrire comme étudiant", ["« Rejoindre le programme », profil « Étudiant ».", "E-mail, téléphone mobile, mot de passe, politique de données ; « Créer mon compte »."], "s6-01-inscription.png", "Le compte est créé « en attente » avec un dossier KYU en brouillon. Rien n'est accessible tant que l'e-mail n'est pas confirmé. (Un chercheur choisit le profil « Chercheur » et n'est pas soumis au KYU : parcours [[s8]].)", 300),
      step("Étudiant", "Confirmer l'e-mail", ["Ouvrez le lien reçu par e-mail (valable 24 h)."], "s6-02-verifiez-boite-mail.png", "Après confirmation, la connexion mène directement au parcours de vérification, seule partie de la plateforme ouverte au demandeur.", 240),
      step("Étudiant", "Étape 1 : le compte", ["Connectez-vous : la page « Mon dossier de vérification » s'ouvre sur l'étape 1."], "s6-03-etape1-compte.png", "E-mail confirmé et politique acceptée sont cochés ; téléphone et application d'authentification restent à faire. Les étapes 2 à 7 sont verrouillées (cadenas)."),
      step("Étudiant", "Vérifier le téléphone", ["« Recevoir le code », puis saisir le code et « Vérifier le code »."], "s6-04-code-sms-demonstration.png", "Sur ce serveur de démonstration, le code s'affiche dans l'encadré « Mode démonstration » ; en production il arrive par SMS."),
      step("Étudiant", "Activer l'application d'authentification", ["« Configurer l'application », scanner le QR code, saisir le code affiché, « Activer »."], "s6-05-application-authentification.png", "L'étape 1 est terminée : les étapes 2 à 6 s'ouvrent et se remplissent dans n'importe quel ordre."),
      step("Étudiant", "Étape 2 : identité", ["Recopier les informations de la pièce ; « Enregistrer »."], "s6-06-identite.png", "Les saisies sont contrôlées (âge, dates, format du numéro) et conservées telles que saisies et sous forme normalisée.", 330),
      step("Étudiant", "Étape 3 : photographier la pièce", ["« Prendre en photo », « Activer la caméra », cadrer, « Prendre la photo », « Utiliser cette photo » ; recto puis verso."], "s6-07-cadre-de-visee.png", "Pas de galerie : seule la caméra est proposée. Netteté, luminosité et reflets sont contrôlés sur l'appareil avant l'envoi.", 230),
      step("Étudiant", "Pièce enregistrée", ["Les deux emplacements passent à « Enregistrée »."], "s6-08-piece-identite-enregistree.png", "Le serveur vérifie le type réel du fichier, la résolution, l'antivirus, extrait les métadonnées et stocke la photo chiffrée."),
      step("Étudiant", "Étape 4 : vidéo de présence", ["« Activer la caméra frontale », lire le geste, « Démarrer l'enregistrement (5 s) », exécuter le geste, « Valider cette vidéo »."], "s6-09-geste-demande.png", "Le geste est tiré au hasard par le serveur et lié à la vidéo ; une nouvelle tentative tire un nouveau geste."),
      step("Étudiant", "Étape 5 : un établissement absent de la liste", ["Rechercher « Lufira » : aucun résultat.", "« Mon établissement n'est pas dans la liste » : remplir la fiche, puis le parcours (Licence 3) ; « Enregistrer »."], "s6-10-universite-et-parcours.png", "La fiche est créée « à vérifier », invisible des autres étudiants. Elle déclenchera une alerte « université à vérifier » pour l'agent.", 330),
      step("Étudiant", "Étape 6 : légitimité étudiante", ["Carte d'étudiant (caméra), attestation de fréquentation et deux relevés de cotes (PDF)."], "s6-11-legitimite.png", "Le niveau Licence 3 exige deux relevés, un par année antérieure, chacun avec son année académique.", 330),
      step("Étudiant", "Étape 7 : relire", ["Ouvrir « Récapitulatif et soumission »."], "s6-12-recapitulatif.png", "Toutes les données et pièces sont affichées, vidéo comprise, avant la soumission.", 380),
      step("Étudiant", "Signer et soumettre", ["Cocher la déclaration, saisir le code de l'application, « Soumettre mon dossier »."], "s6-13-declaration-et-code.png", "La déclaration est horodatée avec l'empreinte du dossier ; dix contrôles automatiques s'exécutent et le délai de 72 h démarre.", 220),
      step("Étudiant", "Dossier soumis", ["La page « Statut de mon dossier » s'ouvre."], "s6-14-statut-soumis.png", "« Dossier soumis, en cours de traitement » ; e-mail et SMS de confirmation. Le dossier n'est plus modifiable."),
      step("Vérificateur", "La file de revue", ["Compte vérificateur : connexion, clé de sécurité, menu « File de revue »."], "s6-15-file-verificateur.png", "Des compteurs, pas de liste : en exploitation, le vérificateur clique « Prendre le dossier suivant » et reçoit le plus urgent."),
      step("Superviseur", "Affecter le dossier de la démonstration", ["Compte superviseure : ouvrir le dossier (lien depuis « Supervision »), choisir Patrick Ilunga, « Réaffecter »."], "s6-16-reaffectation.png", "La file de démonstration contient d'autres dossiers plus anciens : la superviseure affecte donc celui-ci au vérificateur, qui le trouve verrouillé à son nom.", 140),
      step("Vérificateur", "Ouvrir le dossier : deux alertes", ["« Reprendre le dossier en cours »."], "s6-17-dossier-alertes.png", "Deux alertes en tête : « Multi-comptes » (plusieurs inscriptions depuis la même adresse IP, ici celle du poste de démonstration) et « Université à vérifier ». Chacune doit être examinée et commentée.", 380),
      step("Vérificateur", "Comparer vidéo, geste et pièce", ["Section G3 : lire la vidéo, comparer avec la photo de la pièce."], "s6-18-presence-video.png", "Vidéo et images sont filigranées au nom du vérificateur ; chaque consultation est tracée.", 260),
      step("Vérificateur", "Confirmer l'établissement", ["Section G7 : noter la source indépendante (liste officielle de l'ESU, appel à la scolarité) et le contact, « Confirmer l'établissement »."], "s6-19-universite-a-verifier.png", "La fiche ISPL devient « Vérifiée » et sélectionnable par les autres étudiants.", 380),
      step("Vérificateur", "Lever les alertes, remplir la grille, proposer", ["Commenter chaque alerte et « Lever l'alerte (sans objet) ».", "Marquer G1 à G8 « Conforme » et enregistrer chaque point.", "« Proposer la validation (contre-validation) »."], "s6-20-decision-proposee.png", "Une alerte ayant été levée, la validation n'est pas immédiate : le dossier passe « à contre-valider ». L'étudiante voit toujours « Dossier soumis, en cours de traitement ».", 120),
      step("Superviseur", "Le dossier à contre-valider", ["Compte superviseure : menu « Supervision »."], "s6-21-supervision-a-contre-valider.png", "Le dossier apparaît dans « À contre-valider », avec ses alertes et son temps écoulé.", 300),
      step("Superviseur", "Contre-valider", ["« Ouvrir », relire, commenter, « Confirmer »."], "s6-22-contre-validation.png", "La superviseure est différente de l'instructeur (sinon le système refuse). Le dossier passe « Validé » : le compte est activé, l'étudiante reçoit un e-mail et un SMS.", 180),
      step("Étudiant", "Le compte est actif", ["L'étudiante se connecte (mot de passe et code de l'application) : « Statut du dossier »."], "s6-23-statut-valide.png", "« Dossier validé : votre compte est actif ». Le menu de l'espace étudiant est désormais accessible."),
      step("Étudiant", "Candidater à un guichet", ["« Accéder à mon espace étudiant », « Mes candidatures », « Nouvelle candidature »."], "s6-24-candidater-a-un-guichet.png", "Le parcours historique s'ouvre : choix du guichet puis candidature avec son encadrement, comme au parcours [[s1]].", 330),
      {
        type: "highlights",
        items: [
          "Le compte n'est actif qu'après une décision humaine ; aucune tâche automatique ne valide un dossier.",
          "Pas de galerie : pièces, carte d'étudiant et vidéo viennent de la caméra, avec un geste imposé au hasard.",
          "Les alertes automatiques ne sont jamais montrées à l'étudiant ; une alerte levée impose la contre-validation par un autre agent.",
          "Les agents utilisent une clé de sécurité physique ; l'administrateur ne voit aucune pièce.",
          "Chaque étape (soumission, contrôles, consultations, grille, décisions) est inscrite au journal d'audit.",
        ],
      },
    ],
  },
  {
    key: "s2",
    part: "PARCOURS : MOTEUR D'ARBITRAGE",
    title: "Parcours 5 : la Licence Sociale d'Opérer de bout en bout",
    intro:
      "Une nouvelle concession fictive, Bilanga Cuivre SARL, parcourt toute la chaîne : inscription, déclaration, auto-évaluation PCL, notation IIAC par le régulateur, baromètre citoyen IAC et décision LSO motivée, remise à l'entreprise sous forme de document PDF. La suite (projet notifié par le Comité d'évaluation LSO, contradiction de 30 jours, décision motivée, publication à l'index) est décrite au chapitre {{lot13-lso}} : aucune publication n'est possible avant le 30 juin 2028.",
    blocks: [
      {
        type: "context",
        who: "Le donneur d'ordre (nouveau compte), le régulateur, l'administrateur (Coordination Générale), une brigade de collecte et n'importe quel tiers.",
        shows:
          "Comment trois mesures indépendantes (PCL déclaré, IIAC contrôlé, IAC constaté sur le terrain) produisent une décision motivée.",
        accounts: [
          `Donneur d'ordre : dg@bilanga-cuivre.demo.cd / Bilanga!2026#Concession (${CREATED})`,
          "Régulateur : regulateur@arsp.demo.cd",
          "Administrateur : admin@gcl.cd",
          "Brigade : brigade1@collecte.demo.cd",
          `Comptes de démonstration : ${DEMO_PASSWORD_NOTE}`,
        ],
        duration: "20 à 25 minutes (collecte de terrain présentée, non rejouée).",
      },
      step(
        "Donneur d'ordre",
        "S'inscrire",
        [
          "« Rejoindre le programme ».",
          "Je suis : « Donneur d'ordre / concessionnaire (LSO) » ; nom, e-mail, téléphone, mot de passe.",
          "« Créer mon compte » : la preuve anti-robot est calculée automatiquement par la page.",
        ],
        "s2-01-inscription.png",
        "Le compte est créé et un e-mail de confirmation est envoyé. La ligne sous le profil annonce la fiche d'enregistrement FE-GCL-DONNEUR-ORDRES-2026, à compléter ensuite dans l'espace (chapitre {{fiches}}).",
      ),
      step(
        "Donneur d'ordre",
        "Confirmation",
        ["Cliquez sur « Aller à la connexion », puis connectez-vous."],
        "s2-02-inscription-confirmee.png",
        "Le message invite à cliquer le lien reçu par e-mail. En pratique, la première connexion active déjà le compte, même sans ce clic.",
      ),
      step(
        "Donneur d'ordre",
        "Déclarer la concession",
        ["Sur l'espace donneur d'ordre, carte « Déclarer votre entité » : raison sociale, RCCM, NIF, n° d'agrément ARSP, secteur, territoire.", "« Déclarer l'entité »."],
        "s2-03-declaration-entite.png",
        "L'entité Bilanga Cuivre SARL est créée ; le menu de l'espace (profil, évaluations, décisions, problématiques, calculateur TCO, Baromètre citoyen) devient utilisable.",
      ),
      step(
        "Donneur d'ordre",
        "Déclarer les bénéficiaires effectifs",
        ["Menu « Profil, bénéficiaires, RSE ».", "Pour chaque personne : nom complet, nationalité, part (%), case PPE si besoin, puis « Ajouter »."],
        "s2-04-beneficiaires-saisie.png",
        "Les parts déclarées sont totalisées (ici 55 + 25 + 20 = 100 %). Ces données alimentent le critère IIAC AC1.1 noté par le régulateur.",
      ),
      step(
        "Donneur d'ordre",
        "Remplir l'auto-évaluation PCL",
        [
          "Menu « Évaluations » : grille PCL, période 2026, « Nouvelle évaluation ».",
          "Pour chaque critère : note dans le barème, commentaire, pièces justificatives.",
          "« Enregistrer le brouillon » à tout moment.",
        ],
        "s2-06-pcl-saisie.png",
        "Le total provisoire (85 / 100) et le nombre de critères notés (17 / 17) se mettent à jour à chaque saisie.",
      ),
      step(
        "Donneur d'ordre",
        "Soumettre : la note est scellée",
        ["« Soumettre », lire l'avertissement, puis « Confirmer la soumission »."],
        "s2-07-pcl-confirmation.png",
        "Avertissement : une fois soumise, la note est scellée et ne peut plus être modifiée ; toute correction passera par une révision motivée.",
      ),
      step(
        "Donneur d'ordre",
        "Le PCL scellé",
        ["La page passe en lecture seule."],
        "s2-08-pcl-scellee.png",
        "Statut « Soumise », score 85, piliers, somme de contrôle et empreinte SHA-256 de la note scellée. Le régulateur voit le PCL dans sa file de validation.",
      ),
      step(
        "Régulateur",
        "La fiche de la nouvelle entité",
        ["Menu « Entités évaluées » puis Bilanga Cuivre SARL."],
        "s2-09-regulateur-fiche-entite.png",
        "Identification, évaluations (PCL soumis), bénéficiaires effectifs déclarés, dotation RSE et panneau « Décision LSO », encore vide.",
        520,
      ),
      step(
        "Régulateur",
        "Noter l'IIAC",
        [
          "Sur la fiche : grille IIAC, période 2026, « Nouvelle évaluation ».",
          "Notez les 19 critères ; le critère verrou AC1.1 (bénéficiaires effectifs) est signalé en rouge.",
          "« Soumettre », « Confirmer la soumission », puis « Valider l'évaluation ».",
        ],
        "s2-10-iiac-saisie.png",
        "IIAC 83 / 100 validé : le sas d'intégrité est franchi (60 ou plus : instruction débloquée). Le donneur d'ordre est notifié. L'IIAC n'est jamais saisi par l'entité.",
      ),
      step(
        "Régulateur",
        "Valider le PCL depuis la file",
        ["Menu « Validations et contestations » : « Évaluations à valider »."],
        "s2-11-regulateur-file-validation.png",
        "Le PCL de Bilanga Cuivre attend, la plus ancienne évaluation en premier.",
      ),
      step(
        "Régulateur",
        "Valider",
        ["Ouvrez le PCL, vérifiez notes et preuves, puis « Valider l'évaluation »."],
        "s2-12-regulateur-validation-pcl.png",
        "Le PCL est validé ; le donneur d'ordre reçoit « Évaluation PCL validée ». Le cadre « Actions » propose aussi la révision, le déclenchement d'un audit et la contestation.",
      ),
      step(
        "Admin",
        "Créer la campagne IAC",
        [
          "Moteur d'arbitrage, « Campagnes IAC », « Nouvelle campagne ».",
          "Concession, période, intitulé, territoire, organisme superviseur indépendant, chefferies (Kalenda, Musoka, Tshibamba).",
          "Périmètre : cinq sommets en degrés décimaux ; l'aperçu du contour s'affiche.",
          "Règles : 100 ménages, 3 chefferies, précision GPS 10 m, 2 photos ; « Créer la campagne ».",
        ],
        "s2-13-admin-nouvelle-campagne.png",
        "La campagne est créée en brouillon et sa page s'ouvre.",
        560,
      ),
      step(
        "Admin",
        "Affecter la brigade et ouvrir la collecte",
        ["« Enquêteur de brigade » : Aline Mwepu (brigade1@collecte.demo.cd), « Affecter ».", "« Ouvrir la collecte »."],
        "s2-14-admin-campagne-brouillon.png",
        "La brigade apparaît dans « Brigades affectées » ; à l'ouverture, la campagne devient visible dans l'application des brigades et dans le menu USSD *404#.",
        480,
      ),
      step(
        "Brigade",
        "La campagne arrive chez la brigade",
        ["Compte de la brigade, page web « Mes campagnes » (même compte que l'application mobile)."],
        "s2-15-brigade-campagne-ouverte.png",
        "Campagne « Ouverte », chefferies et règles rappelées, avancement 0 / 100 ménages.",
      ),
      {
        type: "note",
        title: "La collecte se fait sur le terrain, dans l'application mobile",
        text: "Les formulaires des ménages sont saisis hors ligne dans l'application GCL Brigades (consentement, GPS, réponses, photos, chapitre {{brigades}}), puis synchronisés. Cette étape ne se rejoue pas en salle : pour ce guide, 106 formulaires ont été envoyés par la vraie API de l'application, avec le compte de la brigade (photos puis synchronisation, consentement du ménage coché), et 14 habitants ont répondu au sondage *404# par le simulateur USSD.",
      },
      step(
        "Brigade",
        "Après la synchronisation",
        ["Actualisez « Mes campagnes »."],
        "s2-16-brigade-avancement.png",
        "106 ménages acceptés sur 3 chefferies : « Quorum atteint ». Aucun formulaire refusé.",
      ),
      step(
        "Admin",
        "Contrôler la recevabilité et clore",
        ["Page de la campagne, cadre « Avancement et recevabilité ».", "« Clore la collecte »."],
        "s2-17-admin-quorum-atteint.png",
        "Quorum atteint (106 / 100 ménages, 3 / 3 chefferies) ; USSD : 14 votes, 78,57 % favorables, soit 6 points au critère AC1.3. Après clôture, plus aucun formulaire n'est accepté.",
      ),
      step(
        "Admin",
        "Calculer l'IAC",
        ["« Calculer l'IAC »."],
        "s2-18-admin-iac-calcule.png",
        "L'IAC est calculé à partir des réponses acceptées : 76,75 / 100 (classe B). Il est transmis au régulateur pour validation ; il n'est jamais saisi à la main.",
        480,
      ),
      step(
        "Régulateur",
        "Valider l'IAC",
        ["File « Évaluations à valider », ouvrez l'IAC, puis « Valider l'évaluation »."],
        "s2-19-regulateur-validation-iac.png",
        "Les trois évaluations (IIAC, PCL, IAC) sont validées : le dossier est complet.",
      ),
      step(
        "Régulateur",
        "Rendre la décision LSO",
        ["Fiche de l'entité, cadre « Décision LSO » : période 2026, « Rendre la décision »."],
        "s2-20-regulateur-rendre-decision.png",
        "Le moteur applique les règles dans l'ordre (sas d'intégrité, verrous, veto, discordance, score) ; le document de décision PDF est généré en arrière-plan.",
      ),
      step(
        "Régulateur",
        "La décision motivée",
        ["La page de la décision s'ouvre automatiquement."],
        "s2-21-decision-lso.png",
        "Classe B, score LSO 80,88 = 0,5 x 85 (PCL) + 0,5 x 76,75 (IAC) ; issue « LSO validée », sas « Débloqué », aucun verrou ; la motivation détaille chaque règle appliquée.",
        560,
      ),
      step(
        "Régulateur",
        "Histogramme PCL / IAC",
        ["Faites défiler jusqu'à « Engagements déclarés et constat communautaire »."],
        "s2-22-decision-histogramme.png",
        "Pour chaque axe, engagement déclaré et constat des ménages ; les écarts (5,95 ; 10,63 ; 8,25 points) restent loin du seuil de discordance (30 points).",
      ),
      step(
        "Donneur d'ordre",
        "Les notifications du donneur d'ordre",
        ["Compte du donneur d'ordre : cloche."],
        "s2-23-donneur-ordre-notification.png",
        "« Décision LSO 2026 : classe B » et les validations successives de l'IIAC, du PCL et de l'IAC.",
      ),
      step(
        "Donneur d'ordre",
        "La décision et son dossier LSO",
        ["Menu « Décisions LSO », « Détail », puis « Télécharger le document de décision »."],
        "s2-24-donneur-ordre-decision.png",
        "En tête, le cadre « Dossier LSO » (étape « Brouillon », attestation « Non attribuée ») ; puis la décision du moteur. Le document de décision PDF est remis à l'entreprise ; il n'est pas public. L'ancienne page publique de vérification d'un certificat par son empreinte n'existe plus : les attestations GCL-LSO se vérifieront sur /lso/verifier après l'ouverture de l'index.",
      ),
      {
        type: "highlights",
        items: [
          "Trois sources indépendantes : l'entité déclare (PCL), le régulateur contrôle (IIAC), les ménages constatent (IAC) ; l'entité ne note jamais son intégrité.",
          "Une note soumise est scellée par une empreinte : on ne la corrige que par une révision motivée et tracée.",
          "L'IAC est calculé, jamais saisi, sur une campagne close et recevable (quorum de ménages et de chefferies, GPS, photos, consentement).",
          "La décision est motivée règle par règle ; seule une décision de classe A ou B, validée par le Comité d'évaluation LSO après la contradiction, pourra devenir une attestation publique.",
        ],
      },
    ],
  },
  {
    key: "s4",
    title: "Parcours 6 : un signalement du Baromètre citoyen",
    blocks: [
      {
        type: "context",
        who: "Un habitant (sans compte), la concession Kitoko Mining Resources et le Programme, qui voit tous les signalements depuis l'administration.",
        shows: "Le circuit complet d'un signalement du Baromètre citoyen de l'acceptabilité (anciennes doléances) : dépôt anonyme, code de suivi, accusé de réception, réponse motivée, suivi par le citoyen et indicateurs.",
        accounts: ["Habitant : aucun compte", "Concession : dg@kitoko-mining.demo.cd", "Programme : compte d'administration", `Comptes : ${DEMO_PASSWORD_NOTE}`],
        duration: "6 minutes.",
      },
      step(
        "Citoyen",
        "Faire entendre sa voix",
        [
          "Menu « Participer », « Faire entendre votre voix » (ou pied de page « Baromètre citoyen de l'acceptabilité »).",
          "Entreprise ou site (Kitoko Mining Resources SARL), lieu (village de Kanina), catégorie « Emploi local », description, contact facultatif.",
          "« Envoyer le signalement ».",
        ],
        "s4-01-depot-doleance.png",
        "La page calcule automatiquement la preuve anti-robot. Le contact éventuel est chiffré et ne sera jamais affiché. Exemple de démonstration.",
        480,
      ),
      step(
        "Citoyen",
        "Le code de suivi",
        ["Notez le code affiché."],
        "s4-02-code-de-suivi.png",
        "Code DOL-Q4ZE-Q5BC (démonstration). Le signalement arrive chez la concession au statut « Reçu ».",
      ),
      step(
        "Donneur d'ordre",
        "Le signalement reçu",
        ["Compte Kitoko : menu « Baromètre citoyen »."],
        "s4-03-concession-doleance-recue.png",
        "Le signalement est « Reçu » ; les compteurs indiquent 1 signalement en cours. Le signalement plus ancien (poussière à Panda) est déjà clos.",
      ),
      step(
        "Donneur d'ordre",
        "Accuser réception",
        ["« Traiter » : statut « Pris en compte », réponse au citoyen, « Enregistrer »."],
        "s4-04-prise-en-compte.png",
        "Statut « Pris en compte » ; la date d'accusé de réception est enregistrée (le délai compte dans les indicateurs du Baromètre). Première étape obligatoire avant « En traitement » ou une clôture. Le citoyen voit l'étape « Transmission ».",
      ),
      step(
        "Donneur d'ordre",
        "Clore avec une réponse motivée",
        ["« Traiter » : statut « Clôturé : résolu », réponse détaillée (10 caractères au moins), « Enregistrer »."],
        "s4-05-resolution.png",
        "Le signalement est clos ; la réponse remplace la précédente.",
      ),
      step(
        "Donneur d'ordre",
        "Le signalement clos",
        ["La liste se met à jour."],
        "s4-06-concession-doleance-resolue.png",
        "Badge « Clôturé : résolu » ; taux de résolution et délai médian de clôture calculés.",
      ),
      step(
        "Citoyen",
        "Suivre son dossier",
        ["« Suivre mon dossier », saisissez le code, « Rechercher »."],
        "s4-07-suivi-citoyen.png",
        "Les quatre étapes sont cochées (Réception, Transmission, Réponse de l'entreprise, Clôture), avec leurs dates et la réponse de l'entreprise.",
      ),
      step(
        "Admin",
        "Tous les signalements et les indicateurs",
        ["Programme : administration, menu « Baromètre citoyen » (/admin/barometre)."],
        "s4-08-programme-signalements.png",
        "Tous les signalements, y compris ceux qui visent une « Autre entreprise ou site » : signalements reçus, en cours, taux de résolution, délai médian de clôture ; ces indicateurs nourrissent le critère IAC AC5.1. Seul le Programme voit tous les signalements et peut télécharger les photos jointes : depuis le 14 novembre 2026, le profil « Régulateur (ARSP / Mines) » ne les lit plus. Données de démonstration.",
        520,
      ),
      {
        type: "highlights",
        items: [
          "Aucun compte n'est demandé au citoyen ; seul le code permet de suivre le dossier.",
          "Le contact du citoyen est chiffré et jamais montré à l'entreprise ; une photo jointe ne lui est jamais transmise.",
          "L'accusé de réception est obligatoire avant tout traitement ; une clôture exige une réponse motivée.",
          "Le Programme ne sanctionne pas : il transmet, demande une réponse, suit le dossier et compte les réponses dans les indicateurs du Baromètre.",
        ],
      },
    ],
  },
  {
    key: "s5",
    title: "Parcours 7 : intégrité et contrôle",
    blocks: [
      {
        type: "context",
        who: "Le régulateur, un auditeur invité, une MPME.",
        shows: "Les contrôles qui encadrent les notes : invitation nominative d'un auditeur, déclenchement d'un audit, avis d'audit signé, contestation tranchée.",
        accounts: [
          "Régulateur : regulateur@arsp.demo.cd",
          "Auditeur : auditeur@cabinet.demo.cd",
          "MPME : contact@kayembe-transports.demo.cd",
          `Tous : ${DEMO_PASSWORD_NOTE}`,
        ],
        duration: "10 minutes (après le parcours [[s2]], qui crée l'entité auditée).",
      },
      step(
        "Régulateur",
        "Inviter un auditeur",
        ["Menu « Auditeurs invités » (ou « Inviter un auditeur » sur la fiche d'une entité).", "Auditeur, entité (Bilanga Cuivre SARL), mission, durée (45 jours), « Inviter »."],
        "s5-01-invitation-auditeur.png",
        "L'invitation est nominative et limitée dans le temps ; l'auditeur est notifié.",
      ),
      step(
        "Régulateur",
        "Les invitations actives",
        ["Liste « Invitations »."],
        "s5-02-invitations.png",
        "Chaque invitation indique l'auditeur, l'entité, la période et la mission ; « Révoquer » coupe l'accès immédiatement.",
      ),
      step(
        "Régulateur",
        "Déclencher un audit",
        ["Ouvrez le PCL validé de Bilanga Cuivre.", "« Déclencher un audit », motif (10 caractères au moins), « Déclencher l'audit »."],
        "s5-03-declencher-audit.png",
        "L'évaluation passe « En audit », l'entité est notifiée et le motif est journalisé.",
      ),
      step(
        "Régulateur",
        "L'évaluation en audit",
        ["La page de l'évaluation se met à jour."],
        "s5-04-evaluation-en-audit.png",
        "Badge « En audit » ; la note scellée reste inchangée.",
      ),
      step(
        "Auditeur",
        "L'auditeur reçoit sa mission",
        ["Compte auditeur : « Mes missions » et cloche."],
        "s5-05-auditeur-notification.png",
        "Notification « Invitation à une mission d'audit » ; la mission Bilanga Cuivre est « Active ».",
      ),
      step(
        "Auditeur",
        "Consulter l'entité et les pièces",
        ["Cliquez sur la mission."],
        "s5-06-auditeur-entite.png",
        "Fiche de l'entité, évaluations (le PCL est « En audit »), bénéficiaires effectifs, décisions. Les pièces s'ouvrent depuis chaque évaluation.",
        520,
      ),
      step(
        "Auditeur",
        "Signer l'avis d'audit",
        ["Ouvrez le PCL ; dans « Actions », avis « Conforme avec réserves », rapport d'audit, « Signer l'avis d'audit »."],
        "s5-07-certification.png",
        "L'avis est scellé et horodaté. Capture antérieure au 12 novembre 2026 : le bouton y porte son ancien libellé « Signer la certification ».",
      ),
      step(
        "Auditeur",
        "L'avis d'audit signé",
        ["Cadre « Avis d'auditeurs » (ancien libellé « Certifications d'auditeurs » sur la capture)."],
        "s5-08-certification-signee.png",
        "Avis, date, rapport et empreinte SHA-256, visibles aussi du régulateur et de l'entité.",
      ),
      step(
        "Régulateur",
        "Valider après audit",
        ["File « Évaluations à valider » : le PCL « En audit » y figure.", "Ouvrez-le, lisez l'avis d'audit, puis « Valider l'évaluation »."],
        "s5-09-file-apres-audit.png",
        "Le PCL repasse « Validée » ; les réserves de l'auditeur restent attachées à l'évaluation.",
      ),
      step(
        "MPME",
        "Contester une évaluation",
        ["Compte Kayembe : « Auto-évaluations », ouvrez l'IIAC validé.", "« Contester », motif précis, « Envoyer la contestation »."],
        "s5-10-pme-contestation.png",
        "L'évaluation passe « Contestée » et apparaît dans « Contestations ouvertes » chez le régulateur.",
      ),
      step(
        "Régulateur",
        "Trancher",
        ["« Validations et contestations », « Trancher » sur la contestation.", "Motivation ; laissez « Contestation fondée » décochée pour la rejeter ; « Enregistrer la décision »."],
        "s5-11-regulateur-tranche.png",
        "Contestation rejetée : l'évaluation revient au statut « Soumise » et le régulateur la valide de nouveau. Acceptée, elle resterait contestée jusqu'à une révision motivée.",
      ),
      step(
        "MPME",
        "La MPME voit la décision",
        ["Compte Kayembe : cadre « Contestations » de l'évaluation."],
        "s5-12-pme-decision-contestation.png",
        "Badge « Rejetée », motif de la MPME et décision motivée du régulateur.",
      ),
      {
        type: "highlights",
        items: [
          "L'auditeur n'accède à une entité que pendant une invitation active, émise par le régulateur ou la Coordination, jamais par l'entité.",
          "Un audit suspend la validation sans toucher à la note scellée ; l'avis d'audit est signé et horodaté.",
          "Toute contestation est tranchée par une décision motivée, visible de l'entité.",
          "Chaque action (invitation, audit, avis d'audit, contestation) est inscrite au journal d'audit.",
        ],
      },
    ],
  },
  {
    key: "s9",
    part: "PARCOURS : CALCULATEURS TCO",
    title: "Parcours 8 : un dossier TCO du donneur d'ordre, du calcul à l'acceptation du Jury",
    intro:
      "Le calculateur TCO (coût total de possession) compare des offres sur toute leur durée de vie : achat, importation, maintenance, énergie, arrêts de production, stock immobilisé, risques. Ce parcours suit un dossier d'équipement de Nzuri Cuivre & Cobalt de sa création à son acceptation par le Jury Spécial, en passant par une demande de correction.",
    blocks: [
      {
        type: "context",
        who: "Le donneur d'ordre Nzuri Cuivre & Cobalt, un membre du Jury Spécial.",
        shows:
          "Le calcul en direct par le serveur, l'exemple du calculateur, les versions figées et leur historique, les exports CSV et PDF, la signature et la soumission, les échanges et la demande de correction du Jury, puis l'acceptation.",
        accounts: ["Donneur d'ordre : dg@nzuri-cuivre.demo.cd", "Jury Spécial : jury@gcl.demo.cd (Me Henriette Mukeba)", `Tous : ${DEMO_PASSWORD_NOTE}`],
        duration: "12 à 15 minutes.",
      },
      step(
        "Donneur d'ordre",
        "Les dossiers du calculateur",
        ["Menu « Calculateur TCO »."],
        "s9-01-do-tco-liste.png",
        "Chaque dossier indique son type d'achat, son statut, sa version et sa date de mise à jour ; la mention « Outil indicatif » rappelle la nature des calculs. Le jeu de démonstration contient déjà un dossier soumis au Jury ; la capture, prise après le parcours, montre aussi le dossier du parcours, accepté, et plus bas les argumentaires que des MPME ont partagés avec le donneur d'ordre.",
      ),
      step(
        "Donneur d'ordre",
        "Créer un dossier",
        ["« Nouveau dossier » : type d'achat « Équipement », intitulé, puis « Créer le dossier »."],
        "s9-02-nouveau-dossier.png",
        "Trois types d'achat : Équipement (jusqu'à trois offres), Intrant ou fourniture récurrente, Service ou consultance. Un dossier regroupe les versions successives des hypothèses.",
      ),
      step(
        "Donneur d'ordre",
        "Un dossier vierge",
        ["La page du dossier s'ouvre."],
        "s9-03-dossier-vierge.png",
        "« Brouillon », « Aucune version enregistrée ». Onglets : hypothèses et résultats, versions, historique, échanges, signatures et décisions.",
      ),
      step(
        "Donneur d'ordre",
        "Charger l'exemple",
        ["« Charger l'exemple » (pompe de process de 250 kW, trois offres sur 7 ans)."],
        "s9-04-exemple-charge.png",
        "Les hypothèses se remplissent ; le badge « Modifications non enregistrées » apparaît. Chaque montant saisi en USD affiche son équivalent en CDF au taux BCC en vigueur.",
      ),
      step(
        "Donneur d'ordre",
        "Lire les résultats",
        ["Faites défiler jusqu'à « Résultats en direct »."],
        "s9-05-resultats.png",
        "Calcul du serveur, à chaque saisie : « Atelier A présente le coût complet le plus bas sur 7 ans : 1 041 361 USD, soit 301 k USD de moins que Importateur B ». L'offre la moins chère à l'achat (Fabricant C) n'est pas la plus économique. Puis la décomposition par poste, le TCO évalué après bonification IVP, les heures d'arrêt et la valeur locale générée par offre.",
        600,
      ),
      step(
        "Donneur d'ordre",
        "Enregistrer une version",
        ["« Enregistrer une version », note de version facultative, « Enregistrer »."],
        "s9-06-enregistrer-version.png",
        "La version 1 est figée et horodatée, avec les paramètres de référence et le taux utilisés et une empreinte SHA-256 ; elle ne sera jamais modifiée.",
      ),
      step(
        "Donneur d'ordre",
        "Modifier une hypothèse",
        ["« Coût d'une heure d'arrêt » : 800 → 1 200 USD.", "« Enregistrer une version » (version 2)."],
        "s9-07-modification.png",
        "Les résultats se recalculent aussitôt (1 138 498 USD pour Atelier A). Toute modification est une nouvelle version : « Version 2 sur 2 ».",
      ),
      step(
        "Donneur d'ordre",
        "L'historique",
        ["Onglet « Historique »."],
        "s9-08-historique.png",
        "Champ par champ : ancienne valeur, nouvelle valeur, version, auteur et date.",
      ),
      step(
        "Donneur d'ordre",
        "Exporter la version",
        ["« Exporter en CSV » ou « Rapport PDF » (en tête du dossier ; pour une autre version, onglet « Versions »)."],
        "s9-09-rapport-pdf.png",
        "Le PDF reprend le dossier, la version, l'empreinte complète, la signature (ici « Version non signée : document de travail »), les paramètres et le taux, puis les résultats et les hypothèses, avec un QR code de vérification. Le CSV (séparateur point-virgule, virgule décimale) s'ouvre dans un tableur.",
        520,
      ),
      step(
        "Donneur d'ordre",
        "Signer et soumettre au Jury",
        ["« Soumettre au Jury », lire la déclaration, cocher, « Signer et soumettre »."],
        "s9-10-signature.png",
        "Signataire et empreinte de la version sont affichés. Seule la dernière version est soumissible ; la déclaration sur l'honneur est horodatée avec l'empreinte.",
      ),
      step(
        "Donneur d'ordre",
        "Le dossier est soumis",
        ["La page se met à jour."],
        "s9-11-dossier-soumis.png",
        "« Soumis au Jury Spécial » : les hypothèses sont figées jusqu'à la décision. Les membres du Jury sont notifiés.",
      ),
      step(
        "Jury Spécial",
        "La vue d'ensemble du Jury",
        ["Compte du Jury : « Vue d'ensemble »."],
        "s9-12-jury-vue-ensemble.png",
        "Compteurs (à examiner, correction demandée, acceptés), dossiers en attente avec leur outil, leur porteur et leur version, répartition par outil.",
      ),
      step(
        "Jury Spécial",
        "Ouvrir le dossier",
        ["Menu « Dossiers à examiner », puis le dossier de Nzuri."],
        "s9-14-jury-dossier.png",
        "Le Jury lit les hypothèses et les résultats enregistrés avec la version soumise, et dispose du cadre « Décision du Jury Spécial ».",
      ),
      step(
        "Jury Spécial",
        "Commenter une hypothèse",
        ["Onglet « Échanges » : commentaire, « Hypothèse concernée » : Coût d'une heure d'arrêt, « Publier le commentaire »."],
        "s9-15-jury-commentaire.png",
        "Le commentaire est rattaché à la version et au champ ; le porteur est notifié.",
      ),
      step(
        "Jury Spécial",
        "Demander une correction",
        ["« Motif ou observations » (10 caractères au moins), puis « Demander une correction »."],
        "s9-16-jury-demande-correction.png",
        "Le dossier passe « Correction demandée » : il est rouvert au porteur, qui reçoit le motif.",
      ),
      step(
        "Donneur d'ordre",
        "La correction demandée",
        ["Compte Nzuri : rouvrez le dossier."],
        "s9-17-correction-demandee.png",
        "Le bandeau reprend le motif du Jury et la marche à suivre : modifier, enregistrer une nouvelle version, soumettre à nouveau.",
      ),
      step(
        "Donneur d'ordre",
        "Répondre, corriger, soumettre à nouveau",
        [
          "Onglet « Échanges » : répondre au Jury.",
          "Onglet « Hypothèses et résultats » : coût d'arrêt à 900 USD, « Enregistrer une version » (version 3), puis « Soumettre au Jury ».",
        ],
        "s9-18-echanges.png",
        "Les échanges indiquent l'auteur, sa qualité (porteur, Jury, encadrement), la version et l'hypothèse concernées.",
      ),
      step(
        "Jury Spécial",
        "Accepter le dossier",
        ["Ouvrez le dossier, observations facultatives, « Accepter le dossier »."],
        "s9-19-jury-accepte.png",
        "Statut « Accepté » : état final. Le porteur est notifié.",
      ),
      step(
        "Donneur d'ordre",
        "Signatures et décisions",
        ["Onglet « Signatures et décisions »."],
        "s9-20-signatures-decisions.png",
        "Chaque signature (version, signataire, date, empreinte) et chaque décision du Jury (correction demandée, acceptation, motif) restent consultables ; rien n'est jamais effacé.",
      ),
      {
        type: "highlights",
        items: [
          "Un seul calcul, celui du serveur : écran, CSV et PDF affichent les mêmes chiffres.",
          "Une sauvegarde est toujours une nouvelle version figée, avec son empreinte ; l'historique garde chaque ancienne valeur.",
          "La soumission est signée par une déclaration sur l'honneur ; le dossier est figé jusqu'à la décision du Jury.",
          "La bonification IVP n'intervient que dans la comparaison ; le prix contractuel n'est jamais modifié.",
        ],
      },
    ],
  },
  {
    key: "s10",
    title: "Parcours 9 : l'argumentaire d'une MPME importatrice, saisi en francs congolais",
    blocks: [
      {
        type: "context",
        who: "La MPME Atelier Mécanique Tshikala.",
        shows:
          "L'argumentaire « MPME importatrice » : le coût de l'import direct pour le client, le coût de revient de la MPME et le prix qu'elle peut proposer, puis la saisie des montants en CDF au taux de la Banque Centrale du Congo, sans effet sur les résultats (toujours calculés en USD).",
        accounts: ["MPME : contact@tshikala-mecanique.demo.cd", `${DEMO_PASSWORD_NOTE}`],
        duration: "5 minutes.",
      },
      step(
        "MPME",
        "Les dossiers de la MPME",
        ["Menu « Argumentaire TCO »."],
        "s10-01-pme-tco-liste.png",
        "Le jeu de démonstration contient un dossier « MPME importatrice » renvoyé en correction par le Jury Spécial (capture prise après le parcours : le dossier du parcours figure aussi dans la liste).",
      ),
      step(
        "MPME",
        "Créer un dossier « MPME importatrice »",
        ["« Nouveau dossier » : type « MPME importatrice », intitulé, « Créer le dossier »."],
        "s10-02-nouveau-dossier.png",
        "Quatre types d'argumentaire pour une MPME : Équipement, Intrant ou fourniture récurrente, Service ou consultance, MPME importatrice.",
      ),
      step(
        "MPME",
        "Charger l'exemple et lire l'argumentaire",
        ["« Charger l'exemple » (revêtements de broyeur en acier au manganèse, trajectoire de localisation en trois étapes)."],
        "s10-03-resultats-importatrice.png",
        "Par tonne : import direct par le client 5 128 USD, coût de revient de la MPME 4 900 USD, prix plafond 5 077 USD ; l'outil propose 4 988 USD, à mi-chemin entre coût de revient et plafond : « Offre gagnante », le client économise 90 USD et la MPME gagne 89 USD par tonne. Un avertissement signale un « Résultat fragile » (incertitude de ± 25 %). Plus bas : valeurs actualisées sur la durée du contrat, argumentaire poste par poste et IVP opérationnel de chaque étape de localisation, comparé au seuil de 0,65.",
        600,
      ),
      step(
        "MPME",
        "Saisir en francs congolais",
        ["« Devise de saisie des montants » : CDF."],
        "s10-04-saisie-cdf.png",
        "Les montants du formulaire sont convertis au dernier taux BCC enregistré : « Taux de change utilisé : 2 850 CDF pour 1 USD, taux BCC du 11 octobre 2026 ». Ils sont désormais saisis et conservés en CDF, mais le calcul se fait en USD : les résultats ne changent pas.",
      ),
      step(
        "MPME",
        "Les résultats restent en USD",
        ["Revenez aux résultats."],
        "s10-05-resultats-usd.png",
        "Mêmes montants qu'avant la conversion (5 128, 4 900 et 4 988 USD par tonne).",
        420,
      ),
      step(
        "MPME",
        "Enregistrer : le taux est figé",
        ["« Enregistrer une version », puis onglet « Versions »."],
        "s10-06-version-cdf.png",
        "La version porte « Saisie en CDF » et garde le taux utilisé : un nouveau taux ne modifiera jamais une version enregistrée.",
      ),
      {
        type: "highlights",
        items: [
          "Le prix proposé par la MPME reste inférieur au coût de l'import direct pour son client.",
          "Les montants peuvent être saisis en CDF ; le calcul est toujours fait en USD, avec le taux BCC figé dans la version.",
          "La MPME signe et soumet son argumentaire au Jury Spécial comme le donneur d'ordre (parcours [[s9]]).",
        ],
      },
    ],
  },
  {
    key: "s11",
    title: "Parcours 10 : la fiche de viabilité d'une chercheuse, lue par son encadrement",
    blocks: [
      {
        type: "context",
        who: "La chercheuse du parcours [[s8]], son encadreuse et son centre de recherche.",
        shows:
          "La fiche de viabilité des étudiants-chercheurs, rattachée à la candidature : elle vérifie que la solution peut être achetée, produite, rentable pour l'entreprise et conforme au seuil IVP. L'encadrement la lit et la commente, sans pouvoir la modifier.",
        accounts: [
          "Chercheuse : sylvie.mujinga@recherche.demo.cd (créée au parcours [[s8]], mot de passe Mujinga!2026#Recherche)",
          "Encadreuse : beatrice.nsimba@unilu.ac.cd",
          "Centre : crh.unilu@recherche.demo.cd",
          `${DEMO_PASSWORD_NOTE}`,
        ],
        duration: "6 minutes.",
      },
      step(
        "Chercheur",
        "Créer la fiche, rattachée à la candidature",
        ["Menu « Calculateur de viabilité », « Nouveau dossier » : intitulé, « Candidature rattachée » : celle du parcours [[s8]] ; « Créer le dossier »."],
        "s11-01-nouvelle-fiche.png",
        "Rattachée à un mémoire, la fiche devient visible de l'encadreur et du centre de recherche qui ont accepté ce mémoire.",
      ),
      step(
        "Chercheur",
        "Remplir la fiche",
        [
          "« Exemple : bien ou intrant importé » (réactif de flottation importé, 600 t par an, 2 400 USD la tonne FOB).",
          "Adapter l'entreprise demandeuse, le laboratoire d'accueil, le porteur et l'encadreur scientifique.",
        ],
        "s11-02-fiche-saisie.png",
        "Quatre étapes : le verrou de l'entreprise, votre solution, l'IVP opérationnel prévisionnel de la future MPME, le budget de recherche demandé.",
      ),
      step(
        "Chercheur",
        "Les résultats",
        ["Faites défiler jusqu'aux résultats, puis « Enregistrer une version »."],
        "s11-03-fiche-resultats.png",
        "« Le projet n'est pas encore prêt : 1 condition(s) à travailler ». Acceptable par l'acheteur (prix inférieur au coût réel de l'importé, 3 648 USD la tonne, résultat fragile), rentable à produire (dès le mois 10), recevable par le Jury Spécial (IVP prévisionnel 0,67 pour un seuil de 0,65) ; mais l'intérêt pour l'entreprise reste à travailler : le budget de recherche ne serait remboursé qu'en 5,1 ans d'économies. Suivent le prix plafond et la courbe d'apprentissage.",
        600,
      ),
      step(
        "Professeur",
        "L'encadreuse voit la fiche",
        ["Compte de la Prof. Beatrice Nsimba : menu « Dossiers de viabilité »."],
        "s11-04-professeur-fiches.png",
        "La liste contient les fiches rattachées aux mémoires qu'elle encadre, même encore en brouillon.",
      ),
      step(
        "Professeur",
        "Lire la fiche",
        ["Ouvrez la fiche."],
        "s11-05-professeur-lecture.png",
        "Lecture seule : hypothèses et résultats de la dernière version, versions, historique.",
      ),
      step(
        "Professeur",
        "Commenter",
        ["Onglet « Échanges » : commentaire, hypothèse concernée (« Taux d'apprentissage »), « Publier le commentaire »."],
        "s11-06-professeur-commentaire.png",
        "Le commentaire porte la qualité « Encadrement » ; la chercheuse est notifiée.",
      ),
      step(
        "Centre de recherche",
        "Le centre voit aussi la fiche",
        ["Compte du CRH-UNILU : menu « Dossiers de viabilité »."],
        "s11-07-centre-fiches.png",
        "Les fiches des mémoires accueillis par le centre, dont celle de la chercheuse.",
      ),
      step(
        "Chercheur",
        "La chercheuse lit le commentaire",
        ["Compte chercheuse : la fiche, onglet « Échanges »."],
        "s11-08-chercheur-echanges.png",
        "Elle peut répondre, corriger ses hypothèses (nouvelle version), puis soumettre la fiche au Jury Spécial comme au parcours [[s9]].",
      ),
      {
        type: "highlights",
        items: [
          "La fiche de viabilité prépare la section économique du mémoire et sa soutenance devant le Jury Spécial.",
          "Seul le titulaire de la candidature peut y rattacher une fiche ; l'encadrement lit et commente, sans jamais modifier.",
          "Étudiants et chercheurs disposent du même calculateur (/etudiant/viabilite, /chercheur/viabilite).",
        ],
      },
    ],
  },
  {
    key: "s12",
    title: "Parcours 11 : paramètres de référence, taux BCC et vérification publique",
    blocks: [
      {
        type: "context",
        who: "L'administrateur (Coordination Générale) et n'importe quel tiers.",
        shows:
          "Le pilotage des calculateurs : dossiers soumis, nouvelle version des paramètres de référence, saisie du taux de change de la BCC ; puis la vérification publique d'un rapport TCO par son empreinte.",
        accounts: ["Administrateur : admin@gcl.cd", "Tiers : aucun compte"],
        duration: "6 minutes (après le parcours [[s9]], qui signe le dossier vérifié).",
      },
      step(
        "Admin",
        "Les dossiers soumis",
        ["Menu « Calculateurs TCO »."],
        "s12-01-admin-tco.png",
        "La Coordination suit les dossiers soumis, en correction ou acceptés, comme le Jury, sans les modifier.",
      ),
      step(
        "Admin",
        "Publier une nouvelle version des paramètres",
        [
          "Menu « Paramètres TCO », « Publier une nouvelle version » (formulaire pré-rempli avec la version active).",
          "Modifiez la valeur voulue (ici la note du facteur f7), saisissez le motif, puis « Publier la version N ».",
        ],
        "s12-02-parametres-nouvelle-version.png",
        "Le formulaire reprend toutes les valeurs : fourchettes des surcoûts d'importation (f1 à f10) et des risques locaux (r1 à r4), avec leur source et leur note, seuil de recevabilité IVP, coefficient de bonification IVP, retenue sur prestataire non-résident, incertitude, taux d'apprentissage et décote de risque. Le motif est obligatoire.",
        520,
      ),
      step(
        "Admin",
        "L'historique des versions",
        ["La page se met à jour."],
        "s12-03-parametres-historique.png",
        "La nouvelle version est active ; l'historique liste chaque version avec sa date, son auteur, son motif et les valeurs modifiées. Les nouveaux calculs l'utilisent ; une version de dossier déjà enregistrée garde les paramètres de son calcul.",
      ),
      step(
        "Admin",
        "Saisir le taux BCC",
        [
          "Menu « Taux de change BCC », cadre « Saisir un taux » : date du taux, valeur (CDF pour 1 USD), note facultative.",
          "« Enregistrer le taux ». Ici, le taux du 11 octobre étant déjà saisi, on enregistre celui du 10 octobre (2 846,35).",
        ],
        "s12-04-taux-saisie.png",
        "Un seul taux saisi par date. Le taux le plus récent sert à convertir les montants saisis en CDF ; il n'intervient jamais dans le calcul lui-même.",
      ),
      step(
        "Admin",
        "L'historique des taux",
        ["La liste se met à jour."],
        "s12-05-taux-historique.png",
        "Le taux en vigueur reste le plus récent (11 octobre, 2 850 CDF) ; le taux du 10 octobre rejoint l'historique : date, valeur, source (« BCC, saisi par l'administration », ou mise à jour automatique si elle est activée), note et date de saisie.",
      ),
      step(
        "Public",
        "Vérifier un rapport TCO",
        ["Scannez le QR code du rapport PDF, ou ouvrez /tco/verification/<empreinte>."],
        "s12-06-verification-authentique.png",
        "« Version enregistrée et signée » : outil, onglet, version, signataire, date et statut du dossier (« Accepté »). Ni les hypothèses ni les résultats ne sont révélés.",
      ),
      step(
        "Public",
        "Une empreinte modifiée",
        ["Modifiez un seul caractère de l'empreinte."],
        "s12-07-verification-inconnue.png",
        "« Aucune version ne correspond » : le document a été modifié, ou l'empreinte mal recopiée.",
      ),
      {
        type: "highlights",
        items: [
          "Les paramètres de référence sont versionnés : chaque calcul indique la version utilisée, et une publication ne réécrit jamais le passé.",
          "Le taux BCC est saisi par la Coordination (une mise à jour automatique peut être activée) et figé dans chaque version.",
          "Tout tiers vérifie l'authenticité d'un rapport TCO sans accéder à son contenu.",
        ],
      },
    ],
  },
  {
    key: "s13",
    part: "PARCOURS : GUICHET INTERNATIONAL",
    title: "Parcours 12 : un détenteur de technologie, de l'inscription à l'appariement",
    blocks: [
      {
        type: "context",
        who: "Une détentrice de technologie étrangère (Rosa Salinas, Química Verde Andina SpA, Chili) et l'administrateur du Programme.",
        shows:
          "Le Guichet international de bout en bout : inscription avec le profil « Détenteur de technologie », accord de confidentialité signé avant tout échange, fiche FE-GCL-BREVET-2026 enregistrée automatiquement puis soumise, examen et rapprochement par l'administration avec un verrou publié, puis lecture du rapport d'appariement.",
        accounts: [
          "Détentrice : r.salinas@quimica-verde.demo.cd (créée pendant le parcours, mot de passe Salinas!2026#Andes)",
          "Administrateur : admin@gcl.cd",
        ],
        duration: "10 minutes (après le parcours [[s7]], dont la problématique est le verrou rapproché).",
      },
      step(
        "Détenteur",
        "S'inscrire comme détenteur de technologie",
        [
          "Page publique « Guichet international » (menu « Le Programme » ou « Participer », « Détenteurs de technologies »), bouton « Présentez votre technologie » : l'inscription s'ouvre avec le profil « Détenteur de technologie » présélectionné (/inscription?profil=detenteur).",
          "Nom, e-mail, téléphone, organisation, type d'organisation, pays, mot de passe.",
          "Cochez « J'accepte les Conditions d'utilisation et la Politique de confidentialité » (case jamais pré-cochée), puis « Créer mon compte ».",
        ],
        "s13-01-inscription.png",
        "Le compte est créé ; le consentement est enregistré avec la version des textes acceptés. Après confirmation de l'adresse, la connexion ouvre l'espace /detenteur.",
        520,
      ),
      step(
        "Détenteur",
        "L'accord de confidentialité est exigé",
        ["Menu « Ma technologie »."],
        "s13-03-accord-requis.png",
        "Aucune fiche ne peut être créée avant la signature de l'accord de confidentialité : le serveur refuse toute fiche sans accord signé, même par un appel direct.",
      ),
      step(
        "Détenteur",
        "Lire et signer l'accord",
        [
          "« Lire et signer l'accord » : le texte complet s'affiche (version 1, mention « projet à valider par la direction » tant que la direction ne l'a pas validé).",
          "Saisissez votre nom complet (il vaut signature), cochez « J'ai lu l'accord de confidentialité et je l'accepte au nom de mon organisation », puis « Signer l'accord ».",
        ],
        "s13-04-accord-signature.png",
        "La signature électronique simple enregistre le nom, la date, l'heure et la version de l'accord.",
        520,
      ),
      step(
        "Détenteur",
        "Accord signé",
        ["La page se met à jour."],
        "s13-05-accord-signe.png",
        "L'accord signé reste consultable dans « Accord de confidentialité » ; la fiche technologie est désormais accessible.",
      ),
      step(
        "Détenteur",
        "Remplir la fiche FE-GCL-BREVET-2026",
        [
          "« Ma technologie », « Présenter ma technologie » : une fiche brouillon est créée.",
          "Titre, description, niveau de maturité (TRL), preuves de maturité, applications, filières, références industrielles, situation du brevet (titre, numéro, pays de protection), conditions de licence et de transfert envisagées ; documents facultatifs.",
          "Chaque champ est enregistré automatiquement (« Brouillon enregistré à ... ») : la fiche peut être reprise plus tard.",
        ],
        "s13-06-fiche-saisie.png",
        "Tant qu'une rubrique obligatoire manque, la liste des rubriques à compléter s'affiche et « Soumettre la fiche » reste inactif.",
        560,
      ),
      step(
        "Détenteur",
        "Soumettre la fiche",
        ["« Soumettre la fiche »."],
        "s13-07-fiche-soumise.png",
        "La fiche reçoit sa référence (BREVET-2026-....) et passe « Soumise » ; elle n'est plus modifiable sauf si l'administration demande des compléments.",
      ),
      step(
        "Admin",
        "Les technologies reçues",
        ["Menu « Technologies (Guichet international) »."],
        "s13-08-admin-technologies.png",
        "Chaque fiche avec son détenteur, son organisation, son statut, sa maturité et le nombre de verrous rapprochés.",
      ),
      step(
        "Admin",
        "Examiner, rapprocher d'un verrou et rédiger le rapport",
        [
          "Ouvrez la fiche. Cadre « Examen » : décision « Mettre en examen » et commentaire transmis au détenteur, puis « Enregistrer ».",
          "Cadre « Appariement avec les verrous » : choisissez le verrou publié (ici la formulation locale d'un réactif de flottation du parcours [[s7]]), rédigez la justification lue par le détenteur, puis « Rapprocher ce verrou ».",
          "Rédigez la synthèse du rapport d'appariement, puis « Publier le rapport d'appariement ».",
        ],
        "s13-09-admin-rapprochement.png",
        "La fiche passe « Appariée ». Le détenteur ne voit les verrous qu'une fois le rapport publié ; un verrou déposé sans le nom de l'entreprise lui apparaît comme « Entreprise confidentielle ».",
        560,
      ),
      step(
        "Détenteur",
        "Le rapport est disponible",
        ["Notification, puis « Ma technologie »."],
        "s13-10-rapport-disponible.png",
        "Un cadre signale le rapport d'appariement publié et mène à sa lecture.",
      ),
      step(
        "Détenteur",
        "Lire le rapport d'appariement",
        ["« Rapport d'appariement »."],
        "s13-11-rapport.png",
        "Synthèse du Programme et, pour chaque verrou compatible, son guichet, l'entreprise (ou « Entreprise confidentielle »), le lieu, le besoin et la raison du rapprochement. Les verrous figurent aussi dans « Verrous compatibles ».",
      ),
      step(
        "Détenteur",
        "La vue d'ensemble à jour",
        ["Menu « Vue d'ensemble »."],
        "s13-12-vue-ensemble.png",
        "Le message d'accueil court annonce les verrous correspondants ; les prochaines étapes sont cochées et l'outil TCO (simulation de production locale, « Outil indicatif ») est proposé.",
      ),
      {
        type: "highlights",
        items: [
          "Aucune information technique n'est échangée avant la signature de l'accord de confidentialité, contrôlée par le serveur.",
          "Le rapprochement entre une technologie et un verrou est fait et justifié par une personne du Programme, jamais automatiquement.",
          "L'identité d'une entreprise qui a publié son verrou sans son nom n'est jamais révélée au détenteur.",
        ],
      },
    ],
  },
];
