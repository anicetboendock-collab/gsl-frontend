/**
 * Assemble le guide utilisateur PDF a partir des captures d'ecran reelles
 * produites par scripts/capture-user-guide-screenshots.ts.
 *
 * Usage : npx tsx scripts/generate-user-guide-pdf.ts
 *
 * Polices standard PDF (Helvetica, Courier) : encodage WinAnsi. Les caracteres
 * hors de cet encodage (≥, ≤, −, →...) sont remplaces par `pdfText()` ; le
 * texte du guide les evite deja.
 */
import PDFDocument from "pdfkit";
import sharp from "sharp";
import { createWriteStream, existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DCL_SECTIONS } from "./guide-content-dcl";
import { REGISTRE_SECTIONS } from "./guide-content-registre";
import { V75_ESPACES, V75_PROFILS, V75_PUBLIC } from "./guide-content-v75";
import { INTEGRATION_ADMIN, INTEGRATION_DOCUMENTS, INTEGRATION_ENCADREMENT, INTEGRATION_PUBLIC } from "./guide-content-integration";
import { LOT13_ADMIN, LOT13_JURYS, LOT13_PUBLIC } from "./guide-content-lot13";
import { LOT14_ADMIN, LOT14_PUBLIC } from "./guide-content-lot14";
import { LOT19_ADMIN, LOT19_DO, LOT19_PUBLIC } from "./guide-content-lot19";
import { LOT23_ADMIN, LOT23_DO, LOT23_DOCUMENTS, LOT23_INGENIEUR, LOT23_INSTITUTION, LOT23_PUBLIC } from "./guide-content-lot23";
import { SCENARIO_SECTIONS, type Actor, type ContextBlock, type HighlightsBlock, type StepBlock } from "./guide-scenarios-content";

const SCREENSHOTS_DIR = join(process.cwd(), "docs", "user-guide", "screenshots");
const OUT_PATH = join(process.cwd(), "docs", "user-guide", "guide-utilisateur-gcl.pdf");

// Charte de la plateforme alignee sur le logo officiel GCL (src/app/globals.css, dossier v3.1) :
// uniquement les couleurs du logo : bleu #0050B8 (bandeaux, titres, en-tetes de tableau), rouge #E80000,
// jaune #F0C000 ; texte en quasi-noir et gris neutres. Aucun bleu nuit.
// Le jaune et le rouge vif ne portent jamais de petit texte sur fond clair.
const BRAND = "#0050B8";
const GOLD = "#F0C000";
const BLUE = "#0050B8";
const FLAME = "#E80000";
const KICKER = "#B80000";
const INK = "#1C1C1C";
const MUTED = "#5C5C5C";
const LINE = "#DCE3EE";
const SOFT = "#EEF3FB";
const LOGO_WHITE = join(process.cwd(), "public", "images", "logo", "gcl-logo-blanc-h320.png");

const LEFT = 60;
const WIDTH = 475;

// --- Contenu -----------------------------------------------------------------------------

type Block =
  | { type: "shot"; file: string; caption: string; body?: string; steps?: string[]; maxHeight?: number }
  | { type: "text"; heading?: string; paragraphs?: string[]; steps?: string[]; bullets?: string[] }
  | { type: "note"; title: string; text: string }
  | { type: "table"; heading?: string; columns: string[]; widths: number[]; rows: string[][] }
  | { type: "diagram"; kind: "mobile" | "ussd" | "grievance" }
  | { type: "pagebreak" }
  | ContextBlock
  | StepBlock
  | HighlightsBlock;

interface Section {
  /** Identifiant stable : les renvois « chapitre {{cle}} » sont numerotes au rendu. */
  key: string;
  /** Intertitre de partie affiche au sommaire avant ce chapitre. */
  part?: string;
  title: string;
  intro?: string;
  blocks: Block[];
}

const shot = (file: string, caption: string, body?: string, steps?: string[], maxHeight?: number): Block => ({
  type: "shot",
  file,
  caption,
  body,
  steps,
  maxHeight,
});

