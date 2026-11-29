/**
 * Chapitres du guide utilisateur pour les envois des 18 et 19 novembre 2026 (commits e1f1b88 et c8b3cf3 : parcours Elle
 * Fournit 2027, page Carrieres et engagement, Gouvernance, page Sante mentale a /ecoute, bandeau de la cellule d'ecoute,
 * bloc « A la une », navigation, illustrations). Captures l19-NN-*.png produites par scripts/capture-guide-lot19.ts.
 *
 * - LOT19_PUBLIC : place apres les chapitres publics du lot du 14 novembre (accueil et navigation, pages publiques Elle
 *   Fournit, page Carrieres) ; le formulaire de candidature Elle Fournit, le comite de selection, la page /ecoute et la
 *   Gouvernance restent decrits dans les chapitres du lot du 13 novembre, mis a jour (guide-content-lot13.ts) ;
 * - LOT19_DO : place apres le chapitre « do » (rubrique Elle Fournit et calculateur TCO Elle Fournit) ;
 * - LOT19_ADMIN : place apres les chapitres d'administration du lot du 14 novembre (demandes partenaires et acheteurs
 *   Elle Fournit, candidatures Carrieres, fiches de la page Gouvernance).
 */
import type { GuideSection, ShotBlock } from "./guide-scenarios-content";

const shot = (file: string, caption: string, body: string, maxHeight?: number, steps?: string[]): ShotBlock => ({
  type: "shot",
  file,
  caption,
  body,
  maxHeight,
  steps,
});

