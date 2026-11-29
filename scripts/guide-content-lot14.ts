/**
 * Chapitres du guide utilisateur pour le lot du 14 novembre 2026 (commit f0092f3 : Baromètre citoyen de l'acceptabilite,
 * page Appels d'offres). Captures l14-NN-*.png produites par scripts/capture-guide-lot14.ts.
 *
 * - LOT14_PUBLIC : place apres les chapitres publics du lot du 13 novembre (rubrique du Barometre citoyen, page
 *   Appels d'offres) ; le formulaire « Faire entendre votre voix » et le suivi restent decrits au chapitre « citoyens » ;
 * - LOT14_ADMIN : place apres le chapitre d'administration du lot du 13 novembre (publications de la page Appels
 *   d'offres).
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

export const LOT14_PUBLIC: GuideSection[] = [
  {
    key: "lot14-barometre",
    title: "Le Baromètre citoyen de l'acceptabilité",
    intro:
      "Depuis le 14 novembre 2026, la rubrique « Baromètre citoyen de l'acceptabilité » (/barometre) remplace l'ancienne page de dépôt des doléances. Elle s'adresse aux habitants qui vivent près d'une mine, d'une usine, d'un chantier, d'une plantation, d'un supermarché ou d'un grand magasin, en ville comme en campagne. Trois façons d'agir : faire entendre sa voix (signaler un problème ou saluer une bonne pratique), donner son avis dans l'enquête annuelle, consulter les résultats. Le Programme n'est ni un tribunal, ni une administration : il ne sanctionne pas les entreprises. Il transmet chaque signalement recevable à l'entreprise concernée, lui demande une réponse motivée, suit le dossier et compte les réponses dans les indicateurs du Baromètre, qui entreront dans l'Index public des Licences Sociales d'Opérer (première édition le 30 juin 2028). Tout est gratuit et sans compte.",
    blocks: [
      shot(
        "l14-11-menu-participer.png",
        "La rubrique dans le menu « Participer »",
        "La rubrique et ses trois entrées : « Faire entendre votre voix », « Donner votre avis », « Les résultats ». Le pied de page, colonne « Plateforme », y mène aussi (lien « Baromètre citoyen de l'acceptabilité », à la place de l'ancien lien des doléances). Depuis le 19 novembre 2026, la liste contient aussi « Elle Fournit », « Santé mentale et bien-être » et « Carrières et engagement ». L'entrée « Catalogue des sujets » n'apparaît que sur la plateforme de démonstration (module fermé en production, chapitre {{lot13-etat}}).",
        330,
      ),
      shot(
        "l14-01-barometre.png",
        "L'accueil de la rubrique",
        "Page /barometre : « Votre voix pèse », « Ce que votre voix change » (elle est entendue, comptée, a des conséquences, récompense aussi les bonnes pratiques), « Trois façons d'agir ». Plus bas : ce que l'on peut signaler (les dix catégories, avec des exemples), les engagements réciproques du Programme et des citoyens (protéger l'identité, traiter toutes les entreprises de la même manière, rester neutre, ne jamais demander d'argent ; décrire des faits réels, de bonne foi, sans conflit personnel ou politique) et les questions fréquentes.",
        700,
      ),
      {
        type: "table",
        heading: "Les dix catégories",
        columns: ["Catégorie", "Exemples"],
        widths: [170, 305],
        rows: [
          ["Emploi local", "Postes confiés à des personnes venues d'ailleurs alors que des habitants qualifiés sont disponibles ; recrutements contre paiement ; discrimination à l'embauche."],
          ["Salaires et conditions de travail", "Salaires impayés ou en retard, trop bas, écarts injustifiés entre travailleurs congolais et étrangers, heures supplémentaires non payées, travail sans contrat."],
          ["Sous-traitance et achats locaux", "Achats et sous-traitance qui ne profitent pas aux entreprises et producteurs du pays."],
          ["Prête-nom", "Une entreprise présentée comme congolaise est en réalité contrôlée et exploitée par des étrangers."],
          ["Engagements envers la communauté", "Écoles, forages, routes ou centres de santé promis et jamais réalisés ; cahier des charges non respecté."],
          ["Environnement et santé", "Rivières polluées, poussières, bruit, déchets, champs détruits."],
          ["Terres et ressources", "Occupation de terres sans accord ni compensation ; accès à l'eau ou aux champs coupé."],
          ["Sécurité et respect des personnes", "Accidents, comportements violents ou humiliants, atteintes aux droits des habitants."],
          ["Bonne pratique à saluer", "Une entreprise qui paie bien et à temps, recrute localement, achète auprès des MPME, tient ses engagements."],
          ["Autre", "Toute autre situation qui touche la communauté."],
        ],
      },
      {
        type: "note",
        title: "Les anciennes doléances",
        text: "Les doléances déposées avant le 14 novembre 2026 sont devenues des signalements du Baromètre, avec leur code de suivi inchangé (DOL-XXXX-XXXX). Les anciennes catégories ont été reportées : « Eau et santé » et « Nuisances, pollution, tirs de mines » vers « Environnement et santé », « Ouvrages RSE » vers « Engagements envers la communauté » ; « Emploi », « Terres » et « Sécurité » gardent leur code avec un libellé élargi. Les adresses /doleances et /doleances/suivi mènent automatiquement aux nouvelles pages.",
      },
      {
        type: "text",
        heading: "Faire entendre votre voix et suivre son dossier",
        paragraphs: [
          "Le formulaire, le code de suivi et la page « Suivre mon dossier » sont décrits pas à pas au chapitre {{citoyens}} ; une démonstration complète, de l'envoi à la clôture, figure au chapitre {{s4}}. Côté entreprise, le menu « Baromètre citoyen » de l'espace donneur d'ordre (chapitre {{do}}) remplace le menu « Doléances ».",
          "Le citoyen voit quatre étapes : Réception, Transmission (l'entreprise a accusé réception), Réponse de l'entreprise, Clôture. L'entreprise et le Programme voient les statuts « Reçu », « Pris en compte », « En traitement », « Clôturé : résolu » et « Clôturé : non recevable ».",
          "Pour un signalement de corruption, ou en cas de crainte de représailles, la page renvoie au « canal d'alerte éthique sécurisé ». Ce portail dédié n'existe pas encore : le lien mène pour l'instant à la page Contact, objet « Signaler un manquement » (/contact?objet=manquement).",
        ],
      },
      shot(
        "l14-05-barometre-donner-avis.png",
        "Donner votre avis : l'enquête n'est pas encore ouverte",
        "Page /barometre/donner-votre-avis. Une fois par an au moins, le Programme interrogera les habitants des territoires où opèrent les grandes entreprises (recrutement local, salaires, achats locaux, engagements, écoute, effet sur la vie du territoire). L'enquête n'est pas encore ouverte : la page affiche « La première enquête du Baromètre sera bientôt ouverte. Inscrivez-vous pour être prévenu. » L'inscription à la lettre d'information exige une confirmation par courriel, qui ne part pas en production pour l'instant.",
        620,
      ),
      shot(
        "l14-06-barometre-resultats.png",
        "Les résultats : message d'attente",
        "Page /barometre/resultats : ce qui sera publié (indicateurs par entreprise et par province : nombre de signalements et catégories, délai moyen de réponse, part des dossiers résolus, résultats de l'enquête ; puis l'Index public des LSO, première édition le 30 juin 2028). Aucun résultat n'est encore publié : la page affiche un message d'attente. Les signalements individuels et l'identité des personnes ne sont jamais publiés.",
        560,
      ),
    ],
  },
  {
    key: "lot14-appels",
    title: "La page « Appels d'offres »",
    intro:
      "Depuis le 14 novembre 2026, la page « Appels d'offres » (/appels-d-offres) remplace la page « Actualités » dans le menu et le pied de page ; l'ancienne adresse /actualites y mène automatiquement. Elle a deux parties : A « Jobs, carrières et stages » (emplois, stages, volontariat, bloc « Offres en cours ») et B « Appels d'offres » (achats du Programme : appel d'offres, demande de cotation, appel à manifestation d'intérêt, résultats d'attribution, bloc « Appels en cours »). Chaque publication montre sa référence, ses dates (heure de Kinshasa), son statut et, s'il y en a un, son dossier PDF à télécharger sans compte. Le statut est calculé : « En cours », « Clôturé » dès que la date limite de dépôt est passée, « Attribué » quand un résultat d'attribution est publié.",
    blocks: [
      shot(
        "l14-07-appels-d-offres.png",
        "Haut de page et partie A",
        "Deux boutons mènent aux parties A et B. Partie A « Jobs, carrières et stages » : « Rejoindre les bâtisseurs du contenu local », puis l'encadré « Candidatures spontanées ouvertes » (adresse carriere@generationcontenulocal.cd). Plus bas : « Pourquoi nous rejoindre », « Emplois et stages », « Le volontariat : deux façons de s'engager », « Qui recrute ? », « Comment candidater », les offres en cours, l'égalité des chances et les données personnelles, et les questions fréquentes. La partie B présente de la même façon les principes, qui peut répondre, comment répondre, les documents demandés, les réclamations et les appels en cours.",
        620,
      ),
      shot(
        "l14-07b-offres-en-cours.png",
        "Offres en cours : l'appel du Corps des Pionniers",
        "Filtres par type et par statut. L'offre publiée est l'appel à candidatures du Corps des Pionniers GCL (référence GCL-AC-PIONNIERS-2026, volontariat) : 120 volontaires experts et bénévoles (80 en RDC, 40 dans la diaspora) répartis en six pôles, date de publication 20 novembre 2026, clôture le vendredi 18 décembre 2026 à 23 h 59, heure de Kinshasa, appel à télécharger en PDF. Encadré « Règle du Programme » : le recrutement est gratuit ; si quelqu'un demande de l'argent au nom du Programme, ne payez pas et signalez-le au +243 82 999 0005.",
        480,
      ),
      shot(
        "l14-07c-appels-en-cours.png",
        "Appels en cours : aucun pour le moment",
        "Partie B. Aucun appel d'offres n'est en cours : la page invite les entreprises à s'inscrire sur la plateforme pour être informées des prochains appels de leur secteur. Les dossiers et la participation sont gratuits.",
        340,
      ),
      {
        type: "note",
        title: "Ce qui ne fonctionne pas encore",
        text: "Les adresses citées par la page (carriere@, appels.offres@ et protection.donnees@generationcontenulocal.cd) dépendent de la messagerie du domaine : le courrier entrant fonctionne, et l'existence de chaque boîte est à confirmer par la direction. Depuis le 19 novembre 2026, les candidatures se déposent aussi en ligne, sur la page Carrières et engagement (chapitre {{lot19-carrieres}}). L'alerte aux MPME inscrites, envoyée à la première mise en ligne d'un appel de la partie B selon leur secteur, part par courriel : tant que l'envoi depuis le serveur est refusé par la messagerie du domaine, elle n'arrive pas. La page publique, les filtres et le téléchargement des dossiers fonctionnent.",
      },
    ],
  },
];

export const LOT14_ADMIN: GuideSection[] = [
  {
    key: "lot14-admin-barometre",
    title: "Administration : traiter les signalements du Baromètre citoyen",
    intro:
      "Menu « Baromètre citoyen » de l'administration (/admin/barometre), réservé au Programme. Décision du client du 14 novembre 2026 : le Programme est seul à voir tous les signalements et les photos jointes. L'entreprise concernée voit et traite les signalements qui la visent, sans photo ni coordonnées du citoyen ; le profil « Régulateur (ARSP / Mines) » ne lit plus les signalements.",
    blocks: [
      shot(
        "l14-10-programme-signalements.png",
        "Tous les signalements",
        "En haut, les indicateurs : signalements reçus, en cours (et ceux sans accusé dans le délai), taux de résolution, délai médian de clôture. En dessous, chaque signalement avec son code, son statut, sa catégorie, l'entreprise ou le site visé, le lieu et la date ; le filtre « Statut » réduit la liste. On y trouve les signalements des concessions enregistrées et ceux qui visent une « Autre entreprise ou site » (supermarché, commerce, usine hors liste) : ces derniers ne sont transmis à aucune entreprise, le Programme les traite lui-même. Le contact éventuel du citoyen reste chiffré et n'est jamais affiché. Les entrées « Sujets » du menu de gauche n'apparaissent que sur la démonstration. Données de démonstration.",
        700,
        [
          "Ouvrez le menu « Baromètre citoyen » de l'administration.",
          "Choisissez un statut dans le filtre si besoin.",
          "Cliquez sur « Traiter » : accusez réception, passez le dossier « En traitement », ou clôturez-le avec une réponse motivée (obligatoire). Le citoyen voit chaque étape avec son code de suivi.",
        ],
      ),
      shot(
        "l14-10b-signalement-autre-site.png",
        "Un signalement visant une autre entreprise, avec photo",
        "Signalement de démonstration déposé pour ce guide sur un « Grand magasin de démonstration » de Lubumbashi, catégorie « Salaires et conditions de travail ». Le lien « Télécharger la photo jointe » n'apparaît que dans cet écran du Programme ; chaque téléchargement est journalisé et la photo n'est jamais transmise à l'entreprise visée.",
        260,
      ),
    ],
  },
  {
    key: "lot14-admin-appels",
    title: "Administration : publier une offre ou un appel d'offres",
    intro:
      "Menu « Appels d'offres et emplois » (/admin/appels-d-offres), réservé à l'administration. Une publication créée reste hors ligne jusqu'à sa mise en ligne. L'offre GCL-AC-PIONNIERS-2026 et son PDF sont chargés automatiquement à chaque mise en production (commande load_appels_offres) ; une publication déjà enregistrée n'est jamais réécrite, l'administration peut la modifier ou la retirer.",
    blocks: [
      shot(
        "l14-08-admin-appels-d-offres.png",
        "Les publications",
        "En haut, le formulaire « Nouvelle publication » ; en bas, chaque publication avec sa rubrique, son type, sa référence, ses dates, son dossier et ses badges (« En ligne », « En cours »). Boutons : « Retirer du site » (ou « Mettre en ligne »), « Modifier », « Remplacer le dossier ». La mention « analyse NOT_SCANNED » signale que le fichier n'a pas été analysé par un antivirus (aucun n'est branché sur la démonstration). Les entrées « Sujets » du menu de gauche n'apparaissent que sur la démonstration.",
        700,
        [
          "Choisissez la rubrique (A. Jobs, carrières et stages ; B. Appels d'offres) et le type de publication.",
          "Saisissez la référence, la date de publication (vide : date du jour), l'objet, les précisions éventuelles, la date limite des questions (partie B), la clôture et le libellé du lien de téléchargement. Toutes les dates sont en heure de Kinshasa.",
          "Partie B : cochez les secteurs visés par l'alerte aux MPME (aucun secteur coché : toutes les MPME inscrites sont visées).",
          "Cliquez sur « Créer », joignez le PDF (« Joindre le dossier (PDF) », qui devient ensuite « Remplacer le dossier »), puis « Mettre en ligne ».",
        ],
      ),
      shot(
        "l14-08b-admin-publication-modifier.png",
        "Modifier une publication",
        "« Modifier » recharge la publication dans le formulaire (« Modifier la publication ») ; « Enregistrer » applique les changements, « Annuler » les abandonne. Rien n'a été enregistré pour cette capture.",
        700,
      ),
      {
        type: "text",
        heading: "Questions, réponses et attribution (partie B)",
        paragraphs: [
          "Sous chaque appel de la partie B, l'administration saisit les questions reçues et la réponse publiée pour tous les candidats, puis, à la fin, le résultat d'attribution : la publication passe alors « Attribué ». À la première mise en ligne d'un appel d'offres, d'une demande de cotation ou d'un appel à manifestation d'intérêt, l'alerte aux MPME inscrites dont le secteur correspond est préparée une seule fois ; elle part par courriel et n'arrive donc pas tant qu'aucun serveur de messagerie n'est branché.",
          "Aucune capture de cette partie : aucun appel de la partie B n'est publié pour l'instant.",
        ],
      },
    ],
  },
];