const SECTIONS: Section[] = [
  {
    key: "portail",
    part: "PRISE EN MAIN",
    title: "Le site public",
    intro:
      "Accessible sans compte, le site public présente le Programme, ses 12 guichets sectoriels, ses piliers et un parcours par profil (étudiants et chercheurs, MPME, entreprises donneuses d'ordre, universités, encadreurs et laboratoires, détenteurs de technologies, investisseurs). Il donne accès à l'agenda des événements, au catalogue des verrous publiés, à la page « Transparence et équité », aux ressources à télécharger, aux formulaires publics (chapitre {{formulaires}}), à la vérification des attestations et aux services citoyens du moteur d'arbitrage (chapitre {{citoyens}}). Les ambitions chiffrées y sont présentées comme des projections, sans compteurs ni actualités fictives. Depuis le dossier v3.1, le site porte le logo officiel de Génération Contenu Local et uniquement les couleurs du logo : bandeaux bleu, accents rouge et jaune, texte en gris neutres.",
    blocks: [
      shot("01-accueil.png", "Page d'accueil", "En tête de page, le bandeau de la cellule d'écoute (« Besoin de parler ? », 0999 900 057 sur WhatsApp), puis le menu ; pendant la période de candidature, un bandeau Elle Fournit 2027. Bandeau bleu du logo « Produire ici ce que nous achetons ailleurs. », bloc « À la une » (Elle Fournit 2027 et Santé mentale et bien-être, chapitre {{lot19-accueil}}), puis, en sections numérotées : la loi sur la sous-traitance et le contenu local, un accès par profil (« Vous êtes… »), le fonctionnement du Programme, les 12 guichets sectoriels (liste fixe, affichée une seule fois depuis le 19 novembre 2026), les ambitions à cinq ans (projections) et les actualités, dont chaque article se lit à son adresse /actualites/<titre abrégé>. « Rejoindre le Programme » ouvre l'inscription. En haut à gauche, le logo officiel GCL ramène à l'accueil. Le site, comme les espaces connectés, suit uniquement les couleurs du logo officiel : bandeaux bleu (#0050B8), accents jaune et rouge, texte en gris neutres, titres en Lora."),
      shot("01b-menu-programme.png", "Le menu à listes déroulantes", "Le menu du haut regroupe les pages en trois listes : « Le Programme » (À propos, Guichets sectoriels, Guichet international et, depuis le 23 novembre 2026, sa sous-entrée « Guichet Brevets Clé en Main » (chapitre {{lot23-guichet-brevets}}), Bootcamps, Nos piliers avec Commande ferme, Cash-Flow Direct et IS-Santé GCL, Gouvernance, Transparence et équité avec l'« Index public des Licences Sociales d'Opérer », Méthode du contenu local...), « Participer » (les pages par public : étudiants et chercheurs, MPME, Elle Fournit, entreprises donneuses d'ordre, universités, encadreurs et laboratoires, détenteurs de technologies, investisseurs...) et « Événements » (le mot mène à l'agenda ; la flèche ouvre Campus Tour et Agenda), plus les liens « Elle Fournit » (signalé par un losange jaune), « Appels d'offres » (qui remplace l'ancienne page « Actualités » depuis le 14 novembre 2026) et « Ressources ». La liste « Participer » contient aussi la rubrique « Baromètre citoyen de l'acceptabilité » et ses trois entrées (chapitre {{lot14-barometre}}), « Santé mentale et bien-être » et « Carrières et engagement » (chapitre {{lot19-accueil}}). Sur téléphone, le menu s'ouvre par le bouton à trois traits.", undefined, 300),
      shot("01c-pied-de-page.png", "Le pied de page", "Logo officiel (version blanche), coordonnées du Programme (dont la cellule d'écoute, WhatsApp 24 h/24 : 0999 900 057), puis trois colonnes : « Le Programme » (À propos, Guichets sectoriels, Gouvernance, Transparence et équité, Index public des Licences Sociales d'Opérer, Résultats du Programme, Appels d'offres, Carrières et engagement, Elle Fournit, Ressources), « Participer » (Parcours MPME, Investisseurs, Foi et Prospérité, Agenda, Cellule d'écoute, qui mène à la page /ecoute, Contact) et « Plateforme » (Connexion, Rejoindre le Programme, Vérifier une attestation, Baromètre citoyen de l'acceptabilité). Dernière ligne : mentions légales, politique de confidentialité, conditions d'utilisation, charte de confidentialité des verrous et des technologies, et « Gérer les cookies ».", undefined, 320),
      shot("02-guichets-liste.png", "Les 12 guichets sectoriels", "Chaque guichet correspond à une filière : ce que les entreprises importent aujourd'hui, les sujets de recherche et les disciplines concernées, l'état de l'appel à problématiques. Les guichets GCL-IHGE (infrastructures hydrauliques) et GCL-WASH (eau, assainissement) sont archivés et rattachés respectivement à GCL-GIC (Innovation verte) et GCL-HCRC (santé) ; leurs anciennes adresses redirigent vers le guichet de rattachement. Le guichet GCL-DSEC (Défense, sécurité et ingénierie tactique) est présenté avec ses dispositions particulières."),
      shot("03-guichet-detail.png", "Détail d'un guichet", "Présentation, ce qui est importé aujourd'hui, sujets et disciplines, puis le cadre « Dans ce guichet » et l'appel à problématiques : les verrous publiés par les entreprises (« Se connecter pour proposer son mémoire »)."),
      shot("03c-guichet-tdr.png", "Termes de référence officiels et trois boutons", "Chaque guichet publie ses termes de référence officiels (TDR-GCL-[sigle]-2026, fournis par le Programme). Le cadre « Dans ce guichet » rappelle les trois documents et leur public (termes de référence : tous publics ; appel à candidatures : étudiants et chercheurs ; appel à problématiques : entreprises), suivis de trois boutons : « Télécharger le TDR [sigle] (PDF) », « Appel à candidatures » (inscription d'un étudiant ou d'un chercheur) et « Appel à problématiques » (les verrous du guichet). Pour le guichet GCL-DSEC, les deux appels passent par le formulaire de contact. Les anciens documents de démonstration ont été retirés des guichets.", undefined, 560),
      shot("03b-guichet-dsec.png", "Le guichet GCL-DSEC et ses dispositions particulières", "Visible de tous depuis le dossier des contenus v1.8. Ses sujets sont soumis à des règles de confidentialité et de sécurité renforcées : l'encadré « Dispositions particulières » demande de contacter l'Incubateur Génération Contenu Local ou le Ministère de la Défense nationale avant toute candidature."),
      shot("04-etudiants-chercheurs.png", "Un parcours par profil", "Les pages « Étudiants et chercheurs », « MPME », « Entreprises donneuses d'ordre », « Guichet international » (détenteurs de technologies, version anglaise « International Desk ») et « Investisseurs » expliquent chacune ce que le Programme apporte, qui peut participer, les étapes et les engagements ; chaque bouton mène à l'inscription avec le profil présélectionné, ou au formulaire de contact avec l'objet pré-rempli. Depuis le 13 novembre 2026, la page « Étudiants et chercheurs » précise le public (d'abord le niveau master ; doctorants et post-doctorants éligibles ; moins de 40 ans au dépôt), la composition du Jury Spécial, la maturité de la solution (échelle TRL, grille GCL-TRL-2026-01, Dossier technique d'industrialisation ou DTI) et la bourse de chaque sujet : 20 000 USD (sujet léger), 30 000 USD (moyen) ou 50 000 USD (lourd), versée en cinq tranches de 20 % sur validation des livrables. L'ancienne page « Parcours » redirige vers « Étudiants et chercheurs »."),
      shot("81-parcours-pme.png", "Parcours MPME", "Le parcours en six étapes (diagnostic IVP-MPME, mise à niveau, Attestation GCL, référencement), la place des MPME qui importent aujourd'hui, les engagements réciproques et une foire aux questions. La phrase sur Cash-Flow Direct précise : « Service disponible à partir du 31 décembre 2027 »."),
      shot("82-entreprises.png", "Entreprises donneuses d'ordre", "Ce que la loi change pour les achats, la co-incubation, le dépôt d'un verrou en toute confidentialité (chapitre {{entreprise}}) et le Pack Maturité 2027 (formulaire au chapitre {{formulaires}})."),
      shot("78-guichet-international.png", "Guichet international : transfert de technologie", "Pour les détenteurs de technologies étrangers (entreprises industrielles, inventeurs, universités) : filières prioritaires, fonctionnement du transfert sous licence, engagements de confidentialité. « Présentez votre technologie » ouvre l'inscription « Détenteur de technologie » (chapitre {{detenteur}}, parcours [[s13]]). Plus bas, la section « Guichet Co-Research & Tech Transfer » présente le binôme d'innovation (capture suivante)."),
      shot("cr-01-guichet-international-co-research.png", "Guichet international : la section Co-Research", "Section « Guichet Co-Research & Tech Transfer » (ancre /guichet-international#co-research, version anglaise « Co-Research & Tech Transfer Desk ») : le « Binôme d'Innovation & Co-Création de MPME Technologiques », qui associe un détenteur de technologie étranger à un jeune chercheur ou diplômé congolais pour créer une MPME de droit congolais. Elle présente l'architecture juridique de l'apport technologique (51 % minimum pour la partie congolaise, 49 % maximum pour le partenaire étranger), le parcours en cinq étapes (sourcing des verrous, appel à candidatures et matching, immersion et co-création, création de la MPME et bourse R&D, passation du contrat de sous-traitance) et le « Welcoming Package » du chercheur étranger. Les montants de bourse sont donnés à titre indicatif. Suivi du binôme sur la plateforme : chapitre {{binome}}.", undefined, 640),
      shot("77-piliers.png", "Nos piliers", "Les sept piliers du Programme ; trois disposent de leur propre page : Commande ferme, Cash-Flow Direct (affacturage) et IS-Santé GCL."),
      shot("80-commande-ferme.png", "Commande ferme", "Exemple de page de pilier : pourquoi une commande ferme, ses deux étapes, le cadre légal et l'IVP opérationnel."),
      shot("79-bootcamps.png", "Bootcamps", "Le Bootcamp de renforcement des capacités et le Bootcamp industriel NMVF, avec le formulaire de candidature NMVF."),
      shot("83-investisseurs.png", "Investisseurs", "Le marché, le modèle de réduction du risque, où investir, et le formulaire de demande de rendez-vous."),
      shot("84-campus-tour.png", "Campus Tour", "Le déroulé d'une étape du Campus Tour dans une université, et le formulaire « Le Campus Tour dans votre université »."),
      shot("86-verrous-publics.png", "Le catalogue public des verrous", "Page /verrous : les problématiques (verrous) publiées par les entreprises, par guichet. Un verrou publié sans le nom de l'entreprise apparaît comme « Entreprise confidentielle »."),
      shot("05-a-propos.png", "À propos du Programme", "Qui sommes-nous, mission, approche, offre (avec l'infographie « L'offre Génération Contenu Local »), cadre et ambitions à cinq ans (projections). La section « Notre histoire » rappelle que le Programme est né de l'expérience de YouthConnekt RDC et qu'il observe une stricte neutralité politique. En fin de page, deux téléchargements directs : le Manifeste (GCL-MAN-2026-01), avec le bouton « Signer le Manifeste » (chapitre {{manifeste}}), et, de nouveau depuis le 23 novembre 2026, la Note technique « Notre modèle économique » (GCL-NT-2026-01), qu'ouvre aussi le lien « Explorer notre modèle économique » (chapitre {{lot23-appels}})."),
      shot("153b-infographie.png", "Les infographies", "Trois infographies du Programme illustrent les pages publiques : « L'offre Génération Contenu Local » (À propos), « Le parcours de l'étudiant-chercheur » (Étudiants et chercheurs) et « Le Parcours MPME » (MPME), en français et en anglais (Guichet international). Elles s'affichent en pleine largeur, jamais recadrées, et sont téléchargeables depuis la page « Ressources ».", undefined, 300),
      shot("153-infographie-mobile.png", "Infographie : version mobile", "Sur un écran de moins de 768 pixels de large (téléphone), le navigateur affiche automatiquement la version verticale de l'infographie, lisible sans zoom (ici le Parcours MPME).", undefined, 420),
      shot("150-transparence.png", "Transparence et équité", "Menu « Le Programme », « Transparence et équité » (aussi en pied de page). Page refondue le 13 novembre 2026 : elle n'affiche plus aucun montant. Elle explique que le Programme ne distribue pas d'argent sur demande, à quoi servent les fonds confiés, comment l'argent est contrôlé, les garanties d'équité, l'encadré « Attention aux escroqueries » avec le lien « Signaler une sollicitation suspecte » (chapitre {{lot13-transparence}}), ce que les donateurs et partenaires peuvent consulter dans leur espace, et comment soutenir le Programme (faire un don, investir dans une MPME, devenir partenaire). Le budget prévisionnel et sa répartition sont réservés aux donateurs, partenaires et autorités dont le compte a été validé par la Coordination Générale (chapitre {{documents-programme}}).", undefined, 600),
      shot("151-universites-laboratoires.png", "Universités, encadreurs et laboratoires", "Menu « Participer » : ce que le Programme apporte aux universités, aux encadreurs (directeurs de mémoire) et aux laboratoires d'accueil, leur rôle dans le Mémoire-projet d'entreprise (accord d'encadrement, avis sur les livrables), la Triade d'Innovation (étudiant-chercheur, encadreur, laboratoire) et la manière de participer (Campus Tour, point de contact, inscription d'un encadreur ou d'un laboratoire). La validation des livrables par l'encadreur conditionne le paiement des tranches de bourse de l'étudiant (chapitre {{suivi}}).", undefined, 600),
      shot("152-ressources.png", "Ressources à télécharger", "Lien « Ressources » du menu : les documents publics du Programme, classés par public, avec leur version, leur format et leur niveau d'accès : « Libre » (téléchargement direct), « Sur demande » (après saisie du nom, de l'organisation et du courriel) ou « Tableau de bord » (dans l'espace connecté du profil concerné, comme les classeurs Excel IVP-MPME et Plan de conformité). Depuis le 6 novembre 2026, la page est une médiathèque : recherche, filtres par rubrique et fiches avec aperçu et résumé (chapitre {{ressources-mediatheque}}) ; un document pas encore publié affiche « À paraître ». On y trouve notamment les termes de référence des 12 guichets, la note méthodologique des calculateurs TCO, le protocole de transparence financière, les infographies et les demandes de documents (Pack Sponsoring 2027, Pack Maturité 2027).", undefined, 600),
      shot("06-gouvernance.png", "Gouvernance et éthique", "Depuis le 19 novembre 2026, la page s'ouvre sur « Le Conseil d'Administration » et « Rencontrer notre équipe » (chapitre {{lot13-gouvernance}}). Plus bas : qui porte le Programme, cadre légal, organisation, Collège des Parrains Institutionnels, Jury Spécial (évaluation indépendante), outils ouverts à la vérification et principes de transparence. L'organisation est celle validée le 13 novembre 2026 : Conseil d'Administration de l'Incubateur, Coordination Générale, puis la Direction administrative et financière et la Direction technologique et numérique, placées sous l'autorité de la Coordination Générale (détail au chapitre {{lot13-gouvernance}})."),
      shot("88-confidentialite.png", "Pages légales", "Mentions légales, Politique de confidentialité et de protection des données, Conditions d'utilisation et Charte de confidentialité des verrous et des technologies, accessibles depuis le pied de page et depuis la case de consentement des formulaires."),
    ],
  },
  {
    key: "compte",
    title: "Créer un compte et se connecter",
    intro:
      "Étudiants, chercheurs, professeurs, experts, entreprises, investisseurs, partenaires, MPME sous-traitantes et donneurs d'ordre créent eux-mêmes leur compte. Les détenteurs de technologies étrangers créent aussi leur compte (Guichet international). Les comptes du régulateur, des auditeurs, des enquêteurs de brigade, des membres du Jury Spécial, des institutions publiques (chapitre {{institutions}}), des responsables des tableaux de bord internes (chapitre {{internes}}) et des fonctions financières (chapitre {{finances}}) sont créés ou attribués par l'administration du programme. Un encadreur ou un centre de recherche invité par un candidat s'inscrit par le lien reçu dans son invitation. Un compte étudiant n'est actif qu'après la vérification de l'identité et du statut d'étudiant (KYU) décrite au chapitre {{kyu}} ; le chercheur n'y est pas soumis.",
    blocks: [
      shot("07-inscription.png", "Formulaire d'inscription", "Le mot de passe doit contenir au moins 12 caractères, avec majuscule, minuscule, chiffre et caractère spécial ; un mot de passe figurant dans une liste de mots de passe compromis est refusé, quel que soit le profil.", [
        "Cliquez sur « Rejoindre le programme » en haut à droite.",
        "Dans « Je suis », choisissez votre profil : il détermine l'espace auquel vous accéderez. « Étudiant » et « Chercheur indépendant » sont deux profils distincts : l'étudiant, inscrit dans une université, fait vérifier son inscription (KYU) ; le chercheur indépendant, sans inscription universitaire active, renseigne son parcours, son institution de rattachement et ses domaines de recherche, sans vérification d'inscription. Pour les profils qui ont une fiche d'enregistrement officielle (étudiant, chercheur indépendant, professeur, laboratoire, entreprise, donneur d'ordre), une ligne sous la liste l'annonce : l'inscription reste légère, la fiche se complète ensuite dans l'espace (chapitre {{fiches}}). Les MPME choisissent « MPME / sous-traitant (évaluation IVP) », les concessionnaires « Donneur d'ordre / concessionnaire (LSO) ».",
        "Saisissez votre nom complet, votre adresse e-mail, éventuellement votre téléphone, puis votre mot de passe. Pour le profil « Étudiant », le formulaire change : e-mail, téléphone mobile, mot de passe et acceptation de la politique de traitement des données, puis le parcours de vérification du chapitre {{kyu}}.",
        "Cochez « J'accepte les Conditions d'utilisation et la Politique de confidentialité » : la case n'est jamais pré-cochée et l'inscription est refusée sans elle ; le consentement est enregistré avec la version des textes acceptés.",
        "Cliquez sur « Créer mon compte » puis confirmez votre adresse à l'aide du lien reçu par e-mail.",
      ]),
      {
        type: "note",
        title: "Profil présélectionné",
        text: "Les boutons du site public ouvrent l'inscription avec le bon profil : /inscription?profil=etudiant, chercheur, chercheur-independant, encadreur, pme, donneur-ordre, donneur-ordres, detenteur ou laboratoire. Le profil « Détenteur de technologie » demande en plus l'organisation, son type et le pays (chapitre {{detenteur}}).",
      },
      shot("fe-01-inscription-chercheur-independant.png", "Inscription légère, fiche annoncée", "Exemple du lien « Chercheurs indépendants » (/inscription?profil=chercheur-independant) : profil « Chercheur indépendant » présélectionné et rappel « Après la création de votre compte, vous compléterez votre fiche d'enregistrement FE-GCL-ETUDIANT-2026 dans votre espace ». Pour un étudiant, la fiche se complète une fois son inscription vérifiée (KYU).", undefined, 520),
      shot("s1-20-centre-inscription-invitation.png", "S'inscrire par une invitation", "Un candidat peut désigner un encadreur ou un centre de recherche absent de la plateforme : la personne invitée reçoit un e-mail avec un lien /inscription?invitation=... valable 30 jours et utilisable une seule fois. Le bandeau rappelle qui l'invite et pour quel mémoire ; le profil (encadreur ou centre de recherche) est imposé et l'adresse doit être celle de l'invitation. Le compte est actif dès sa création : à la connexion, la demande attend dans l'espace (chapitre {{encadrement}}).", undefined, 420),
      shot("89-bandeau-cookies.png", "Le bandeau cookies", "À la première visite, un bandeau en bas de page explique que le site n'utilise que des cookies strictement nécessaires (session, sécurité, langue) et qu'aucun cookie de mesure d'audience n'est déposé sans accord. « Accepter » ou « Refuser » : le choix est conservé six mois, puis redemandé. Tant qu'un choix est enregistré, le bandeau n'est plus affiché.", undefined, 420),
      shot("08-connexion.png", "Formulaire de connexion", "Après 5 tentatives échouées, le compte est automatiquement verrouillé pendant 30 minutes par mesure de sécurité. En cas d'oubli, utilisez « Mot de passe oublié ? ».", [
        "Saisissez votre adresse e-mail et votre mot de passe, puis cliquez sur « Se connecter ».",
        "Si la double authentification est activée, saisissez le code à 6 chiffres de votre application d'authentification.",
        "Vous arrivez directement dans l'espace de votre profil (par exemple /tableau-de-bord/pme pour une MPME).",
      ]),
      shot("156-connexion-code.png", "Le code de double authentification", "Pour un compte à double authentification (obligatoire pour les tableaux de bord internes, les fonctions financières et l'espace de transparence des partenaires), le formulaire demande, après le mot de passe, le « code à 6 chiffres » affiché par l'application d'authentification. Un code ne sert qu'une fois : s'il vient d'être utilisé, attendez le suivant (il change toutes les 30 secondes). Réglage de l'application : chapitre {{internes}}.", undefined, 420),
      shot("155-inscription-institution-avis.png", "Institutions : pas d'inscription libre", "Les comptes des institutions publiques (ministères, régulateurs, organismes et entreprises publics) sont ouverts uniquement par l'équipe du Programme, sur invitation nominative (chapitre {{institutions}}). Le lien /inscription?profil=institution affiche cet avis et le bouton « Contacter l'équipe du Programme » ; le profil « Institution » ne figure pas dans la liste « Je suis ».", undefined, 260),
    ],
  },
  {
    key: "documents",
    part: "ESPACES PAR PROFIL",
    title: "Commun à tous les espaces : bienvenue, outils et « Mes documents »",
    intro:
      "Chaque espace (étudiant, chercheur, encadreur, centre de recherche, entreprise, MPME, donneur d'ordre, détenteur de technologie) s'ouvre sur un message de bienvenue et un cadre « Outils », et dispose d'un menu « Mes documents » : documents à consulter, pièces à déposer et documents officiels délivrés par l'Incubateur. Tout tiers peut vérifier un document officiel sur la page publique /verifier.",
    blocks: [
      shot("169-presentation-espace.png", "Le message de présentation de l'espace", "Depuis le dossier v3.1, sept profils reçoivent un message de présentation : étudiants et chercheurs, MPME, professeurs et encadreurs, centres de recherche et laboratoires, entreprises donneuses d'ordre, partenaires financiers et institutions. Il rappelle ce qu'est le Programme et liste ce que contient le tableau de bord. Il s'affiche à la première connexion, au-dessus du message de bienvenue, puis à tout moment par le lien « À propos de mon espace » (ici l'espace d'un partenaire financier). Les partenaires et les institutions n'ont pas de message de bienvenue : seul ce lien subsiste. Les détenteurs de technologies n'ont que leur message de bienvenue.", undefined, 520),
      shot("109-pme-bienvenue.png", "Le message de bienvenue", "À la première connexion, un message complet présente l'espace et les premières actions, avec un ou deux boutons (ici « Compléter ma fiche » et « Lancer mon diagnostic »). La croix le ferme. Aux connexions suivantes, une ligne courte rappelle la prochaine action utile (par exemple une proposition de projets reçue sur un verrou) ; « Revoir le message de bienvenue » réaffiche le message complet.", undefined, 360),
      shot("118-entreprise-tableau-de-bord.png", "Message court et cadre « Outils »", "Exemple de l'espace entreprise : message court en tête, compteurs, cadre « Outils » (ici le calculateur TCO, avec la mention « Outil indicatif, en attente de revue indépendante ») et problématiques récentes.", undefined, 520),
      shot("102-pme-mes-documents.png", "Mes documents : à consulter, à déposer", "Exemple de la MPME. « À consulter » : guides, manuels, grilles et outils du Programme ; un document que la direction n'a pas encore publié affiche « Bientôt disponible ». « À déposer » : les pièces attendues du profil (fiche entreprise, statuts, attestations fiscale et CNSS, états financiers...), chacune avec son format et sa taille maximale.", [
        "Cliquez sur « Déposer » et choisissez le fichier (PDF pour les pièces administratives, PDF ou Word pour les travaux).",
        "La pièce passe « En vérification » ; l'équipe du Programme la valide ou demande une correction motivée (badge « À corriger » et motif en rouge, comme l'attestation fiscale expirée ci-dessus). Vous êtes prévenu dans les deux cas.",
        "« Déposer à nouveau » remplace une pièce à corriger ; l'ancienne version est conservée.",
      ], 600),
      shot("103-chercheur-mes-documents.png", "Mes documents officiels", "Exemple du chercheur. « Mes documents officiels » liste les documents attendus du profil (accusé de réception de candidature, convention tripartite, décision du Jury Spécial, attestations) et ceux déjà délivrés : numéro, date, validité, objet, statut (« Valide » ou « Révoquée » avec son motif), code de vérification, « Télécharger le PDF » et « Vérifier ». Les étudiants et chercheurs disposent aussi des modèles Word D1 (plan de recherche) et, côté laboratoires, D2 (convention d'accueil). Les encadreurs voient en plus les « Travaux de vos étudiants ».", undefined, 600),
      shot("104-verifier-valide.png", "Vérifier un document officiel", "Page publique /verifier (lien « Vérifier une attestation » du pied de page) : saisissez le code de vérification imprimé sur le document, ou scannez son QR code. « Document authentique » affiche le titulaire, l'objet, la date de délivrance, la validité et le statut. Le formulaire reconnaît aussi les numéros des documents de référence du Programme (GCL-NT-2026-01, GCL-MAN-2026-01...) et renvoie alors vers leur fiche de vérification (chapitre {{verification}}).", undefined, 440),
      shot("105-verifier-revoque.png", "Un document révoqué", "Un document révoqué reste vérifiable : la page indique « Document authentique, révoqué ». Un code inconnu signale un document qui n'a pas été délivré par la plateforme.", undefined, 440),
    ],
  },
  {
    key: "fiches",
    title: "Ma fiche d'enregistrement (fiches officielles des profils)",
    intro:
      "Depuis le 28 octobre 2026, l'inscription se limite à l'identité, l'adresse e-mail, le mot de passe et le consentement ; chaque profil complète ensuite, dans son espace, sa fiche d'enregistrement officielle du Programme, menu « Ma fiche d'enregistrement ». La fiche remplace les fiches Word à imprimer : brouillon enregistré automatiquement, pièces jointes, déclarations, signature électronique simple, puis examen par l'administration (« Cadre réservé à GCL ») et décision : Recevable, Ajournée ou Rejetée. Tant que la fiche n'est pas soumise (ou si elle est ajournée), le message court du tableau de bord et l'encart du profil invitent à la compléter.",
    blocks: [
      {
        type: "table",
        heading: "Une fiche par profil",
        columns: ["Fiche", "Qui la remplit", "Où", "N° de dossier"],
        widths: [130, 140, 130, 75],
        rows: [
          ["FE-GCL-ETUDIANT-2026 (étudiant-chercheur ou chercheur indépendant)", "Étudiants (après la vérification KYU) et chercheurs indépendants : même fiche, statut déduit du compte", "/etudiant/fiche-enregistrement, /chercheur/fiche-enregistrement", "FE-ETU-2026-..."],
          ["FE-GCL-ENCADREUR-2026 (encadreur scientifique)", "Professeurs et encadreurs", "/professeur/fiche-enregistrement", "FE-ENC-2026-..."],
          ["FE-GCL-LABORATOIRE-2026 (laboratoire ou centre de recherche)", "Responsable d'un centre de recherche", "/centre-recherche/fiche-enregistrement", "FE-LAB-2026-..."],
          ["FE-GCL-DONNEUR-ORDRES-2026 (entreprise donneuse d'ordres)", "Entreprises et donneurs d'ordre", "/entreprise/fiche-enregistrement, /tableau-de-bord/donneur-ordre/fiche-enregistrement", "FE-DO-2026-..."],
        ],
      },
      shot("fe-02-etudiant-tableau-de-bord.png", "Le rappel du tableau de bord", "Tant que la fiche n'est pas soumise, le message court de l'espace l'annonce (« votre fiche d'enregistrement est complète à … % », avec le pourcentage atteint) avec le bouton « Compléter ma fiche d'enregistrement ». Le menu porte l'entrée « Ma fiche d'enregistrement » dès la première connexion. Exemple : Sarah Kayembe, étudiante (compte de démonstration).", undefined, 420),
      shot("fe-03-etudiant-fiche-haut.png", "La fiche : en-tête et confidentialité", "En tête, le code de la fiche (FE-GCL-ETUDIANT-2026), son titre et son statut (« Brouillon »), puis l'encadré « Confidentialité et utilisation des données ». Le cadre « Votre candidature » donne le N° de dossier (attribué à la soumission), la source de la candidature et le type (« Première soumission » ou « Resoumission après ajournement »).", undefined, 480),
      shot("fe-05-etudiant-progression.png", "Progression et enregistrement automatique", "La barre indique la part des rubriques obligatoires renseignées et leur nombre restant. Chaque modification est enregistrée automatiquement à la sortie du champ (« Brouillon enregistré à » suivi de l'heure) : la fiche peut être complétée en plusieurs fois, depuis n'importe quel appareil.", undefined, 160),
      {
        type: "text",
        heading: "Remplir la fiche",
        steps: [
          "Les rubriques suivent la fiche officielle (pour la fiche étudiant-chercheur : identification, parcours académique, filière, binôme, sujet, intention entrepreneuriale, recommandations, encadrement, coordonnées de versement). Une rubrique marquée d'un astérisque est obligatoire ; certaines ne le deviennent que selon une réponse précédente (par exemple « Préciser » après « Autre »).",
          "Les informations déjà connues de la plateforme (nom, e-mail, téléphone du compte, profil, centre de recherche ; identité vérifiée par le KYU pour un étudiant) s'affichent en lecture seule, avec leur origine : elles se corrigent dans « Mon profil », pas dans la fiche.",
          "Les encadrés « Pourquoi ce champ compte » de la fiche officielle sont repris tels quels. Les coordonnées de versement (numéro de compte ou de mobile money) sont chiffrées.",
          "« 11. Documents à joindre » : « Joindre la pièce » pour chaque rubrique (PDF, JPEG, PNG ou Word, analysés par l'antivirus et chiffrés). Une pièce déjà recueillie par le KYU n'est pas redemandée.",
          "« 12. Déclaration et engagement » : cochez chaque déclaration (jamais pré-cochée), puis saisissez votre nom : il vaut signature électronique ; la date est celle de la soumission.",
          "« Soumettre ma fiche » : si une rubrique manque, la liste des rubriques à compléter s'affiche, chacune avec un lien vers le champ. Une fois soumise, la fiche reçoit son N° de dossier et n'est plus modifiable.",
        ],
      },
      shot("fe-04-etudiant-section-enregistree.png", "Une rubrique de la fiche", "Exemple de la section 1 « Identification personnelle » : statut du candidat déduit du compte (étudiant ou chercheur indépendant, non modifiable), champs repris du compte en lecture seule, puis les champs à saisir (date de naissance, majorité, nationalité, personne à contacter en cas d'urgence...).", undefined, 640),
      shot("fe-06-etudiant-documents.png", "Documents à joindre", "Copie de la carte d'étudiant ou du diplôme, relevé de notes, curriculum vitae, lettre de motivation, lettres de recommandation (et lettre parentale pour un candidat mineur).", undefined, 520),
      shot("fe-07-etudiant-declarations.png", "Déclaration et engagement", "Chaque engagement se coche un à un ; l'autorisation de témoignage est facultative. Le nom saisi vaut signature.", undefined, 520),
      shot("fe-08-etudiant-rubriques-manquantes.png", "Soumission refusée : rubriques à compléter", "« Votre fiche ne peut pas encore être soumise » : la liste, rubrique par rubrique, mène directement à chaque champ manquant.", undefined, 480),
      shot("fe-09-etudiant-fiche-soumise.png", "Fiche soumise", "Statut « Soumise, en cours d'examen » ; le cadre vert rappelle le N° de dossier (ici FE-ETU-2026-000001) et la date de soumission. La fiche se relit en lecture seule (exemple : Grace Kalala).", undefined, 520),
      shot("fe-10-chercheur-fiche-recevable.png", "La décision : Recevable", "Le candidat voit la décision (« Recevabilité : Recevable »), sa date, le message que le Programme lui adresse et, pour la fiche étudiant-chercheur, son « Statut dans le parcours » (jalon J0 à J6). Le reste du Cadre réservé à GCL n'est jamais montré. Il est prévenu par notification à chaque décision. Exemple : Dr. Pascal Kalombo, chercheur indépendant.", undefined, 520),
      shot("fe-13-laboratoire-fiche-ajournee.png", "Fiche ajournée : la reprendre", "Une fiche ajournée affiche le motif transmis par le Programme (ici : l'attestation d'assurance et l'inventaire détaillé des équipements). « Reprendre ma fiche et la soumettre à nouveau » ouvre une nouvelle fiche « Resoumission après ajournement », qui reprend les réponses et les pièces de la précédente (les déclarations et la signature sont à renouveler) et cite le dossier ajourné ; elle reçoit un nouveau N° de dossier à sa soumission. Exemple : un laboratoire de l'UNIKIN (démonstration).", undefined, 520),
      shot("fe-11-encadreur-fiche.png", "Fiche encadreur scientifique", "Espace professeur : affiliation, domaine d'expertise, maîtrise de la méthodologie GCL, expérience et capacité d'encadrement, rôle dans le triple encadrement, conflits d'intérêts, coordonnées de versement des frais d'encadrement. La base de rémunération, encore « à confirmer », est remplacée par le texte fixé par la direction. Exemple : Prof. Albert Mbaya, fiche recevable.", undefined, 480),
      shot("fe-14-donneur-ordres-fiche.png", "Fiche entreprise donneuse d'ordres", "Espace donneur d'ordre (et espace entreprise) : identification et statut (privée, publique, paraétatique), direction et point de contact, secteur, conformité au contenu local, intention de commande, accueil des étudiants-chercheurs, conflits d'intérêts et dispositif anti-prête-nom. Les réponses de la section 1 complètent le profil de l'entreprise. Exemple : Nzuri Cuivre & Cobalt SA, fiche recevable.", undefined, 480),
      shot("fe-12-encadreur-profil-encart.png", "L'encart « Ma fiche d'enregistrement » du profil", "La page « Mon profil » rappelle l'état de la fiche (ici un brouillon « Complète à 15 % ») et propose « Compléter ma fiche d'enregistrement » ou, une fois soumise, « Consulter ma fiche ». Dans « Mes documents », la pièce « Fiche d'identification » ou « Fiche entreprise » est marquée comme fournie par la fiche en ligne.", undefined, 360),
      {
        type: "note",
        title: "Institutions publiques",
        text: "La fiche donneur d'ordres prévoit une case « institution publique », mais l'espace /institution n'a pas encore d'entrée « Ma fiche d'enregistrement » : une institution remplit pour l'instant sa fiche entreprise selon les indications de l'équipe du Programme.",
      },
      shot("fe-20-admin-liste.png", "Administration : les fiches soumises", "Menu « Fiches d'enregistrement » (/admin/fiches-enregistrement) : N° de dossier, candidat ou structure, fiche, domaine, date de soumission et statut. Filtres par fiche et par statut (« Toutes (hors brouillons) » par défaut), recherche par N° de dossier, nom ou e-mail.", undefined, 600),
      shot("fe-22-admin-fiche-detail.png", "Administration : examiner une fiche", "La fiche s'ouvre sur l'identité du candidat, le N° de dossier et le statut, puis le Cadre réservé à GCL et les réponses du candidat, section par section, avec ses pièces jointes (téléchargement).", undefined, 520),
      shot("fe-23-admin-cadre-reserve.png", "Le Cadre réservé à GCL", "Décision interne, jamais visible du candidat (sauf la recevabilité, le message et, pour la fiche étudiant-chercheur, le jalon).", [
        "« Recevabilité » : Recevable, Ajournée ou Rejetée.",
        "« Source de la candidature » : confirmée ou corrigée.",
        "Champs propres à la fiche : pour l'étudiant-chercheur, filière confirmée, binôme, encadreur et parrain assignés, verrou rattaché, jalon J0 à J6 ; pour l'encadreur, domaine, formation GCL, capacité résiduelle, conflit d'intérêts, vigilance mineurs ; pour le laboratoire, visite de site, capacité confirmée, conformité sécurité ; pour le donneur d'ordres, conformité à la Loi 018, habilitation du signataire, Score d'Engagement GCL initial.",
        "« Suite donnée » (interne) et « Message au candidat » (facultatif, transmis avec la décision), puis « Enregistrer la décision » : le candidat est notifié.",
      ], 640),
      shot("fe-24-admin-cadre-historique.png", "Historique des décisions", "Chaque décision ou mise à jour du cadre s'ajoute à l'« Historique des décisions » (date, auteur, recevabilité, suite donnée, message) ; une ligne n'est jamais modifiée. Toutes les écritures sont inscrites au journal d'audit.", undefined, 640),
      shot("fe-21-admin-valeurs-a-confirmer.png", "Valeurs à arrêter par la direction", "Sous la liste : les textes encore « à confirmer » des fiches officielles (base de rémunération des encadreurs, compensation des structures d'accueil). Tant que la direction ne les a pas fixés, le texte par défaut s'affiche, signalé « Valeur par défaut, à confirmer » ; « Enregistrer » publie le texte arrêté dans les fiches.", undefined, 520),
    ],
  },
  {
    key: "etudiant",
    title: "Espace étudiant",
    intro:
      "L'étudiant découvre les problématiques industrielles publiées par les entreprises et les donneurs d'ordre et propose son mémoire ou son projet sur l'une d'elles, ou candidate librement à un guichet ; il remplit le formulaire du guichet, joint ses documents (CV obligatoire), désigne son encadreur et son centre de recherche, puis soumet sa candidature pour évaluation une fois leur accord obtenu. Une fois sa candidature retenue, il suit son projet et sa bourse, versée livrable par livrable, dans le menu « Mon projet et ma bourse » (chapitre {{suivi}}). Un étudiant inscrit depuis la mise en service du KYU n'accède à cet espace qu'une fois son dossier de vérification validé (chapitre {{kyu}}) ; les comptes étudiants plus anciens gardent leur accès.",
    blocks: [
      shot("09-etudiant-tableau-de-bord.png", "Tableau de bord étudiant", "Vue d'ensemble des candidatures déposées, avec leur statut (brouillon, soumise, en revue, validée, rejetée) et, pour chacune, la problématique visée ; le cadre « Suggestions pour votre parcours » (professeur référent, professeurs et guichets suggérés, chapitre {{matching}}) et « Problématiques récentes de vos guichets ». L'entrée « Messages » du menu ouvre la messagerie avec le professeur référent (chapitre {{messagerie}})."),
      shot("12-etudiant-problematiques.png", "Les problématiques publiées", "Menu « Problématiques » : les besoins industriels publiés par les entreprises, filtrables par guichet et par mots-clés (titre, entreprise, compétence). Chaque carte donne l'entreprise, le guichet, un extrait, l'échéance et les compétences recherchées.", [
        "Ouvrez une problématique pour lire la description complète, le défi, les livrables, les compétences et les contraintes.",
        "Cliquez sur « Proposer mon mémoire sur cette problématique » : la candidature s'ouvre pré-remplie, problématique et guichet verrouillés.",
        "« Créer ma candidature » ouvre le brouillon : complétez-le comme une candidature libre.",
      ]),
      shot("s1-11-etudiant-problematique-detail.png", "Détail d'une problématique", "Le bandeau propose de proposer son mémoire ; si une candidature est déjà en cours pour cette problématique, il renvoie vers elle (une seule candidature en cours par problématique).", undefined, 520),
      shot("10-etudiant-choix-guichet.png", "Candidature libre : choix du guichet", "« Nouvelle candidature » sans problématique : sélectionnez le guichet sectoriel correspondant à votre projet ou mémoire. Le lien « Partez d'une problématique publiée » ramène au catalogue."),
      shot("11-etudiant-formulaire-candidature.png", "Détail d'une candidature", "En tête, la problématique visée (ou « Candidature libre »). Le formulaire peut varier d'un guichet à l'autre (formulaire dynamique) ; dans un brouillon, le champ « Problématique d'entreprise visée » permet d'en choisir une parmi celles publiées dans le guichet, ou aucune. Un brouillon peut être enregistré et complété plus tard avant soumission définitive ; une fois évaluée, la candidature affiche son score, le commentaire du guichet et l'encadrement qui l'a acceptée."),
      shot("s1-16-etudiant-demandes-envoyees.png", "L'encadrement du mémoire", "Section « Encadrement » du brouillon. L'étudiant doit obtenir l'accord de son encadreur et du centre de recherche qui accueille son travail avant de pouvoir soumettre ; tant qu'un accord manque, l'encadré jaune en donne la raison et « Soumettre ma candidature » reste inactif. Démonstration complète au chapitre {{s1}}.", [
        "Encadreur : tapez au moins 2 caractères de son nom dans « Rechercher l'encadreur » ; seuls les professeurs inscrits apparaissent, sans leur adresse e-mail. S'il n'est pas inscrit, « Inviter cet encadreur par e-mail » (nom et adresse).",
        "Centre de recherche : recherchez-le par nom, sigle, université ou ville (seuls les centres vérifiés apparaissent), ou « Inviter ce centre par e-mail » (nom, sigle facultatif, e-mail du responsable).",
        "Cliquez sur « Enregistrer le brouillon » : les demandes partent (notification et e-mail ; lien d'inscription pour un invité). Chaque carte affiche « En attente », puis « Accepté » ou « Décliné », avec le commentaire de la personne.",
        "Une demande déclinée : choisissez une autre personne ou un autre centre (« Changer »). Quand les deux accords sont acquis, « Soumettre ma candidature » s'active.",
      ], 440),
      {
        type: "note",
        title: "Calculateur de viabilité",
        text: "Le menu « Calculateur de viabilité » ouvre la fiche de viabilité des étudiants-chercheurs : en quatre étapes, elle vérifie que la solution proposée à l'entreprise peut être achetée, produite, rentable pour l'entreprise et conforme au seuil IVP du Jury Spécial. Rattachée à une candidature, la fiche est lue et commentée par l'encadreur et le centre de recherche (chapitre {{s11}}).",
      },
      shot("13-etudiant-profil.png", "Profil et sécurité du compte", "En tête, l'encart « Ma fiche d'enregistrement » (état de la fiche et lien, chapitre {{fiches}}) ; puis le changement de mot de passe et l'activation de la double authentification (MFA) pour renforcer la sécurité du compte. Le menu de l'espace compte aussi « Mon binôme Co-Research » (chapitre {{binome}}) et « Ma fiche d'enregistrement »."),
    ],
  },
  {
    key: "chercheur",
    title: "Espace chercheur",
    intro:
      "Adresse : /chercheur. Le chercheur (enseignant-chercheur, chercheur d'un centre ou chercheur indépendant) dispose des mêmes services que l'étudiant : problématiques publiées, candidatures, calculateur de viabilité. Retenu, il suit son projet et sa bourse dans « Mon projet et ma bourse » (/chercheur/suivi, chapitre {{suivi}}). Il n'est pas soumis à la vérification d'inscription universitaire (KYU) ; son formulaire de candidature demande son institution, son grade, son diplôme le plus élevé et ses domaines de recherche, à la place de l'université, de la faculté et du niveau d'études. Exemple : Dr. Pascal Kalombo, chercheur du CRH-UNILU (compte de démonstration) ; parcours complet au chapitre {{s8}}. Le chercheur indépendant remplit la même fiche d'enregistrement que l'étudiant (FE-GCL-ETUDIANT-2026, statut « Chercheur indépendant », chapitre {{fiches}}) et peut être le membre congolais d'un binôme Co-Research (chapitre {{binome}}).",
    blocks: [
      shot("67-chercheur-tableau-de-bord.png", "Vue d'ensemble", "Candidatures du chercheur avec leur statut et leur problématique, suggestions pour son parcours (chapitre {{matching}}) et problématiques récentes des guichets. Menu « Messages » : chapitre {{messagerie}}."),
      shot("68-chercheur-profil.png", "Profil chercheur", "Institution de rattachement, centre de recherche (choisi parmi les centres vérifiés), grade ou fonction, diplôme le plus élevé, domaines de recherche, ORCID et années d'expérience facultatifs, présentation. Ces informations sont présentées à l'encadreur et au centre de recherche avec chaque candidature.", [
        "Menu « Mon profil », cadre « Profil chercheur » : complétez les champs, puis « Enregistrer mon profil chercheur ».",
        "Le même écran permet de changer le mot de passe et d'activer la double authentification.",
      ], 480),
      {
        type: "table",
        heading: "Encadrement exigé avant la soumission",
        columns: ["Profil", "Encadreur", "Centre de recherche"],
        widths: [115, 180, 180],
        rows: [
          ["Étudiant", "Obligatoire : son accord est exigé", "Obligatoire : son accord est exigé"],
          ["Chercheur", "Facultatif ; s'il est désigné, son accord est exigé", "Obligatoire : son accord est exigé"],
        ],
      },
      shot("69-chercheur-viabilite.png", "Calculateur de viabilité", "Menu « Calculateur de viabilité » : les fiches du chercheur, avec leur statut et leur version. Exemple de démonstration : une fiche soumise au Jury Spécial, rattachée à la candidature du chercheur. Mode d'emploi au chapitre {{tco}}."),
    ],
  },
  {
    key: "encadrement",
    title: "Encadreurs et centres de recherche",
    intro:
      "Avant qu'un mémoire ne soit soumis au programme, son encadreur (un professeur) et le centre de recherche qui l'accueille acceptent d'y travailler. Le professeur répond dans son espace /professeur, le responsable du centre dans /centre-recherche. Tous deux suivent ensuite les fiches de viabilité rattachées aux mémoires qu'ils encadrent et, une fois le candidat retenu et la convention signée, donnent leur avis sur ses livrables dans « Suivi des boursiers » (chapitre {{suivi}}). Exemples : Prof. Albert Mbaya (UNIKIN) et le Centre de Recherche en Hydrométallurgie de l'UNILU (comptes de démonstration).",
    blocks: [
      shot("70-professeur-tableau-de-bord.png", "Espace professeur", "Vue d'ensemble : nombre de demandes d'encadrement en attente (« Voir les demandes ») et problématiques récentes, autant de sujets à proposer aux étudiants, puis le cadre « Étudiants et chercheurs dans vos domaines » (chapitre {{matching}}). Le menu donne accès aux problématiques publiées, aux demandes d'encadrement, aux messages (chapitre {{messagerie}}), aux dossiers de viabilité et au profil."),
      shot("71-professeur-encadrements.png", "Demandes d'encadrement", "Menu « Demandes d'encadrement » ; le filtre « Afficher » choisit les demandes en attente (par défaut), acceptées, refusées ou toutes. Chaque carte donne le candidat, son profil (étudiant ou chercheur), la problématique ou le guichet et la date de la demande. Une nouvelle demande arrive aussi par notification et par e-mail.", [
        "Ouvrez une demande : sujet du mémoire, motivation, informations du candidat, pièces jointes et état de l'autre accord demandé (encadreur ou centre). L'adresse e-mail du candidat n'est jamais affichée.",
        "Rédigez si besoin un commentaire pour le candidat, puis « Accepter » ou « Décliner ». Le candidat est notifié et voit votre commentaire.",
        "Une fois la candidature soumise, la demande n'est plus modifiable.",
      ], 440),
      shot("s1-19-professeur-reponse.png", "Répondre à une demande", "Exemple du parcours 1 : le Prof. Albert Mbaya accepte d'encadrer le mémoire de Grace Kalala.", undefined, 520),
      shot("72-centre-tableau-de-bord.png", "Espace centre de recherche", "Adresse : /centre-recherche. Le responsable du centre (rôle « Centre de recherche ») répond aux « Demandes d'accueil » exactement comme le professeur, et suit les « Dossiers de viabilité » des mémoires accueillis. Un centre inscrit par invitation reste « en attente de vérification » jusqu'à sa vérification par l'administration (chapitre {{admin}}) ; il peut déjà répondre aux demandes qui lui sont adressées, mais n'apparaît dans la recherche des autres candidats qu'une fois vérifié."),
      shot("73-centre-profil.png", "Profil du centre", "Nom, sigle, e-mail de contact, ville, province, présentation et axes de recherche, puis les membres habilités à répondre aux demandes. Le nom d'un centre vérifié n'est plus modifiable que par l'administration.", undefined, 460),
      shot("s11-04-professeur-fiches.png", "Dossiers de viabilité des mémoires encadrés", "Menu « Dossiers de viabilité » (professeur ou centre) : les fiches rattachées à une candidature dont la demande d'encadrement ou d'accueil a été acceptée, même encore en brouillon. L'encadrement les lit et les commente dans l'onglet « Échanges » (chapitre {{s11}}) ; il ne les modifie jamais."),
    ],
  },
  {
    key: "entreprise",
    title: "Espace entreprise",
    intro:
      "Une entreprise publie une problématique industrielle rattachée à un guichet ; après validation par l'équipe du programme, elle devient visible aux étudiants, aux chercheurs, aux professeurs, aux investisseurs et sur la page publique du guichet. Les candidats proposent leur mémoire dessus ; l'entreprise découvre ceux que le programme a retenus. Quand elle finance le projet d'un candidat retenu, elle en suit les livrables et donne l'avis du tuteur industriel dans « Projets financés » (chapitre {{suivi}}). Elle dispose aussi du calculateur TCO des donneurs d'ordre (chapitre {{tco}}).",
    blocks: [
      shot("14-entreprise-tableau-de-bord.png", "Tableau de bord entreprise", "Liste des problématiques publiées par l'entreprise et leur statut de modération."),
      shot("15-entreprise-nouvelle-problematique.png", "Publier une nouvelle problématique", "Guichet, titre, description du défi, compétences requises, budget indicatif, échéance et niveau de confidentialité. Seule une problématique « Publique » peut recevoir des candidatures d'étudiants."),
      shot("s1-30-entreprise-candidats-retenus.png", "Candidats retenus", "Dans le détail d'une problématique, la section « Candidats retenus » liste les étudiants dont la candidature, rattachée à cette problématique, a été validée par le programme : nom, université, faculté, filière, niveau, lettre de motivation et date de validation. Tant qu'aucun n'est retenu, la section l'explique. Chaque nouveau candidat retenu déclenche la notification « Un candidat retenu pour votre problématique » (cloche et e-mail).", [
        "Les candidatures encore en cours d'examen, incomplètes ou rejetées n'apparaissent jamais.",
        "Documents, coordonnées, score et commentaire du programme ne sont pas communiqués : la mise en relation passe par l'équipe du programme.",
      ]),
      shot("117-entreprise-verrou-anonyme.png", "Publier un verrou sans le nom de l'entreprise", "Case « Publier sans le nom de l'entreprise » du formulaire de dépôt, non cochée par défaut. Le verrou apparaît alors comme « Entreprise confidentielle » dans les catalogues (site public, espaces des candidats, détenteurs de technologies). L'identité reste déclarée au Programme : elle n'est communiquée qu'à l'encadreur et au centre de recherche d'un candidat retenu, après signature d'un engagement de confidentialité, et chaque consultation est enregistrée.", undefined, 200),
      shot("118b-entreprise-problematiques.png", "Mes problématiques", "Menu « Mes problématiques » : chaque verrou avec son statut ; le badge « Publié sans le nom » signale un verrou anonyme. Ce choix peut être modifié sur la page du verrou."),
      shot("75-entreprise-tco.png", "Calculateur TCO de l'entreprise", "Menu « Calculateur TCO » : le même calculateur que celui des donneurs d'ordre (onglets Équipement, Intrant ou fourniture récurrente, Service ou consultance), pour comparer le coût complet de plusieurs offres avant un achat. Mode d'emploi au chapitre {{tco}}."),
    ],
  },
  {
    key: "investisseur",
    title: "Espace investisseur",
    intro: "L'investisseur consulte les problématiques publiées comme vitrine d'opportunités du programme.",
    blocks: [
      shot("16-investisseur-tableau-de-bord.png", "Tableau de bord investisseur", "Dernières problématiques publiées par les entreprises ; le module « opportunités d'investissement » (catalogue des MPME) est annoncé. La rubrique « Documents du Programme » du menu : chapitre {{documents-programme}}."),
      shot("17-investisseur-opportunites.png", "Problématiques publiées", "Liste des problématiques industrielles validées et publiées, consultables librement."),
    ],
  },
  {
    key: "partenaire",
    title: "Espace partenaire",
    intro:
      "Le partenaire suit les indicateurs agrégés du programme (pipeline de candidatures, MPME créées, emplois générés, financement mobilisé). Un partenaire financier rattaché à une convention de financement dispose en plus du « Réseau de transparence » : le suivi de ses propres fonds, décrit au chapitre {{transparence}}.",
    blocks: [
      shot("18-partenaire-tableau-de-bord.png", "Tableau de bord des indicateurs", "Lien « À propos de mon espace » (message de présentation du chapitre {{documents}}), puis la synthèse chiffrée de l'avancement du programme, avec la répartition des projets par guichet. La rubrique « Documents du Programme » du menu : chapitre {{documents-programme}}."),
    ],
  },
  {
    key: "detenteur",
    title: "Espace détenteur de technologie (Guichet international)",
    intro:
      "Adresse : /detenteur. Une entreprise, un inventeur ou une université étrangère présente une technologie, un procédé ou un brevet en vue de son exploitation en RDC, sous licence, par une entreprise congolaise. Aucun échange technique n'a lieu avant la signature d'un accord de confidentialité. Exemple : Ana Quispe, Laser Andes SAC (compte de démonstration detenteur@technologie.demo.cd) ; parcours complet au chapitre {{s13}}.",
    blocks: [
      shot("115-detenteur-vue-ensemble.png", "Vue d'ensemble", "Message court, prochaines étapes cochées au fil de l'avancement (profil, accord de confidentialité, fiche, verrous), état de la fiche (« Appariée », 1 verrou compatible) et outil TCO de simulation de production locale (indicatif). Menus : Mon profil, Accord de confidentialité, Ma technologie, Verrous compatibles, Mon binôme Co-Research (chapitre {{binome}}), Calculateur TCO, Mes documents.", undefined, 480),
      {
        type: "text",
        heading: "Les étapes",
        steps: [
          "« Mon profil » : organisation, type, pays, site, fonction et présentation.",
          "« Accord de confidentialité » : lisez l'accord, saisissez votre nom (il vaut signature) et acceptez-le au nom de votre organisation. Sans accord signé, aucune fiche ne peut être créée.",
          "« Ma technologie », « Présenter ma technologie » : fiche FE-GCL-BREVET-2026 (description, maturité TRL et preuves, applications, filières, références industrielles, brevet, conditions de licence et de transfert, documents). Le brouillon s'enregistre automatiquement ; « Soumettre la fiche » est actif quand toutes les rubriques obligatoires sont remplies.",
          "L'administration examine la fiche (« En cours d'examen », compléments demandés ou non retenue), puis la rapproche manuellement d'un ou plusieurs verrous publiés et publie un rapport d'appariement.",
          "« Verrous compatibles » et « Rapport d'appariement » : les besoins des entreprises congolaises rapprochés de votre technologie, avec la justification. Un verrou anonyme apparaît comme « Entreprise confidentielle ».",
        ],
      },
      shot("115b-detenteur-fiche.png", "La fiche soumise et la proposition de licence", "Une fiche soumise se relit en lecture seule, avec sa référence, l'accord de confidentialité signé, l'historique des décisions de l'administration et, le cas échéant, la proposition de conditions de licence (type, territoire, durée, redevances, assistance, formation).", undefined, 560),
      shot("115c-detenteur-rapport.png", "Le rapport d'appariement", "Synthèse rédigée par le Programme et verrous compatibles, chacun avec son guichet, son entreprise, son lieu, le besoin et la raison du rapprochement.", undefined, 520),
      shot("116-admin-technologies.png", "Côté administration : les technologies reçues", "Menu « Technologies (Guichet international) » : fiches reçues avec leur statut ; la fiche ouvre l'examen (décision et commentaire transmis au détenteur), l'appariement avec les verrous publiés (justification obligatoire) et la publication du rapport. Le menu « Accord de confidentialité » publie le texte de l'accord et liste les signatures.", undefined, 440),
    ],
  },
  {
    key: "binome",
    title: "Binôme Co-Research (Guichet international)",
    intro:
      "Le Guichet Co-Research & Tech Transfer, rattaché au Guichet international, associe un détenteur de technologie étranger (chercheur, titulaire de brevet) à un jeune chercheur ou diplômé congolais (compte étudiant ou chercheur) pour créer ensemble une MPME de droit congolais qualifiée pour la sous-traitance. Le binôme est constitué et suivi par l'administration ; ses deux membres le consultent en lecture seule dans « Mon binôme Co-Research ». Démonstration : Ana Quispe, Laser Andes SAC (detenteur@technologie.demo.cd), et Grâce Mbuyi, jeune chercheuse fictive (binome.chercheur@recherche.demo.cd), binôme COR-2026-0001 à l'étape 3.",
    blocks: [
      {
        type: "table",
        heading: "Les cinq étapes et la condition de chaque passage",
        columns: ["Étape", "Pour passer à la suivante"],
        widths: [170, 305],
        rows: [
          ["1. Sourcing des verrous", "Technologie appariée (rapport publié) et verrou choisi : le binôme est constitué directement à l'étape 2"],
          ["2. Appel à candidatures international & matching", "Engagement de confidentialité signé par le membre congolais ; lieu et date de début de l'immersion"],
          ["3. Immersion & co-création", "Mémoire d'entreprise appliqué titré et remis ; capital conforme (51 % / 49 %), gouvernance, mode d'apport ; plan de compagnonnage (12 à 24 mois) avec au moins un jalon"],
          ["4. Création de la MPME & bourse R&D", "Dénomination, RCCM, NIF, numéro ARSP, date d'immatriculation ; bourse de R&D octroyée"],
          ["5. Passation du contrat de sous-traitance", "Donneur d'ordres signataire, référence et date de signature du contrat : le parcours est alors achevé"],
        ],
      },
      shot("cr-10-admin-binomes.png", "Administration : les binômes", "Menu « Binômes Co-Research » (/admin/technologies/binomes) : chaque binôme avec sa référence (COR-2026-0001), ses membres, sa technologie, son étape et son état.", [
        "« Constituer un binôme » : choisissez la technologie appariée, l'un de ses verrous, puis le membre congolais (recherche par nom ou e-mail, au moins 2 caractères ; un membre ne mène qu'un binôme à la fois) et les motifs de la sélection (internes). Le détenteur doit avoir signé l'accord de confidentialité en vigueur.",
        "« Bornes de la bourse de R&D » : 2 500 à 10 000 USD selon la note de présentation, « À confirmer par la direction » tant que la case « Bornes confirmées par la direction » n'est pas cochée.",
      ], 520),
      shot("cr-11-admin-binome-etapes.png", "La fiche d'un binôme", "Frise des cinq étapes (l'étape en cours en bleu), puis le cadre de passage : « Avant de passer à l'étape suivante » liste ce qui manque ; « Passer à l'étape suivante » reste inactif tant que la liste n'est pas vide. Un message aux deux membres est facultatif pour avancer, obligatoire pour « Arrêter le parcours ». Chaque passage est inscrit à l'historique et notifié aux deux membres.", undefined, 520),
      shot("cr-12-admin-capital-51-49.png", "Capital et gouvernance : la règle des 51 / 49", "Parts du membre congolais, d'un copropriétaire congolais éventuel (Incubateur ou Fonds R&D) et du chercheur étranger. La règle est vérifiée pendant la saisie : part congolaise de 51 % au moins, part étrangère de 49 % au plus, total de 100 %. Ici, 40 % + 10 % face à 50 % : les deux messages rouges s'affichent et « Enregistrer la répartition » reste inactif. Gouvernance (direction générale congolaise, direction technique étrangère, ou les deux) et apport de la technologie (licence exclusive ou apport en industrie dans la limite des 49 %).", undefined, 600),
      shot("cr-13-admin-compagnonnage.png", "Plan de compagnonnage technique", "Durée (12 à 24 mois), date de début, objectifs du transfert de compétences, puis les jalons datés en mois (prévu, en cours, atteint, abandonné) ; « Ajouter » crée un jalon.", undefined, 560),
      shot("cr-14-admin-bourse.png", "Bourse de R&D", "État (non instruite, proposée, octroyée, versée), montant dans les bornes en vigueur, référence et dates. La bourse est seulement enregistrée ici : son paiement suit le circuit financier du Programme. Les cadres « Création de la MPME » et « Contrat de sous-traitance » enregistrent de même l'immatriculation et le contrat (l'escompte du bon à payer relève de Cash-Flow Direct).", undefined, 420),
      shot("cr-15-admin-welcoming-package.png", "Welcoming Package", "Accompagnement du chercheur étranger : prise en charge de la mobilité, facilitation administrative et visas, accès privilégié au financement ; un état et une note de suivi pour chacun (suivi interne, sans échange avec des services externes).", undefined, 420),
      shot("cr-02-detenteur-binome.png", "Le détenteur : « Mon binôme Co-Research »", "Espace détenteur, menu « Mon binôme Co-Research » : référence, étape en cours sur la frise, le binôme (membre congolais, verrou d'origine, technologie), l'immersion, le capital et la gouvernance, le plan de compagnonnage, la MPME et la bourse, le contrat, le Welcoming Package et l'historique. Lecture seule : tout est saisi par l'administration.", undefined, 560),
      shot("cr-04-membre-binome.png", "Le membre congolais : la même page", "Espace chercheur ou étudiant, menu « Mon binôme Co-Research ». Avant toute information sur la technologie, le membre signe un engagement de confidentialité (nom saisi). Il ne voit qu'un résumé de la technologie (titre, maturité, filières, situation du brevet), jamais sa description, ses pièces ni ses conditions de licence ; un verrou anonyme reste « Entreprise confidentielle ».", undefined, 560),
      shot("cr-05-membre-capital-plan.png", "Capital et gouvernance vus par les membres", "La répartition du capital (barre colorée), la gouvernance, l'apport de la technologie et ses précisions.", undefined, 360),
      shot("cr-06-membre-welcoming-package.png", "Le Welcoming Package vu par les membres", "Chaque volet avec son état (Accordé, En cours, À engager) et la note de suivi.", undefined, 420),
    ],
  },
  {
    key: "institutions",
    title: "Espace institution publique",
    intro:
      "Adresse : /institution. Ministères, régulateurs, organismes et entreprises publics déposent leurs propres verrous (les produits, services ou problèmes techniques qu'ils achètent aujourd'hui à l'étranger) et suivent les indicateurs nationaux du Programme, toujours en données agrégées. Les comptes sont ouverts uniquement par l'administration, sur invitation nominative (décision de la direction du 25 octobre 2026) : il n'y a pas d'inscription libre. Exemples : le Ministère de l'Industrie (démonstration), invité pour ce guide, et le compte de démonstration institution@ministere.demo.cd.",
    blocks: [
      shot("160-admin-institutions-invitation.png", "L'administration invite l'institution", "Back-office, menu « Institutions » (/admin/institutions).", [
        "Saisissez le nom de l'institution, le nom et la fonction de la personne de contact, et son adresse e-mail.",
        "« Envoyer l'invitation » : la personne reçoit un lien d'inscription nominatif, valable 30 jours et utilisable une seule fois.",
      ], 360),
      shot("161-admin-institutions.png", "Invitations et comptes « Institutions »", "Chaque invitation affiche son statut (en attente, acceptée, expirée, révoquée). « Renvoyer » émet un nouveau lien de 30 jours (l'ancien cesse de fonctionner) ; « Révoquer » annule l'invitation. En bas, les comptes « Institutions » existants, avec un lien vers leur fiche dans « Utilisateurs ». Toutes ces actions sont inscrites au journal d'audit.", undefined, 560),
      shot("163-institution-inscription.png", "La personne invitée s'inscrit par le lien", "Le bandeau rappelle l'institution qui est invitée. Le profil « Institution » est imposé, le nom de l'institution et celui du contact sont pré-remplis (corrigeables).", [
        "Saisissez l'adresse e-mail de l'invitation, le téléphone et un mot de passe (12 caractères au moins).",
        "Cochez l'acceptation des Conditions d'utilisation et de la Politique de confidentialité (jamais pré-cochée), puis « Créer mon compte » : le compte est actif d'emblée.",
        "Si l'adresse a déjà un compte sur la plateforme, connectez-vous puis acceptez l'invitation : le profil « Institution » est ajouté au compte.",
      ], 520),
      shot("164-institution-bienvenue.png", "Le message de présentation", "À la première connexion, le message de présentation des institutions (« Montrer l'exemple : confier nos besoins à notre jeunesse ») liste ce que contient l'espace. Il reste accessible par « À propos de mon espace ».", undefined, 480),
      shot("165-institution-vue-ensemble.png", "Vue d'ensemble", "Le suivi de vos verrous en nombres (propositions reçues, projets de recherche en cours, solutions validées) et les principaux indicateurs nationaux. Menus : Vue d'ensemble, Mes verrous, Déposer un verrou, Indicateurs nationaux, Mes documents, Mon profil.", undefined, 520),
      shot("166c-institution-nouveau-verrou.png", "Déposer un verrou « institution publique »", "Même formulaire que celui des entreprises (guichet, titre, description, défi, compétences, livrables...). La mention « Institution publique » est cochée d'office et ne se retire pas : le verrou porte ce badge dans les catalogues. Pour les achats publics, l'attribution des marchés reste soumise aux procédures prévues par la législation sur les marchés publics.", undefined, 520),
      shot("166-institution-verrous.png", "Mes verrous", "Chaque verrou déposé, avec son statut de modération et le badge « Institution publique ». Le détail d'un verrou n'affiche que des nombres (propositions, projets en cours, solutions validées), jamais l'identité des candidats.", undefined, 420),
      shot("167-institution-indicateurs.png", "Indicateurs nationaux, en données agrégées", "Projets de recherche, MPME accompagnées (et leur classe IVP-MPME), emplois et verrous, par guichet, par province et par université. Le guichet à dispositions particulières (GCL-DSEC) en est exclu. Pour protéger les personnes, une case qui ne compte qu'un ou deux éléments est masquée et affiche « < 3 ». Les contrats de sous-traitance ne sont pas encore enregistrés par la plateforme : l'indicateur affiche « - » (« Indicateur en cours de constitution »).", undefined, 600),
      shot("168-institution-documents.png", "Mes documents", "Les pièces utiles au dépôt de verrous (celles du donneur d'ordre), les rapports d'activité du Programme (« Bientôt disponible » tant qu'ils ne sont pas publiés) et un lien vers les indicateurs.", undefined, 480),
    ],
  },
  {
    key: "admin",
    title: "Back-office administrateur",
    intro:
      "L'administrateur gère les guichets, modère les candidatures et problématiques, administre les comptes utilisateurs et les centres de recherche, et consulte le journal d'audit. Le suivi des formulaires publics, de l'agenda et des documents fait l'objet du chapitre {{formulaires}}, les technologies du Guichet international du chapitre {{detenteur}}, le paramétrage du moteur d'arbitrage du chapitre {{adminarb}} celui des calculateurs TCO du chapitre {{tco}} le suivi des boursiers (bourse payée par livrable) du chapitre {{suivi}}, les invitations des institutions du chapitre {{institutions}}, l'examen des fiches d'enregistrement des profils du chapitre {{fiches}}, les fiches Contributeur santé et Partenaire/Sponsor du chapitre {{soutiens}} et les binômes Co-Research du chapitre {{binome}}. L'administrateur a accès aux trois tableaux de bord internes (chapitre {{internes}}) ; il gère les accès financiers mais n'a aucun droit de saisie, de validation ni de paiement (chapitre {{finances}}).",
    blocks: [
      shot("19-admin-tableau-de-bord.png", "Tableau de bord administrateur", "Indicateurs globaux du programme, répartition des projets par guichet et accès rapides : boursiers en cours (suivi des livrables, avec le nombre de livrables à évaluer et de tranches à verser, chapitre {{suivi}}), candidatures et problématiques à réviser."),
      shot("20-admin-guichets.png", "Gestion des guichets sectoriels", "Création, modification et activation/désactivation des 12 guichets, sans nécessiter de déploiement technique. Sur la fiche d'un guichet, l'administrateur édite aussi son contenu public (ce qui est importé, sujets, disciplines, dispositions particulières, état de l'appel) et téléverse ses termes de référence. Les guichets archivés (GCL-IHGE, GCL-WASH) restent consultables."),
      shot("20b-admin-guichet-ressources.png", "Ressources téléchargeables d'un guichet", "Sur la fiche d'un guichet (cliquez sur son nom dans « Guichets »), la section « Ressources téléchargeables » gère les documents proposés au public sur la page du guichet : termes de référence, guides, modèles. Chaque ressource indique son type, sa taille et sa disponibilité (« Téléchargeable par le public », « Analyse antivirale en cours » ou « Non public »).", [
        "Ajouter : saisissez le titre affiché, choisissez le fichier (PDF, Word, Excel, PowerPoint ou image ; 50 Mo au plus), puis « Ajouter la ressource ». Le fichier est publié en confidentialité publique : n'y déposez aucun document interne.",
        "Le lien de téléchargement apparaît sur la page publique dès la fin de l'analyse antivirale.",
        "Retirer : « Retirer » puis « Confirmer le retrait ». La ressource disparaît de la page publique ; le fichier reste conservé pour la traçabilité et le retrait est inscrit au journal d'audit.",
        "Les ressources créées par le jeu de démonstration portent la mention « (document de démonstration) » : remplacez-les par les documents officiels.",
      ]),
      shot("21-admin-candidatures.png", "Modération des candidatures", "File des candidatures soumises en attente d'évaluation ; la colonne « Problématique » indique celle que vise le candidat (lien vers la problématique) ou « Candidature libre ». Valider une candidature rattachée à une problématique prévient l'entreprise porteuse, qui voit alors l'étudiant dans ses « Candidats retenus »."),
      shot("22-admin-problematiques.png", "Modération des problématiques", "File des problématiques industrielles soumises par les entreprises, en attente de publication."),
      shot("23-admin-utilisateurs.png", "Gestion des utilisateurs", "Recherche, filtrage, changement de statut (actif/verrouillé/désactivé) et attribution de rôles, y compris les rôles du moteur d'arbitrage (régulateur, auditeur, enquêteur de brigade), celui de membre du Jury Spécial des calculateurs TCO et ceux des tableaux de bord internes (responsables du suivi du Mémoire-projet, du Parcours MPME et des jurys), qui ne s'obtiennent jamais par inscription. Un compte interne doit activer la double authentification avant d'ouvrir son espace."),
      shot("76-admin-centres-recherche.png", "Centres de recherche", "Menu « Centres de recherche » : les centres proposés aux candidats. Un centre créé par l'administration est vérifié d'emblée ; un centre inscrit par invitation reste « À vérifier » jusqu'à ce que l'administrateur clique « Vérifier » (exemple au chapitre {{s1}}).", [
        "« Ajouter un centre vérifié » : nom, sigle, université (ou centre indépendant), ville, province et responsable. Le responsable est rattaché au centre s'il a déjà un compte ; sinon il reçoit une invitation par e-mail.",
        "Le filtre « Statut » isole les centres « À vérifier » ; chaque ligne indique le nombre de membres et de demandes reçues.",
        "« Vérifier » rend le centre sélectionnable par tous les candidats ; « Retirer la vérification » le remet « À vérifier ».",
      ], 480),
      shot("162-admin-acces-financiers.png", "Accès financiers", "Menu « Accès financiers » (/admin/acces-financiers) : l'administrateur attribue ou retire les rôles financiers (gestionnaire financier, chef de projet, validateur, coordonnateur, auditeur financier). Comme toute page financière, elle exige la double authentification : tant que le compte administrateur ne l'a pas activée, la page affiche « Double authentification obligatoire » et le bouton « Activer la double authentification » (cas de la capture). Il ne peut lui-même ni saisir, ni valider, ni payer une dépense, même s'il cumule un rôle financier : la séparation des tâches est imposée par la plateforme (chapitre {{finances}}). Les affectations par projet, les membres des partenaires et les fenêtres d'audit sont gérés par la coordination.", undefined, 520),
      shot("24-admin-audit.png", "Journal d'audit", "Historique complet et infalsifiable de toutes les actions sensibles effectuées sur la plateforme (connexions, soumissions, validations, décisions...)."),
    ],
  },
  {
    key: "formulaires",
    title: "Formulaires publics, agenda et documents : le suivi par l'administration",
    intro:
      "Sans compte, le public écrit au Programme, demande une invitation à un événement, s'abonne aux actualités ou à l'agenda et remplit les formulaires des pages publiques (Pack Maturité 2027, demande de présentation, diagnostic, rendez-vous investisseur, présentation du Programme, Campus Tour, ambassadeur, NMVF, partenariat). Chaque envoi exige le consentement (case non pré-cochée), reçoit une référence et un accusé de réception par courriel, et est protégé contre les robots (preuve de travail calculée par le navigateur, champ piège, limite d'envois). Les données sont anonymisées deux ans après le dernier échange. L'administration suit tout depuis le back-office. Les fiches Contributeur santé et Partenaire/Sponsor font l'objet du chapitre {{soutiens}}.",
    blocks: [
      shot("87-contact-formulaire.png", "Le formulaire de contact", "Page /contact (lien « Contact » du pied de page). Les boutons des pages publiques l'ouvrent avec l'objet pré-rempli (par exemple « Signaler un abus », « Signaler un manquement », « Vos données personnelles »).", [
        "Nom et prénom, institution ou entreprise, fonction, courriel, téléphone facultatif.",
        "« Je suis... » et « Objet » : l'objet détermine l'adresse interne qui reçoit le message (table de routage).",
        "Message (5 000 caractères au plus), case « J'accepte la Politique de confidentialité », puis « Envoyer mon message ».",
      ], 600),
      shot("154-contact-partenariats.png", "Contacts nominatifs : partenariats et sponsoring", "Sous le formulaire, deux contacts directs : partenariats et dons (partenariats@generationcontenulocal.cd) et sponsoring des événements (sponsoring@generationcontenulocal.cd). Les pages « Transparence et équité », « Agenda » (« Sponsoriser nos événements ») et « Ressources » y renvoient.", undefined, 300),
      shot("92-contact-envoye.png", "Accusé de réception", "La référence du message (MSG-2026-...) s'affiche ; un accusé de réception est envoyé par courriel et annonce une réponse sous 5 jours ouvrables.", undefined, 260),
      shot("93-formulaire-pack-maturite.png", "Un formulaire de page publique : le Pack Maturité 2027", "Tous les formulaires des pages publiques suivent ce modèle : présentation, champs, consentement, bouton d'envoi, référence FRM-2026-... à la réception. Pour le Pack Maturité, le document est envoyé par courriel dès sa publication par l'administration.", undefined, 600),
      shot("94-newsletter-verifiez.png", "Lettre d'information : double consentement", "« Recevoir les actualités » ou « Recevoir l'agenda par courriel » : après l'inscription, un courriel de confirmation est envoyé ; l'abonnement n'est actif qu'une fois le lien cliqué. Chaque courriel porte un lien de désinscription.", undefined, 420),
      shot("85-agenda.png", "L'agenda des événements", "Page /agenda : événements à venir, filtrables par public et par ville, rendez-vous du Programme et événements passés avec leur compte rendu. Depuis le 13 novembre 2026, les grands rendez-vous programmés (Cap Contenu Local 2027, Bootcamp Elle Fournit 2027, levées de fonds Foi et Prospérité, Conférence nationale du financement participatif de la recherche en santé, Local Content Share Award 2028) y figurent avec leurs dates connues (chapitre {{lot13-agenda}}). Le Campus Tour de Lubumbashi et la Journée fournisseurs du Lualaba de cette capture sont des événements de démonstration.", undefined, 600),
      shot("85b-agenda-evenement.png", "Fiche d'un événement", "Date et heure de Kinshasa, lieu, public, présentation, programme et intervenants confirmés ; « Demander une invitation » ouvre le formulaire de demande pour cet événement. Exemple : l'étape de démonstration du Campus Tour à Lubumbashi.", undefined, 520),
      shot("95-demande-invitation.png", "Demande d'invitation", "Tous les événements se tiennent sur invitation : nom, institution, fonction, courriel et motif. Le Programme examine chaque demande selon le public visé et le nombre de places.", undefined, 560),
      shot("101-admin-evenement-nouveau.png", "Administration : créer un événement", "Menu « Agenda des événements », « Nouvel événement ».", [
        "Intitulé, type de rendez-vous, statut (prévu, en cours, terminé, annulé), début et fin (heure de Kinshasa), ville et lieu.",
        "Publics visés (filtre de l'agenda), public affiché, présentation, programme, intervenants (seuls les intervenants confirmés sont publiés).",
        "Cochez « Publier dans l'agenda public » (date de début obligatoire), puis « Enregistrer ». Un événement passé bascule seul dans les archives ; son compte rendu est publié une fois l'événement passé.",
      ], 600),
      shot("101b-admin-evenements.png", "Administration : la liste des événements", "Chaque événement avec son type, sa date, sa ville, son statut et sa publication ; « Modifier » rouvre le formulaire.", undefined, 480),
      shot("96-admin-messages.png", "Administration : messages de contact", "Menu « Messages de contact » : filtres par objet et par statut, recherche par nom, courriel ou référence. Le détail d'un message donne l'expéditeur, l'objet, le message, l'adresse de routage et l'agent attribué.", [
        "« Répondre par courriel » ouvre la messagerie avec l'adresse de l'expéditeur.",
        "Attribuez le message à un agent, ajoutez des notes internes (« Enregistrer les notes »).",
        "« Marquer en cours », puis « Clore le message » une fois la réponse faite.",
      ], 560),
      shot("97-admin-formulaires.png", "Administration : formulaires publics", "Menu « Formulaires publics » : demandes reçues par les formulaires des pages publiques, filtrables par formulaire et par statut, avec export CSV. Le bouton « Pack Maturité 2027 » publie le document : les demandes en attente le reçoivent alors automatiquement par courriel.", undefined, 420),
      shot("98-admin-abonnements.png", "Administration : abonnements", "Menu « Abonnements » : abonnés aux listes « Actualités » et « Agenda », avec leur statut (en attente de confirmation, confirmé, désinscrit).", undefined, 420),
      shot("99-admin-invitations.png", "Administration : demandes d'invitation", "Menu « Demandes d'invitation », filtrable par événement : « Accepter et envoyer l'invitation » envoie l'invitation par courriel ; une demande peut aussi être refusée.", undefined, 480),
      shot("100-admin-routage.png", "Administration : routage des messages", "Menu « Routage des messages » : l'adresse interne de chaque objet du formulaire de contact et de chaque formulaire public. En attendant la liste communiquée par la direction, tout est routé vers contact@, sauf les questions techniques (support@) et les données personnelles (protection.donnees@).", undefined, 520),
      shot("106-admin-documents-deposes.png", "Administration : pièces déposées", "Menu « Pièces déposées » : les pièces « À déposer » des tableaux de bord, par onglet (à examiner, à corriger, validées). « Valider » ou « Demander une correction » (motif obligatoire) ; le déposant est prévenu.", undefined, 420),
      shot("107-admin-documents-officiels.png", "Administration : documents officiels", "Menu « Documents officiels » : « Délivrer un document » (titulaire, type, intitulé, objet, validité, pièce signée facultative). Chaque document est numéroté, daté, non modifiable et vérifiable sur /verifier. « Révoquer » (motif obligatoire) ne supprime rien : le document reste vérifiable avec la mention « révoqué ». Les accusés de réception de candidature et les rapports TCO acceptés sont délivrés automatiquement.", undefined, 600),
      shot("108-admin-bibliotheque.png", "Administration : bibliothèque du Programme", "Menu « Bibliothèque du Programme » : les documents « À consulter » des tableaux de bord. La liste « Documents attendus » rappelle ceux que la direction doit encore fournir (« Bientôt disponible »). « Ajouter un document » : document attendu ou supplémentaire, intitulé, version, fichier PDF ou Word, espaces concernés, publication immédiate ou non.", undefined, 600),
    ],
  },
  {
    key: "soutiens",
    title: "Contributeurs santé et partenaires/sponsors : fiches publiques et suivi",
    intro:
      "Deux fiches d'enregistrement officielles se remplissent sans compte, depuis le site public : la fiche Contributeur santé (FE-GCL-CONTRIBUTEUR-SANTE-2026, campagne « Soutenir la Santé », bouton « Je contribue » de la page IS-Santé GCL) et la fiche Partenaire et Sponsor (FE-GCL-PARTENAIRE-2026, Collège des Parrains Institutionnels et soutiens, bouton « Devenir partenaire » des pages À propos et Transparence et équité). Elles se remplissent en plusieurs étapes, avec les mêmes protections que les autres formulaires publics (consentement, preuve de travail, limites d'envoi), et reçoivent un N° de dossier. La fiche Contributeur ne comporte aucun paiement : elle enregistre un engagement. L'administration les examine dans un « Cadre réservé à GCL ».",
    blocks: [
      shot("cs-01-formulaire-etape1.png", "Fiche Contributeur santé : étape 1", "Page /formulaires/contribution-sante : encadrés « Confidentialité et utilisation des données » et « À lire avant de contribuer », progression en six étapes (type et identification, montant et modalité, origine des fonds, affectation, transparence, déclaration), source de la contribution, type de contributeur et identification. Le brouillon reste dans l'onglet du navigateur : un rechargement restaure les réponses.", undefined, 640),
      shot("cs-02-montant.png", "Montant et modalité", "Montant déclaré et devise (aucun paiement n'est effectué sur ce formulaire), don ponctuel ou engagement récurrent (avec sa périodicité). Si l'administration a fixé un seuil pour la devise, il est rappelé : un montant égal ou supérieur rend obligatoires les sections 4 (origine des fonds) et 5 (pièce justificative).", undefined, 420),
      shot("cs-03-origine-facultative.png", "Origine des fonds et pièce justificative", "Sous le seuil (ou sans seuil fixé), ces sections sont marquées « Peut être demandé par GCL ». Aucune pièce ne se joint sur le formulaire : si elle est nécessaire, GCL envoie un lien sécurisé et personnel.", undefined, 420),
      shot("cs-04-declarations.png", "Déclarations et validation", "Après l'affectation souhaitée (par exemple la lutte antipaludique) et les choix de transparence (rapport périodique, attestation de don, mention sur une liste publique), trois déclarations à cocher une à une (jamais pré-cochées), le nom qui vaut validation électronique, la date et l'acceptation des conditions, puis « Enregistrer ma contribution ».", undefined, 420),
      shot("cs-05-enregistree.png", "Contribution enregistrée", "La référence du dossier (FE-SANTE-2026-...) s'affiche ; un accusé de réception est envoyé par courriel. Le message rappelle que l'Incubateur ne demande jamais de verser de l'argent sur un compte personnel.", undefined, 300),
      shot("ps-01-formulaire-etape1.png", "Fiche Partenaire et Sponsor", "Page /formulaires/partenaire-sponsor : source de la candidature, type de partenaire (personne physique, entreprise ou institution, fondation, organisation internationale...) et identification, puis la nature du soutien, le niveau d'engagement, la valeur du soutien, les contreparties, la déclaration d'intégrité et les conflits d'intérêts, les coordonnées de versement et les déclarations.", undefined, 640),
      shot("ps-02-nature-niveau.png", "Nature du soutien et niveau d'engagement", "Soutien financier, en nature, de réseau ou de visibilité, caution morale (siège au Collège des Parrains) ou combinaison ; niveau d'engagement (membre du Collège, sponsor ponctuel, partenaire technique récurrent) et durée envisagée.", undefined, 520),
      shot("ps-03-coordonnees-versement.png", "Coordonnées de versement", "Demandées seulement pour un soutien financier. Le numéro de compte et la banque sont chiffrés dès leur réception, consultés uniquement par les personnes habilitées de GCL, et jamais conservés dans le navigateur. Les documents (section 10) se joignent plus tard, par le lien sécurisé que GCL envoie.", undefined, 520),
      shot("ps-04-enregistree.png", "Candidature enregistrée", "Référence FE-PART-2026-... et accusé de réception par courriel.", undefined, 260),
      shot("cs-10-admin-seuil.png", "Administration : seuil des sections 4 et 5", "Menu « Contributeurs santé » (/admin/contributeurs-sante). Le seuil est « à confirmer » par GCL : aucun seuil n'est fixé par défaut, et les sections 4 et 5 restent alors facultatives. Saisissez un montant par devise puis « Enregistrer les seuils » (ici 1 000 USD, valeur de démonstration). Le seuil et le palier en vigueur sont figés à l'enregistrement de chaque fiche.", undefined, 360),
      shot("cs-11-admin-liste.png", "Administration : les contributions", "Filtres par recevabilité, type de contributeur, affectation et sections 4 et 5 (palier renforcé), recherche, « Exporter en CSV ». Chaque ligne s'ouvre sur le dossier complet.", undefined, 600),
      shot("cs-12-admin-cadre-reserve.png", "Contribution : Cadre réservé à GCL et attestation de don", "Sous les réponses : les pièces jointes et « Demander les pièces », puis le Cadre réservé à GCL (usage interne).", [
        "Recevabilité, palier appliqué, vérification de l'origine des fonds, affectation confirmée, suite donnée et notes, puis « Enregistrer la décision » : le contributeur est prévenu par courriel quand la recevabilité change, sans le contenu du cadre.",
        "Dossier recevable : « Émettre l'attestation de don » délivre un document officiel numéroté (une seule par dossier). Le contributeur reçoit le code de vérification et un lien de téléchargement ; la page publique /verifier n'affiche jamais le montant, qui ne figure que sur le PDF.",
        "« Demander les pièces » envoie au déposant un lien signé, valable 14 jours, vers une page de dépôt (10 pièces au plus) ; une nouvelle demande invalide l'ancien lien.",
      ], 640),
      shot("ps-10-admin-liste.png", "Administration : partenaires et sponsors", "Menu « Partenaires et sponsors » : filtres par recevabilité, type de partenaire, niveau d'engagement et soutien financier, recherche et export CSV (jamais les coordonnées bancaires).", undefined, 600),
      shot("ps-11-admin-cadre-reserve.png", "Partenaire : coordonnées masquées et Cadre réservé", "Les coordonnées de versement s'affichent masquées (« compte •••• 0123 ») ; « Afficher (consultation journalisée) » les déchiffre pour un administrateur habilité, chaque lecture étant inscrite au journal d'audit. Le Cadre réservé à GCL porte la recevabilité, le niveau d'engagement confirmé, la vérification réputationnelle et ses réserves, le conflit d'intérêts jugé bloquant, la suite donnée et les notes.", undefined, 640),
      shot("ps-12-depot-pieces.png", "Le dépôt des pièces par lien sécurisé", "Page /formulaires/pieces ouverte par le lien reçu : le dossier concerné, la date limite du lien et une ligne par pièce attendue (ici curriculum vitae, statuts ou preuve d'existence légale, références). Les fichiers sont vérifiés, chiffrés et analysés par l'antivirus.", undefined, 520),
      {
        type: "note",
        title: "Conservation des données",
        text: "Une fiche est anonymisée deux ans après le dernier échange, ou dix ans après pour un dossier recevable (durées à confirmer par la direction) : pièces supprimées, coordonnées bancaires effacées.",
      },
    ],
  },
  {
    key: "suivi",
    part: "SUIVI DES BOURSIERS",
    title: "Suivi des boursiers et paiement de la bourse par livrable",
    intro:
      "Une candidature retenue se prolonge par un dossier de suivi. La bourse d'amorçage n'est pas versée en une fois : la convention tripartite fixe un plan de livrables (plan de recherche, rapport à mi-parcours, mémoire, livrable technique pour l'entreprise), chacun portant une tranche de la bourse. Depuis le dossier v3.1, une tranche suit ce circuit : le boursier dépose le livrable ; le directeur de mémoire (encadreur scientifique) et, si la convention le prévoit, le tuteur industriel le valident sur une grille ; le responsable du suivi du Mémoire-projet contrôle la conformité et valide la tranche, ce qui crée la demande de paiement dans le circuit de la dépense ; les fonctions financières la valident puis la paient, chacune par une personne différente (chapitre {{finances}}). Le montant est celui prévu au plan, jamais saisi au moment de la validation, et aucun versement ne s'enregistre plus à la main sur la plateforme. Les montants sont confidentiels : seuls le boursier, le Programme et l'entreprise qui finance les voient ; l'encadreur et le laboratoire ne les voient jamais (sauf décision du Programme). Exemples : le dossier de démonstration de Chantal Ilunga (AgroCongo Transformation, Prof. Albert Mbaya, laboratoire LER-UNIKIN, 4 000 USD fictifs) et celui de Grace Kalala (Virunga Énergie), ouvert et conduit pour ce guide. Tous les montants sont fictifs.",
    blocks: [
      {
        type: "table",
        heading: "Qui fait quoi",
        columns: ["Acteur", "Espace et menu", "Ce qu'il fait", "Montants"],
        widths: [85, 140, 180, 70],
        rows: [
          ["Programme (administration)", "/admin/suivi « Suivi des boursiers »", "Ouvre le dossier, renseigne la convention et le plan, publie la grille ; peut aussi faire le contrôle de conformité", "Visibles"],
          ["Responsable du suivi du Mémoire-projet", "/suivi-memoire (double authentification)", "Suit tous les projets, contrôle la conformité et valide la tranche (demande de paiement) ou la refuse avec les corrections attendues ; ne fixe aucun montant et ne paie pas", "Visibles"],
          ["Fonctions financières", "/finances, /validation-depenses", "Rattachent la pièce, valident puis paient la demande, chacune par une personne différente", "Visibles"],
          ["Boursier (étudiant ou chercheur)", "/etudiant/suivi, /chercheur/suivi « Mon projet et ma bourse »", "Dépose ses livrables, suit ses tranches et les décisions", "Visibles"],
          ["Encadreur scientifique (directeur de mémoire)", "/professeur/suivi « Suivi des boursiers »", "Donne son avis sur chaque version déposée ; sa validation est exigée pour la tranche", "Jamais affichés"],
          ["Laboratoire d'accueil", "/centre-recherche/suivi « Suivi des boursiers »", "Avis facultatif sur les livrables", "Jamais affichés"],
          ["Entreprise qui finance", "/entreprise/suivi, /tableau-de-bord/donneur-ordre/suivi « Projets financés »", "Suit les livrables ; donne l'avis du tuteur industriel, exigé pour la tranche si la convention le prévoit", "Visibles"],
        ],
      },
      { type: "pagebreak" },
      { type: "text", heading: "Le Programme : ouvrir et piloter un dossier" },
      shot("120-admin-accueil-suivi.png", "Sur le tableau de bord administrateur", "Une carte résume le suivi : boursiers en cours, livrables à évaluer et tranches à verser. Elle ouvre la page « Suivi des boursiers ».", undefined, 160),
      shot("122-admin-suivi.png", "La page « Suivi des boursiers »", "En tête : boursiers en cours, livrables en retard, livrables à évaluer, tranches à verser, puis les montants des bourses par devise (engagé par les conventions signées, versé, restant). Le tableau des dossiers se filtre par statut, guichet, financeur, nom du boursier ou du projet, et par les cases « En retard » et « Tranches à verser » ; chaque ligne donne le financeur, l'avancement (livrables validés, à évaluer), la prochaine échéance, la bourse (versé, reste) et le statut. En bas, « Candidatures retenues sans dossier de suivi ».", [
        "Ouvrir un dossier : « Ouvrir le dossier » sur une candidature retenue de la liste du bas, ou « Ouvrir un dossier de suivi » sur la fiche de la candidature (menu « Candidatures »).",
        "Le dossier est prérempli : boursier, guichet, verrou, financeur (l'entreprise du verrou, sinon le Programme), encadreur et laboratoire qui ont accepté la candidature, durée de six mois et plan de livrables par défaut.",
      ], 560),
      shot("121-admin-candidature-ouvrir.png", "Depuis la fiche d'une candidature retenue", "Le cadre « Suivi du boursier » propose d'ouvrir le dossier ; une fois le dossier ouvert, il en donne l'état (« en cours, 1/4 livrables validés ») et le lien « Ouvrir le dossier de suivi ».", undefined, 120),
      shot("129-admin-suivi-ouvert.png", "Un dossier qui vient d'être ouvert", "Statut « En préparation » : seul le Programme le voit. L'en-tête rassemble le boursier, le financeur et le verrou, l'encadreur, le laboratoire, le tuteur, la durée, la convention et la bourse. Les quatre livrables du plan par défaut sont « À venir », leurs tranches « Bloquée ». En dessous : le plan de livrables et tranches, la fiche du dossier et l'historique.", undefined, 560),
      shot("130-admin-suivi-fiche.png", "La fiche du dossier : convention et bourse", "Titre du projet, objectif technique mesurable, financeur (entreprise du verrou ou Programme), montant total et devise (USD ou CDF), tuteur industriel et son e-mail (s'il a un compte entreprise, il donne son avis sur la plateforme ; sinon il est prévenu par e-mail), dates du projet, référence, date et PDF de la convention signée.", [
        "Remplissez la fiche, joignez la convention tripartite signée (PDF), puis « Enregistrer la fiche ».",
        "La case « Montrer les montants à l'encadreur et au laboratoire d'accueil » reste décochée par défaut : la bourse est confidentielle.",
      ], 520),
      shot("131-admin-suivi-plan.png", "Le plan de livrables et ses tranches", "Chaque livrable a un type, un intitulé, une échéance, un contenu attendu et une tranche (avec son pourcentage de la bourse). La somme des tranches doit égaler le montant de la bourse : le bandeau du bas affiche « Équilibré » quand c'est le cas.", [
        "« Répartir à parts égales » propose 25 % par livrable (répartition par défaut, à valider par la direction) ; ajustez si la convention prévoit autre chose. « Ajouter un livrable » complète le plan.",
        "« Enregistrer le plan ».",
        "Cadre « Statut du dossier » : « Marquer la convention signée », puis « Confirmer ». La plateforme refuse la signature si la convention, le montant ou l'équilibre des tranches manque.",
      ], 560),
      shot("132-admin-suivi-signature.png", "Marquer la convention signée", "La convention est rangée dans « Mes documents officiels » du boursier et le suivi des livrables commence. Après signature, le montant, la devise, le financeur et la convention ne changent plus que par un avenant au plan, motivé et historisé.", undefined, 200),
      shot("124-admin-suivi-dossier.png", "Le dossier en cours (Chantal Ilunga)", "La frise des livrables : pour chacun, échéance, tranche et son état (« En attente », « Livrable déposé », « Validé », « Payé », « Refusé »), versions déposées (téléchargeables), avis des évaluateurs avec leurs notes, validations encore attendues, contrôles de conformité, demandes de paiement et paiements. Le cadre « Statut du dossier » permet de suspendre, de reprendre, d'arrêter le projet (abandon) ou de le clore (terminé), toujours avec un motif ; suspendre ou arrêter bloque les tranches suivantes.", undefined, 600),
      shot("126-admin-suivi-contre-passation.png", "Corriger un versement : la contre-passation", "Un versement n'est jamais modifié ni supprimé. Pour les versements enregistrés à la main avant le dossier v3.1, l'administration garde le bouton « Contre-passer » : une écriture négative, avec un motif obligatoire, annule le versement d'origine (une seule fois). Depuis la v3.1, un paiement erroné se contre-passe dans le circuit de la dépense, et la contre-passation est reportée automatiquement sur le dossier.", undefined, 200),
      shot("127-admin-suivi-historique.png", "L'historique du dossier", "En bas du dossier : ouverture, changements de statut, avenants au plan, ajustements de la fiche et nouvelles échéances, avec leur auteur, leur date et leur motif. Rien ne s'efface ; chaque action est aussi inscrite au journal d'audit.", undefined, 160),
      shot("123-admin-suivi-grilles.png", "La grille d'évaluation des livrables", "Bouton « Grille d'évaluation » de la page « Suivi des boursiers ». Grille par défaut, à valider par la direction : conformité au plan de recherche, qualité scientifique, utilité pour l'entreprise, respect des délais, chacun noté sur 5.", [
        "« Nouvelle version » : modifiez les critères (notés sur 5 ou sur 20), ajoutez-en, ajoutez une note de version, puis « Publier la nouvelle version ».",
        "Chaque dossier garde la version en vigueur à son ouverture ; chaque avis indique la version utilisée.",
      ], 420),
      {
        type: "note",
        title: "Rappels automatiques des échéances",
        text: "Le boursier reçoit un rappel 14 jours puis 3 jours avant l'échéance d'un livrable (son encadreur en copie). Le lendemain d'une échéance dépassée, une alerte de retard part au boursier, à l'encadreur, au tuteur, au responsable du suivi et au gestionnaire du dossier, une relance est ajoutée au fil d'échanges du projet, et le livrable apparaît « En retard » dans la liste. Comme la répartition à 25 %, la grille, le plan par défaut et la confidentialité des montants, ces délais sont des règles par défaut à valider par la direction du Programme.",
      },
      { type: "pagebreak" },
      { type: "text", heading: "Une tranche de bout en bout : le rapport à mi-parcours de Grace Kalala", paragraphs: ["Exécution réelle sur le dossier de Grace Kalala (Virunga Énergie, Prof. Albert Mbaya), conduite pour ce guide : 900 USD fictifs, deuxième tranche de la bourse. Chaque étape est faite avec le compte de l'acteur concerné."] },
      shot("180-etudiant-depot-mi-parcours.png", "1. Le boursier dépose le livrable", "Espace étudiant, « Mon projet et ma bourse », sous le livrable : « Déposer ce livrable », fichier et note aux évaluateurs, puis « Déposer ». La tranche passe « Livrable déposé » ; le directeur de mémoire, le tuteur et le responsable du suivi sont prévenus.", undefined, 360),
      shot("181-professeur-avis-valider.png", "2. Le directeur de mémoire valide", "Espace professeur, « Suivi des boursiers » : grille notée, commentaire et recommandation « Valider ». Sa validation est toujours exigée pour la tranche.", undefined, 360),
      shot("182-tuteur-avis-valider.png", "3. Le tuteur industriel valide", "Espace de l'entreprise qui finance, « Projets financés » : même grille. La convention de Grace prévoit la validation du tuteur : sans elle, la tranche ne peut pas être validée.", undefined, 360),
      shot("183-suivi-controle-conformite.png", "4. Le responsable du suivi contrôle la conformité", "Espace /suivi-memoire, fiche du projet, cadre « Contrôle de conformité ». Il rappelle l'état des validations (« Directeur de mémoire : validé », « Tuteur industriel : validé ») ; tant qu'une validation manque, « Valider la tranche » reste inactif.", [
        "Décision : « Valider la tranche (900 USD prévus) », « Refuser : corrections attendues » ou « Rejeter le livrable ».",
        "Rédigez la motivation (et, pour un refus, les corrections attendues, notifiées au boursier et à son directeur de mémoire), puis « Enregistrer la décision ».",
        "Validée, la tranche passe « Validé » : la demande de paiement est transmise au circuit de la dépense, pour le montant prévu au plan. Une « Attestation de validation de livrable » est délivrée au boursier.",
      ], 480),
      shot("184-suivi-demande-paiement.png", "5. La demande de paiement dans le circuit de la dépense", "Le livrable affiche « Demande de paiement ... Dans le circuit de la dépense », avec le montant prévu et sa date de transmission. La validation financière et le paiement sont faits par les fonctions financières ; le versement apparaît ici dès son exécution.", undefined, 420),
      shot("186-finances-depense-piece.png", "6. Le gestionnaire financier rattache la pièce", "Espace /finances, « Dépenses » : la demande de paiement « Bourse : ... » est arrivée à l'étape « Engagée », sur la ligne budgétaire prévue par la table de routage, avec le taux BCC du jour conservé. Le gestionnaire rattache l'état de paiement signé (PDF ou image, empreinte SHA-256) : sans pièce justificative, le paiement est refusé.", undefined, 560),
      shot("188-validation-depense.png", "7. Le validateur valide la dépense", "Espace /validation-depenses : déclaration de conflit d'intérêts obligatoire (« Je déclare n'avoir aucun intérêt... » ; un intérêt déclaré l'exclut de la décision), commentaire, puis « Valider ». Le responsable du suivi qui a engagé la demande ne peut ni la valider ni la payer.", undefined, 560),
      shot("189-paiement-depense.png", "8. Une autre personne paie", "Espace /finances, compte « paiements » : date, moyen (virement bancaire, Mobile Money tracé, chèque ; les espèces sont plafonnées), compte de trésorerie et référence, puis « Payer ». Personne ne peut engager, valider et payer la même dépense.", undefined, 560),
      shot("190-depense-payee.png", "La dépense payée", "La fiche de la dépense garde l'engagement, la pièce et son empreinte, la validation avec la déclaration de conflit d'intérêts, et le paiement. Rien ne s'efface : une erreur se corrige par une contre-passation motivée.", undefined, 560),
      shot("191-suivi-tranche-payee.png", "9. Le paiement remonte dans le suivi", "Dès l'exécution du paiement, le versement est inscrit au dossier de suivi et la tranche passe « Payé » ; le boursier est prévenu.", undefined, 420),
      shot("192-etudiant-tranches-payees.png", "Les tranches vues par le boursier", "« Mon projet et ma bourse », « Les tranches de ma bourse » : chaque tranche avec son montant et son état.", undefined, 260),
      { type: "pagebreak" },
      { type: "text", heading: "Le boursier : « Mon projet et ma bourse »" },
      shot("139-etudiant-bienvenue-suivi.png", "Le message d'accueil", "Le message court de la vue d'ensemble donne l'étape du projet et la prochaine action, avec le bouton « Mon projet et ma bourse » (même menu dans l'espace chercheur).", undefined, 360),
      shot("140-etudiant-suivi.png", "Mon projet et ma bourse", "L'en-tête du projet (financeur, encadreur, laboratoire, tuteur, durée, convention téléchargeable, bourse versée et restante), les tranches de la bourse, puis le plan de livrables. Les avis de l'encadreur et du tuteur ne sont communiqués au boursier qu'avec la décision du Programme sur la version concernée.", undefined, 600),
      shot("141-etudiant-suivi-tranches.png", "Les tranches de ma bourse", "Une tranche est « En attente » tant que son livrable n'est pas déposé, puis « Livrable déposé » pendant les validations, « Validé » une fois la conformité contrôlée (paiement en cours dans le circuit de la dépense), enfin « Payé ». « Refusé » signale un livrable à corriger : le motif et les corrections attendues sont affichés.", undefined, 240),
      shot("133-etudiant-suivi-depot.png", "Déposer un livrable", "Dossier de Grace Kalala, plan de recherche.", [
        "Sous le livrable, « Déposer ce livrable ».",
        "Choisissez le fichier (PDF, Word...) : il est vérifié (type réel, antivirus) et chiffré avant d'être transmis aux évaluateurs. Ajoutez si besoin une note aux évaluateurs.",
        "« Déposer » : le livrable passe « Déposé » ; l'encadreur, le tuteur et le gestionnaire du dossier sont prévenus. Tant qu'aucun avis n'est donné, « Déposer une nouvelle version » remplace la version en attente.",
      ], 260),
      shot("142-etudiant-documents-attestation.png", "Mes documents officiels : convention et attestations", "Menu « Mes documents » : la convention tripartite signée, puis une « Attestation de validation de livrable » par livrable validé et, à la clôture du projet, l'« Attestation de fin de parcours ». Chacune est numérotée, téléchargeable et vérifiable sur /verifier ; aucune ne mentionne de montant.", undefined, 520),
      { type: "pagebreak" },
      { type: "text", heading: "L'encadreur et le laboratoire : des avis, sans montants" },
      shot("143-professeur-suivi-liste.png", "Suivi des boursiers (encadreur)", "Les boursiers que l'encadreur dirige, avec l'avancement, le prochain livrable et le nombre de livrables « à évaluer ». Les montants de bourse ne sont pas affichés.", undefined, 320),
      shot("144-professeur-suivi-dossier.png", "Le dossier vu par l'encadreur", "Mêmes informations que le Programme, sans la bourse, les tranches ni les versements ; la convention n'est pas téléchargeable.", [
        "Sous la version à évaluer, cadre « Votre avis (encadreur scientifique) » : notez chaque critère de la grille.",
        "Rédigez un commentaire et choisissez la recommandation (valider, demander une correction, rejeter), puis « Envoyer mon avis ». Un seul avis par version ; le gestionnaire du dossier est prévenu. La recommandation « Valider » du directeur de mémoire est la validation exigée pour payer la tranche.",
      ], 600),
      shot("145-centre-suivi-liste.png", "Le laboratoire d'accueil", "Espace centre de recherche, menu « Suivi des boursiers » : les boursiers accueillis par le laboratoire (ici LER-UNIKIN). Son avis est facultatif ; il le donne comme l'encadreur, sans voir les montants.", undefined, 320),
      { type: "pagebreak" },
      { type: "text", heading: "L'entreprise qui finance : « Projets financés »" },
      shot("146-entreprise-suivi-liste.png", "Projets financés", "Les projets de recherche que l'entreprise finance, avec l'avancement, les livrables à évaluer et le montant de la bourse. Même menu dans l'espace donneur d'ordre.", undefined, 320),
      shot("147-entreprise-suivi-dossier.png", "Le dossier vu par l'entreprise", "L'entreprise voit la bourse, ses tranches et les versements de ses propres projets. Si aucun autre compte n'est désigné comme tuteur industriel, c'est elle qui donne l'avis « tuteur » sur chaque livrable, avec la même grille.", undefined, 600),
    ],
  },
  {
    key: "internes",
    part: "TABLEAUX DE BORD INTERNES DE L'INCUBATEUR",
    title: "Espaces internes : accès et double authentification",
    intro:
      "Trois tableaux de bord sont réservés aux fonctions internes de l'Incubateur : le suivi du Mémoire-projet d'entreprise (/suivi-memoire), le suivi-évaluation du Parcours MPME (/suivi-pme) et l'organisation des jurys avec le suivi-évaluation consolidé (/suivi-jurys). Les rôles sont attribués par l'administration, qui garde un accès complet aux trois espaces. Les fonctions financières (chapitre {{finances}}) et l'espace de transparence des partenaires (chapitre {{transparence}}) suivent les mêmes règles d'accès.",
    blocks: [
      {
        type: "text",
        heading: "Règles communes, appliquées par la plateforme",
        bullets: [
          "Double authentification obligatoire : sans application d'authentification activée, l'espace est remplacé par l'écran « Double authentification obligatoire » et le bouton « Activer la double authentification ». Le code à 6 chiffres est ensuite demandé à chaque connexion.",
          "Droits par fonction et par projet : un responsable du suivi peut être attitré à un projet ; lui seul (avec l'administration) en valide alors les tranches.",
          "Séparation des tâches : personne ne valide ce qu'il a déposé, préparé ou déjà validé ; le responsable du suivi ne fixe aucun montant et ne paie pas.",
          "Données personnelles : l'annuaire et les fiches sont réservés aux fonctions du suivi ; les indicateurs sont agrégés.",
          "Journal d'audit : chaque écriture et chaque consultation sensible (vue d'ensemble, annuaire, fil d'échanges, fichiers) est tracée.",
        ],
      },
      {
        type: "text",
        heading: "Régler l'application d'authentification",
        steps: [
          "Installez une application d'authentification gratuite sur un téléphone : Google Authenticator, Microsoft Authenticator, Aegis (Android), FreeOTP...",
          "Compte réel : à la première connexion, cliquez sur « Activer la double authentification », scannez le QR code affiché (ou saisissez la clé), puis recopiez le code à 6 chiffres et validez.",
          "Compte de démonstration : la double authentification est déjà activée avec une clé connue (tableau ci-dessous). Dans l'application, choisissez « Ajouter un compte », « Saisir une clé de configuration » (et non « Scanner un QR code »), donnez au compte le nom de l'adresse e-mail, collez la clé, type « Basé sur l'heure ».",
          "À la connexion : e-mail, mot de passe, puis le code affiché par l'application. Un code ne sert qu'une fois ; s'il est refusé, attendez le suivant (30 secondes) et vérifiez que l'heure du téléphone est réglée automatiquement.",
        ],
      },
      {
        type: "table",
        heading: "Comptes de démonstration à double authentification",
        columns: ["Compte", "Fonction", "Clé de l'application (démonstration)"],
        widths: [170, 80, 225],
        rows: [
          ["suivi.memoire@gcl.demo.cd", "Responsable du suivi du Mémoire-projet", "GCLDEMOSUIVIMEMOIREPROJETAAAAAAA"],
          ["suivi.pme@gcl.demo.cd", "Responsable du suivi-évaluation du Parcours MPME", "GCLDEMOSUIVIPARCOURSPMEAAAAAAAAA"],
          ["suivi.jurys@gcl.demo.cd", "Responsable du suivi-évaluation et des jurys", "GCLDEMOSUIVIJURYSAAAAAAAAAAAAAAA"],
          ["finances@gcl.demo.cd", "Gestionnaire financier", "GCLDEMOFINANCESGESTIONAAAAAAAAAA"],
          ["paiements@gcl.demo.cd", "Gestionnaire financier (paiements)", "GCLDEMOFINANCESPAIEMENTSAAAAAAAA"],
          ["chef.projet1@gcl.demo.cd", "Chef de projet (projet EX-PRJ-01, Mémoire-projet)", "GCLDEMOCHEFPROJETUNAAAAAAAAAAAAA"],
          ["validation@gcl.demo.cd", "Validateur des dépenses", "GCLDEMOVALIDATIONDEPENSESAAAAAAA"],
          ["coordination@gcl.demo.cd", "Coordonnateur", "GCLDEMOCOORDINATIONAAAAAAAAAAAAA"],
          ["audit.financier@gcl.demo.cd", "Auditeur financier", "GCLDEMOAUDITFINANCIERAAAAAAAAAAA"],
          ["partenaire.kivu@gcl.demo.cd", "Partenaire financier, niveau 1", "GCLDEMOPARTENAIREKIVUAAAAAAAAAAA"],
          ["partenaire.katanga@gcl.demo.cd", "Partenaire financier, niveau 2", "GCLDEMOPARTENAIREKATANGAAAAAAAAA"],
        ],
      },
      {
        type: "note",
        title: "Clés publiées : démonstration seulement",
        text: "Ces clés sont publiées pour permettre la démonstration : les comptes correspondants sont fictifs et ne doivent jamais exister sur un serveur de production. Mot de passe commun de ces comptes : Decouverte!2026#GCL. Un vrai responsable reçoit son propre compte et active sa double authentification lui-même.",
      },
      shot("156-connexion-code.png", "La connexion d'un compte interne", "Après le mot de passe, le champ « Code d'authentification (6 chiffres) » apparaît : saisissez le code du moment, puis « Se connecter ».", undefined, 380),
    ],
  },
  {
    key: "memoire",
    title: "Suivi du Mémoire-projet d'entreprise",
    intro:
      "Adresse : /suivi-memoire (compte de démonstration suivi.memoire@gcl.demo.cd). Le responsable du suivi du Mémoire-projet suit chaque projet de recherche, de la candidature retenue à l'issue finale (création d'entreprise, embauche ou Bootcamp de renforcement) : retards par rapport au calendrier de la convention, tranches de bourse à valider, relations avec les professeurs, les entreprises et les laboratoires. Il contrôle la conformité des livrables et valide les tranches, mais ne fixe aucun montant et ne paie pas.",
    blocks: [
      shot("170-suivi-memoire-vue.png", "Vue d'ensemble des projets", "En tête : projets suivis, projets en retard, tranches à valider et tranches en paiement. « Projets par étape » donne le dernier jalon franchi (candidature, mise en relation, convention signée, plan de recherche, rapport à mi-parcours, livrable final, Jury Spécial, issue). La liste des projets se filtre par guichet, université, entreprise, laboratoire, promotion, étape, recherche, et par les cases « En retard » et « Tranche à valider » ; chaque ligne montre l'état de chaque tranche et la prochaine échéance. En bas : les candidatures retenues en attente de dossier.", undefined, 600),
      shot("171-suivi-memoire-projet.png", "La fiche d'un projet", "Acteurs (boursier, financeur et verrou, encadreur, laboratoire, tuteur), calendrier, convention et bourse, étape, responsable attitré et mention « la convention exige la validation du tuteur industriel ». Puis chaque livrable : versions déposées, avis des évaluateurs, validations attendues, contrôle de conformité, demande de paiement et paiements.", undefined, 600),
      shot("125-admin-suivi-decision.png", "Refuser un livrable : les corrections attendues", "Exemple sur le rapport à mi-parcours de Chantal Ilunga, encore sans validation (formulaire rempli pour la capture, non envoyé) : tant que le directeur de mémoire et le tuteur n'ont pas validé, seul un refus ou un rejet est possible. Un refus exige la motivation et les corrections attendues, notifiées à l'étudiant et à son directeur de mémoire ; une nouvelle échéance peut être fixée. La validation d'une tranche est montrée au chapitre {{suivi}}.", undefined, 520),
      shot("174-suivi-memoire-echanges.png", "Le fil d'échanges du projet", "Messages entre le responsable du suivi, le boursier, le directeur de mémoire, le tuteur et le laboratoire, comptes rendus de réunion avec pièce jointe, et relances automatiques en cas de retard. Rien ne s'efface ; chaque lecture de pièce est tracée.", undefined, 420),
      shot("172-suivi-memoire-indicateurs.png", "Indicateurs", "Indicateurs agrégés du Mémoire-projet (projets par étape, retards, tranches, issues), filtrables ; ils alimentent aussi le suivi-évaluation consolidé (chapitre {{jurys}}).", undefined, 560),
      shot("173-suivi-memoire-annuaire.png", "Annuaire", "Les interlocuteurs par université, entreprise et centre de recherche, avec leurs projets communs. Réservé aux fonctions du suivi.", undefined, 520),
    ],
  },
  {
    key: "suivipme",
    title: "Suivi-évaluation du Parcours MPME",
    intro:
      "Adresse : /suivi-pme (compte de démonstration suivi.pme@gcl.demo.cd). Le responsable du suivi-évaluation du Parcours MPME accompagne chaque MPME, étape par étape : inscription, diagnostic IVP-MPME, plan de mise à niveau, formations, Attestation GCL, suivi annuel, référencement auprès des donneurs d'ordre, contrats obtenus. Il clôture les étapes sur pièces et prépare les dossiers d'Attestation GCL ; la décision revient à l'Incubateur (administration). Exemples : Atelier Mécanique Tshikala (classe A), Transports Kayembe (classe C, plan en cours), Mbuyu Sécurité (classe B, compte bloqué, action en retard).",
    blocks: [
      shot("200-suivi-pme-vue.png", "Vue d'ensemble", "MPME par étape atteinte et par classe, alertes (attestation à renouveler dans les 90 jours, MPME inactive depuis 180 jours, plan de mise à niveau en retard), attestations valides, référencements, contrats et emplois déclarés, coût moyen d'accompagnement (« Données financières non encore disponibles » tant que le module financier ne le fournit pas).", undefined, 600),
      shot("201-suivi-pme-liste.png", "Les MPME suivies", "Filtres par étape, classe, secteur, territoire, alerte et recherche ; chaque ligne donne l'étape atteinte, la prochaine étape et les alertes.", undefined, 480),
      shot("202-suivi-pme-fiche.png", "La fiche d'une MPME", "Le parcours étape par étape avec ses pièces, le plan de mise à niveau (actions par domaine : documents légaux, obligations fiscales et sociales, gouvernance, qualité, sécurité, tenue des comptes), les formations suivies, les suivis annuels, les référencements, contrats et emplois déclarés, et l'historique.", [
        "Clôturer une étape : versez au dossier les pièces (déposées par la MPME), puis validez ou refusez la clôture avec un motif. Préalables : un diagnostic IVP-MPME validé pour le diagnostic ; un plan sans action en cours pour la mise à niveau ; au moins une formation suivie. Une personne qui a téléversé une pièce ne statue pas : un autre responsable le fait.",
        "La clôture du diagnostic délivre le « Rapport de diagnostic IVP-MPME », celle de la mise à niveau le « Plan de mise à niveau », rangés dans « Mes documents officiels » de la MPME.",
        "Attestation GCL : une fois diagnostic, mise à niveau et formations clôturés, avec une classe A ou B et un compte non bloqué, préparez le dossier, joignez les pièces et soumettez-le à l'Incubateur.",
      ], 600),
      shot("203-suivi-pme-attestations.png", "Les dossiers d'Attestation GCL", "Dossiers préparés, soumis, accordés ou refusés. L'Incubateur (administration) décide de façon motivée ; jamais la personne qui a préparé le dossier. Accordée, l'Attestation GCL est délivrée à la MPME pour deux ans, avec un suivi annuel, et reste vérifiable sur /verifier.", undefined, 480),
    ],
  },
  {
    key: "jurys",
    title: "Jurys : organisation, membres et suivi-évaluation",
    intro:
      "Adresse : /suivi-jurys (compte de démonstration suivi.jurys@gcl.demo.cd). Le responsable du suivi-évaluation et de l'organisation des jurys planifie les sessions (Jury Spécial, sélection des candidatures, Bootcamp NMVF), vérifie leur composition, convoque les membres, organise la délibération, fait signer le procès-verbal, publie les décisions et suit le cadre de résultats du Programme. Les membres d'un jury, eux, utilisent l'espace /espace-jury (compte de démonstration jury@gcl.demo.cd, sans double authentification).",
    blocks: [
      shot("210-suivi-jurys-vue.png", "Vue d'ensemble", "Indicateurs, alertes (convocations non accusées, déclarations de conflits incomplètes, revues externes en retard) et calendrier des sessions.", undefined, 560),
      shot("211-suivi-jurys-sessions.png", "Les sessions", "Calendrier filtrable des sessions, avec leur type, leur référence (JS-, SC- ou BC-année-numéro), leur date, leur modalité et leur statut : planifiée, convoquée, en évaluation, PV en signature, PV signé, publiée ou annulée. « Nouvelle session » en planifie une.", undefined, 480),
      shot("212-suivi-jurys-composition.png", "Composition et dossiers d'une session", "La plateforme vérifie une composition minimale par collège, au moins trois membres votants, et inscrit les dossiers (pour le Jury Spécial : projets dont le livrable final est validé) ; on envoie ensuite les convocations, qui exigent un lieu ou un lien. Attention : pour le Jury Spécial, la règle encore enregistrée dans la plateforme suit l'ancienne composition (collèges « référent scientifique », « entreprise partenaire », « investisseur », « régulateur » et « Programme »). La composition validée, publiée sur la page Gouvernance, est différente : un représentant de l'Incubateur, qui préside ; un représentant de l'entreprise ou de l'institution qui a validé le sujet ; un universitaire indépendant de la discipline, extérieur à l'université du candidat ; un expert sectoriel du guichet concerné ; pour le jury de sortie, un expert financier. L'encadreur assiste sans voix délibérative. La règle de la plateforme reste à mettre à jour.", undefined, 600),
      shot("213-suivi-jurys-pv-signe.png", "Délibération, procès-verbal et publication", "Notes individuelles des membres votants non retirés, moyenne et quorum (la moitié des votants), décision par dossier, procès-verbal figé avec son empreinte, signatures (la personne qui a préparé le PV ne le signe pas) et publication. Le cadre que l'écran appelle encore « Certification des résultats » enregistre la revue par un cabinet externe ; selon la page Gouvernance, la réalité et la qualité des résultats sont vérifiées par le Comité technique de maturité, avec des experts indépendants, selon la grille GCL-TRL-2026-01. Publiée, la décision du Jury Spécial s'inscrit dans le suivi du Mémoire-projet et dans « Mes documents officiels » de l'étudiant.", undefined, 600),
      shot("214-suivi-jurys-suivi-evaluation.png", "Suivi-évaluation consolidé", "Le cadre de résultats de l'année : indicateurs du Mémoire-projet, du Parcours MPME, des Bootcamps et des jurys, comparés aux cibles (fixées par l'administration), coût par résultat (dès que le module financier le fournit) et rapports d'activité en PDF.", undefined, 600),
      { type: "text", heading: "L'espace des membres de jury" },
      shot("215-espace-jury.png", "Mes sessions", "Le membre voit les sessions auxquelles il est convoqué. Avant d'accéder aux dossiers, trois étapes dans l'ordre : accuser réception de la convocation, signer l'engagement de confidentialité, déclarer ses conflits d'intérêts. Le lien de visioconférence n'apparaît qu'après l'accusé de réception.", undefined, 440),
      shot("216-espace-jury-session.png", "Une session vue par un membre", "Étapes franchies, dossiers accessibles, composition (nom et collège des autres membres, jamais leurs notes) et procès-verbal à signer. Un conflit d'intérêts déclaré sur un dossier, ou un lien direct avec le candidat, retire automatiquement le membre de ce dossier. Pendant l'évaluation, chaque dossier s'ouvre avec sa grille en ligne : une note par critère, définitive, réservée aux membres votants. Enfin, le membre relit le procès-verbal (son empreinte est affichée) et le signe électroniquement.", undefined, 600),
    ],
  },
  {
    key: "finances",
    part: "TRANSPARENCE FINANCIÈRE",
    title: "Gestion financière et circuit de la dépense",
    intro:
      "Le module de transparence financière (lot 1 de la Partie E du dossier v3.1, Protocole de transparence financière PTF-GCL-2026) suit les fonds confiés à l'Incubateur : conventions de financement, budgets versionnés, recettes, et circuit de la dépense à contrôles bloquants. Toutes les données de démonstration sont fictives et marquées « EXEMPLE ». Chaque fonction a son espace et exige la double authentification (comptes et clés au chapitre {{internes}}). La comptabilité reste tenue dans le logiciel comptable d'Achile : en attendant l'intégration directe (note d'intégration en cours de validation), la plateforme échange avec lui par import et export de fichiers.",
    blocks: [
      {
        type: "table",
        heading: "Qui fait quoi",
        columns: ["Fonction", "Espace", "Ce qu'elle fait"],
        widths: [115, 110, 250],
        rows: [
          ["Gestionnaire financier", "/finances", "Recettes, engagements, pièces justificatives, paiement, budget, réaffectations, synchronisation comptable"],
          ["Chef de projet", "/chef-projet", "Engage les dépenses de ses seuls projets et suit leur tableau de bord"],
          ["Validateur", "/validation-depenses", "Valide ou rejette les dépenses, seconde signature, avec déclaration de conflit d'intérêts"],
          ["Coordonnateur", "/coordination", "Signature de la direction au-delà du seuil, paramétrage des conventions, budget, journal, accès par projet et fenêtres d'audit"],
          ["Auditeur financier", "/audit-financier", "Lecture complète et vérification du journal, pendant sa seule fenêtre d'accès"],
          ["Partenaire financier", "/partenaire/transparence", "Suit ses propres fonds (chapitre {{transparence}})"],
          ["Administrateur", "/admin/acces-financiers", "Gère les accès ; aucun droit de saisie, de validation ni de paiement"],
        ],
      },
      {
        type: "text",
        heading: "Les contrôles bloquants du circuit de la dépense",
        bullets: [
          "Séparation des tâches : un même utilisateur n'engage, ne valide et ne paie jamais la même dépense.",
          "Pièce justificative (facture, contrat, état de paiement ; PDF ou image, avec son empreinte) obligatoire avant tout paiement.",
          "Double signature au-delà du seuil (5 000 USD par défaut), dont celle de la direction (coordonnateur) ; mise en concurrence prouvée (au moins 3 offres) au-delà du seuil d'achat (2 500 USD) ; espèces plafonnées (500 USD par opération).",
          "Disponibilité budgétaire de la ligne vérifiée à l'engagement et à la validation ; déclaration de conflit d'intérêts à chaque validation.",
          "Réaffectation au-delà de 10 % : accord du partenaire enregistré avant tout effet ; révision d'un budget en vigueur : accord écrit du partenaire.",
          "Une opération validée ne se modifie plus : une erreur se corrige par une contre-passation motivée. Chaque refus est tracé au journal.",
          "Les seuils sont provisoires, affichés « Seuils provisoires, à valider par la direction », et réglables par convention.",
        ],
      },
      shot("220-finances-vue.png", "Gestionnaire financier : vue d'ensemble", "Menus : Vue d'ensemble, Dépenses, Recettes, Conventions et budgets, Logiciel comptable. En tête, la dernière synchronisation avec le logiciel comptable, la dernière mise à jour et l'état de la concordance (« au centime »). Puis, toutes conventions et par convention : fonds reçus, engagés, en attente de validation, décaissés, solde disponible et budget prévu (contre-valeurs en USD au taux BCC conservé), alertes (ligne consommée à 90 %, dépenses en attente depuis plus de 5 jours, seuils provisoires), budget prévu et réalisé par rubrique. Un même calcul alimente tous les tableaux de bord et l'espace des partenaires : les totaux concordent au centime.", undefined, 600),
      shot("221-finances-conventions.png", "Conventions et budgets", "Chaque convention (montant, devise, niveau d'accès du partenaire, seuils, compte dédié) avec son échéancier et son budget par ligne ; les versions de budget sont conservées.", undefined, 560),
      shot("222-finances-recettes.png", "Recettes", "Les encaissements, chacun avec sa preuve ou sa ligne de relevé, son taux BCC du jour conservé et ses contre-valeurs.", undefined, 520),
      shot("185-finances-depenses.png", "Dépenses", "Toutes les dépenses avec leur étape : engagée, à contresigner, validée, payée, rejetée, contre-passée. Les demandes de paiement des tranches de bourse y arrivent directement depuis le suivi du Mémoire-projet (chapitre {{suivi}}).", undefined, 560),
      shot("223-finances-synchronisation.png", "Synchronisation avec le logiciel comptable", "Dernière synchronisation, import d'un journal comptable (CSV ou Excel ; jamais deux fois le même fichier), export des opérations validées à transmettre au logiciel, et rapport de concordance quotidien par convention : tout écart, même d'un centime, est signalé. En démonstration, le connecteur produit des écritures « EXEMPLE ».", undefined, 560),
      shot("224-chef-projet-vue.png", "Chef de projet", "Le tableau de bord de ses seuls projets (ici EX-PRJ-01, Mémoire-projet) : budget, engagé, décaissé, disponible par ligne.", undefined, 520),
      shot("225-chef-projet-depenses.png", "Mes dépenses", "Menu « Mes dépenses » : les dépenses de ses projets, avec leur ligne, leur montant, leur statut et l'état de la pièce justificative (« jointe » ou « manquante »). « Engager une dépense » : ligne de son projet, nature, objet, montant et devise, bénéficiaire, moyen de paiement prévu, puis les pièces. La validation et le paiement sont faits par d'autres personnes.", undefined, 480),
      shot("226-validation-tableau-de-bord.png", "Validateur : les dépenses à valider", "Les dépenses engagées et celles à contresigner, avec leurs contrôles. La validation se fait sur la fiche de la dépense, après la déclaration de conflit d'intérêts (exemple au chapitre {{suivi}}).", undefined, 520),
      shot("227-validation-double-signature.png", "Au-delà du seuil : la double signature", "Exemple d'une formation de 6 500 USD : au-delà du seuil de double signature (5 000 USD) et du seuil de mise en concurrence (2 500 USD, preuve jointe), la dépense passe « Seconde signature » après la première validation. Le validateur qui l'a déjà approuvée voit le bandeau « Séparation des tâches : vous êtes déjà intervenu sur cette dépense ; vous ne pouvez ni la valider ni la payer. » Le badge « Seuils provisoires, à valider par la direction » rappelle que les seuils ne sont pas encore définitifs.", undefined, 560),
      shot("229b-coordination-contresigner.png", "La signature de la direction", "La même dépense vue par le coordonnateur, menu « À valider » : sa seconde signature, avec la déclaration de conflit d'intérêts, rend la dépense payable.", undefined, 560),
      shot("228-coordination-vue.png", "Coordonnateur : vue consolidée", "Toutes les conventions, l'exécution budgétaire, les dépenses à signer, les réaffectations en attente de l'accord d'un partenaire et l'état du journal.", undefined, 560),
      shot("230-coordination-conventions.png", "Paramétrage des conventions", "Fiche de paramétrage de chaque convention (niveau d'accès du partenaire, seuils, frais de gestion, compte dédié), budget et table de routage des demandes de paiement (dont celles des tranches de bourse).", undefined, 560),
      shot("233-coordination-acces.png", "Accès par projet et fenêtres d'audit", "Affectation des chefs de projet à leurs projets, membres des organisations partenaires, fenêtres d'accès des auditeurs. Un retrait prend effet à la requête suivante.", undefined, 520),
      shot("235-audit-journal-verifie.png", "Vérifier l'intégrité du journal", "Espace de l'auditeur financier (ou de la coordination), « Journal et intégrité » : chaque écriture est chaînée à la précédente par une empreinte. « Vérifier l'intégrité » recalcule toute la chaîne et indique si elle est intacte (« intact (121 écritures) ») ou à quelle écriture elle est rompue ; la vérification est elle-même inscrite au journal. Les refus des contrôles bloquants y figurent en rouge, avec leur code (ici un paiement refusé faute de pièce justificative, une validation refusée faute de déclaration de conflit d'intérêts).", undefined, 520),
      shot("236-audit-depense-rejetee.png", "Une dépense rejetée, vue par l'auditeur", "L'auditeur lit tout (engagement, pièces, signatures, motif du rejet) sans rien pouvoir modifier, et seulement pendant sa fenêtre d'accès.", undefined, 520),
    ],
  },
  {
    key: "transparence",
    title: "Espace partenaire : le Réseau de transparence",
    intro:
      "Adresse : /partenaire/transparence (lien « Réseau de transparence » de l'espace partenaire, double authentification obligatoire). Un partenaire financier suit les fonds qu'il a confiés à l'Incubateur, et seulement les siens : réception, affectation et utilisation. Le niveau d'accès est fixé par sa convention. Aucune donnée personnelle n'y figure : ni nom, ni courriel de bénéficiaire, de fournisseur ou d'agent. Une dépense validée y apparaît immédiatement. Exemples : partenaire.kivu@gcl.demo.cd (niveau 1) et partenaire.katanga@gcl.demo.cd (niveau 2).",
    blocks: [
      shot("237-partenaire-niveau-1.png", "Niveau 1 : la synthèse", "Fonds reçus, engagés, décaissés et solde ; budget prévu, réalisé et taux d'exécution par rubrique ; avancement agrégé (projets de recherche, MPME, résultats) ; date de la dernière mise à jour et de la dernière synchronisation. Filtre par période ; exports Excel et PDF (chaque export est tracé avec son empreinte).", undefined, 600),
      shot("238-partenaire-niveau-2.png", "Niveau 2 : le détail", "En plus : le détail par ligne, par projet et par mois, la liste des opérations (sans les pièces), les rémunérations individuelles agrégées par mois, ligne et nature, des filtres par projet, ligne et nature, et des graphiques (évolution mensuelle, budget et réalisé). Le partenaire donne aussi depuis son espace son accord aux réaffectations qui dépassent le seuil. Le niveau 3 (accès aux pièces) n'est pas encore livré : il est servi comme le niveau 2, avec une mention.", undefined, 600),
    ],
  },
  {
    key: "kyu",
    part: "VÉRIFICATION DES ÉTUDIANTS (KYU)",
    title: "Inscription étudiant et vérification d'identité (KYU)",
    intro:
      "Le KYU (Know Your User, « connaître son utilisateur ») vérifie qu'un étudiant est bien la personne qu'il dit être et qu'il est réellement inscrit en année terminale. Un compte étudiant n'est actif qu'après l'examen de son dossier par un agent humain, au plus tard 72 heures après la soumission. D'ici là, seuls le parcours de vérification et la page de statut sont accessibles. Exemple utilisé : Merveille Tshibola, étudiante fictive inscrite pour ce guide (parcours complet au chapitre {{s6}}).",
    blocks: [
      {
        type: "table",
        heading: "Le parcours en 7 étapes",
        columns: ["Étape", "Ce que vous fournissez", "Comment"],
        widths: [95, 190, 190],
        rows: [
          ["1. Compte", "E-mail confirmé, téléphone vérifié, application d'authentification", "Lien reçu par e-mail, code SMS, QR code à scanner"],
          ["2. Identité", "Nom, postnom, prénoms, naissance, nationalité, résidence, pièce d'identité", "Saisie au clavier, exactement comme sur la pièce"],
          ["3. Pièce d'identité", "Photo du recto et du verso", "Caméra de l'appareil uniquement"],
          ["4. Présence", "Vidéo de 5 secondes avec un geste tiré au hasard", "Caméra frontale, sans son"],
          ["5. Université", "Établissement, faculté, filière, niveau, matricule, année", "Recherche dans la liste, ou fiche complète d'un nouvel établissement"],
          ["6. Légitimité", "Carte d'étudiant (recto, verso), attestation de fréquentation, relevés de cotes", "Caméra pour la carte ; photo ou PDF pour l'attestation et les relevés"],
          ["7. Soumission", "Relecture, déclaration sur l'honneur, code de l'application", "Après soumission, le dossier n'est plus modifiable"],
        ],
      },
      {
        type: "note",
        title: "Conseils pratiques avant de commencer",
        text: "Utilisez de préférence un téléphone : sa caméra arrière atteint la résolution exigée (1 600 pixels sur le grand côté), ce que beaucoup de webcams d'ordinateur ne font pas. Prévoyez une bonne lumière (de jour, près d'une fenêtre, sans contre-jour), posez la pièce à plat sur une surface sombre et unie, évitez les reflets. Installez à l'avance une application d'authentification gratuite : Google Authenticator, Microsoft Authenticator, Aegis (Android), FreeOTP... Gardez sous la main votre pièce d'identité, votre carte d'étudiant, votre attestation de fréquentation de l'année en cours et vos relevés de cotes des années précédentes. Vous pouvez interrompre le parcours à tout moment (« Reprendre plus tard ») : chaque étape est enregistrée.",
      },
      shot("s6-01-inscription.png", "Créer son compte étudiant", "Choisissez « Étudiant » dans « Je suis » : le formulaire du KYU s'affiche (le profil « Chercheur » n'y est pas soumis). Une adresse e-mail jetable (mailinator, yopmail...) est refusée dès la saisie.", [
        "Saisissez votre adresse e-mail personnelle, votre téléphone mobile (+243 par défaut) et un mot de passe de 12 caractères au moins (majuscule, minuscule, chiffre, caractère spécial ; un mot de passe compromis est refusé).",
        "Cochez l'acceptation de la politique de traitement des données, puis cliquez sur « Créer mon compte ».",
      ], 420),
      shot("s6-02-verifiez-boite-mail.png", "Confirmer son adresse e-mail", "Le lien reçu par e-mail est valable 24 heures. Sans confirmation, la connexion est refusée (« Adresse e-mail non confirmée ») et aucune autre étape n'est possible. Le bouton « Renvoyer le lien de confirmation » en envoie un nouveau.", undefined, 300),
      shot("k-03-email-confirme.png", "Adresse confirmée", "Cliquez sur « Se connecter » : après connexion, vous arrivez directement sur « Mon dossier de vérification ».", undefined, 260),
      shot("s6-04-code-sms-demonstration.png", "Étape 1 : vérifier son téléphone", "Le code à 6 chiffres est valable 10 minutes ; 5 essais au plus, un nouvel envoi toutes les 60 secondes (5 par heure). L'encadré jaune « Mode démonstration » n'apparaît que sur un serveur de démonstration, qui n'envoie aucun SMS et affiche le code à l'écran ; en production, le code arrive par SMS.", [
        "Vérifiez le numéro puis cliquez sur « Recevoir le code ».",
        "Saisissez le code reçu et cliquez sur « Vérifier le code ».",
      ]),
      shot("s6-05-application-authentification.png", "Étape 1 : activer l'application d'authentification", "Le code de cette application est demandé à chaque connexion et à la soumission du dossier. Le SMS ne sert jamais de second facteur. Les étapes 2 à 7 restent fermées tant que l'étape 1 n'est pas terminée.", [
        "Cliquez sur « Configurer l'application » : un QR code et une clé s'affichent.",
        "Dans votre application (Google Authenticator, Microsoft Authenticator, Aegis...), ajoutez un compte en scannant le QR code ou en saisissant la clé.",
        "Recopiez le code à 6 chiffres affiché par l'application et cliquez sur « Activer ». Si le code est refusé, vérifiez que l'heure du téléphone est automatique.",
      ]),
      shot("s6-06-identite.png", "Étape 2 : identité, résidence et pièce", "Les champs se remplissent dans n'importe quel ordre ; « Enregistrer » garde un brouillon. Les erreurs (âge, dates, format du numéro) sont signalées en haut de l'étape. Une pièce expirant dans moins de 30 jours est refusée à la soumission.", [
        "Recopiez nom, postnom (s'il figure sur la pièce), prénoms, sexe, date et lieu de naissance exactement comme sur la pièce.",
        "Choisissez la province, la ville ou le territoire, puis la commune ; saisissez l'adresse.",
        "Choisissez le type de pièce (carte d'électeur, passeport, carte nationale d'identité) et recopiez son numéro, ses dates, l'autorité et le lieu de délivrance.",
      ], 480),
      shot("s6-07-cadre-de-visee.png", "Étape 3 : photographier la pièce dans le cadre", "La photo se prend uniquement avec la caméra : aucun fichier de la galerie n'est accepté pour la pièce, la carte d'étudiant et la vidéo. Placez la pièce dans le cadre blanc, qui a ses proportions. (Démonstration : caméra simulée filmant un spécimen fictif.)", [
        "Cliquez sur « Prendre en photo », puis « Activer la caméra » et autorisez l'accès à la caméra.",
        "Cadrez la pièce, attendez la mise au point, puis « Prendre la photo ».",
      ], 230),
      shot("k-08-photo-floue-refusee.png", "Exemple : photo floue refusée", "La qualité est contrôlée sur l'appareil, avant tout envoi : une photo floue, trop sombre ou avec un reflet est refusée avec un conseil. Les reprises sont illimitées.", undefined, 300),
      shot("k-09-photo-a-verifier.png", "Vérifier puis utiliser la photo", "Si le texte est lisible, cliquez sur « Utiliser cette photo » : la photo est envoyée (l'envoi reprend seul après une coupure de réseau) et l'emplacement passe à « Enregistrée ». Sinon, « Reprendre ». Faites de même pour le verso.", undefined, 240),
      shot("s6-09-geste-demande.png", "Étape 4 : la vidéo de présence", "Le geste (par exemple « Tournez la tête à gauche ») est tiré au hasard par le serveur et affiché avant l'enregistrement ; il change à chaque tentative. La vidéo dure 5 secondes, s'arrête seule et ne contient aucun son.", [
        "Cliquez sur « Activer la caméra frontale » ; placez votre visage dans l'image, bien éclairé, sans lunettes de soleil ni couvre-chef.",
        "Lisez le geste demandé, puis « Démarrer l'enregistrement (5 s) » et exécutez le geste.",
        "Revoyez la vidéo : « Valider cette vidéo », ou « Recommencer (nouveau geste) ».",
      ]),
      shot("k-10-enregistrement-en-cours.png", "Pendant l'enregistrement", "Le compte à rebours s'affiche en haut de l'image. Dans cette démonstration, la caméra simulée filme une illustration fixe.", undefined, 260),
      shot("s6-10-universite-et-parcours.png", "Étape 5 : université et parcours", "Cherchez d'abord votre établissement (nom, sigle ou ville). S'il n'apparaît pas, « Mon établissement n'est pas dans la liste » ouvre la fiche à compléter : nom officiel, sigle, année de création, code officiel, adresse, e-mail, site et téléphone officiels. Cette fiche reste « en attente de vérification » et invisible des autres étudiants jusqu'à sa confirmation par un agent.", [
        "Saisissez le nom, le sigle ou la ville et cliquez sur « Rechercher » ; « Choisir » sélectionne l'établissement.",
        "Renseignez faculté, département ou filière, niveau (seules les années terminales sont admises : Licence 3, Graduat 3, Licence 2 ancien système, Master 2), matricule et année académique en cours.",
        "Cliquez sur « Enregistrer ».",
      ], 480),
      shot("s6-11-legitimite.png", "Étape 6 : carte d'étudiant, attestation et relevés", "La carte d'étudiant se photographie comme la pièce d'identité. L'attestation de fréquentation (1 ou 2 pages) et les relevés de cotes s'envoient en photo ou en PDF (3 Mo au plus). Le nombre de relevés dépend du niveau : un par année antérieure du cycle (2 pour une Licence 3), chacun avec son année académique.", undefined, 480),
      shot("s6-12-recapitulatif.png", "Étape 7 : récapitulatif", "Toutes les données et pièces s'affichent pour une dernière relecture. Une étape incomplète est signalée et bloque la soumission.", undefined, 520),
      shot("s6-13-declaration-et-code.png", "Déclaration sur l'honneur et soumission", "La déclaration est signée électroniquement (texte, date, empreinte du dossier). Une fausse déclaration entraîne l'exclusion définitive du programme.", [
        "Cochez « Je certifie sur l'honneur... ».",
        "Saisissez le code actuel de votre application d'authentification (un code ne sert qu'une fois).",
        "Cliquez sur « Soumettre mon dossier » : vous recevez un e-mail et un SMS de confirmation.",
      ], 220),
      shot("s6-14-statut-soumis.png", "La page de statut", "Menu « Statut du dossier ». Le dossier se relit en lecture seule ; il n'est plus modifiable, sauf en cas de demande de complément."),
      {
        type: "table",
        heading: "Les statuts possibles",
        columns: ["Statut affiché", "Signification", "Ce que vous pouvez faire"],
        widths: [130, 175, 170],
        rows: [
          ["Dossier en cours de saisie", "Brouillon non soumis", "Continuer ; un brouillon est supprimé 30 jours après sa création (rappel 7 jours avant)"],
          ["Dossier soumis, en cours de traitement", "Le dossier est en file, en revue ou en contre-validation", "Attendre la décision (72 h au plus)"],
          ["Complément demandé", "Un agent demande de renvoyer certaines pièces", "Renvoyer les pièces listées avant la date limite (7 jours)"],
          ["Dossier validé : votre compte est actif", "Vérification réussie", "Accéder à l'espace étudiant et candidater"],
          ["Votre dossier n'a pas pu être validé.", "Rejet", "Déposer un recours (30 jours) ; nouveau dossier après 30 jours"],
          ["Dossier clos", "Brouillon expiré ou complément sans réponse", "Commencer un nouveau dossier"],
        ],
      },
      {
        type: "note",
        title: "Le même message, quel que soit le motif",
        text: "Le statut ne dévoile jamais les contrôles internes : ni les alertes automatiques, ni la grille de l'agent, ni le motif d'un rejet. Un dossier en contre-validation reste affiché « Dossier soumis, en cours de traitement », et un rejet affiche toujours le même message, quelle qu'en soit la raison.",
      },
      shot("k-14-complement-demande.png", "Répondre à une demande de complément", "Exemple du jeu de démonstration : le recto de la pièce de Josué Kabeya était flou. Seules les pièces demandées redeviennent modifiables ; le délai de 72 h est suspendu pendant l'attente. Sans réponse dans le délai, le dossier est clos. Deux demandes au plus par dossier.", [
        "Ouvrez « Mon dossier » : l'encadré « Complément demandé » liste les pièces et la date limite.",
        "Reprenez chaque pièce demandée.",
        "Cochez la déclaration, saisissez le code de l'application et cliquez sur « Envoyer le complément ».",
      ], 440),
      shot("k-15-statut-rejete-recours.png", "Après un rejet : déposer un recours", "Exemple : Cédric Lukusa (dossier rejeté du jeu de démonstration). Le recours est examiné par un superviseur qui n'a pas traité le dossier ; il peut maintenir le rejet ou rouvrir le dossier, confié alors à un autre agent.", [
        "Dans « Statut du dossier », cadre « Déposer un recours » : expliquez en 20 à 2 000 caractères pourquoi le dossier devrait être réexaminé.",
        "Cliquez sur « Envoyer le recours ». Un seul recours est possible, dans les 30 jours suivant le rejet.",
      ], 400),
      shot("k-16-recours-en-cours.png", "Recours en cours d'examen", "La page indique la date du dépôt puis « examiné ». Indépendamment du recours, un nouveau dossier peut être soumis 30 jours après le rejet (date affichée) ; jamais si le demandeur figure sur la liste d'exclusion pour fraude. Un nouveau dossier reprend les saisies, pas les pièces.", undefined, 360),
      shot("s6-23-statut-valide.png", "Dossier validé", "Le compte est actif : « Accéder à mon espace étudiant » ouvre l'espace du chapitre {{etudiant}}. Pour modifier plus tard des données d'identité, il faut soumettre un nouveau dossier (« Commencer un nouveau dossier »)."),
    ],
  },
  {
    key: "kyuagents",
    title: "Vérificateurs et superviseurs KYU",
    intro:
      "Les dossiers KYU sont examinés par des agents nominatifs : vérificateurs (KYU_VERIFIER) et superviseurs (KYU_SUPERVISOR), distincts des administrateurs. Leur espace est /kyu-revue. Exemples : Patrick Ilunga (vérificateur) et Esther Mbuyi (superviseure), comptes de démonstration.",
    blocks: [
      {
        type: "text",
        heading: "Conditions d'accès",
        bullets: [
          "Le rôle est attribué par un administrateur (chapitre {{kyuadmin}}) mais reste inactif tant qu'un autre superviseur ne l'a pas approuvé : l'agent voit « En attente d'approbation ». Le tout premier superviseur est approuvé par une commande lancée sur le serveur.",
          "Un administrateur ne peut pas recevoir de rôle KYU, et un agent ne peut jamais traiter son propre dossier.",
          "Chaque agent utilise une clé de sécurité physique personnelle (USB ou NFC), enregistrée à la première connexion et présentée à chaque nouvelle session (valable 12 heures).",
        ],
      },
      shot("k-20-enregistrer-cle.png", "Enregistrer sa clé de sécurité", "En cas de perte, l'administrateur retire les clés de l'agent, qui en enregistre une nouvelle. Le menu « Mes clés de sécurité » permet d'ajouter une clé de secours (session déjà vérifiée).", [
        "Connectez-vous (e-mail et mot de passe), puis ouvrez « File de revue ».",
        "Nommez la clé, branchez-la et cliquez sur « Enregistrer ma clé » ; touchez-la quand elle clignote (deux fois : enregistrement puis ouverture de la session).",
        "Aux connexions suivantes, l'écran « Présentez votre clé de sécurité » la demande une fois par session.",
      ], 300),
      shot("s6-15-file-verificateur.png", "La file de revue et « Prendre le dossier suivant »", "Le vérificateur voit des compteurs, jamais une liste : il ne choisit pas son dossier. « Prendre le dossier suivant » lui attribue le dossier le plus urgent (escalades d'abord, puis l'échéance de 72 h la plus proche) et le verrouille à son nom pour 30 minutes, prolongées à chaque action. Sans action, le verrou expire et le dossier retourne dans la file.", undefined, 300),
      shot("k-21-file-dossier-en-cours.png", "Reprendre le dossier en cours", "Tant qu'un dossier est verrouillé à son nom, l'agent le reprend par « Reprendre le dossier en cours ». En tête du dossier : échéance, temps écoulé, compte à rebours du verrou, et les boutons « Prolonger », « Rendre à la file » et « Conflit d'intérêts ».", undefined, 280),
      shot("k-27-conflit-interets.png", "Déclarer un conflit d'intérêts", "Si l'agent connaît le demandeur ou a un intérêt personnel, « Conflit d'intérêts » puis « Déclarer le conflit et rendre le dossier » : le dossier retourne dans la file et lui devient inaccessible définitivement.", undefined, 160),
      shot("s6-17-dossier-alertes.png", "Les alertes automatiques en tête du dossier", "À la soumission, dix contrôles automatiques sont exécutés. Leurs alertes s'affichent en tête, avec leur explication : doublon (même numéro de pièce, téléphone, e-mail ou matricule), demandeur sur la liste d'exclusion (dossier envoyé directement au superviseur), plusieurs comptes depuis le même appareil ou la même adresse IP, document suspect (logiciel de retouche dans les métadonnées), pièce réutilisée, université à vérifier, parcours incohérent. Le demandeur n'en est jamais informé.", [
        "Pour chaque alerte, saisissez un commentaire d'examen, puis « Lever l'alerte (sans objet) » ou « Maintenir l'alerte ».",
        "Une alerte maintenue interdit la validation ; une validation avec une alerte levée passe en contre-validation.",
      ], 480),
      shot("k-36-alertes-document-suspect.png", "Exemple : alerte « document suspect »", "Dossier de démonstration de Divine Mukendi : les métadonnées des photos indiquent un logiciel de retouche (Adobe Photoshop), et l'établissement déclaré n'est pas encore vérifié.", undefined, 220),
      shot("k-22-g1-identite-cote-a-cote.png", "Examen côte à côte (G1, G2)", "Chaque section met les champs saisis (et leur forme normalisée) à côté de l'image de la pièce, avec zoom et plein écran. Les images arrivent filigranées au nom de l'agent avec l'heure ; il n'y a ni téléchargement ni menu contextuel, et chaque consultation est inscrite au journal d'audit.", undefined, 420),
      shot("s6-18-presence-video.png", "Présence (G3) : vidéo, geste et pièce", "La vidéo (filigranée au nom de l'agent), le geste demandé et la photo de la pièce sont affichés côte à côte : l'agent vérifie que le geste est exécuté, qu'il s'agit de la même personne et qu'aucun écran ni photo n'est filmé.", undefined, 340),
      shot("s6-19-universite-a-verifier.png", "Université (G7) : confirmer une fiche nouvelle", "Les coordonnées saisies par le demandeur ne doivent jamais servir à la vérification (avertissement rouge). L'agent confirme l'établissement à partir d'une source indépendante (liste officielle des établissements agréés, contact au ministère...) qu'il note, avec si possible un contact de la scolarité. « Infirmer » rejette la fiche et impose le rejet du dossier. Des fiches proches sont signalées en cas de risque de doublon ou d'imitation.", undefined, 480),
      {
        type: "table",
        heading: "La grille de revue G1 à G8",
        columns: ["Point", "Contrôle attendu"],
        widths: [110, 365],
        rows: [
          ["G1 Identité", "Nom, postnom, prénoms, sexe, date et lieu de naissance identiques à la pièce"],
          ["G2 Pièce", "Numéro, dates, autorité et lieu identiques à la pièce ; aspect authentique ; pas de signe de retouche"],
          ["G3 Présence", "Geste demandé exécuté ; même personne que sur la photo de la pièce ; pas d'écran ni de photo filmés"],
          ["G4 Carte d'étudiant", "Nom concordant ; établissement et année académique en cours"],
          ["G5 Attestation", "Établissement et année en cours ; mention de l'année terminale ; cachet et signature présents"],
          ["G6 Relevés", "Une année antérieure par relevé, consécutives, même établissement ou transfert explicable, progression cohérente"],
          ["G7 Université", "Établissement du référentiel, ou fiche nouvelle vérifiée sur une source indépendante"],
          ["G8 Alertes", "Chaque alerte automatique examinée et commentée"],
        ],
      },
      shot("k-28-grille-g7-g8.png", "Remplir la grille", "Chaque point est marqué « Conforme » ou « Non conforme » puis enregistré ; un « Non conforme » exige un commentaire.", undefined, 230),
      shot("k-26-decision-bloquee.png", "Aucune décision avant une grille complète", "Tant qu'un point de la grille n'est pas renseigné ou qu'une alerte n'est pas examinée, le cadre « Décision » l'indique et les boutons restent inactifs.", undefined, 150),
      {
        type: "table",
        heading: "Les décisions",
        columns: ["Décision", "Conditions", "Effet"],
        widths: [120, 180, 175],
        rows: [
          ["Valider le dossier", "8 points conformes, aucune alerte, établissement vérifié, instruit par un vérificateur", "Compte activé immédiatement ; e-mail et SMS"],
          ["Proposer la validation (contre-validation)", "Comme ci-dessus, avec au moins une alerte levée (ou dossier instruit par un superviseur)", "Activation après confirmation par un superviseur différent"],
          ["Demander un complément", "Pièce illisible ou manquante, incohérence explicable ; 2 demandes au plus", "Pièces listées modifiables 7 jours ; délai de 72 h suspendu"],
          ["Proposer un rejet", "Au moins un point non conforme ; motif codé et commentaire", "Rejet effectif après contre-validation ; liste d'exclusion si fraude"],
        ],
      },
      shot("k-29-demande-complement.png", "Demander un complément", "Cochez les pièces attendues (seules celles-ci redeviendront modifiables), ajoutez un commentaire interne facultatif et cliquez sur « Envoyer la demande ».", undefined, 260),
      {
        type: "note",
        title: "Rejet : motif interne codé",
        text: "« Proposer un rejet » demande un motif choisi dans une liste (pièce invalide, incohérence d'identité, échec de présence, statut étudiant non prouvé, fraude documentaire, doublon, exclusion) et un commentaire de 10 caractères au moins. Ce motif n'est jamais communiqué au demandeur. Les motifs « fraude documentaire » et « exclusion » inscrivent, à la confirmation, la pièce, le téléphone, l'e-mail, l'appareil et le matricule sur la liste d'exclusion.",
      },
      shot("s6-21-supervision-a-contre-valider.png", "Supervision", "Menu « Supervision » (superviseurs) : dossiers à contre-valider, file propre du superviseur (alertes « exclusion », dépassements de 72 h), escalades, dossiers en revue et recours en attente.", undefined, 360),
      shot("s6-22-contre-validation.png", "Contre-valider", "Un superviseur différent de l'instructeur confirme la proposition (« Confirmer ») ou la renvoie pour un nouvel examen (« Renvoyer pour nouvel examen », commentaire obligatoire : le dossier revient chez l'instructeur pour un nouveau tour de grille). Le système refuse qu'un même agent instruise et contre-valide.", undefined, 200),
      shot("s6-16-reaffectation.png", "Réaffecter un dossier", "Sur un dossier ouvert, le superviseur choisit un agent puis « Réaffecter » : le dossier est verrouillé au nom de cet agent.", undefined, 140),
      shot("k-37-revocation.png", "Révoquer un compte validé", "Si une fraude est découverte après validation, le superviseur choisit un motif, rédige un motif tracé et clique sur « Révoquer » : toutes les sessions du compte sont fermées immédiatement et ses identifiants rejoignent la liste d'exclusion.", undefined, 200),
      shot("k-38-recours-superviseur.png", "Trancher un recours", "Le superviseur motive sa décision (10 caractères au moins) : « Maintenir le rejet », ou « Rouvrir le dossier » en désignant l'agent qui le reprend (jamais celui qui l'a traité). Le demandeur ne voit que « examiné » ou le retour de son dossier au statut « soumis ».", undefined, 220),
      shot("k-33-liste-exclusion.png", "Liste d'exclusion", "Les valeurs exclues sont conservées sous forme d'empreintes et affichées masquées. Seul un superviseur peut retirer une entrée, avec un motif tracé.", undefined, 240),
      shot("k-34-agents-approbations.png", "Approuver les agents", "Menu « Agents » : rôle, approbation (« Amorçage serveur », « Approuvé par... » ou « En attente » avec le bouton « Approuver »), nombre de clés et dernière connexion. Un superviseur n'approuve jamais son propre rôle.", undefined, 260),
      shot("k-32-tableau-de-bord-72h.png", "Tableau de bord du délai de 72 heures", "Dossiers en file, délai médian de décision, part traitée dans les 72 h, dossiers en dépassement, escalades, compléments en attente et décisions sur la période choisie. À 48 h, un dossier est signalé aux superviseurs et remonte en tête de file ; à 72 h sans décision, il est affecté d'office à un superviseur et l'incident est tracé. Un dossier n'est jamais validé automatiquement.", undefined, 420),
    ],
  },
  {
    key: "kyuadmin",
    title: "Administration du KYU",
    intro:
      "Menu « Vérification KYU » du back-office. L'administrateur règle le dispositif : paramètres, référentiels, comptes des agents. Il n'a accès à aucune pièce et ne rend aucune décision sur un dossier.",
    blocks: [
      shot("k-40-admin-parametres.png", "Paramètres", "Chaque paramètre se modifie sans redéploiement, avec effet immédiat ; l'ancienne et la nouvelle valeur sont inscrites au journal d'audit.", undefined, 330),
      {
        type: "table",
        heading: "Principaux paramètres et valeurs par défaut",
        columns: ["Paramètre", "Défaut", "Rôle"],
        widths: [150, 80, 245],
        rows: [
          ["SLA_DECISION / SEUIL_ESCALADE", "72 h / 48 h", "Délai de décision ; signalement au superviseur"],
          ["DUREE_VERROU", "30 min", "Durée du verrou d'un dossier pris"],
          ["DELAI_COMPLEMENT / MAX_COMPLEMENTS", "7 j / 2", "Réponse à un complément ; nombre de demandes"],
          ["DELAI_RESOUMISSION / DELAI_RECOURS", "30 j / 30 j", "Nouveau dossier après rejet ; dépôt d'un recours"],
          ["VALIDITE_LIEN / DUREE_BROUILLON", "24 h / 30 j", "Lien de confirmation ; suppression d'un brouillon"],
          ["AGE_MIN / MARGE_EXPIRATION", "18 ans / 30 j", "Âge minimal ; validité restante de la pièce"],
          ["RESOLUTION_MIN_PIECE / TAILLE_MAX_FICHIER", "1 600 px / 3 Mo", "Qualité minimale ; taille d'un fichier"],
          ["SEUIL_INSCRIPTIONS / SEUIL_COMPTES_APPAREIL", "3 par heure / 2", "Inscriptions par IP et par appareil ; alerte multi-comptes"],
          ["CONSERVATION_VIDEO / CONSERVATION_REJET", "6 mois", "Suppression de la vidéo, d'un dossier rejeté sans fraude (à valider juridiquement)"],
          ["GESTES_VIDEO, TYPES_PIECE, NIVEAUX_TERMINAUX", "listes", "Gestes tirés, pièces acceptées, années terminales et relevés exigés"],
        ],
      },
      shot("k-41-admin-divisions.png", "Découpage administratif", "Provinces, villes et territoires, communes, secteurs et chefferies proposés aux demandeurs. Le référentiel initial est marqué « À valider » ; l'administrateur ajoute, modifie, désactive ou marque validée chaque entrée.", undefined, 300),
      shot("k-42-admin-universites.png", "Référentiel des universités", "Toutes les fiches, avec leur statut. Une fiche proposée par un demandeur reste « À vérifier » jusqu'à sa confirmation par un agent (ici l'ISPL, confirmée avec sa source) ; seul l'administrateur modifie ensuite une fiche vérifiée, modification tracée.", undefined, 360),
      shot("k-43-admin-agents.png", "Comptes des agents", "« Créer un compte d'agent » : nom, e-mail nominatif (jamais de compte partagé), téléphone, rôle. L'agent reçoit un lien pour choisir son mot de passe ; son rôle attend l'approbation d'un superviseur. « Retirer les clés » sert en cas de perte de la clé de sécurité.", undefined, 330),
      shot("k-45-admin-acces-refuse.png", "L'administrateur ne voit aucune pièce", "L'espace de revue lui est fermé (« Accès refusé ») ; il consulte en revanche le tableau de bord du délai de 72 h dans l'onglet « Délai de 72 h ».", undefined, 220),
    ],
  },
  {
    key: "regles",
    part: "MOTEUR D'ARBITRAGE ET SERVICES CITOYENS",
    title: "Moteur d'arbitrage : les règles en bref",
    intro:
      "Le moteur d'arbitrage mesure la contribution des entreprises au contenu local. Il attribue aux donneurs d'ordre (concessionnaires miniers) une Licence Sociale d'Opérer (LSO) et aux MPME sous-traitantes un Indice de Valeur Partagée (IVP). Ce chapitre résume, en mots simples, les règles appliquées automatiquement.",
    blocks: [
      {
        type: "table",
        heading: "Les grilles d'évaluation",
        columns: ["Grille", "Qui la remplit", "À quoi elle sert"],
        widths: [95, 150, 230],
        rows: [
          ["IVP", "La MPME (auto-évaluation)", "Indice de Valeur Partagée : classe de la MPME, contribution au contenu local."],
          ["PCL", "Le donneur d'ordre", "Plan de Conformité au Contenu Local : engagements déclarés."],
          ["IIAC", "Le régulateur (ou un auditeur invité), jamais l'entité", "Intégrité et anti-corruption : bénéficiaires effectifs, PPE, paiements..."],
          ["IAC", "Calculé, jamais saisi", "Baromètre citoyen : enquête des brigades auprès des ménages + sondage USSD."],
          ["SIC", "L'entité (facultatif)", "Score international complémentaire, en sus du score national."],
        ],
      },
      {
        type: "table",
        heading: "Les classes (paliers unifiés 35 / 60 / 85)",
        columns: ["Classe", "Score sur 100", "Lecture"],
        widths: [80, 140, 255],
        rows: [
          ["A", "85 et plus", "Excellence."],
          ["B", "de 60 à 84", "Conforme."],
          ["C", "de 35 à 59", "Insuffisant : sous surveillance."],
          ["D", "moins de 35, ou grille disqualifiée", "Rejet. Une note nulle sur un critère verrou disqualifie la grille : classe D quel que soit le total."],
        ],
      },
      {
        type: "text",
        heading: "Les règles de décision",
        bullets: [
          "Sas d'intégrité (IIAC) : en dessous de 35, le disjoncteur d'intégrité se déclenche, le compte est bloqué et le dossier est transmis à la CENAREF / IGF ; de 35 à 59, l'instruction est conditionnelle (audit forensic obligatoire avant toute commande ferme) ; à partir de 60, l'instruction est débloquée.",
          "Score LSO : moyenne du PCL retenu et de l'IAC (0,5 x PCL + 0,5 x IAC).",
          "Veto communautaire : un IAC inférieur à 35 bloque la licence, quel que soit le PCL.",
          "Discordance majeure : si le PCL déclaré dépasse l'IAC constaté de 30 points ou plus, la décision est « Discordance majeure » (rapport, suspension des dérogations, audit contradictoire de l'IGF).",
          "Verrou RSE : si la dotation RSE (0,3 % du chiffre d'affaires) est versée en retard au-delà du délai toléré (6 mois), le pilier P4 du PCL est ramené à zéro.",
          "Critère verrou : dans une grille, certains critères sont marqués « Critère verrou » ; une note nulle sur l'un d'eux disqualifie la grille entière. Dans l'IVP, le pilier P2 (travail décent) doit atteindre au moins 15 points sur 25 (clause de veto social de la grille IVP version 2, classeur v3 du pack v3.1 ; 12 points dans la version 1).",
          "Grilles en vigueur depuis le 23 octobre 2026 : IVP version 2 (veto social porté de 12 à 15 sur 25, barèmes précisés) et PCL version 2 (intitulés reformulés) ; maximums, pondérations et paliers de classe inchangés. Une évaluation garde la version de grille avec laquelle elle a été remplie.",
          "Un verrou n'est jamais compensé par une moyenne : il s'impose au score.",
        ],
      },
      {
        type: "text",
        heading: "L'IVP et la comparaison des offres",
        paragraphs: [
          "La comparaison des offres d'achat relève des calculateurs TCO (chapitre {{tco}}). Le donneur d'ordre y compare le coût complet de plusieurs offres et peut appliquer à chacune une bonification de comparaison selon son IVP : TCO évalué IVP = TCO x (1 - IVP/100 x 20 %), le coefficient de 20 % (« préférence GCL, base légale à confirmer ») étant un paramètre de référence de l'administration. Exemple : un TCO de 1 000 000 avec un IVP de 90 est comparé à 820 000. Le montant contractuel n'est jamais modifié ; l'IVP y est une hypothèse saisie pour chaque offre.",
          "Le disjoncteur d'intégrité reste en vigueur : une MPME dont l'IIAC validé est inférieur à 35, ou disqualifié, voit son compte bloqué ; entre 35 et 59, un audit forensic est requis avant toute commande ferme.",
        ],
      },
      {
        type: "text",
        heading: "Non-répudiation : une note soumise est scellée",
        paragraphs: [
          "Toute évaluation soumise reçoit une empreinte numérique (SHA-256) et ne peut plus être modifiée. Une correction passe par une « révision motivée » : une nouvelle évaluation est créée, l'originale reste intacte et consultable, et le motif est inscrit au journal d'audit. Une entité peut aussi « contester » une évaluation ; le régulateur tranche la contestation. Statuts successifs : Brouillon, Soumise, (En audit), Validée ; Contestée ou Remplacée le cas échéant.",
        ],
      },
    ],
  },
  {
    key: "pme",
    title: "Espace MPME (sous-traitant)",
    intro:
      "Adresse : /tableau-de-bord/pme. La MPME déclare son entité, réalise son auto-évaluation IVP et construit, avec l'« Argumentaire TCO », la démonstration chiffrée de ses offres face à l'offre importée (chapitre {{tco}}). Exemple utilisé : Atelier Mécanique Tshikala SARL (IVP 90, classe A).",
    blocks: [
      {
        type: "text",
        heading: "Première connexion : déclarer l'entité",
        steps: [
          "À la première connexion, l'espace affiche la carte « Déclarer votre entité ».",
          "Renseignez la raison sociale, le RCCM, le NIF, le numéro d'agrément ARSP, le secteur et le territoire / la province.",
          "Cliquez sur « Déclarer l'entité » : le tableau de bord de la MPME s'affiche.",
        ],
      },
      shot("25-pme-tableau-de-bord.png", "Tableau de bord MPME", "Trois indicateurs : IVP validé, classe et nombre d'auto-évaluations IVP (ici 90/100, classe A). Au-dessous : le score de chacun des cinq piliers IVP, le rappel des classes, la fiche de l'entité et l'historique des évaluations IVP.", undefined, 480),
      shot("26-pme-auto-evaluations.png", "Démarrer une auto-évaluation", "Une seule évaluation en cours par grille et par période. Le tableau « Mes évaluations » inclut aussi les grilles renseignées par le régulateur (IIAC).", [
        "Menu « Auto-évaluations » (ou bouton « Auto-évaluation IVP »).",
        "Choisissez la grille (IVP, ou SIC en complément) et la période (par exemple 2026).",
        "Cliquez sur « Nouvelle évaluation » : la grille de saisie s'ouvre.",
      ]),
      shot("27-pme-grille-saisie.png", "Saisir la grille : barème, preuves, pièces justificatives", "L'écran de saisie est le même pour toutes les grilles et tous les profils (capture prise ici sur une grille IVP vierge, vue depuis l'espace régulateur). Le total provisoire et le nombre de critères notés se mettent à jour à chaque saisie.", [
        "Pour chaque critère, lisez le libellé, le barème et la preuve attendue ; un badge rouge signale un « Critère verrou ».",
        "Saisissez la note (entre 0 et le maximum indiqué) et, si utile, un commentaire.",
        "Cliquez sur « Joindre une preuve » pour téléverser les pièces justificatives (elles sont analysées par l'antivirus).",
        "Cliquez à tout moment sur « Enregistrer le brouillon » ; vous pouvez revenir plus tard.",
        "Quand tous les critères sont notés, cliquez sur « Soumettre » puis « Confirmer la soumission ».",
      ], 520),
      {
        type: "note",
        title: "Attention : soumission définitive",
        text: "Une fois soumise, la note est scellée et ne peut plus être modifiée. Le régulateur la valide ensuite ; seule une évaluation validée détermine la classe de la MPME.",
      },
      shot("28-pme-evaluation-validee.png", "Consulter une évaluation soumise ou validée", "Classe, score total, score de chaque pilier, dates de soumission et de validation, somme de contrôle et empreinte de la note scellée ; au-dessous, le détail des notes, commentaires et preuves par critère (lecture seule)."),
      shot("29-pme-revision-contestation.png", "Révision motivée et contestation", "Le cadre « Actions », en bas de l'évaluation, propose deux démarches distinctes.", [
        "Pour corriger vos propres notes : cliquez sur « Réviser (motif obligatoire) », expliquez la correction (10 caractères au moins) puis « Créer la révision ». Une nouvelle évaluation est créée ; l'originale reste intacte.",
        "Pour contester une évaluation (par exemple l'IIAC fixé par le régulateur) : cliquez sur « Contester », exposez précisément les critères contestés et les éléments à l'appui, puis « Envoyer la contestation ».",
        "Le régulateur tranche : contestation acceptée (l'évaluation reste contestée jusqu'à une révision) ou rejetée (retour au statut « soumise »). La décision s'affiche dans le cadre « Contestations ».",
      ]),
      shot("30-pme-bloquee.png", "Compte bloqué par le disjoncteur d'intégrité", "Exemple : Mbuyu Sécurité & Gardiennage, dont l'IIAC est disqualifié faute de déclaration des bénéficiaires effectifs. Tant que le blocage dure, aucune nouvelle évaluation n'est possible ; la MPME peut contester l'évaluation IIAC, et seul le régulateur peut lever le blocage par une décision motivée (chapitre {{regulateur}})."),
      shot("s10-01-pme-tco-liste.png", "Argumentaire TCO", "Menu « Argumentaire TCO » : les dossiers de la MPME, avec leur onglet, leur statut et leur version. Quatre types d'argumentaire : Équipement, Intrant ou fourniture récurrente, Service ou consultance, et MPME importatrice (trajectoire de localisation d'un produit aujourd'hui importé). Exemple de démonstration : un dossier « MPME importatrice » renvoyé en correction par le Jury Spécial. Mode d'emploi au chapitre {{tco}}, démonstration au chapitre {{s10}}."),
      shot("113-pme-tco-partage.png", "Partager un argumentaire avec un donneur d'ordre", "Onglet « Partage » d'un argumentaire : la MPME choisit le donneur d'ordre (client) qui pourra le consulter et le commenter, sans le modifier. « Retirer » met fin au partage. Un donneur d'ordre ne voit jamais l'argumentaire d'une MPME sans ce partage.", undefined, 480),
    ],
  },
  {
    key: "do",
    title: "Espace donneur d'ordre",
    intro:
      "Adresse : /tableau-de-bord/donneur-ordre. Le donneur d'ordre (concessionnaire) déclare son entité, ses bénéficiaires effectifs et sa dotation RSE, remplit son PCL, reçoit le projet de décision LSO et peut y répondre pendant 30 jours, télécharge le document de décision, soumet ses problématiques industrielles aux étudiants et aux chercheurs, compare ses achats avec le calculateur TCO et répond aux signalements du Baromètre citoyen qui visent ses concessions. S'il finance le projet d'un boursier, il le suit dans « Projets financés » (/tableau-de-bord/donneur-ordre/suivi, chapitre {{suivi}}). Exemple utilisé : Nzuri Cuivre & Cobalt SA (LSO 88,2, classe A).",
    blocks: [
      shot("32-do-tableau-de-bord.png", "Vue d'ensemble", "Les trois scores (PCL, IIAC, IAC), le cadre « Problématiques » (publiées, en cours d'examen, accès à la liste et au formulaire), la dernière décision LSO (classe, score, issue, sas d'intégrité, verrous éventuels) avec l'histogramme PCL / IAC, puis la fiche de l'entité. Le bouton « Détail et attestation » ouvre la décision. Les entrées « Sujets à valider », « Mes validations et mes sujets », « Proposer un sujet » et « Propriété réelle des fournisseurs » du menu de cette capture viennent de modules fermés en production (Sujets, Registre de la propriété réelle).", undefined, 440),
      shot("33-do-profil.png", "Profil, bénéficiaires effectifs et dotation RSE", "Ces informations alimentent l'évaluation IIAC (critère AC1.1) et le verrou RSE.", [
        "Menu « Profil, bénéficiaires, RSE ».",
        "Bénéficiaires effectifs : pour chaque personne physique ultime, saisissez nom complet, nationalité et part (%), cochez « Personne politiquement exposée (PPE) » si c'est le cas, puis « Ajouter ». Les parts déclarées doivent totaliser 100 %.",
        "Dotation RSE (0,3 % du chiffre d'affaires) : saisissez la période, le montant dû, l'échéance, le montant versé et la date de versement, joignez la preuve de versement, puis « Déclarer la dotation ». Le statut (soldée, en retard...) s'affiche dans le tableau.",
      ], 560),
      shot("34-do-evaluations.png", "Évaluations et auto-évaluation PCL", "Le donneur d'ordre renseigne le PCL (et le SIC). L'IIAC est évalué par le Programme ou un auditeur invité, jamais par l'entité ; l'IAC est calculé à partir de la collecte citoyenne.", [
        "Menu « Évaluations » : choisissez la grille PCL et la période, puis « Nouvelle évaluation ».",
        "Remplissez la grille comme décrit au chapitre {{pme}} (notes, commentaires, preuves), enregistrez le brouillon puis soumettez.",
        "La révision motivée et la contestation fonctionnent comme pour les MPME.",
      ], 420),
      shot("35-do-decision.png", "Décision LSO et dossier LSO", "En tête, le cadre « Dossier LSO » (référence DOS-LSO-..., étape, site, province, secteur, note totale sur 100, date de notification du projet, fin de la contradiction, décision du Comité, date de validation, numéro d'attestation). Puis la décision du moteur : classe, score LSO (0,5 x PCL + 0,5 x IAC), issue, sas d'intégrité, état de publication et seuils utilisés, les quatre scores (IIAC, PCL retenu, IAC, LSO), les verrous et la motivation, règle par règle.", [
        "Menu « Décisions LSO », puis « Détail » sur la décision voulue.",
        "Cliquez sur « Télécharger le document de décision » : ce PDF est remis à l'entreprise ; il n'est pas public.",
        "Quand le Comité d'évaluation LSO du Programme notifie le projet de décision, une contradiction de 30 jours s'ouvre : le bouton « Déposer mes observations » permet d'y répondre. Le Comité tient compte des observations dans sa décision motivée.",
        "Seules les décisions des classes A et B, validées après la contradiction, pourront être publiées à l'index public, avec un numéro d'attestation GCL-LSO-AAAA-NNNNN attribué par le système. L'index n'ouvre pas avant le 30 juin 2028 (chapitre {{lot13-lso}}) : en attendant, l'attestation reste « Non attribuée ».",
      ]),
      shot("36-do-decision-histogramme.png", "Histogramme PCL / IAC et analyse d'écart", "Pour chaque axe, l'engagement déclaré (PCL, en bleu) est comparé au constat communautaire (IAC, en orange). La ligne pointillée marque le seuil de veto communautaire (35 %). Le tableau indique l'écart et le statut de chaque axe : « Conforme », ou « Sous surveillance » avec un triangle d'alerte en cas de discordance."),
      shot("37-do-decision-verrous.png", "Exemple de décision avec verrous : discordance majeure", "Kitoko Mining Resources : dotation RSE 2025 en retard (verrou RSE, pilier P4 ramené à zéro : PCL retenu 82 au lieu de 97 déclaré) et IAC de 42,02, soit un écart de 39,98 points : l'issue est « Discordance majeure ». Chaque verrou indique l'autorité compétente.", undefined, 560),
      shot("l13-24-do-dossier-lso.png", "La page complète d'une décision", "Exemple de démonstration (Nzuri Cuivre & Cobalt SA, classe A) : dossier LSO au stade « Brouillon », décision du moteur, histogramme et cadre « Traçabilité » avec l'empreinte de la décision. L'ancienne page publique de vérification d'un certificat (/lso/verification/...) n'existe plus : elle renvoie vers /lso/verifier, qui vérifiera les attestations GCL-LSO après l'ouverture de l'index.", undefined, 700),
      shot("s7-05-do-problematiques.png", "Problématiques du donneur d'ordre", "Un donneur d'ordre est aussi une entreprise : il soumet ses défis industriels aux étudiants et aux chercheurs du programme, avec la même modération que les entreprises (chapitre {{entreprise}}). Le nom affiché aux candidats est la raison sociale de l'entité déclarée. Démonstration au chapitre {{s7}}.", [
        "Menu « Nouvelle problématique » (ou bouton du cadre « Problématiques » de la vue d'ensemble) : guichet, titre, description, défi, contraintes, compétences, livrables, localisation, budget, échéance ; « Publier la problématique ».",
        "La problématique est « Soumise » puis, après la décision du programme, « Publiée » ; le cadre « Problématiques » de la vue d'ensemble compte les problématiques publiées et en cours d'examen.",
        "Menu « Problématiques » : chaque problématique ouvre sa page et ses candidats retenus.",
      ]),
      shot("s9-01-do-tco-liste.png", "Calculateur TCO", "Menu « Calculateur TCO » : comparer le coût total de possession de plusieurs offres avant un achat (Équipement : trois offres ; Intrant ou fourniture récurrente ; Service ou consultance), enregistrer des versions, les signer et les soumettre au Jury Spécial. Mode d'emploi au chapitre {{tco}}, démonstration au chapitre {{s9}}."),
      shot("114-do-tco-partages.png", "Argumentaires partagés par des MPME", "Sous ses propres dossiers, le donneur d'ordre trouve les argumentaires TCO que des MPME ont choisi de lui partager (ici celui de l'Atelier Mécanique Tshikala) : il les consulte et les commente dans l'onglet « Échanges ».", undefined, 480),
      shot("41-do-doleances-traitement.png", "Baromètre citoyen : signalements reçus et réponse au citoyen", "Page « Baromètre citoyen : signalements » (anciennement « Doléances »). Les compteurs en haut (signalements reçus, en cours, taux de résolution, délai médian de clôture) comptent dans les indicateurs du Baromètre et le critère IAC AC5.1. Le contact éventuel du citoyen reste chiffré et n'est jamais affiché ; une photo jointe n'est jamais transmise à l'entreprise (seule la mention « Une photo est jointe » apparaît). Exemple de démonstration : le forage de Kasulo, chez Nzuri Cuivre & Cobalt SA ; la liste des statuts est dépliée pour la capture.", [
        "Menu « Baromètre citoyen » : chaque signalement affiche son code de suivi, son statut, sa catégorie, le lieu et la date.",
        "Cliquez sur « Traiter », choisissez le nouveau statut et rédigez la réponse au citoyen, puis « Enregistrer ».",
        "Ordre des statuts : « Reçu », puis « Pris en compte » (accusé de réception, à faire rapidement), « En traitement », enfin « Clôturé : résolu » ou « Clôturé : non recevable ». Une clôture exige une réponse motivée (10 caractères au moins).",
        "Le citoyen voit la réponse en saisissant son code de suivi sur /barometre/suivi (chapitre {{citoyens}}).",
      ], 480),
    ],
  },
  {
    key: "regulateur",
    title: "Espace régulateur (ARSP / Mines)",
    intro:
      "Adresse : /tableau-de-bord/regulateur. Le régulateur suit l'ensemble des entités, valide les évaluations, note l'IIAC, déclenche le calcul de la décision LSO par le moteur, tranche les contestations et invite les auditeurs. Il ne lit pas les signalements du Baromètre citoyen ni leurs photos : depuis la décision du client du 14 novembre 2026, le Programme est seul à les voir, dans l'administration (chapitre {{lot14-admin-barometre}}). Depuis le 12 novembre 2026, la suite de la décision (projet notifié, contradiction de 30 jours, décision motivée) relève du Comité d'évaluation LSO du Programme, et la publication de l'index de la Coordination Générale (chapitre {{lot13-lso}}).",
    blocks: [
      shot("42-reg-tableau-de-bord.png", "Tableau de bord consolidé et indicateurs", "Première ligne : entités évaluées, comptes bloqués (IIAC inférieur à 35), évaluations à valider et contestations ouvertes (ces deux cartes mènent à la file de travail). Deuxième ligne : indicateurs du MoU (délai médian entre dossier complet et décision, cible 15 jours ouvrables ; décisions rendues dans le délai ; part des campagnes IAC recevables, cible 100 %). Puis la répartition par classe et par issue."),
      shot("43-reg-ecarts.png", "Analyse des écarts PCL / IAC", "Une ligne par entité : PCL déclaré, IAC constaté, écart, classe et issue. Un écart de 30 points ou plus est signalé par un triangle (discordance) ; la mention « Audit forensic requis » signale une instruction conditionnelle. Le nom de l'entité ouvre sa fiche."),
      shot("44-reg-entites.png", "Entités évaluées", "Liste des MPME et donneurs d'ordre inscrits, filtrable par type et par recherche (nom, RCCM, n° ARSP). Une entité bloquée porte le badge « Bloquée »."),
      shot("45-reg-entite-detail.png", "Fiche d'une entité : notation IIAC et décision LSO", "Exemple : Mwinda Metals SA (IIAC 48, actionnaire majoritaire PPE).", [
        "Notation IIAC : dans « Évaluations », choisissez la grille IIAC et la période, puis « Nouvelle évaluation » ; remplissez et soumettez la grille (même écran qu'au chapitre {{pme}}). L'IIAC n'est jamais saisi par l'entité elle-même.",
        "Décision LSO : dans « Décision LSO », vérifiez la période puis cliquez sur « Rendre la décision ». Il faut des évaluations IIAC et PCL validées pour la période et un IAC validé. Le document de décision PDF est généré automatiquement ; il est remis à l'entreprise et n'est pas public.",
        "Le bouton « Inviter un auditeur » (en haut) prépare une invitation pour cette entité.",
        "Le régulateur peut aussi compléter les bénéficiaires effectifs et la dotation RSE d'un donneur d'ordre.",
        "Entité bloquée par le disjoncteur d'intégrité : un cadre « Entité bloquée » propose « Débloquer l'entité » ; le motif (par exemple un nouvel IIAC validé après audit forensic) est obligatoire et conservé au journal d'audit.",
      ], 560),
      shot("46-reg-file.png", "File de validation et contestations", undefined, [
        "Menu « Validations et contestations ».",
        "Contestations ouvertes : lisez le motif (ici la MPME Mbuyu conteste sa note AC1.1), ouvrez l'évaluation si besoin, puis cliquez sur « Trancher ». Cochez « Contestation fondée (acceptée) » ou non, motivez la décision et « Enregistrer la décision ».",
        "Évaluations à valider : la plus ancienne en premier. Ouvrez-la, vérifiez notes et preuves, puis « Valider l'évaluation ». Une évaluation contestée ne peut pas être validée tant que la contestation est ouverte.",
      ]),
      shot("47-reg-evaluation-iiac.png", "Évaluation IIAC validée", "Classe, score, piliers, empreinte, puis les notes par critère avec les commentaires du régulateur (ici : déclaration UBO non attestée, filtrage PPE incomplet). Les critères verrous sont marqués d'un cadenas.", undefined, 520),
      shot("48-reg-decision-mwinda.png", "Décision conditionnelle : audit forensic requis", "IIAC entre 35 et 59 : la décision affiche le bandeau « Instruction conditionnelle » et le sas « Conditionnel ». Un audit forensic est requis avant toute commande ferme."),
      shot("l13-25-reg-decision-mwinda-suite.png", "La page complète d'une décision, vue par le régulateur", "Le régulateur voit la décision en lecture seule : cadre « Dossier LSO », décision du moteur, histogramme et « Traçabilité ». Il ne publie plus rien : la publication à l'index public suit le dossier LSO (Comité d'évaluation LSO, puis Coordination Générale) et n'est pas possible avant le 30 juin 2028 (chapitre {{lot13-lso}}).", undefined, 700),
      shot("49-reg-auditeurs.png", "Invitations d'auditeurs et déclenchement d'un audit", "Invitations nominatives et limitées dans le temps, émises par la Coordination Générale ou l'ARSP, jamais par l'entité auditée.", [
        "Menu « Auditeurs invités » (ou bouton « Inviter un auditeur » sur la fiche d'une entité).",
        "Choisissez l'auditeur (comptes accrédités) et l'entité à auditer.",
        "Décrivez la mission (10 caractères au moins) et sa durée en jours (1 à 180), puis « Inviter ». L'auditeur reçoit une notification.",
        "Dans « Invitations », « Révoquer » retire immédiatement l'accès de l'auditeur.",
        "Déclencher un audit sur une évaluation soumise ou validée : ouvrez-la, cadre « Actions », « Déclencher un audit », motif, puis « Déclencher l'audit ». L'évaluation passe « En audit » et l'entité est notifiée ; après l'avis de l'auditeur, le régulateur la valide de nouveau (chapitre {{s5}}).",
      ], 520),
    ],
  },
  {
    key: "auditeur",
    title: "Espace auditeur",
    intro:
      "Adresse : /tableau-de-bord/auditeur. L'auditeur accède à une entité, à ses évaluations et à leurs pièces justificatives uniquement pendant une invitation active. Chaque avis d'audit est signé (empreinte SHA-256) et horodaté.",
    blocks: [
      shot("51-aud-missions.png", "Mes missions", "Chaque invitation indique l'entité, la période de la mission et son objet, avec le badge « Active », « Expirée » ou « Révoquée ». Seules les missions actives s'ouvrent."),
      shot("52-aud-entite.png", "Entité auditée : évaluations et pièces", "Fiche de l'entité, évaluations (bouton « Ouvrir »), bénéficiaires effectifs déclarés (avec le badge PPE le cas échéant) et décisions LSO.", [
        "Cliquez sur la mission active.",
        "Ouvrez l'évaluation à auditer : les notes, commentaires et preuves sont en lecture seule ; cliquez sur une pièce pour la télécharger.",
      ], 520),
      shot("53-aud-certification.png", "Signer l'avis d'audit", undefined, [
        "En bas de l'évaluation, dans « Actions », choisissez l'avis : « Conforme », « Conforme avec réserves » ou « Non conforme ».",
        "Rédigez le rapport d'audit : pièces examinées, constats, réserves éventuelles (20 caractères au moins).",
        "Cliquez sur « Signer l'avis d'audit ». L'avis est scellé, horodaté et visible dans le cadre « Avis d'auditeurs » ; le régulateur le prend en compte pour valider l'évaluation.",
      ]),
    ],
  },
  {
    key: "brigades",
    title: "Brigades de collecte (IAC)",
    intro:
      "Les enquêteurs de brigade recueillent, ménage par ménage, le baromètre citoyen d'acceptabilité communautaire (IAC). La collecte se fait dans l'application mobile « GCL Brigades », qui fonctionne hors ligne ; la page web sert seulement à suivre les campagnes affectées.",
    blocks: [
      shot("54-brigade-campagnes.png", "Page web de la brigade", "Adresse : /tableau-de-bord/brigade. Pour chaque campagne ouverte affectée : concession, période, chefferies, règles (photos minimum, précision GPS) et avancement (ménages, chefferies, quorum, formulaires refusés). Dans les données de démonstration, les trois campagnes sont déjà closes, d'où le message « Aucune campagne ouverte »."),
      {
        type: "text",
        heading: "Application mobile : parcours d'un formulaire",
        steps: [
          "Connexion (réseau requis la première fois) avec le même compte que sur le web (e-mail, mot de passe, code MFA si demandé). Seuls les comptes « Enquêteur de brigade » sont acceptés.",
          "« Mes campagnes » : les campagnes ouvertes qui vous sont affectées sont téléchargées avec leur périmètre, leurs chefferies, leurs questions et leurs règles. Tirez l'écran vers le bas pour actualiser.",
          "Ouvrez une campagne : avancement au dernier téléchargement, formulaires en attente, règles de recevabilité. Touchez « Nouveau formulaire ».",
          "Information et consentement : lisez au ménage le texte affiché (objet de l'enquête, anonymat, photos des lieux et ouvrages et non des personnes, droit de refuser), puis cochez « Le ménage a été informé et accepte de répondre ». En cas de refus, l'assistant s'arrête sans rien enregistrer.",
          "Ménage : saisissez l'identifiant du ménage (jamais de nom) et choisissez la chefferie.",
          "GPS : attendez que la précision affichée soit suffisante (10 m par défaut). La position n'est retenue que si elle est dans le périmètre, non simulée, et pas à moins de 3 m d'un autre formulaire de la même chefferie.",
          "Réponses : pour chaque question, choisissez une note de 0 à 4 selon le barème affiché.",
          "Photos : prenez au moins le nombre de photos demandé avec l'appareil photo intégré (la galerie n'est pas accessible). Un bandeau (campagne, concession, GPS, précision, date et heure) est incrusté dans chaque photo.",
          "Récapitulatif puis « Enregistrer » : le formulaire est scellé (empreinte SHA-256) et chiffré sur le téléphone.",
          "Synchronisation : dès que le réseau revient (ou avec le bouton « Synchroniser » de la file d'envoi), les photos puis les formulaires sont envoyés. Chaque formulaire reçoit un verdict « accepté » ou « refusé » avec son motif ; il est ensuite effacé du téléphone.",
        ],
      },
      { type: "diagram", kind: "mobile" },
      {
        type: "note",
        title: "Pourquoi un formulaire est-il refusé ?",
        text: "Hors du périmètre de la concession, précision GPS insuffisante, nombre de photos insuffisant, doublon de position ou de ménage. Depuis le détail d'une campagne, l'enquêteur peut aussi enregistrer un signalement du Baromètre citoyen au nom d'un habitant (l'application mobile l'appelle encore « doléance » : lieu, catégorie, description, contact facultatif) : son code de suivi s'affiche dans la file d'envoi après synchronisation. Les anciennes catégories encore en file d'attente dans une ancienne version de l'application sont converties à l'arrivée.",
      },
    ],
  },
  {
    key: "adminarb",
    title: "Administration du moteur d'arbitrage",
    intro:
      "Réservé à la Coordination Générale (administrateurs). Menu « Moteur d'arbitrage » du back-office : référentiels versionnés (grilles et seuils), campagnes de collecte IAC et index public LSO (activation à double validation, chapitre {{lot13-lso}}).",
    blocks: [
      shot("55-admin-arbitrage.png", "Moteur d'arbitrage : accueil", "Quatre accès (grilles d'évaluation, seuils du moteur, campagnes IAC, index public LSO) et le rappel des seuils actifs. L'ancien bouton « Activer l'index public » a disparu : l'index s'ouvre désormais par une activation à double validation, impossible avant le 30 juin 2028 (chapitre {{lot13-lso}})."),
      shot("56-admin-grilles.png", "Grilles d'évaluation", "Les cinq grilles (IAC, IIAC, IVP, PCL, SIC) avec leur version publiée, leur nombre de piliers et de critères, et leur total."),
      shot("57-admin-grille-detail.png", "Détail d'une grille et nouvelle version", "Une grille publiée n'est jamais modifiée : une révision publie une nouvelle version, et les décisions passées gardent la leur.", [
        "Ouvrez une grille : piliers, critères, barèmes, preuves attendues, organes de contrôle, critères verrous.",
        "Cliquez sur « Préparer une nouvelle version » : modifiez libellés, points maximum, barèmes, preuves ou organes de contrôle.",
        "Saisissez la note de version (motif de la révision, tracé au journal d'audit) puis « Publier la version N ». L'ancienne version est retirée mais conservée dans « Historique des versions ».",
      ]),
      shot("58-admin-seuils.png", "Seuils du moteur", "Paliers de classe (85 / 60 / 35), sas IIAC (rejet en dessous de 35, déblocage à partir de 60), veto IAC (35), écart de discordance (30), pondérations LSO (0,5 / 0,5), retard RSE toléré (6 mois) et pilier PCL concerné (P4).", [
        "Modifiez les valeurs voulues et saisissez le motif de la nouvelle version.",
        "Cliquez sur « Publier la version N » : elle devient active immédiatement. Les décisions déjà rendues conservent la version qui les a produites (visible dans « Historique »).",
      ], 520),
      shot("59-admin-campagnes.png", "Campagnes IAC", "Liste des campagnes avec leur concession, période, nombre de chefferies et statut (Brouillon, Ouverte, Close)."),
      shot("61-admin-campagne-nouvelle.png", "Créer une campagne : périmètre et règles", undefined, [
        "Cliquez sur « Nouvelle campagne ».",
        "Choisissez la concession (donneur d'ordre) et la période ; saisissez l'intitulé, le territoire et l'organisme superviseur indépendant.",
        "Listez les chefferies (une par ligne ou séparées par des virgules).",
        "Tracez le périmètre : soit sommet par sommet (latitude, longitude en degrés décimaux, « Ajouter un sommet »), soit en collant un GeoJSON exporté de QGIS ou geojson.io (onglet « Coller un GeoJSON »). Un aperçu du contour s'affiche.",
        "Réglez les règles de recevabilité : ménages minimum (100), chefferies minimum (3), précision GPS maximale (10 m), photos minimum par formulaire (2). Cliquez sur « Créer la campagne » : elle est créée en brouillon.",
      ], 560),
      shot("60-admin-campagne-detail.png", "Enquêteurs, ouverture, clôture et calcul de l'IAC", "Exemple : campagne de Kolwezi, close, quorum atteint (110 ménages sur 100, 4 chefferies sur 3), 4 formulaires refusés, 64 votes USSD dont 81,25 % favorables (6 points au critère AC1.3).", [
        "Brigades affectées : choisissez un enquêteur de brigade puis « Affecter ». Seuls les enquêteurs affectés peuvent synchroniser des formulaires pour cette campagne.",
        "Cliquez sur « Ouvrir la collecte » : la campagne apparaît dans l'application des brigades et dans le menu USSD *404#.",
        "Suivez « Avancement et recevabilité » ; à la fin, cliquez sur « Clore la collecte ».",
        "Quand le quorum est atteint, cliquez sur « Calculer l'IAC » : l'évaluation IAC est créée et doit ensuite être validée par le régulateur.",
      ], 560),
    ],
  },
  {
    key: "citoyens",
    title: "Citoyens et communautés",
    intro:
      "Sans créer de compte, tout citoyen peut signaler un problème, ou saluer une bonne pratique, sur une entreprise ou un site près de chez lui avec le formulaire « Faire entendre votre voix » du Baromètre citoyen de l'acceptabilité, puis suivre son dossier avec son code ; il peut aussi consulter la page de l'index public des LSO (en attente jusqu'au 30 juin 2028) et, par simple téléphone, répondre au sondage USSD *404#.",
    blocks: [
      shot("l14-02-barometre-faire-entendre.png", "Faire entendre votre voix : le formulaire", "Page /barometre/faire-entendre-votre-voix (menu « Participer », rubrique « Baromètre citoyen de l'acceptabilité », ou pied de page). Elle remplace l'ancienne page de dépôt des doléances : l'adresse /doleances y mène automatiquement, et un ancien lien de suivi /doleances/suivi?code=... mène à /barometre/suivi. Sur la capture, le choix « Autre entreprise ou site » est sélectionné et la liste des catégories est dépliée : Emploi local ; Salaires et conditions de travail ; Sous-traitance et achats locaux ; Prête-nom ; Engagements envers la communauté ; Environnement et santé ; Terres et ressources ; Sécurité et respect des personnes ; Bonne pratique à saluer ; Autre.", [
        "Choisissez l'entreprise ou le site concerné dans la liste (concessions et donneurs d'ordre enregistrés). S'il n'y figure pas (supermarché, grand magasin, usine, chantier...), choisissez « Autre entreprise ou site » et écrivez son nom.",
        "Indiquez le lieu : province, ville ou territoire, commune, quartier, chefferie ou village.",
        "Choisissez la catégorie. « Bonne pratique à saluer » sert à dire du bien d'une entreprise qui tient parole.",
        "Décrivez les faits : quoi, où, quand, qui est touché (20 caractères au moins).",
        "Joignez si vous le pouvez une photo (JPEG ou PNG) ou un PDF, 10 Mo au plus. Elle est vérifiée, chiffrée et lue par le Programme seul : elle n'est jamais transmise à l'entreprise.",
        "Laissez éventuellement un téléphone ou un e-mail : il est chiffré et n'est jamais affiché, ni à l'entreprise ni publiquement.",
        "Cliquez sur « Envoyer le signalement ».",
      ], 620),
      shot("63-citoyen-doleance-formulaire.png", "Exemple : un site enregistré", "Formulaire rempli avec l'exemple de démonstration du forage communautaire de Kasulo (concession Nzuri Cuivre & Cobalt SA, catégorie « Engagements envers la communauté »). Ce signalement avait été déposé avec l'ancienne liste de catégories (« Ouvrages RSE ») : les anciennes catégories ont été reportées automatiquement sur les nouvelles (Eau et santé, Nuisances : « Environnement et santé » ; Ouvrages RSE : « Engagements envers la communauté »).", undefined, 520),
      shot("l14-02b-barometre-rempli.png", "Exemple : une autre entreprise, avec photo", "Signalement de démonstration déposé pour ce guide : un grand magasin fictif de Lubumbashi, catégorie « Salaires et conditions de travail », photo fictive jointe, sans coordonnées.", undefined, 520),
      {
        type: "note",
        title: "Corruption ou crainte de représailles",
        text: "Pour un signalement de corruption, ou si vous craignez des représailles, la page renvoie vers le « canal d'alerte éthique sécurisé ». Ce portail dédié n'est pas encore en ligne : pour l'instant, le lien mène à la page Contact, objet « Signaler un manquement » (/contact?objet=manquement), traité de façon confidentielle.",
      },
      shot("l14-03-barometre-envoye.png", "Code de suivi", "Après l'envoi : « Signalement enregistré » et le code de suivi (format DOL-XXXX-XXXX). Notez-le précieusement : c'est le seul moyen de suivre le dossier. Aucun courriel ni SMS n'est envoyé.", undefined, 420),
      shot("l14-04-barometre-suivi.png", "Suivre mon dossier", "Page /barometre/suivi (lien « Suivre mon dossier ») : saisissez le code puis « Rechercher ». Le dossier montre quatre étapes : Réception, Transmission (l'entreprise a accusé réception), Réponse de l'entreprise, Clôture ; puis l'entreprise ou le site visé et la catégorie. Ici, le signalement de démonstration vient d'être reçu.", undefined, 480),
      shot("66-citoyen-suivi.png", "Un dossier avec la réponse de l'entreprise", "Le signalement de démonstration de Kasulo : reçu, transmis (accusé de réception de la concession), réponse de l'entreprise affichée en bas ; la clôture n'est pas encore faite. Le citoyen ne voit jamais le nom de la personne qui a traité son dossier.", undefined, 520),
      { type: "diagram", kind: "grievance" },
      shot("65-citoyen-index-lso.png", "Index public LSO", "Page /index-lso, aussi accessible depuis le pied de page (« Index public des LSO »). Avant l'ouverture, elle affiche « Premier index : 30 juin 2028 », explique ce que mesure la LSO et comment une décision est établie, et propose « Être averti de la publication ». Aucune décision n'y apparaît avant cette date (chapitre {{lot13-lso}})."),
      {
        type: "text",
        heading: "Vérifier une attestation LSO",
        paragraphs: [
          "Après l'ouverture de l'index (30 juin 2028), chaque attestation GCL-LSO portera un numéro GCL-LSO-AAAA-NNNNN et un QR code menant à /lso/verifier/<numéro>. D'ici là, la page /lso/verifier affiche un formulaire désactivé : aucune attestation GCL-LSO n'existe encore (chapitre {{lot13-lso}}).",
        ],
      },
      {
        type: "text",
        heading: "Sondage USSD *404# (tout téléphone, sans Internet)",
        paragraphs: [
          "Pendant une campagne de collecte ouverte, les habitants peuvent donner leur avis anonyme en composant *404# depuis n'importe quel téléphone. Le numéro n'est jamais conservé en clair (seule une empreinte l'est, pour empêcher de voter deux fois). La part de réponses « Oui » à la première question alimente le critère AC1.3 de l'IAC.",
        ],
        steps: [
          "Composez *404#. Si plusieurs consultations sont ouvertes, choisissez la concession dans la liste (5 au plus) en tapant son numéro.",
          "Question 1 : « Globalement, la présence de [concession] est-elle favorable à votre communauté ? » : 1 Oui, 2 Non.",
          "Question 2 : « L'accès à l'eau potable s'est-il amélioré depuis 12 mois ? » : 1 Oui, 2 Non, 3 Ne sait pas.",
          "Question 3 : « Un membre de votre ménage a-t-il été embauché localement ? » : 1 Oui, 2 Non.",
          "Message final : « Merci. Votre avis anonyme est enregistré. » Un second essai depuis le même numéro affiche « Vous avez déjà participé à cette consultation ».",
        ],
      },
      { type: "diagram", kind: "ussd" },
    ],
  },
  {
    key: "tco",
    part: "CALCULATEURS TCO : MODE D'EMPLOI",
    title: "Calculateurs TCO et Jury Spécial",
    intro:
      "Les calculateurs TCO (coût total de possession) comparent une offre locale et une offre importée, ou plusieurs offres, sur toute leur durée de vie. Chaque dossier est versionné, signé à la soumission et examiné par le Jury Spécial. Le calcul est toujours fait par le serveur : écran, export CSV et rapport PDF affichent les mêmes chiffres. Ce sont des outils indicatifs : la mention « Outil indicatif, en attente de revue indépendante » figure en permanence sur chaque écran et chaque export. Démonstrations aux chapitres {{s9}} à {{s12}}.",
    blocks: [
      {
        type: "table",
        heading: "Les trois outils et leurs espaces",
        columns: ["Outil", "Qui", "Où", "Onglets"],
        widths: [105, 110, 135, 125],
        rows: [
          ["Calculateur TCO", "Donneurs d'ordre, entreprises", "/tableau-de-bord/donneur-ordre/tco, /entreprise/tco", "Équipement (3 offres), Intrant ou fourniture récurrente, Service ou consultance"],
          ["Argumentaire TCO", "MPME", "/tableau-de-bord/pme/tco", "Les trois mêmes, plus MPME importatrice"],
          ["Calculateur de viabilité", "Étudiants, chercheurs", "/etudiant/viabilite, /chercheur/viabilite", "Fiche de viabilité (bien importé ou service)"],
          ["Simulation de production locale", "Détenteurs de technologies", "/detenteur/tco", "Production locale sous licence face à l'importation"],
          ["Lecture et commentaires", "Encadreurs, centres de recherche", "/professeur/viabilite, /centre-recherche/viabilite", "Fiches des mémoires encadrés"],
          ["Examen", "Jury Spécial", "/jury", "Dossiers soumis : commentaires, décision"],
          ["Pilotage", "Administration", "/admin/tco, /admin/tco/parametres, /admin/tco/taux-change", "Dossiers, paramètres de référence, taux BCC"],
          ["Vérification", "Tout tiers", "/tco/verification/<empreinte>", "Authenticité d'une version (QR code du PDF)"],
        ],
      },
      shot("s9-04-exemple-charge.png", "Un dossier : hypothèses, résultats en direct", "En tête : type d'outil et d'achat, titre, porteur, statut, version (« Version n sur N »), paramètres de référence, empreinte et état de la saisie (« Modifications non enregistrées » ou « Tout est enregistré »). Les résultats se recalculent à chaque saisie ; hors connexion, la saisie continue et reste conservée sur l'appareil.", [
        "« Nouveau dossier » : choisissez le type d'achat et l'intitulé (pour une fiche de viabilité, la candidature rattachée), puis « Créer le dossier ».",
        "Saisissez les hypothèses, ou « Charger l'exemple » pour partir de l'exemple du calculateur ; « Tout effacer » vide le formulaire.",
        "« Enregistrer une version » (note facultative) : la version est figée et horodatée. Si une version plus récente a été enregistrée entre-temps (autre appareil), la plateforme le signale et propose de recharger ou d'enregistrer vos saisies comme version suivante.",
        "« Devise de saisie des montants » : USD ou CDF (au dernier taux BCC) ; les résultats restent en USD.",
      ], 440),
      {
        type: "table",
        heading: "Statuts d'un dossier",
        columns: ["Statut", "Signification", "Qui agit"],
        widths: [130, 210, 135],
        rows: [
          ["Brouillon", "Dossier en préparation : chaque enregistrement crée une version", "Le porteur"],
          ["Soumis au Jury Spécial", "Dernière version signée ; hypothèses figées", "Le Jury : commente, accepte ou demande une correction"],
          ["Correction demandée", "Dossier rouvert au porteur avec le motif du Jury", "Le porteur : nouvelle version, nouvelle soumission"],
          ["Accepté", "État final", "Personne : le dossier reste consultable"],
        ],
      },
      {
        type: "text",
        heading: "Ce qui change avec les calculateurs version 2026.10 (dossier v3.1)",
        bullets: [
          "Deux taux d'inflation dans les paramètres financiers communs : l'inflation des coûts importés et l'inflation des coûts locaux. La seconde s'applique à l'offre locale (fournisseur local en Équipement, offre de la MPME, prestataire local en Service, coût local en Intrant et dans la fiche de viabilité) ; la première à tout le reste. Une version enregistrée avant la v2026.10, sans inflation locale, reprend l'inflation unique d'origine pour les deux.",
          "Taux d'apprentissage par défaut de 90 % pour une saisie vierge (courbe d'apprentissage des onglets Intrant et fiche de viabilité) ; les exemples gardent 85 %.",
          "Aide au calcul de f2 (droits et taxes à l'importation) : les boutons « f2 : droit 5 / 10 / 20 % » remplissent f2 à partir du taux de droit de douane et du fret saisi (note méthodologique, section 6.2 bis).",
          "Onglet Service : le coût de l'acompte utilise désormais le taux d'actualisation commun (le taux propre à l'onglet est supprimé).",
          "Nouveaux éléments du rapport : robustesse du classement (« Résultat robuste » ou « fragile » selon les scénarios de sensibilité, dont l'inflation importée doublée), avertissement de change pour un fournisseur local payé en francs congolais à prix fixe, point de contrôle à mi-parcours (Intrant, fiche de viabilité), IVP hors fiscalité (MPME importatrice, fiche de viabilité).",
          "Sous la mention « Outil indicatif, en attente de revue indépendante (note méthodologique version 2026.10) », un bandeau rappelle que les formules et repères attendent une revue indépendante et un calibrage sur des données réelles, et que les résultats ne constituent ni une attestation ni un avis juridique ou fiscal. Les résultats du moteur reproduisent au centime ceux des calculateurs de référence du Programme. La note méthodologique 2026.10 se télécharge sur la page « Ressources » et dans les tableaux de bord.",
        ],
      },
      shot("110-tco-outil-indicatif.png", "Mention « Outil indicatif », duplication et exemples", "En tête de chaque dossier, la mention « Outil indicatif, en attente de revue indépendante » et la version de la note méthodologique. « Dupliquer » crée un nouveau dossier à partir de la version choisie. « Charger l'exemple » et les pré-remplissages (ici « Client : milieu des fourchettes du Livre Blanc ») ne sont proposés que sur un serveur de démonstration : un utilisateur réel ne voit jamais les exemples fictifs.", undefined, 480),
      shot("111-tco-dupliquer.png", "Dupliquer un dossier", "Choisissez la version de départ et l'intitulé du nouveau dossier : la version choisie devient la version 1 du nouveau dossier, en brouillon. Le dossier d'origine n'est pas modifié.", undefined, 300),
      shot("112-tco-comparer.png", "Comparer deux versions", "Onglet « Comparer deux versions » (dès qu'un dossier a deux versions) : choisissez les versions A et B ; les hypothèses modifiées et les résultats clés s'affichent côte à côte.", undefined, 520),
      shot("s9-08-historique.png", "Versions, historique, échanges, signatures", "Onglet « Versions » : chaque version avec sa date, son auteur, sa note, ses paramètres, sa devise, sa signature éventuelle, son empreinte, « Consulter » (lecture seule) et ses exports. Onglet « Historique » (ci-dessus) : chaque champ modifié, avec l'ancienne et la nouvelle valeur. Onglet « Échanges » : commentaires du porteur, de l'encadrement et du Jury, éventuellement rattachés à une hypothèse. Onglet « Signatures et décisions » : signatures et décisions du Jury.", undefined, 200),
      shot("s9-10-signature.png", "Signer et soumettre", "« Soumettre au Jury » (dernière version, saisie enregistrée) : la déclaration sur l'honneur est signée avec l'empreinte SHA-256 de la version. Le dossier est alors figé jusqu'à la décision du Jury.", undefined, 300),
      shot("s9-09-rapport-pdf.png", "Exports CSV et rapport PDF", "« Exporter en CSV » et « Rapport PDF » produisent la version figée, avec les paramètres de son calcul : un export ultérieur reproduit exactement ce qui a été signé. Le PDF porte l'empreinte complète, la signature (ou la mention « Version non signée ») et un QR code vers la page de vérification publique.", undefined, 420),
      shot("74-jury-examines.png", "Le Jury Spécial", "Le rôle « Jury Spécial » est attribué par l'administration. Menus « Vue d'ensemble » (compteurs et dossiers en attente), « Dossiers à examiner » et « Dossiers examinés » (correction demandée ou acceptés).", [
        "Ouvrez un dossier : hypothèses et résultats de la version soumise, versions, historique.",
        "Onglet « Échanges » : commentaire, éventuellement sur une hypothèse précise ; le porteur est notifié.",
        "Cadre « Décision du Jury Spécial » : « Demander une correction » (motif de 10 caractères au moins, transmis au porteur) ou « Accepter le dossier ».",
      ]),
      shot("s12-03-parametres-historique.png", "Paramètres de référence (administration)", "Menu « Paramètres TCO » : fourchettes de référence et valeurs par défaut des calculateurs. « Publier une nouvelle version » (motif obligatoire) active une nouvelle version ; chaque dossier indique la version utilisée pour chacun de ses calculs.", undefined, 360),
      shot("s12-05-taux-historique.png", "Taux de change BCC (administration)", "Menu « Taux de change BCC » : taux en vigueur, saisie d'un taux (un par date) et historique. Le taux convertit les montants saisis en CDF et figure dans chaque version ; il n'intervient jamais dans le calcul.", undefined, 420),
      shot("s12-06-verification-authentique.png", "Vérification publique", "Page /tco/verification/<empreinte>, ouverte par le QR code du rapport PDF : outil, onglet, version, signature et statut du dossier, sans les hypothèses ni les résultats. Une empreinte inconnue affiche « Aucune version ne correspond ».", undefined, 420),
    ],
  },
];