export const LOT19_PUBLIC: GuideSection[] = [
  {
    key: "lot19-accueil",
    title: "Accueil, cellule d'écoute et navigation (19 novembre 2026)",
    intro:
      "Le 19 novembre 2026, la direction a demandé que deux sujets soient mis en avant sur tout le site : le parcours Elle Fournit 2027 et la santé mentale. L'adresse de référence du site est https://www.generationcontenulocal.cd ; l'adresse sans « www » mène automatiquement à la même page, avec ses paramètres (un QR code imprimé sans « www » reste donc valable). Ce chapitre présente le haut de la page d'accueil, le bandeau de la cellule d'écoute et les corrections du menu.",
    blocks: [
      shot(
        "l19-01-accueil.png",
        "Le haut de la page d'accueil",
        "Tout en haut, sur toutes les pages publiques, le bandeau de la cellule d'écoute : « Besoin de parler ? Cellule d'écoute gratuite et confidentielle, 24 h sur 24 : 0999 900 057 sur WhatsApp » et le lien « Santé mentale et bien-être ». Sous le menu, pendant la période de candidature (du 20 novembre 2026 au 5 février 2027 à 23 h 59, heure de Kinshasa), un bandeau « Elle Fournit 2027 : candidatures ouvertes » mène à la page du parcours. Puis le bloc « À la une » : deux cartes, « Elle Fournit 2027 » (boutons « Je dépose ma candidature » et « Découvrir Elle Fournit ») et « Santé mentale et bien-être » (boutons « Écrire sur WhatsApp » et « En savoir plus »). Les petits dessins au trait des espaces vides sont décoratifs.",
        700,
      ),
      {
        type: "table",
        heading: "Ce qui a changé dans la navigation",
        columns: ["Élément", "Changement"],
        widths: [150, 325],
        rows: [
          ["Elle Fournit", "Nouveau lien « Elle Fournit » dans la barre du menu, signalé par un petit losange jaune ; aussi dans la liste « Participer » et dans le pied de page (colonne « Le Programme »)."],
          ["Participer", "Nouvelles entrées « Santé mentale et bien-être » (/ecoute) et « Carrières et engagement » (/carrieres)."],
          ["Événements", "Le mot « Événements » mène à l'agenda (/agenda) ; la petite flèche à côté ouvre la liste (Campus Tour, Agenda)."],
          ["Index LSO", "Le lien s'intitule désormais « Index public des Licences Sociales d'Opérer », en toutes lettres, dans le menu et le pied de page."],
          ["12 guichets de l'accueil", "La liste des guichets n'apparaît plus qu'une fois : l'ancien bandeau défilant en affichait une seconde copie."],
          ["Actualités", "La liste /actualites mène toujours à la page Appels d'offres, mais chaque article publié se lit de nouveau à son adresse /actualites/<titre abrégé>, depuis la section « Actualités » de l'accueil."],
          ["Pied de page", "Colonne « Le Programme » : « Carrières et engagement » et « Elle Fournit » ajoutés ; colonne « Participer » : « Cellule d'écoute » mène à la page /ecoute."],
        ],
      },
      shot(
        "l14-11-menu-participer.png",
        "La liste « Participer »",
        "Les pages par public (Étudiants et chercheurs, MPME, Elle Fournit, Entreprises donneuses d'ordre…), « Signer le Manifeste », la rubrique « Baromètre citoyen de l'acceptabilité » et ses trois entrées, puis « Santé mentale et bien-être » et « Carrières et engagement ». L'entrée « Catalogue des sujets » n'apparaît que sur la plateforme de démonstration (module fermé en production, chapitre {{lot13-etat}}).",
        330,
      ),
      {
        type: "note",
        title: "Les bordures colorées ont disparu",
        text: "Depuis le 19 novembre 2026, les barres de couleur en haut des cartes, les filets épais sur le côté et les contours colorés des encadrés ont été retirés partout, sur le site comme dans les espaces connectés : certaines captures plus anciennes de ce guide en montrent encore. Le fond légèrement teinté des encadrés reste. Les repères utiles sont conservés : l'onglet ou le menu actif, le cadre qui entoure un champ sélectionné au clavier et le contour rouge d'un champ à corriger.",
      },
    ],
  },
  {
    key: "lot19-elle-fournit",
    title: "Elle Fournit 2027 : les pages publiques",
    intro:
      "Elle Fournit 2027 est un parcours d'un an qui prépare les entreprises de femmes à devenir fournisseurs des grandes entreprises et des acheteurs publics, du premier diagnostic jusqu'aux premiers contrats. Depuis le 19 novembre 2026, il a ses quatre pages publiques, en français, en anglais et en chinois : la page du parcours (/elle-fournit), « Devenir partenaire » (/elle-fournit/partenaires), « Acheteurs » (/elle-fournit/acheteurs) et « L'Indice Genre du Contenu Local » (/elle-fournit/indice). Les versions anglaises sont à /en/elle-fournit/… (partners, buyers, gender-index), les versions chinoises à /zh/elle-fournit/… ; un sélecteur de langue figure en haut de chaque page. Ces pages n'affichent aucun montant et aucun nom de partenaire non confirmé. Contacts : +243 829 990 005 (téléphone et WhatsApp), réseaux @generationcontenulocal et cellule d'écoute.",
    blocks: [
      shot(
        "l19-02-elle-fournit.png",
        "La page Elle Fournit",
        "En tête : « Femmes au cœur des chaînes d'approvisionnement, pour une participation inclusive, équitable et responsable », boutons « Je dépose ma candidature » et « Je suis acheteur », et le compte à rebours jusqu'à la clôture des candidatures (vendredi 5 février 2027, 23 h 59, heure de Kinshasa). Plus bas : le parcours en huit étapes (candidature et diagnostic, clinique de conformité, Académie Elle Fournit, mentorat, groupements de fournisseuses, financement, rencontres d'affaires, premiers contrats), qui peut participer (catégorie A : entreprises détenues à au moins 51 % par des femmes ; catégorie B : femmes de 18 à 35 ans avec une entreprise ou un projet), le Bootcamp 2027 (Kolwezi du 8 au 12 mars, Kinshasa du 29 au 31 mars), les Engagements des acheteurs, l'Indice, nos engagements (zéro travail des enfants, sécurité des femmes, écoute, transparence), les questions fréquentes et les contacts.",
        700,
      ),
      shot(
        "l19-02b-elle-fournit-en.png",
        "La même page en anglais",
        "/en/elle-fournit : même contenu et même compte à rebours, en anglais. Le sélecteur de langue (FR, EN, 中文) permet de passer d'une version à l'autre sur chacune des quatre pages.",
        420,
      ),
      shot(
        "l19-02c-elle-fournit-zh.png",
        "La même page en chinois",
        "/zh/elle-fournit : version en chinois simplifié, destinée notamment aux acheteurs et partenaires sinophones.",
        420,
      ),
      shot(
        "l19-03-elle-fournit-partenaires.png",
        "Devenir partenaire",
        "Page /elle-fournit/partenaires : pourquoi nous rejoindre, les cinq formules (partenaire officiel, partenaire d'une activité, pavillon au Bootcamp, partenaire en nature, partenaire média), nos engagements envers les partenaires (transparence, indépendance, validation du nom et du logo après confirmation écrite, valeurs partagées), qui peut devenir partenaire, comment, puis le formulaire « Je deviens partenaire ».",
        700,
        [
          "Remplissez l'organisation, le secteur, le type d'organisation, le nom et la fonction du contact, son téléphone, son WhatsApp (facultatif) et son courriel.",
          "Choisissez la formule envisagée et, pour une activité, l'activité soutenue ; ajoutez un message si vous le souhaitez.",
          "Cochez l'acceptation de la Politique de confidentialité, puis cliquez sur « Envoyer ma demande ».",
          "Une référence EFP-... s'affiche. L'équipe s'engage à vous recontacter sous sept jours et à vous envoyer le dossier de partenariat.",
        ],
      ),
      shot(
        "l19-04-elle-fournit-acheteurs.png",
        "Acheteurs : les Engagements Elle Fournit",
        "Page /elle-fournit/acheteurs : une entreprise privée ou publique choisit elle-même ses engagements parmi neuf (objectif d'achats auprès d'entreprises de femmes, part réservée aux femmes des communautés voisines, marchés en lots, paiement rapide, mentores, formation, zéro travail des enfants chez les fournisseurs, sécurité des femmes sur les sites, participation à l'Indice Genre). Le formulaire « Je suis acheteur, je veux participer » (mêmes champs que pour les partenaires, réservé aux entreprises privées ou publiques) enregistre la demande ; l'équipe recontacte l'acheteur. Les acheteurs participent au Bootcamp sur invitation.",
        620,
      ),
      shot(
        "l19-05-elle-fournit-indice.png",
        "L'Indice Genre du Contenu Local",
        "Page /elle-fournit/indice : la méthode. Huit composantes notées sur 100 points (achats auprès d'entreprises de femmes 25 ; femmes des communautés riveraines 15 ; diversité sectorielle, fournisseuses actives, emploi des femmes, transfert de technologies et de compétences, pratiques d'achat inclusives et responsables, transparence : 10 chacune), classes A (75 et plus), B, C et D (moins de 40), règle éliminatoire (un cas avéré de travail des enfants non corrigé entraîne la classe D). Seules les classes A et B seront publiées ; première édition publique le 30 juin 2028, au Local Content Share Award. Aucun résultat n'est publié avant cette date.",
        620,
      ),
      {
        type: "note",
        title: "Le QR code de l'affiche",
        text: "Le QR code de l'affiche trilingue Elle Fournit ouvre la page avec le code « AFF » (/elle-fournit?canal=AFF). La plateforme compte les visites venues de l'affiche, page par page et jour par jour, sans aucune donnée personnelle ; si la visiteuse crée ensuite un compte et ouvre le formulaire de candidature, son arrivée par l'affiche est rattachée à sa candidature. Ces chiffres apparaissent dans l'administration (chapitre {{lot19-admin}}).",
      },
      {
        type: "note",
        title: "Ce qui n'est pas encore en ligne",
        text: "L'espace de la participante (plan d'action, conformité, Académie, mentore, groupement), le répertoire des fournisseuses, l'inscription des acheteurs avec signature des Engagements en ligne, les rendez-vous d'affaires du Bootcamp et le calcul de l'Indice arrivent par phases, de février 2027 au 30 juin 2028. Aujourd'hui sont ouverts : les quatre pages, la candidature (chapitre {{lot13-elle-fournit}}), les formulaires partenaire et acheteur, et le calculateur TCO Elle Fournit des donneurs d'ordre (chapitre {{lot19-do}}).",
      },
    ],
  },
  {
    key: "lot19-carrieres",
    title: "La page « Carrières et engagement »",
    intro:
      "Depuis le 19 novembre 2026, la page « Carrières et engagement » (/carrieres, menu « Participer » et pied de page) réunit les trois façons de rejoindre le Programme : les emplois, les stages et le Corps des Pionniers GCL (volontariat). L'Incubateur Génération Contenu Local (IGCL-ASBL) conduit tous les recrutements, y compris pour GCL Group SAS ; chaque offre précise son entité, son service et sa zone. Le recrutement est gratuit : quiconque demande de l'argent pour un poste commet une fraude (signalement sur la page Transparence et équité ou au +243 82 999 0005).",
    blocks: [
      shot(
        "l19-07-carrieres.png",
        "La page",
        "En tête : « Rejoindre les bâtisseurs du contenu local », l'encadré « Candidatures spontanées ouvertes », « Qui recrute ? », « Pourquoi nous rejoindre », puis les trois volets : emplois (offres publiées et candidatures spontanées), stages (académiques ou professionnels) et Corps des Pionniers GCL. Les offres en cours sont celles de la partie « Jobs, carrières et stages » de la page Appels d'offres (chapitre {{lot14-appels}}) : sur cette page, chaque offre en cours porte désormais un bouton « Postuler sur la page Carrières ».",
        700,
      ),
      shot(
        "l19-07b-carrieres-formulaire.png",
        "Le formulaire de candidature",
        "Sans compte. Les CV et lettres sont conservés douze mois, puis supprimés automatiquement, sauf si le candidat renouvelle son accord. Exemple vide.",
        700,
        [
          "Choisissez la voie : emploi (offre publiée, à choisir dans la liste des offres en cours), emploi en candidature spontanée, stage, ou Corps des Pionniers GCL.",
          "Renseignez nom, post-nom, prénom, téléphone, WhatsApp (facultatif), courriel, ville, province, zone, domaine de compétence et disponibilité.",
          "Joignez votre CV et votre lettre de motivation en PDF (10 Mo au plus chacun ; la lettre tient sur une page) et, pour un stage de recherche, le résumé de votre sujet (facultatif).",
          "Cochez le consentement, puis envoyez. Une référence CAR-... s'affiche à l'écran : notez-la.",
        ],
      ),
      {
        type: "note",
        title: "Accusé de réception",
        text: "La plateforme prévoit un accusé de réception par courriel (réponse sous quinze jours ouvrés pour une offre publiée, vivier de douze mois sinon). Pour l'instant, l'envoi des courriels depuis le serveur est refusé par la messagerie du domaine : l'accusé ne part pas, et la référence affichée à l'écran fait foi. L'équipe de recrutement reçoit bien la candidature dans son espace (chapitre {{lot19-admin}}).",
      },
    ],
  },
];

