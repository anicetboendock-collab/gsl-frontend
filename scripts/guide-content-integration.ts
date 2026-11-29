/**
 * Chapitres du guide utilisateur pour l'integration du 6 novembre 2026 (commit 714c07f). Captures in-NN-*.png
 * produites par scripts/capture-guide-integration.ts.
 *
 * - INTEGRATION_PUBLIC : place apres les chapitres publics v7.5 (A propos, Manifeste, verification, Ressources) ;
 * - INTEGRATION_ENCADREMENT : place apres le chapitre « encadrement » (messagerie, matching et domaines) ;
 * - INTEGRATION_DOCUMENTS : place apres le chapitre « partenaire » (Documents du Programme, Economiste en chef) ;
 * - INTEGRATION_ADMIN : place apres le chapitre « admin » (validation des signatures du Manifeste).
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

export const INTEGRATION_PUBLIC: GuideSection[] = [
  {
    key: "manifeste",
    title: "Le Manifeste et les documents de référence",
    intro:
      "La page « À propos » propose en téléchargement direct le Manifeste des Transformateurs et Pionniers Industriels du Congo (n° GCL-MAN-2026-01). La Note technique « Notre modèle économique » (n° GCL-NT-2026-01), réservée aux donateurs, partenaires et autorités du 13 au 23 novembre 2026, est de nouveau proposée au même endroit depuis le 23 novembre 2026, sur décision du propriétaire (chapitre {{lot23-appels}}) ; elle reste vérifiable par son numéro. Le Manifeste se lit et se signe en ligne sur sa propre page ; chaque signature est confirmée par courriel puis validée par l'Incubateur avant d'être publiée (chapitre {{admin-manifeste}}). Le numéro imprimé sur chaque document (QR code et code-barres) se vérifie sur la page « Vérification » (chapitre {{verification}}).",
    blocks: [
      shot(
        "in-01-a-propos-telechargements.png",
        "À propos : le Manifeste en téléchargement direct",
        "Section « Aller plus loin : notre engagement et notre ingénierie » de la page « À propos ». Le bouton télécharge le PDF du Manifeste en un clic, sans inscription ni formulaire, sous son nom de fichier d'origine. Dessous : format et taille du fichier, numéro du document (GCL-MAN-2026-01), date de mise à jour (novembre 2026) et le lien « Vérifier l'authenticité ». Le lien « Lire le Manifeste » ouvre sa page. Le bouton « Signer le Manifeste » ouvre directement le formulaire de signature (/manifeste#signer).",
        560,
      ),
      shot(
        "in-02-menu-participer.png",
        "« Signer le Manifeste » dans le menu",
        "Le menu « Participer » du haut de page mène aussi à la page du Manifeste (/manifeste), comme le pied de page.",
        320,
      ),
      shot(
        "in-03-manifeste-haut.png",
        "La page du Manifeste",
        "Titre, chapeau et compteur « N signatures validées » : il compte la première signature, permanente (Henrys ZAWADI ZAGABE, Président du Conseil d'Administration, au nom des Pionniers Fondateurs), et les signatures validées par l'Incubateur. Le PDF du Manifeste se télécharge en haut de page avec sa taille, son numéro et sa date. Le texte intégral suit, repris mot pour mot du document.",
        520,
      ),
      shot(
        "in-04-manifeste-serments.png",
        "Les quatre serments",
        "Le cœur du Manifeste : le Serment de Propriété, le Serment Anti-Prête-Nom, le Serment de Compétence et le Serment de Solidarité. Signer le Manifeste, c'est s'engager à les tenir.",
        520,
      ),
      shot(
        "in-05-manifeste-formulaire.png",
        "Signer le Manifeste",
        "Section « Pour signer ce Manifeste » : le bouton « Signer le Manifeste » déplie le formulaire. Tous les champs sont étiquetés et obligatoires, sauf l'organisation pour un citoyen. Pour une organisation (université ou centre de recherche, entreprise publique, multinationale ou donneur d'ordres, confession religieuse, institution financière, institution publique, MPME titulaire de l'Attestation GCL), l'Incubateur vérifie son identité avant publication. Le courriel et le téléphone servent seulement à la vérification : ils sont chiffrés et jamais publiés. Les trois cases sont obligatoires : tenir les quatre serments, accepter la publication de son nom et de sa qualité, accepter la Politique de confidentialité.",
        620,
        [
          "Cliquez sur « Signer le Manifeste ».",
          "Renseignez nom et prénom, qualité ou fonction, catégorie, organisation, province, courriel et téléphone.",
          "Cochez les trois engagements, puis cliquez sur « Envoyer ma signature ».",
        ],
      ),
      shot(
        "in-06-manifeste-envoye.png",
        "Signature envoyée : confirmez votre courriel",
        "« Merci pour votre engagement » : un courriel de confirmation part à l'adresse indiquée. Rien n'est publié à ce stade. La réponse est la même que l'adresse ait déjà signé ou non : personne ne peut savoir, par ce formulaire, qui a signé. Une seule signature active est admise par adresse.",
        360,
      ),
      shot(
        "in-07-manifeste-confirmation.png",
        "Le lien reçu par courriel",
        "Le courriel contient un lien vers /manifeste/confirmation, valable 72 heures et utilisable une seule fois. La page demande un clic sur « Confirmer ma signature » : un antivirus de messagerie qui ouvre le lien ne confirme donc rien à votre place.",
        420,
      ),
      shot(
        "in-08-manifeste-confirmee.png",
        "Signature confirmée",
        "L'adresse est confirmée. La signature passe à l'Incubateur, qui la valide avant sa publication parmi les signataires. Un lien expiré ou déjà utilisé affiche un message d'erreur : il suffit alors de signer de nouveau.",
        420,
      ),
      shot(
        "in-14-manifeste-signataires.png",
        "Les signataires publiés",
        "Section « Les signataires » : la première signature, puis les signatures validées, regroupées par catégorie dans l'ordre de la dernière page du Manifeste (les MPME titulaires de l'Attestation GCL, les universités et centres de recherche partenaires, les entreprises publiques, les multinationales et donneurs d'ordres, les confessions religieuses, les institutions financières, les institutions publiques partenaires, les citoyens). Seuls le nom, la qualité, l'organisation, la catégorie et la province sont publiés. Les signatures de ce guide sont fictives et marquées « (démonstration) ».",
        620,
      ),
    ],
  },
  {
    key: "verification",
    title: "Vérifier un document de référence par son numéro",
    intro:
      "Chaque document de référence du Programme porte un numéro (par exemple GCL-NT-2026-01), imprimé avec un QR code et un code-barres. Le QR code ouvre la page /verification?ref=<numéro> ; le numéro peut aussi être saisi à la main. La page indique si le document est authentique et en vigueur, et donne l'empreinte SHA-256 du fichier authentique, qui permet de vérifier qu'un PDF reçu n'a pas été modifié. Les attestations et Labels délivrés à une personne (code XXXX-XXXX-XXXX) se vérifient toujours sur /verifier (chapitre {{documents}}).",
    blocks: [
      shot(
        "in-15-verification-note.png",
        "Document authentique, en vigueur",
        "Résultat pour GCL-NT-2026-01 : titre, version, date, statut « En vigueur », nom et taille du fichier authentique et son empreinte SHA-256, calculée par la plateforme sur le fichier. Du 13 au 23 novembre 2026, la page indiquait que la Note technique était réservée aux donateurs, partenaires et autorités ; depuis le 23 novembre 2026, le lien de téléchargement public s'affiche de nouveau, comme pour le Manifeste. Un document remplacé par une nouvelle version affiche « Document authentique, remplacé par une nouvelle version » et le numéro de la version en vigueur.",
        620,
      ),
      {
        type: "text",
        heading: "Comparer l'empreinte SHA-256 d'un fichier reçu",
        paragraphs: [
          "L'empreinte SHA-256 est une suite de 64 caractères calculée à partir du contenu exact du fichier : la moindre modification du PDF la change entièrement. Pour vérifier un PDF reçu par courriel ou sur une clé USB, calculez son empreinte et comparez-la à celle affichée par la page : elles doivent être identiques, caractère pour caractère. La page rappelle les deux commandes ci-dessous.",
        ],
        bullets: [
          "Sous Windows : ouvrez l'Invite de commandes (touche Windows, tapez « cmd », Entrée), placez-vous dans le dossier du fichier (cd Téléchargements), puis tapez : certutil -hashfile GCL_Note_technique_modele_economique_v2_nov2026.pdf SHA256. L'empreinte s'affiche sur la deuxième ligne.",
          "Sous macOS (ou Linux) : ouvrez le Terminal (Applications, Utilitaires), placez-vous dans le dossier du fichier (cd ~/Downloads), puis tapez : shasum -a 256 GCL_Note_technique_modele_economique_v2_nov2026.pdf. L'empreinte est le premier mot de la ligne affichée.",
          "Comparez les deux empreintes (les majuscules et minuscules n'ont pas d'importance). Si elles diffèrent, le fichier reçu n'est pas la version authentique : téléchargez-le de nouveau depuis le lien de la page. Seule la version affichée par la page fait foi.",
        ],
      },
      shot(
        "in-16-verification-inconnu.png",
        "Numéro inconnu",
        "Un numéro qu'aucun document enregistré ne porte affiche « Document inconnu » : vérifiez la saisie. Un document non reconnu par la plateforme ne doit pas être considéré comme authentique.",
        420,
      ),
      shot(
        "in-17-verification-saisie.png",
        "Saisir le numéro à la main",
        "Sans QR code, saisissez le numéro dans le champ « Numéro du document » de la page /verification, puis « Vérifier ». La saisie tolère les minuscules et les espaces autour du numéro.",
        420,
      ),
      shot(
        "in-18-verification-manifeste.png",
        "Résultat pour le Manifeste",
        "La même fiche pour GCL-MAN-2026-01 : titre, version, date, statut, fichier authentique et empreinte SHA-256.",
        560,
      ),
      shot(
        "in-19-verifier-numero.png",
        "La page /verifier reconnaît aussi les numéros",
        "Le formulaire de vérification des attestations (/verifier) accepte aussi un numéro de document de référence : il renvoie vers /verification?ref=<numéro>. De même, l'adresse /verifier/GCL-NT-2026-01 affiche directement la fiche du document.",
        420,
      ),
    ],
  },
  {
    key: "ressources-mediatheque",
    title: "Ressources : la médiathèque",
    intro:
      "La page « Ressources » (lien du menu) présente désormais les documents du Programme en médiathèque : un champ de recherche, des filtres par rubrique et une fiche par document, avec un aperçu, un résumé et un bouton de téléchargement direct.",
    blocks: [
      shot(
        "in-24-ressources-mediatheque.png",
        "La médiathèque",
        "En haut, le champ de recherche (titre, référence ou mot du résumé) et les filtres par rubrique (Textes de référence, Étudiants et chercheurs, Encadreurs, universités et laboratoires, MPME et start-up, Entreprises donneuses d'ordre, Détenteurs de technologies, Partenaires et transparence, Le Programme). Chaque bouton indique le nombre de documents de sa rubrique. Puis une grille de fiches par rubrique ; le nombre de documents affichés est annoncé sous les filtres. Le haut de la page rappelle les trois niveaux d'accès (Libre, Sur demande, Tableau de bord).",
        620,
      ),
      shot(
        "in-25-ressources-filtre.png",
        "Filtrer par rubrique",
        "Un clic sur une rubrique (ici « Étudiants et chercheurs ») n'affiche plus qu'elle ; le bouton choisi reste en surbrillance et l'adresse de la page garde la rubrique (/ressources#etudiants-chercheurs), ce qui permet de partager le lien. « Tout afficher » (ou « Toutes les rubriques ») rétablit la liste complète.",
        620,
      ),
      shot(
        "in-26-ressources-recherche.png",
        "Rechercher un document",
        "La recherche porte sur le titre, la référence et le résumé (ici « manifeste ») ; la liste se met à jour à chaque lettre. La croix du champ efface la recherche.",
        560,
      ),
      shot(
        "in-27-ressources-fiche.png",
        "Une fiche de document",
        "Chaque fiche donne l'aperçu de la première page (ou l'icône du type de fichier), le titre, la référence, un résumé, « Pour qui », « Accès » (Libre, Sur demande ou Tableau de bord), le format, la taille et la date, puis le bouton de téléchargement direct. Un document pas encore publié reste grisé avec la mention « À paraître ».",
        520,
      ),
    ],
  },
];

export const INTEGRATION_ENCADREMENT: GuideSection[] = [
  {
    key: "messagerie",
    title: "La messagerie avec le professeur référent",
    intro:
      "L'étudiant ou le chercheur et son professeur référent échangent dans une messagerie privée, rubrique « Messages » de leur espace (/etudiant/messages, /chercheur/messages, /professeur/messages). La conversation s'ouvre automatiquement dès que le professeur accepte l'encadrement (chapitre {{encadrement}}) et passe en lecture seule quand l'encadrement prend fin.",
    blocks: [
      {
        type: "text",
        heading: "Les règles de la messagerie",
        bullets: [
          "Seuls les deux participants lisent la conversation et y écrivent. L'administration de la plateforme n'y a aucun accès ; les messages sont chiffrés dans la base de données.",
          "L'historique ne peut être ni modifié ni supprimé : un message envoyé reste tel quel, pour les deux participants.",
          "Les notifications (dans la plateforme et par courriel) annoncent seulement qu'un nouveau message est arrivé et qui l'a envoyé : jamais son contenu.",
          "Un participant peut signaler un message de son interlocuteur. Seuls le message signalé et les 5 messages qui le précèdent deviennent alors lisibles par le responsable du suivi du Mémoire-projet de l'Incubateur ; chaque lecture est journalisée.",
          "Pièces jointes : documents (PDF, Word, Excel, PowerPoint), images et fichiers texte ; elles sont conservées confidentiellement et téléchargeables par les deux participants seulement.",
        ],
      },
      shot(
        "in-30-etudiant-badge.png",
        "Le badge des messages non lus",
        "Dans le menu de l'espace, l'entrée « Messages » porte un badge avec le nombre de messages non lus. Il se met à jour toutes les 30 secondes.",
        520,
      ),
      shot(
        "in-31-etudiant-messages-liste.png",
        "La liste des conversations",
        "Rubrique « Messages » : à gauche, les conversations (une par professeur référent, ou une par étudiant encadré pour un professeur), avec le nom, le rôle, l'extrait du dernier message et le nombre de messages non lus. Une conversation close porte un cadenas « Lecture seule ». Sur téléphone, la liste et la conversation sont deux écrans successifs (bouton « Retour aux conversations »).",
        560,
      ),
      shot(
        "in-32-etudiant-fil.png",
        "Le fil de la conversation",
        "En-tête : l'interlocuteur, son rôle, le sujet de l'encadrement (problématique et guichet) et l'état « Ouverte ». Les messages s'affichent avec leur heure ; les vôtres à droite. Le fil se rafraîchit toutes les 10 secondes, et l'arrivée d'un message est annoncée aux lecteurs d'écran.",
        620,
      ),
      shot(
        "in-33-etudiant-piece-jointe.png",
        "Joindre un fichier",
        "Le trombone « Joindre un fichier » ajoute une pièce jointe (ici le plan de travail, fichier fictif) ; elle s'affiche au-dessus du champ et peut être retirée avant l'envoi. Écrivez le message dans « Votre message », puis le bouton d'envoi (ou Ctrl + Entrée).",
        360,
      ),
      shot(
        "in-34-professeur-fil.png",
        "Côté professeur",
        "Le professeur retrouve la même conversation dans son espace, rubrique « Messages », avec la pièce jointe à télécharger. L'ouvrir marque les messages comme lus.",
        620,
      ),
      shot(
        "in-35-etudiant-lu.png",
        "L'accusé de lecture",
        "Sous chacun de vos messages, « Envoyé » devient « Lu » dès que votre interlocuteur a ouvert la conversation. La réponse du professeur s'affiche sans recharger la page.",
        620,
      ),
      shot(
        "in-36-chercheur-messages.png",
        "Dans l'espace chercheur",
        "La rubrique « Messages » de l'espace chercheur fonctionne de la même manière. Ici, la chercheuse du parcours [[s8]] : sa conversation avec son professeur référent s'est ouverte dès l'acceptation de l'encadrement, encore sans message (« Aucun message »). Sans encadrement accepté, la page indique que la conversation s'ouvrira à l'acceptation.",
        520,
      ),
      shot(
        "in-37-signaler-message.png",
        "Signaler un message",
        "Chaque message de votre interlocuteur porte un bouton « Signaler ». Choisissez le motif (harcèlement ou propos humiliants, corruption ou demande d'argent ou de faveur, données personnelles, propos inappropriés ou nuisance) et, si vous le souhaitez, des précisions. Le signalement est nominatif : il est enregistré au registre unique des plaintes et transmis à l'organe compétent (Cellule Éthique et Équité pour un harcèlement, Cellule anticorruption pour une corruption, Incubateur sinon). Ici, le professeur signale un message qui contient le numéro personnel d'un tiers (données fictives).",
        560,
      ),
      shot(
        "in-38-signalement-envoye.png",
        "Signalement enregistré",
        "Le code de suivi s'affiche : conservez-le pour suivre le signalement. Un même message ne se signale qu'une fois. La conversation reste ouverte.",
        420,
      ),
      shot(
        "in-39-suivi-messages-signales.png",
        "Le responsable du suivi : messages signalés",
        "Espace « Suivi du Mémoire-projet » (double authentification), rubrique « Messages signalés » : la liste des signalements avec les deux participants, le motif, l'auteur et la date du signalement, le code RUP et l'état « À examiner » ou « Examiné ». Le reste des conversations n'est jamais visible.",
        560,
      ),
      shot(
        "in-40-suivi-message-lu.png",
        "Lire un signalement et le marquer examiné",
        "« Lire » ouvre le motif indiqué, le message signalé (encadré en rouge) et les 5 messages qui le précèdent. Chaque lecture est journalisée (qui, quand, quel signalement). Une note interne, chiffrée et facultative, accompagne « Marquer comme examiné ». L'administrateur de la plateforme n'a accès ni aux conversations ni aux signalements.",
        620,
      ),
    ],
  },
  {
    key: "matching",
    title: "Domaines de compétence et suggestions (matching)",
    intro:
      "La plateforme suggère à chaque étudiant ou chercheur des professeurs référents, des problématiques et des guichets, et à chaque professeur des étudiants et chercheurs qui cherchent un encadreur dans ses domaines. Chaque suggestion porte un score sur 100 et la liste de ses raisons (domaine commun, même université, guichet de vos candidatures...). La plateforme suggère seulement : rien n'est attribué automatiquement, la demande d'encadrement et la candidature restent les vôtres.",
    blocks: [
      shot(
        "in-41-fiche-domaines-etudiant.png",
        "Les domaines dans la fiche d'enregistrement de l'étudiant",
        "Fiche d'enregistrement (chapitre {{fiches}}), section des compétences : « Domaine de compétence principal » (un choix) et « Autres domaines de compétence (facultatif) », à cocher : énergie, environnement, agriculture, technologie et les autres domaines communs à tous les profils. Ces domaines servent à proposer un professeur référent, des problématiques et des guichets ; ils se modifient à tout moment dans la fiche.",
        620,
      ),
      shot(
        "in-42-fiche-domaines-encadreur.png",
        "Les domaines dans la fiche de l'encadreur",
        "La fiche du professeur (encadreur) demande de même un « Domaine principal » et des « Autres domaines d'expertise (facultatif) », qui servent à lui suggérer des étudiants et des problématiques. Sa capacité d'encadrement déclarée compte aussi : un professeur dont toutes les places sont prises n'est plus mis en avant.",
        620,
      ),
      shot(
        "in-43-etudiant-suggestions.png",
        "Les suggestions de l'étudiante",
        "Tableau de bord de l'étudiant (ou du chercheur), cadre « Suggestions pour votre parcours » : vos domaines, votre professeur référent s'il a accepté l'encadrement (bouton « Écrire à mon professeur »), les professeurs référents suggérés et les guichets correspondant à vos domaines, chacun avec son score et ses raisons. Si un renseignement manque (domaine, université...), un lien mène à la fiche pour le compléter. Pour demander un encadrement, choisissez l'encadreur dans votre candidature.",
        620,
      ),
      shot(
        "in-44-etudiant-recommande.png",
        "« Recommandé pour vous » dans le catalogue des problématiques",
        "En tête du catalogue des problématiques, le cadre « Recommandé pour vous » présente les verrous publiés les plus proches de vos domaines, avec leurs raisons (domaine commun, domaine de votre professeur référent, guichet de vos candidatures, compétences communes, échéance).",
        560,
      ),
      shot(
        "in-45-professeur-suggestions.png",
        "Les étudiants suggérés au professeur",
        "Tableau de bord du professeur, cadre « Étudiants et chercheurs dans vos domaines » : vos domaines, vos encadrements en cours sur votre capacité, puis les candidats sans encadreur dont les domaines, l'université, la problématique visée ou le niveau correspondent aux vôtres, avec score et raisons.",
        620,
      ),
      shot(
        "in-46-professeur-disponibilite.png",
        "« Signaler ma disponibilité »",
        "Le professeur peut signaler sa disponibilité à un candidat suggéré : le candidat en est informé et reste libre de le choisir comme encadreur. Le bouton devient « Disponibilité signalée ». Aucun encadrement n'est créé par ce geste.",
        620,
      ),
      shot(
        "in-47-professeur-recommande.png",
        "Problématiques recommandées au professeur",
        "Dans le catalogue des problématiques de l'espace professeur, « Recommandé pour vous » présente les verrous publiés dans ses domaines et proches de sa spécialité.",
        620,
      ),
    ],
  },
];

export const INTEGRATION_DOCUMENTS: GuideSection[] = [
  {
    key: "documents-programme",
    title: "Documents du Programme et modèle économique",
    intro:
      "La rubrique « Documents du Programme » des espaces partenaire et investisseur réunit les documents réservés aux donateurs, partenaires et autorités : budget prévisionnel 2027-2028 et sa répartition, Protocole de transparence financière, Note technique GCL-NT-2026-01 et son modèle de simulation économique, Synthèse du Plan stratégique. Depuis le 13 novembre 2026, le budget n'est plus publié sur le site : il s'affiche ici, avec les documents qui en contiennent les montants, seulement pour les comptes validés par la Coordination Générale (administration, autorités invitées, donateurs et partenaires rattachés à un partenaire financier depuis « Accès financiers »). Un compte partenaire ou investisseur créé librement, sans ce rattachement, voit un message de réserve. Le modèle de simulation économique existe en deux classeurs Excel : la version « annexe bailleurs » est dans cette rubrique. La version interne est réservée à l'administrateur et à l'Économiste en chef du projet. Aucun des deux classeurs n'est accessible sans compte, ni depuis le site public.",
    blocks: [
      shot(
        "in-20-partenaire-documents-programme.png",
        "Espace partenaire : « Documents du Programme »",
        "Entrée de menu « Documents du Programme », vue par un compte partenaire de démonstration NON validé : le message « Le budget du Programme et les documents qui en contiennent les montants sont réservés aux donateurs, partenaires et autorités dont le compte a été validé par la Coordination Générale », puis le classeur « Modèle de simulation économique (annexe chiffrée de la Note technique GCL-NT-2026-01) » avec sa version, son format, sa taille et le bouton « Télécharger ». Un compte validé voit en plus le budget prévisionnel (tableau par poste) et les documents chiffrés ; ce guide ne reproduit aucun montant.",
        560,
      ),
      shot(
        "in-21-investisseur-documents-programme.png",
        "Espace investisseur : la même rubrique",
        "Les investisseurs (bailleurs) trouvent le même classeur dans leur rubrique « Documents du Programme ». Ils ne voient jamais la version interne : l'espace de l'Économiste en chef les renvoie à leur propre espace.",
        560,
      ),
      shot(
        "in-22-economiste-en-chef.png",
        "Espace « Économiste en chef du projet »",
        "Compte attribué par l'administration (rôle « Économiste en chef du projet »), avec double authentification obligatoire. Son espace /economiste-en-chef contient la version interne du modèle de simulation économique. L'administrateur y accède par l'entrée « Économiste en chef du projet » de son menu. Ce classeur interne n'est visible que de l'administrateur et de l'Économiste en chef : il n'apparaît dans aucun autre tableau de bord, ni sur le site public. Document confidentiel, à ne pas diffuser.",
        560,
      ),
    ],
  },
];

export const INTEGRATION_ADMIN: GuideSection[] = [
  {
    key: "admin-manifeste",
    title: "Administration : valider les signatures du Manifeste",
    intro:
      "Menu de l'administration, « Signatures du Manifeste » (/admin/manifeste). Une signature n'est publiée qu'après sa validation : l'Incubateur vérifie l'identité des organisations et l'Attestation GCL des MPME. Chaque décision est journalisée et le signataire en est informé par courriel.",
    blocks: [
      shot(
        "in-09-admin-manifeste-a-valider.png",
        "Les signatures à valider",
        "Quatre onglets : « À valider » (courriel confirmé), « Courriel non confirmé », « Publiées » et « Refusées », avec leur nombre. Chaque carte donne le nom, la qualité, l'organisation, la catégorie, la province, le courriel et le téléphone (visibles ici seulement, pour la vérification), les dates de réception et de confirmation. Les signatures de démonstration portent la mention « (démonstration) ».",
        620,
      ),
      shot(
        "in-10-admin-manifeste-organisation.png",
        "Organisation : vérifier l'identité avant de valider",
        "Pour une organisation, « Valider et publier » reste grisé tant que la case « J'ai vérifié l'identité de l'organisation et le mandat du signataire » n'est pas cochée et que la vérification effectuée n'est pas consignée dans la « Note de vérification ». La note est conservée avec la décision.",
        560,
        [
          "Vérifiez l'organisation et le mandat du signataire (statuts, lettre de mandat, appel au numéro indiqué).",
          "Cochez la case de vérification et décrivez la vérification dans la note.",
          "Cliquez sur « Valider et publier » : la signature figure aussitôt parmi les signataires publics.",
        ],
      ),
      shot(
        "in-11-admin-manifeste-mpme-attestation.png",
        "MPME : l'Attestation GCL rapprochée automatiquement",
        "Pour la catégorie « MPME titulaire de l'Attestation GCL », la carte affiche l'Attestation GCL retrouvée par le courriel du compte MPME ou par la raison sociale : numéro, titulaire, dates et statut (« Valide », ou « Révoquée » / « Expirée » en rouge). Sans attestation correspondante, un encadré demande une vérification manuelle. La vérification d'identité et la note restent exigées.",
        560,
      ),
      shot(
        "in-12-admin-manifeste-refus.png",
        "Refuser avec un motif",
        "« Refuser » demande un « Motif du refus » (5 caractères au moins), envoyé au signataire par courriel ; il peut déposer une nouvelle signature corrigée. Sur une signature déjà publiée, le même bouton « Retirer la publication » la retire de la liste publique.",
        560,
      ),
      shot(
        "in-13-admin-manifeste-publiees.png",
        "Les signatures publiées",
        "Onglet « Publiées » : la vérification consignée, la date de la décision et son auteur. Le compteur de la page publique en tient compte aussitôt.",
        620,
      ),
      shot(
        "in-13b-admin-manifeste-refusees.png",
        "Les signatures refusées",
        "Onglet « Refusées » : le motif du refus reste affiché avec la date de la décision et son auteur.",
        520,
      ),
    ],
  },
];