// --- Rendu -------------------------------------------------------------------------------

const REPLACEMENTS: [RegExp, string][] = [
  [/≥/g, ">="],
  [/≤/g, "<="],
  [/−/g, "-"],
  [/→/g, "->"],
  [/[  ]/g, " "],
];

/** Numero de chapitre par cle de section (renvois « chapitre {{cle}} »), rempli avant le rendu. */
const CHAPTER_NUMBERS = new Map<string, number>();

/** Numero de parcours (« Parcours N : ... ») par cle de section : renvois « parcours [[cle]] ». */
const PARCOURS_NUMBERS = new Map<string, number>(
  [...SCENARIO_SECTIONS, ...REGISTRE_SECTIONS, ...DCL_SECTIONS].flatMap((s) => {
    const m = /^Parcours (\d+)/.exec(s.title);
    return m ? [[s.key, Number(m[1])] as [string, number]] : [];
  }),
);

/** Remplace les caracteres absents de l'encodage WinAnsi des polices standard et resout les renvois de chapitre et de parcours. */
function pdfText(value: string): string {
  let out = value.replace(/\{\{([\w-]+)\}\}/g, (_, key: string) => {
    const n = CHAPTER_NUMBERS.get(key);
    if (n === undefined) throw new Error(`Renvoi de chapitre inconnu : ${key}`);
    return String(n);
  });
  out = out.replace(/\[\[([\w-]+)\]\]/g, (_, key: string) => {
    const n = PARCOURS_NUMBERS.get(key);
    if (n === undefined) throw new Error(`Renvoi de parcours inconnu : ${key}`);
    return String(n);
  });
  for (const [pattern, replacement] of REPLACEMENTS) out = out.replace(pattern, replacement);
  // Le client a demande le retrait du tiret long de tous les textes (6 novembre 2026).
  if (out.includes("\u2014")) throw new Error(`Tiret long dans le texte du guide : ${out.slice(0, 120)}`);
  return out;
}