export const LOT19_DO: GuideSection[] = [
  {
    key: "lot19-do",
    title: "Espace donneur d'ordre : la rubrique Elle Fournit",
    intro:
      "Depuis le 19 novembre 2026, l'espace donneur d'ordre a un menu « Elle Fournit » (/tableau-de-bord/donneur-ordre/elle-fournit). Il propose le Calculateur TCO Elle Fournit (classeur Excel GCL-EF-CL-2026-03), réservé aux donneurs d'ordre : comparer le coût total d'un fournisseur actuel et d'une fournisseuse Elle Fournit, et estimer les points que l'achat ferait gagner à l'Indice Genre du Contenu Local. Les autres rubriques prévues par la note du parcours (Engagements signés, consultations réservées aux participantes, répertoire des fournisseuses, déclaration à l'Indice) arriveront par phases.",
    blocks: [
      shot(
        "l19-24-do-elle-fournit.png",
        "Le calculateur TCO Elle Fournit",
        "Compte de démonstration de Nzuri Cuivre & Cobalt SA. Le bouton « Télécharger » sert le classeur depuis la bibliothèque protégée de l'espace (il n'est jamais publié sur le site public). Ses colonnes « Exemple » sont annoncées comme telles dans le classeur. Les entrées « Sujets à valider », « Mes validations et mes sujets », « Proposer un sujet » et « Propriété réelle des fournisseurs » du menu viennent de modules fermés en production.",
        420,
      ),
    ],
  },
];

export const LOT19_ADMIN: GuideSection[] = [
  {
    key: "lot19-admin",
    title: "Administration : Elle Fournit, candidatures Carrières et Gouvernance",
    intro:
      "Trois écrans ajoutés le 19 novembre 2026 dans le menu de l'administration : « Elle Fournit : partenaires et acheteurs », « Candidatures carrières » et « Gouvernance : Conseil et équipe ». Ils sont réservés aux administrateurs : aucun rôle « animatrice Elle Fournit » ni « recrutement » n'existe encore.",
    blocks: [
      shot(
        "l19-20-admin-elle-fournit.png",
        "Elle Fournit : demandes partenaires et acheteurs, canaux",
        "/admin/elle-fournit, onglet « Demandes » : les demandes reçues par les formulaires « Je deviens partenaire » et « Je suis acheteur », filtrables par type et par statut, et exportables en CSV. Chaque ligne montre le statut, le type, la référence EFP-..., la date et le canal d'arrivée. Demande de démonstration.",
        520,
      ),
      shot(
        "l19-20b-admin-elle-fournit-demande.png",
        "Le suivi d'une demande",
        "Un clic ouvre la demande : toutes les réponses du formulaire, puis le suivi. L'administrateur fait avancer le statut (Nouvelle, Contactée, Dossier envoyé, En négociation, Convention signée, Refusée), saisit la date et la référence de la convention signée, le nom à publier, coche « Supports validés (nom et logo validés par écrit par le partenaire) », écrit des notes internes, puis « Enregistrer le suivi ». La ligne « Publication du logo » dit si les conditions sont réunies : convention signée et datée, supports validés, logo joint. Aucun logo n'est publié pour l'instant.",
        700,
      ),
      shot(
        "l19-20c-admin-elle-fournit-canaux.png",
        "Les canaux d'accès",
        "Onglet « Canaux d'accès » : pour chaque code (AFF : affiche, QR code), les visites des pages Elle Fournit (une fois par session de navigation), les candidates dont le compte est rattaché au canal, leurs candidatures validées et les demandes de partenaires et d'acheteurs arrivées par ce canal. Sur la plateforme de démonstration, ces chiffres comprennent les essais automatiques.",
        420,
      ),
      shot(
        "l19-22-admin-carrieres.png",
        "Candidatures carrières",
        "/admin/carrieres. Les candidatures de la page Carrières, avec leur statut (Reçue, En cours d'examen, Retenue, Non retenue), leur référence CAR-..., la date, le nom, la voie, le domaine et la zone ; filtres par voie, offre, statut et zone, recherche et export CSV. Candidature de démonstration (les candidatures des essais automatiques sont masquées sur la capture).",
        520,
      ),
      shot(
        "l19-22b-admin-carrieres-dossier.png",
        "Le dossier d'une candidature",
        "Un clic ouvre le dossier : coordonnées, voie, offre, domaine, disponibilité, dates du consentement et de fin de conservation ; boutons « CV » et « Lettre de motivation » (téléchargement journalisé) ; statut et notes internes ; « Nouvel accord du candidat : conserver 12 mois de plus ». Douze mois après le dépôt, ou après le dernier accord, les pièces sont supprimées et les données personnelles anonymisées automatiquement.",
        520,
      ),
      shot(
        "l19-23-admin-equipe.png",
        "Gouvernance : Conseil et équipe",
        "/admin/equipe. Une fiche par fonction, dans l'ordre de la page Gouvernance : section (Conseil d'Administration ou équipe), groupe, intitulé de la fonction, nom, courte présentation, photo (JPEG ou PNG, 5 Mo au plus). Le nom, la photo et la présentation ne sont publiés que si la case « accord écrit reçu » est cochée et la date de l'accord saisie ; sinon, seul l'intitulé de la fonction s'affiche. Aucun numéro de téléphone ni adresse électronique personnelle n'est accepté ; le seul contact publié est contact@generationcontenulocal.cd. En haut, le formulaire « Nouvelle fiche » ; puis, section par section, chaque fiche avec ses boutons : flèches pour changer l'ordre, « Modifier », « Masquer » (la fiche disparaît du site sans être supprimée), « Téléverser une photo », « Supprimer ». Le badge « Sans accord écrit : intitulé seul publié » signale une fiche dont seule la fonction s'affiche. À ce jour, aucune fiche ne porte de nom.",
        700,
      ),
    ],
  },
];