/** Lit largeur/hauteur d'un PNG directement depuis son chunk IHDR (evite une dependance externe). */
/**
 * Captures allegees pour le PDF : les PNG d'origine (pleine resolution, parfois pleine page) sont
 * reduits a 880 px de large et 2200 px de haut au plus, puis encodes en JPEG qualite 63 (mozjpeg, sous-echantillonnage 4:2:0) ; reglage du 2 novembre 2026 (43 Mo vers moins de 30 Mo), lisibilite verifiee sur les captures denses (tableaux, formulaires).
 * Rendu net a l impression (environ 135 dpi a la taille affichee) pour un fichier bien plus leger.
 * Les fichiers d'origine ne sont pas modifies ; la preparation est faite une fois, avant le rendu.
 */
const OPTIMIZED = new Map<string, { buffer: Buffer; width: number; height: number }>();

async function prepareScreenshots(): Promise<void> {
  const files = readdirSync(SCREENSHOTS_DIR).filter((f) => f.toLowerCase().endsWith(".png"));
  for (const file of files) {
    const { data, info } = await sharp(join(SCREENSHOTS_DIR, file))
      .resize({ width: 880, height: 2200, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 63, mozjpeg: true, chromaSubsampling: "4:2:0" })
      .toBuffer({ resolveWithObject: true });
    OPTIMIZED.set(join(SCREENSHOTS_DIR, file), { buffer: data, width: info.width, height: info.height });
  }
}

/** Capture optimisee (voir prepareScreenshots), ou le PNG d'origine a defaut. */
function shotImage(imgPath: string): { buffer: Buffer; width: number; height: number } {
  const optimized = OPTIMIZED.get(imgPath);
  if (optimized) return optimized;
  const buffer = readFileSync(imgPath);
  return { buffer, ...readPngDimensions(buffer) };
}

function readPngDimensions(buffer: Buffer): { width: number; height: number } {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

type Doc = PDFKit.PDFDocument;

function bottomLimit(doc: Doc) {
  return doc.page.height - 70;
}

function ensureSpace(doc: Doc, needed: number) {
  if (doc.y + needed > bottomLimit(doc)) doc.addPage();
}

function addCoverPage(doc: Doc) {
  doc.rect(0, 0, doc.page.width, doc.page.height).fill(BRAND);
  // Logo officiel (version blanche, proportions 520 x 425 conservees).
  if (existsSync(LOGO_WHITE)) doc.image(readFileSync(LOGO_WHITE), 60, 70, { height: 100 });
  doc.rect(60, 182, 60, 3).fill(GOLD);
  doc.fillColor("#ffffff").fontSize(13).text("PROGRAMME NATIONAL", 60, 200, { characterSpacing: 2 });
  doc.fontSize(38).font("Helvetica-Bold").text("Génération Contenu Local", 60, 230, { width: 480 });
  doc.fontSize(22).font("Helvetica").fillColor(GOLD).text("Guide utilisateur de la plateforme", 60, 300, { width: 480 });
  doc
    .fontSize(11)
    .fillColor("#E6EEF9")
    .text(
      "Ce guide illustre, capture d'écran réelle à l'appui, le parcours de chaque profil " +
        "d'utilisateur sur la plateforme numérique du programme GCL : étudiant, chercheur, " +
        "encadreur et centre de recherche, entreprise, investisseur, partenaire, détenteur de technologie et administrateur, " +
        "puis les acteurs du moteur d'arbitrage (MPME, donneur d'ordre, régulateur, auditeur, " +
        "brigades de collecte), les citoyens, le suivi des boursiers et le paiement de leur bourse par livrable, la vérification des étudiants (KYU) et les calculateurs " +
        "TCO examinés par le Jury Spécial. Il présente aussi le site public, ses formulaires et l'agenda, les documents officiels vérifiables, " +
        "les institutions publiques, les tableaux de bord internes de l'Incubateur (suivi du Mémoire-projet, Parcours MPME, jurys) " +
        "et la transparence financière (circuit de la dépense, espace des partenaires), puis les ajouts de novembre 2026 : Transparence et équité, " +
        "candidatures Elle Fournit, agenda des grands rendez-vous, index public des LSO, cellule d'écoute, Baromètre citoyen de l'acceptabilité, page Appels d'offres, " +
        "parcours Elle Fournit 2027 en trois langues, page Carrières et engagement, page Santé mentale, Guichet Brevets Clé en Main, " +
        "Réserve des ingénieurs du transfert technologique et module Documents. Douze parcours de démonstration enchaînent les actions de " +
        "plusieurs acteurs, de bout en bout.",
      60,
      360,
      { width: 470, lineGap: 4 },
    );
  // Une seule instruction .text() avec saut de ligne interne plutot que deux
  // appels ancres pres du bord bas : deux appels separes trop proches de la
  // marge peuvent chacun declencher le mecanisme de saut de page automatique
  // de pdfkit avant meme de dessiner, produisant une seconde page vide.
  const dateStr = new Date().toLocaleDateString("fr-FR", { year: "numeric", month: "long", day: "numeric" });
  doc.page.margins.bottom = 0;
  doc
    .fontSize(10)
    .fillColor("#E6EEF9")
    .text(`Référence programme : PNUD/YC/CNJ-GCL-2026-001\n${dateStr}`, 60, doc.page.height - 100, { width: 400, lineGap: 4 });
  doc.page.margins.bottom = 60;
}

function addFooter(doc: Doc, pageLabel: string) {
  // Ecrire sous la marge basse declencherait un saut de page (pages blanches) :
  // la marge est neutralisee le temps du pied de page.
  const bottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  doc
    .fontSize(8)
    .font("Helvetica")
    .fillColor(MUTED)
    .text(`Génération Contenu Local : Guide utilisateur, ${pageLabel}`, 60, doc.page.height - 40, {
      width: doc.page.width - 120,
      align: "center",
      lineBreak: false,
    });
  doc.page.margins.bottom = bottom;
}

function heading(doc: Doc, text: string) {
  ensureSpace(doc, 60);
  doc.fillColor(INK).fontSize(13).font("Helvetica-Bold").text(pdfText(text), LEFT, doc.y, { width: WIDTH });
  doc.moveDown(0.3);
}

function paragraph(doc: Doc, text: string, size = 10) {
  doc.fillColor(INK).fontSize(size).font("Helvetica").text(pdfText(text), LEFT, doc.y, { width: WIDTH, lineGap: 2.5 });
  doc.moveDown(0.5);
}

function list(doc: Doc, items: string[], numbered: boolean) {
  items.forEach((item, i) => {
    const text = pdfText(item);
    doc.fontSize(10).font("Helvetica");
    const h = doc.heightOfString(text, { width: WIDTH - 22, lineGap: 2 });
    ensureSpace(doc, Math.min(h, 60) + 4);
    const y = doc.y;
    if (numbered) {
      doc.circle(LEFT + 7, y + 5.5, 7).fill(GOLD);
      doc.fillColor(INK).fontSize(8).font("Helvetica-Bold").text(String(i + 1), LEFT, y + 2, { width: 14, align: "center" });
    } else {
      doc.circle(LEFT + 6, y + 5, 2.2).fill(BRAND);
    }
    doc.fillColor(INK).fontSize(10).font("Helvetica").text(text, LEFT + 22, y, { width: WIDTH - 22, lineGap: 2 });
    doc.moveDown(0.35);
  });
  doc.moveDown(0.4);
}

function note(doc: Doc, title: string, text: string) {
  doc.fontSize(9.5).font("Helvetica");
  const h = doc.heightOfString(pdfText(text), { width: WIDTH - 24, lineGap: 2 }) + 30;
  ensureSpace(doc, h + 10);
  const y = doc.y;
  doc.rect(LEFT, y, WIDTH, h).fill(SOFT);
  doc.rect(LEFT, y, 3, h).fill(GOLD);
  doc.fillColor(BRAND).fontSize(10).font("Helvetica-Bold").text(pdfText(title), LEFT + 14, y + 9, { width: WIDTH - 24 });
  doc.fillColor(INK).fontSize(9.5).font("Helvetica").text(pdfText(text), LEFT + 14, doc.y + 2, { width: WIDTH - 24, lineGap: 2 });
  doc.y = y + h + 12;
}

function table(doc: Doc, block: Extract<Block, { type: "table" }>) {
  if (block.heading) heading(doc, block.heading);
  const pad = 5;
  const rowHeight = (cells: string[], header: boolean) => {
    // Meme police que le rendu : gras pour l'en-tete et la premiere colonne.
    const heights = cells.map((c, i) => {
      doc.fontSize(9).font(header || i === 0 ? "Helvetica-Bold" : "Helvetica");
      return doc.heightOfString(pdfText(c), { width: block.widths[i]! - 2 * pad });
    });
    return Math.max(...heights) + 2 * pad;
  };
  const drawRow = (cells: string[], header: boolean) => {
    const h = rowHeight(cells, header);
    ensureSpace(doc, h);
    const y = doc.y;
    if (header) doc.rect(LEFT, y, WIDTH, h).fill(BRAND);
    let x = LEFT;
    cells.forEach((c, i) => {
      doc
        .fillColor(header ? "#ffffff" : INK)
        .fontSize(9)
        .font(header || i === 0 ? "Helvetica-Bold" : "Helvetica")
        .text(pdfText(c), x + pad, y + pad, { width: block.widths[i]! - 2 * pad });
      x += block.widths[i]!;
    });
    doc.moveTo(LEFT, y + h).lineTo(LEFT + WIDTH, y + h).lineWidth(0.5).strokeColor(LINE).stroke();
    doc.y = y + h;
  };
  drawRow(block.columns, true);
  for (const row of block.rows) drawRow(row, false);
  doc.moveDown(1);
}

function screenshot(doc: Doc, entry: Extract<Block, { type: "shot" }>) {
  const imgPath = join(SCREENSHOTS_DIR, entry.file);
  if (!existsSync(imgPath)) {
    console.warn("  capture manquante :", entry.file);
    return;
  }
  const { buffer, width: pixelWidth, height: pixelHeight } = shotImage(imgPath);
  const maxWidth = WIDTH;
  const maxHeight = entry.maxHeight ?? (entry.steps ? 300 : 270);
  let [w, h] = [pixelWidth, pixelHeight];
  const scale = Math.min(maxWidth / w, maxHeight / h, 1);
  w *= scale;
  h *= scale;

  doc.fontSize(9.5).font("Helvetica");
  const bodyHeight = entry.body ? doc.heightOfString(pdfText(entry.body), { width: WIDTH, lineGap: 2 }) : 0;
  doc.fontSize(10).font("Helvetica");
  const stepsHeight = (entry.steps ?? []).reduce(
    (sum, step) => sum + doc.heightOfString(pdfText(step), { width: WIDTH - 22, lineGap: 2 }) + 6,
    0,
  );
  // Titre, image, legende et etapes sur la meme page quand ils y tiennent ;
  // sinon au moins titre + image + legende, les etapes suivant sur la page d'apres.
  const whole = h + 40 + bodyHeight + stepsHeight + 16;
  const usable = bottomLimit(doc) - doc.page.margins.top;
  ensureSpace(doc, whole <= usable ? whole : h + 34 + Math.min(bodyHeight, 60));

  doc.fillColor(INK).fontSize(13).font("Helvetica-Bold").text(pdfText(entry.caption), LEFT, doc.y, { width: WIDTH });
  doc.moveDown(0.3);
  const imgX = LEFT + (maxWidth - w) / 2;
  const imgY = doc.y;
  doc.image(buffer, imgX, imgY, { width: w, height: h });
  doc.rect(imgX, imgY, w, h).lineWidth(0.5).strokeColor(LINE).stroke();
  doc.y = imgY + h + 8;
  if (entry.body) {
    doc.fillColor(MUTED).fontSize(9.5).font("Helvetica").text(pdfText(entry.body), LEFT, doc.y, { width: WIDTH, lineGap: 2 });
    doc.moveDown(0.6);
  }
  if (entry.steps) {
    doc.moveDown(0.2);
    list(doc, entry.steps, true);
  }
  doc.moveDown(0.8);
}

// --- Schemas (dessins vectoriels, clairement signales comme tels) ------------------------

function schematicLabel(doc: Doc, y: number, text: string) {
  doc.fillColor(MUTED).fontSize(8).font("Helvetica-Oblique").text(pdfText(text), LEFT, y, { width: WIDTH, align: "center" });
}

function phone(doc: Doc, x: number, y: number, w: number, h: number) {
  doc.roundedRect(x, y, w, h, 10).lineWidth(1.2).strokeColor(INK).stroke();
  doc.roundedRect(x + 5, y + 14, w - 10, h - 26, 4).fill("#f8fafc");
  doc.roundedRect(x + w / 2 - 10, y + 6, 20, 3, 1.5).fill(LINE);
}

function arrow(doc: Doc, x1: number, y1: number, x2: number, y2: number) {
  doc.moveTo(x1, y1).lineTo(x2, y2).lineWidth(1).strokeColor(BLUE).stroke();
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const s = 5;
  doc
    .polygon(
      [x2, y2],
      [x2 - s * Math.cos(angle - 0.5), y2 - s * Math.sin(angle - 0.5)],
      [x2 - s * Math.cos(angle + 0.5), y2 - s * Math.sin(angle + 0.5)],
    )
    .fill(BLUE);
}

function mobileDiagram(doc: Doc) {
  const steps = [
    ["1. Consentement", ["Texte lu au ménage", "Case « informé et accepte »"]],
    ["2. Ménage", ["Identifiant du ménage", "(jamais de nom)", "Chefferie"]],
    ["3. GPS", ["Précision en direct", "Dans le périmètre", "Position non simulée"]],
    ["4. Réponses", ["Chaque question", "notée de 0 à 4", "(barème affiché)"]],
    ["5. Photos", ["Caméra intégrée", "Bandeau incrusté", "Nombre minimum"]],
    ["6. Enregistrer", ["Formulaire scellé", "(SHA-256) et chiffré", "puis synchronisé"]],
  ] as const;
  const pw = 68;
  const ph = 118;
  const gap = (WIDTH - 6 * pw) / 5;
  const total = ph + 50;
  ensureSpace(doc, total + 20);
  heading(doc, "Schéma : l'assistant de saisie en 6 étapes");
  const y = doc.y + 4;
  steps.forEach(([title, lines], i) => {
    const x = LEFT + i * (pw + gap);
    phone(doc, x, y, pw, ph);
    doc.fillColor(BRAND).fontSize(7).font("Helvetica-Bold").text(pdfText(title), x + 7, y + 20, { width: pw - 14, align: "center" });
    const ruleY = doc.y + 3;
    doc.rect(x + 12, ruleY, pw - 24, 2).fill(GOLD);
    doc
      .fillColor(INK)
      .fontSize(6.3)
      .font("Helvetica")
      .text(pdfText(lines.join("\n")), x + 8, ruleY + 8, { width: pw - 16, align: "center", lineGap: 3 });
    if (i < steps.length - 1) arrow(doc, x + pw + 2, y + ph / 2, x + pw + gap - 2, y + ph / 2);
  });
  schematicLabel(doc, y + ph + 10, "Schéma explicatif de l'application GCL Brigades : ce n'est pas une capture d'écran.");
  doc.y = y + ph + 34;
}

function ussdDiagram(doc: Doc) {
  const screens = [
    ["Barometre citoyen", "GCL", "Choisissez la", "concession :", "1. Nzuri...", "2. Kitoko...", "(si plusieurs)"],
    ["Globalement, la", "presence de ...", "est-elle", "favorable a votre", "communaute ?", "1. Oui", "2. Non"],
    ["L'acces a l'eau", "potable s'est-il", "ameliore depuis", "12 mois ?", "1. Oui", "2. Non", "3. Ne sait pas"],
    ["Un membre de", "votre menage", "a-t-il ete", "embauche", "localement ?", "1. Oui", "2. Non"],
    ["Merci. Votre", "avis anonyme", "est enregistre.", "", "", "", "(fin)"],
  ];
  const pw = 82;
  const ph = 130;
  const gap = (WIDTH - 5 * pw) / 4;
  ensureSpace(doc, ph + 70);
  heading(doc, "Schéma : les écrans du sondage *404#");
  const y = doc.y + 4;
  screens.forEach((lines, i) => {
    const x = LEFT + i * (pw + gap);
    phone(doc, x, y, pw, ph);
    doc.rect(x + 5, y + 14, pw - 10, ph - 26).fill(INK);
    doc
      .fillColor("#ffffff")
      .fontSize(6)
      .font("Courier")
      .text(lines.join("\n"), x + 9, y + 22, { width: pw - 18, lineGap: 2.5 });
    if (i < screens.length - 1) arrow(doc, x + pw + 1, y + ph / 2, x + pw + gap - 1, y + ph / 2);
  });
  schematicLabel(
    doc,
    y + ph + 10,
    "Schéma reconstitué d'après les messages réels du service USSD (textes sans accents, comme sur un téléphone simple) : ce n'est pas une capture d'écran.",
  );
  doc.y = y + ph + 40;
}

function grievanceDiagram(doc: Doc) {
  const stages = [
    ["Reçu", "dépôt web ou brigade"],
    ["Pris en compte", "accusé de réception"],
    ["En traitement", "action en cours"],
    ["Clôturé : résolu", "réponse motivée"],
  ];
  const bw = 100;
  const bh = 40;
  const gap = (WIDTH - 4 * bw) / 3;
  ensureSpace(doc, bh + 70);
  heading(doc, "Schéma : les étapes d'un signalement du Baromètre citoyen");
  const y = doc.y + 4;
  stages.forEach(([title, sub], i) => {
    const x = LEFT + i * (bw + gap);
    doc.roundedRect(x, y, bw, bh, 6).fill(i === 3 ? "#FFF6D6" : SOFT);
    doc.fillColor(BRAND).fontSize(9).font("Helvetica-Bold").text(pdfText(title!), x, y + 8, { width: bw, align: "center" });
    doc.fillColor(MUTED).fontSize(7.5).font("Helvetica").text(pdfText(sub!), x, y + 22, { width: bw, align: "center" });
    if (i < stages.length - 1) arrow(doc, x + bw + 2, y + bh / 2, x + bw + gap - 2, y + bh / 2);
  });
  doc
    .fillColor(MUTED)
    .fontSize(8)
    .font("Helvetica")
    .text(pdfText("À tout moment, l'entreprise peut aussi clore le signalement « Clôturé : non recevable », avec une réponse motivée. Le citoyen voit : Réception, Transmission, Réponse de l'entreprise, Clôture."), LEFT, y + bh + 8, {
      width: WIDTH,
      align: "center",
    });
  doc.y = y + bh + 34;
}

// --- Parcours de demonstration -----------------------------------------------------------

// Badges d'acteur : uniquement les couleurs du logo (texte blanc) : bleu pour les porteurs de projets et les publics,
// rouge fonce pour les fonctions de controle, d'arbitrage et de verification, quasi-noir pour l'administration.
const ACTOR_BLUE = BRAND;
const ACTOR_RED = KICKER;
const ACTOR_INK = INK;
const ACTOR_COLORS: Record<Actor, string> = {
  Admin: ACTOR_INK,
  Entreprise: ACTOR_BLUE,
  "Étudiant": ACTOR_BLUE,
  Chercheur: ACTOR_BLUE,
  Professeur: ACTOR_BLUE,
  "Centre de recherche": ACTOR_BLUE,
  "Jury Spécial": ACTOR_RED,
  Détenteur: ACTOR_BLUE,
  Investisseur: ACTOR_BLUE,
  Public: MUTED,
  "Donneur d'ordre": ACTOR_BLUE,
  "Régulateur": ACTOR_RED,
  Brigade: ACTOR_INK,
  Citoyen: MUTED,
  Auditeur: ACTOR_RED,
  "Vérificateur": ACTOR_RED,
  Superviseur: ACTOR_RED,
  MPME: ACTOR_BLUE,
  "Équipe d'écoute": ACTOR_INK,
  Cellule: ACTOR_RED,
  Particulier: ACTOR_BLUE,
  Parrain: ACTOR_INK,
  "Agent du Registre": ACTOR_RED,
  "Responsable du Registre": ACTOR_RED,
  "Comité de recours": ACTOR_RED,
  "Fidèle": ACTOR_BLUE,
  "Communauté": ACTOR_BLUE,
  "Équipe Foi et Prospérité": ACTOR_INK,
  "Jury indépendant": ACTOR_RED,
};

function contextBox(doc: Doc, block: ContextBlock) {
  const rows: [string, string][] = [
    ["Qui", block.who],
    ["Ce que l'on montre", block.shows],
    ["Comptes utilisés", block.accounts.map((a) => `- ${a}`).join("\n")],
    ["Durée estimée", block.duration],
  ];
  const labelW = 110;
  doc.fontSize(9.5).font("Helvetica");
  const heights = rows.map(([, v]) => doc.heightOfString(pdfText(v), { width: WIDTH - labelW - 24, lineGap: 2 }) + 8);
  const h = heights.reduce((a, b) => a + b, 0) + 30;
  ensureSpace(doc, h + 10);
  const y0 = doc.y;
  doc.rect(LEFT, y0, WIDTH, h).fill(SOFT);
  doc.rect(LEFT, y0, 3, h).fill(BRAND);
  doc.fillColor(BRAND).fontSize(10.5).font("Helvetica-Bold").text("Contexte du parcours", LEFT + 14, y0 + 9);
  let y = y0 + 28;
  rows.forEach(([label, value], i) => {
    doc.fillColor(INK).fontSize(9.5).font("Helvetica-Bold").text(pdfText(label), LEFT + 14, y, { width: labelW - 8 });
    doc.fillColor(INK).fontSize(9.5).font("Helvetica").text(pdfText(value), LEFT + 14 + labelW, y, { width: WIDTH - labelW - 24, lineGap: 2 });
    y += heights[i]!;
  });
  doc.y = y0 + h + 14;
}

let stepCounter = 0;

function stepBlock(doc: Doc, block: StepBlock) {
  stepCounter += 1;
  const imgPath = join(SCREENSHOTS_DIR, block.file);
  if (!existsSync(imgPath)) throw new Error(`Capture manquante : ${block.file}`);
  const { buffer, width: pixelWidth, height: pixelHeight } = shotImage(imgPath);
  doc.fontSize(9.5).font("Helvetica");
  const actionsH = block.actions.reduce((sum, a) => sum + doc.heightOfString(pdfText(a), { width: WIDTH - 16, lineGap: 1.5 }) + 3, 0);
  const happensH = doc.heightOfString(pdfText(block.happens), { width: WIDTH - 24, lineGap: 2 }) + 26;
  const usable = bottomLimit(doc) - doc.page.margins.top;
  const textH = 26 + actionsH + 8 + 10 + happensH + 18;
  // Une etape tient toujours sur une seule page : l'image est reduite si necessaire.
  let [w, h] = [pixelWidth, pixelHeight];
  const scale = Math.min(WIDTH / w, Math.min(block.maxHeight ?? 280, usable - textH) / h, 1);
  w *= scale;
  h *= scale;
  ensureSpace(doc, textH + h);

  // En-tete : numero, badge d'acteur, titre.
  const y = doc.y;
  doc.circle(LEFT + 9, y + 9, 9).fill(BRAND);
  doc.fillColor("#ffffff").fontSize(9).font("Helvetica-Bold").text(String(stepCounter), LEFT, y + 4.5, { width: 18, align: "center" });
  doc.fontSize(8.5).font("Helvetica-Bold");
  const label = pdfText(block.actor.toUpperCase());
  const badgeW = doc.widthOfString(label, { characterSpacing: 0.5 }) + 14;
  doc.roundedRect(LEFT + 24, y + 1, badgeW, 16, 8).fill(ACTOR_COLORS[block.actor]);
  doc.fillColor("#ffffff").text(label, LEFT + 31, y + 5, { characterSpacing: 0.5, lineBreak: false });
  doc
    .fillColor(INK)
    .fontSize(12)
    .font("Helvetica-Bold")
    .text(pdfText(block.title), LEFT + 32 + badgeW, y + 3, { width: WIDTH - 32 - badgeW });
  doc.y = Math.max(doc.y, y + 20) + 6;

  // Actions.
  for (const action of block.actions) {
    const ay = doc.y;
    doc.rect(LEFT + 4, ay + 4, 3, 3).fill(FLAME);
    doc.fillColor(INK).fontSize(9.5).font("Helvetica").text(pdfText(action), LEFT + 16, ay, { width: WIDTH - 16, lineGap: 1.5 });
    doc.y += 3;
  }
  doc.y += 5;

  // Capture.
  ensureSpace(doc, h + 10);
  const imgX = LEFT + (WIDTH - w) / 2;
  const imgY = doc.y;
  doc.image(buffer, imgX, imgY, { width: w, height: h });
  doc.rect(imgX, imgY, w, h).lineWidth(0.5).strokeColor(LINE).stroke();
  doc.y = imgY + h + 10;

  // Ce qui se passe.
  ensureSpace(doc, happensH);
  const hy = doc.y;
  doc.rect(LEFT, hy, WIDTH, happensH - 6).fill("#fff7ed");
  doc.rect(LEFT, hy, 3, happensH - 6).fill(GOLD);
  doc.fillColor("#9a3412").fontSize(9).font("Helvetica-Bold").text("Ce qui se passe", LEFT + 12, hy + 6);
  doc.fillColor(INK).fontSize(9.5).font("Helvetica").text(pdfText(block.happens), LEFT + 12, doc.y + 1, { width: WIDTH - 24, lineGap: 2 });
  doc.y = hy + happensH + 12;
}

function highlights(doc: Doc, block: HighlightsBlock) {
  ensureSpace(doc, 120);
  doc.moveDown(0.3);
  heading(doc, "Points à souligner en démonstration");
  list(doc, block.items, false);
}

// --- Assemblage --------------------------------------------------------------------------

async function main() {
  await prepareScreenshots();
  const doc = new PDFDocument({ size: "A4", margin: 60, bufferPages: true, info: { Title: "Guide utilisateur GCL", Author: "Génération Contenu Local" } });
  doc.pipe(createWriteStream(OUT_PATH));

  addCoverPage(doc);

  // Les parcours de demonstration suivent les deux chapitres d'introduction.
  // Dossier v7.5 : parcours 13 (Registre) et 14 (Foi et Prosperite) apres les parcours existants ; chapitres des
  // espaces v7.5 apres ceux des profils, Registre et Foi et Prosperite en fin de guide.
  const modules = [...REGISTRE_SECTIONS, ...DCL_SECTIONS] as Section[];
  const isParcours = (s: Section) => /^Parcours \d+/.test(s.title);
  const insertAfter = (list: Section[], key: string, extra: Section[]) => {
    const i = list.findIndex((s) => s.key === key);
    if (i === -1) throw new Error(`Chapitre introuvable : ${key}`);
    return [...list.slice(0, i + 1), ...extra, ...list.slice(i + 1)];
  };
  let chapters = SECTIONS.slice(2);
  chapters = insertAfter(chapters, "documents", V75_ESPACES as Section[]);
  chapters = insertAfter(chapters, "institutions", V75_PROFILS as Section[]);
  // Integration du 6 novembre 2026 : messagerie et matching apres l'encadrement, Documents du Programme apres l'espace
  // partenaire, validation des signatures du Manifeste apres l'administration.
  chapters = insertAfter(chapters, "encadrement", INTEGRATION_ENCADREMENT as Section[]);
  chapters = insertAfter(chapters, "partenaire", INTEGRATION_DOCUMENTS as Section[]);
  chapters = insertAfter(chapters, "admin", INTEGRATION_ADMIN as Section[]);
  // Lots des 12 et 13 novembre 2026 : comite Elle Fournit apres les jurys ; sollicitations, index LSO, Comite LSO et
  // classeurs apres la validation des signatures du Manifeste.
  chapters = insertAfter(chapters, "jurys", LOT13_JURYS as Section[]);
  chapters = insertAfter(chapters, "admin-manifeste", LOT13_ADMIN as Section[]);
  // Lot du 14 novembre 2026 : publications de la page Appels d'offres apres l'administration du lot du 13 novembre.
  chapters = insertAfter(chapters, "lot13-admin", LOT14_ADMIN as Section[]);
  // Envois des 18 et 19 novembre 2026 : rubrique Elle Fournit apres l'espace donneur d'ordre ; demandes Elle Fournit,
  // candidatures Carrieres et fiches de la Gouvernance apres l'administration du lot du 14 novembre.
  chapters = insertAfter(chapters, "do", LOT19_DO as Section[]);
  chapters = insertAfter(chapters, "lot14-admin-appels", LOT19_ADMIN as Section[]);
  // Envoi du 23 novembre 2026 : espace de l'ingenieur apres les binomes Co-Research, lettres du Guichet Brevets apres la
  // rubrique Elle Fournit du donneur d'ordre et apres l'espace des institutions, Reserve des ingenieurs et module
  // Documents apres l'administration du 19 novembre.
  chapters = insertAfter(chapters, "binome", LOT23_INGENIEUR as Section[]);
  chapters = insertAfter(chapters, "lot19-do", LOT23_DO as Section[]);
  chapters = insertAfter(chapters, "institutions", LOT23_INSTITUTION as Section[]);
  chapters = insertAfter(chapters, "lot19-admin", [...LOT23_ADMIN, ...LOT23_DOCUMENTS] as Section[]);
  const ALL: Section[] = [
    SECTIONS[0]!,
    SECTIONS[1]!,
    ...(V75_PUBLIC as Section[]),
    ...(INTEGRATION_PUBLIC as Section[]),
    ...(LOT13_PUBLIC as Section[]),
    ...(LOT14_PUBLIC as Section[]),
    ...(LOT19_PUBLIC as Section[]),
    ...(LOT23_PUBLIC as Section[]),
    ...(SCENARIO_SECTIONS as Section[]),
    ...modules.filter(isParcours),
    ...chapters,
    ...modules.filter((s) => !isParcours(s)),
  ];
  ALL.forEach((section, i) => CHAPTER_NUMBERS.set(section.key, i + 1));
  const numbered = (section: Section) => `${CHAPTER_NUMBERS.get(section.key)}. ${section.title}`;

  // Sommaire : page(s) reservee(s), remplie(s) a la fin avec les numeros de page.
  const TOC_LINE = 19;
  const TOC_PART = 30;
  const tocHeight = ALL.length * TOC_LINE + ALL.filter((s) => s.part).length * TOC_PART;
  const tocPageCount = Math.max(1, Math.ceil(tocHeight / 640));
  for (let i = 0; i < tocPageCount; i++) doc.addPage();
  const tocPage = doc.bufferedPageRange().count - tocPageCount;
  const sectionPages: number[] = [];

  for (const section of ALL) {
    doc.addPage();
    stepCounter = 0;
    sectionPages.push(doc.bufferedPageRange().count);
    doc.fillColor(BRAND).fontSize(20).font("Helvetica-Bold").text(pdfText(numbered(section)), LEFT, doc.y, { width: WIDTH });
    doc.moveDown(0.3);
    doc.rect(LEFT, doc.y, 60, 3).fill(GOLD);
    doc.moveDown(0.8);
    if (section.intro) {
      doc.fillColor(MUTED).fontSize(11).font("Helvetica").text(pdfText(section.intro), LEFT, doc.y, { width: WIDTH, lineGap: 3 });
      doc.moveDown(1);
    }

    for (const block of section.blocks) {
      switch (block.type) {
        case "shot":
          screenshot(doc, block);
          break;
        case "text":
          if (block.heading) heading(doc, block.heading);
          for (const p of block.paragraphs ?? []) paragraph(doc, p);
          if (block.steps) list(doc, block.steps, true);
          if (block.bullets) list(doc, block.bullets, false);
          doc.moveDown(0.4);
          break;
        case "note":
          note(doc, block.title, block.text);
          break;
        case "table":
          table(doc, block);
          break;
        case "diagram":
          if (block.kind === "mobile") mobileDiagram(doc);
          else if (block.kind === "ussd") ussdDiagram(doc);
          else grievanceDiagram(doc);
          break;
        case "pagebreak":
          doc.addPage();
          break;
        case "context":
          contextBox(doc, block);
          break;
        case "step":
          stepBlock(doc, block);
          break;
        case "highlights":
          highlights(doc, block);
          break;
      }
    }
  }

  doc.switchToPage(tocPage);
  doc.fillColor(BRAND).fontSize(24).font("Helvetica-Bold").text("Sommaire", LEFT, 60);
  doc.moveDown(1);
  let tocIndex = 0;
  const tocRoom = (needed: number) => {
    if (doc.y + needed <= bottomLimit(doc) || tocIndex + 1 >= tocPageCount) return;
    tocIndex += 1;
    doc.switchToPage(tocPage + tocIndex);
    doc.y = 60;
  };
  ALL.forEach((section, i) => {
    if (section.part) {
      tocRoom(TOC_PART + TOC_LINE);
      doc.moveDown(0.3);
      doc.fillColor(KICKER).fontSize(9).font("Helvetica-Bold").text(pdfText(section.part), LEFT, doc.y, { characterSpacing: 1 });
      doc.moveDown(0.5);
    }
    tocRoom(TOC_LINE);
    const y = doc.y;
    doc.fontSize(11.5).fillColor(INK).font("Helvetica").text(pdfText(numbered(section)), LEFT, y, { width: WIDTH - 40, lineBreak: false });
    doc.text(String(sectionPages[i]), LEFT + WIDTH - 40, y, { width: 40, align: "right" });
    doc.y = y + TOC_LINE;
  });

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    if (i > 0) addFooter(doc, `page ${i + 1}`);
  }

  doc.end();
  console.log(`Guide utilisateur genere : ${OUT_PATH} (${range.count} pages)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
