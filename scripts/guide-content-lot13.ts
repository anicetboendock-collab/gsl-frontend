/**
 * Chapitres du guide utilisateur pour les lots du 12 et du 13 novembre 2026 (commits bf9de3d et 5e60d65). Captures
 * l13-NN-*.png produites par scripts/capture-guide-lot13.ts.
 *
 * - LOT13_PUBLIC : place apres les chapitres publics de l'integration du 6 novembre (etat de la plateforme, Transparence
 *   et equite, Gouvernance, Agenda, Elle Fournit, /ressources/<code>, Index LSO, Sante mentale et « Parler a quelqu'un ») ;
 * - LOT13_JURYS : place apres le chapitre « jurys » (comite de selection Elle Fournit) ;
 * - LOT13_ADMIN : place apres le chapitre « admin » (sollicitations suspectes, index LSO, Comite LSO, classeurs).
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

export const LOT13_PUBLIC: GuideSection[] = [
  {
    key: "lot13-etat",
    title: "Ce qui est ouvert, fermé ou en attente",
    intro:
      "Les captures de ce guide sont prises sur la plateforme de démonstration, où certains modules sont ouverts pour les essais. En production, plusieurs fonctions sont développées mais fermées, ou dépendent d'une date ou d'un service externe. Ce chapitre fait le point au 20 novembre 2026 : quand une capture montre un module fermé en production, sa légende le dit. L'adresse de référence du site est https://www.generationcontenulocal.cd.",
    blocks: [
      {
        type: "table",
        heading: "Modules développés mais fermés en production",
        columns: ["Fonction", "État en production"],
        widths: [230, 245],
        rows: [
          ["Module Sujets (catalogue, campagnes, candidatures aux sujets, comité technique, pages « Sujets » des espaces)", "Fermé (SUJETS_ENABLED faux) : les pages répondent « introuvable »."],
          ["Contrôle des classeurs (« Mes classeurs », vérification d'un classeur)", "Fermé (CLASSEURS_ENABLED faux) tant que la recette n'est pas faite."],
          ["Registre de la propriété réelle (espace /registre, pages « propriété réelle », consentements)", "Fermé (OWNERSHIP_REGISTRY_ENABLED faux) en attendant le règlement GCL-RPR-2026-01 et l'avis juridique."],
          ["Index public des LSO, attestations GCL-LSO, vérification d'une attestation LSO", "Pas avant le 30 juin 2028, puis activation à double validation. Seule une répétition est possible."],
          ["Dépôt d'une facture Cash-Flow Direct", "Fermé jusqu'au 31 décembre 2027."],
          ["Candidatures à Elle Fournit 2027", "Ouvertes depuis le 20 novembre 2026 à 00 h 00, jusqu'au 5 février 2027 à 23 h 59, heure de Kinshasa."],
          ["Parcours Elle Fournit après la candidature (espace participante, répertoire, Engagements signés en ligne, rendez-vous d'affaires, Indice Genre)", "Pas encore développé : phases prévues de février 2027 au 30 juin 2028."],
          ["Baromètre citoyen : « Donner votre avis » (enquête) et « Les résultats »", "Messages d'attente : l'enquête n'est pas encore ouverte et aucun résultat n'est publié. « Faire entendre votre voix » et « Suivre mon dossier » fonctionnent."],
          ["Canal d'alerte éthique sécurisé (portail dédié)", "Pas encore en ligne : le lien mène à la page Contact, objet « Signaler un manquement » (/contact?objet=manquement)."],
          ["Adresses carriere@, appels.offres@ et protection.donnees@generationcontenulocal.cd (pages Appels d'offres et Carrières)", "Existence des boîtes à confirmer par la direction ; le courrier entrant du domaine fonctionne."],
        ],
      },
      {
        type: "note",
        title: "Courriels et SMS",
        text: "Le courrier entrant du domaine fonctionne : les messages écrits aux adresses @generationcontenulocal.cd arrivent. En revanche, les courriels automatiques de la plateforme ne partent pas : la messagerie du domaine (hébergée chez LWS) refuse pour l'instant l'envoi depuis le serveur de la plateforme. Sont concernés les accusés de réception (Elle Fournit, Carrières, demandes de partenariat), les liens de confirmation, les invitations, le mot de passe oublié et l'alerte aux MPME lors de la mise en ligne d'un appel d'offres. Aucun agrégateur SMS n'est branché : les SMS (codes à usage unique, accusé de réception Elle Fournit) ne partent pas non plus. Les notifications dans la plateforme (la cloche) fonctionnent. Sur la plateforme de démonstration, le code à usage unique s'affiche à l'écran avec la mention « démonstration ». Dans les menus des captures, les entrées « Sujets » viennent du module Sujets, ouvert sur la démonstration seulement.",
      },
      shot(
        "l13-09-cash-flow-direct.png",
        "Cash-Flow Direct : ouverture le 31 décembre 2027",
        "Page /cash-flow-direct, section « Où trouver les formulaires ? » : la demande de préfinancement (CFD-PME-2026) n'est ni active ni publiée tant que le service n'est pas ouvert. Le message est le même dans l'espace MPME : « Le service Cash-Flow Direct ouvrira le 31 décembre 2027. Vous serez informé dès son ouverture. » La page MPME le rappelle aussi : « Service disponible à partir du 31 décembre 2027 ».",
        260,
      ),
    ],
  },
  {
    key: "lot13-transparence",
    title: "Transparence et équité, signaler une sollicitation suspecte",
    intro:
      "Depuis le 13 novembre 2026, la page « Transparence et équité » ne publie plus aucun montant. Elle explique les règles qui encadrent l'utilisation des fonds et met en garde contre les escroqueries : le Programme ne demande jamais d'argent pour s'inscrire, être sélectionné, recevoir une bourse ou un accompagnement, ou obtenir une attestation. Toute personne qui en demande au nom du Programme se signale par un formulaire public, anonyme si on le souhaite. Le budget prévisionnel est réservé aux donateurs, partenaires et autorités dans leur espace (chapitre {{documents-programme}}).",
    blocks: [
      shot(
        "l13-01-transparence.png",
        "La page « Transparence et équité »",
        "Menu « Le Programme », « Transparence et équité ». En tête : « Chaque dollar confié au Programme Génération Contenu Local doit pouvoir être suivi. » Puis, en sections numérotées : le Programme ne distribue pas d'argent sur demande (le seul moyen d'en bénéficier est de participer à ses appels publics : bouton « Voir les appels ouverts »), à quoi servent les fonds confiés, comment l'argent est contrôlé, les garanties d'équité, « Attention aux escroqueries » (lien « Signaler une sollicitation suspecte »), ce que les donateurs et partenaires peuvent consulter (lien « Accéder à l'espace partenaire »), soutenir le Programme (« Faire un don », « Investir dans une MPME », « Devenir partenaire ») et les contacts.",
        620,
      ),
      shot(
        "l13-02-transparence-signaler.png",
        "Le formulaire « Signaler une sollicitation suspecte »",
        "Page /transparence/signaler. Le texte rappelle que le Programme ne demandera jamais d'argent, ni sur un compte personnel, ni par un transfert mobile à un particulier. Le signalement est transmis à la Coordination Générale ; il peut être anonyme.",
        620,
      ),
      shot(
        "l13-02b-signaler-rempli.png",
        "Remplir le signalement",
        "Exemple de démonstration. Le nom et le moyen de vous recontacter sont facultatifs et chiffrés ; si vous les donnez, une case de consentement s'affiche. Lieu, date et description sont obligatoires. Une pièce jointe (capture d'écran ou photo en JPEG ou PNG, ou PDF, 10 Mo au plus) peut être ajoutée.",
        620,
        [
          "Indiquez le lieu et la date de la sollicitation.",
          "Décrivez ce qui vous a été demandé, et par qui.",
          "Indiquez le nom ou le numéro utilisé par la personne, et joignez si possible une capture d'écran.",
          "Cliquez sur « Envoyer le signalement ».",
        ],
      ),
      shot(
        "l13-02c-signaler-envoye.png",
        "Signalement envoyé",
        "Un numéro de référence (SIG-année-...) s'affiche à l'écran. Aucun accusé de réception n'est envoyé : le déclarant n'a pas forcément laissé d'adresse. L'administration reçoit une notification dans la plateforme et traite le signalement (chapitre {{lot13-admin}}).",
        260,
      ),
    ],
  },
  {
    key: "lot13-gouvernance",
    title: "Gouvernance : Conseil d'Administration, équipe, organisation et Jury Spécial",
    intro:
      "La note de corrections du site (GCL-SITE-2026-11-COR) a fixé l'organisation du Programme et la composition du Jury Spécial. Le Conseil d'Administration et la Coordination Générale sont les deux appellations à employer. Depuis le 19 novembre 2026, la page s'ouvre sur « Le Conseil d'Administration », « La Coordination » et « Rencontrer notre équipe ».",
    blocks: [
      shot(
        "l19-08-gouvernance.png",
        "Le Conseil d'Administration et « Rencontrer notre équipe »",
        "En haut de /gouvernance. Chaque fonction est présentée par son intitulé, dans l'ordre fixé par la direction : Président et membres du Conseil d'Administration ; Coordination Générale, Vice-Coordinations, Secrétariat Général et Trésorerie Générale, Économiste en chef, pôles (dont « Responsable Elle Fournit 2027 ») et antennes provinciales (Haut-Katanga, Lualaba, Kongo Central à partir de juillet 2027). Aucun nom ni aucune photo n'est publié sans l'accord écrit, daté, de la personne : à ce jour, seuls les intitulés s'affichent. Le seul contact indiqué est contact@generationcontenulocal.cd. Les fiches sont tenues par l'administration (chapitre {{lot19-admin}}).",
        700,
      ),
      shot(
        "l13-10-gouvernance-organisation.png",
        "Notre organisation",
        "Le Conseil d'Administration, organe de l'Incubateur Génération Contenu Local, fixe les grandes orientations, valide les décisions structurantes et le budget, contrôle la gestion et l'impact. La Coordination Générale pilote le Programme au quotidien et coordonne les directions. La Direction administrative et financière et la Direction technologique et numérique sont placées sous son autorité.",
        560,
      ),
      shot(
        "l13-10-gouvernance.png",
        "Le Jury Spécial",
        "Composition validée : un représentant de l'Incubateur, qui le préside ; un représentant de l'entreprise ou de l'institution qui a validé le sujet ; un universitaire indépendant de la discipline, extérieur à l'université du candidat ; un expert sectoriel du guichet concerné ; pour le jury de sortie, un expert financier. L'encadreur assiste au jury sans voix délibérative. Les membres déclarent tout conflit d'intérêts. La réalité et la qualité des résultats sont vérifiées par le Comité technique de maturité, avec des experts indépendants, selon la grille GCL-TRL-2026-01. La règle de composition encore enregistrée dans le module des jurys suit l'ancienne composition (chapitre {{jurys}}).",
        420,
      ),
    ],
  },
  {
    key: "lot13-agenda",
    title: "L'agenda et les grands rendez-vous",
    intro:
      "L'agenda annonce désormais, en plus des événements saisis par l'administration, les grands rendez-vous programmés du Programme, avec leurs dates connues et la mention « à préciser » pour ce qui ne l'est pas encore (salle, jours). Chacun a une page à adresse stable, imprimée dans le QR code de ses affiches. Aucune inscription n'est ouverte tant que les jours ou la salle ne sont pas fixés. Aucun budget n'est publié. Les Prix et distinctions sont propres au Programme, sans équivalence avec une reconnaissance académique ou officielle.",
    blocks: [
      shot(
        "l13-03-agenda.png",
        "La liste « À venir »",
        "Page /agenda, filtres par public et par ville. Les rendez-vous programmés (Cap Contenu Local 2027, Bootcamp Elle Fournit 2027, levées de fonds Foi et Prospérité 2027, Conférence nationale du financement participatif de la recherche en santé, Local Content Share Award 2028) s'affichent à côté des événements de l'administration. Le Campus Tour de Lubumbashi et la Journée fournisseurs du Lualaba de cette capture sont des événements de démonstration.",
        620,
      ),
      shot(
        "l13-05-agenda-cap-contenu-local.png",
        "Cap Contenu Local 2027",
        "/agenda/cap-contenu-local-2027 : « De la loi à la pratique : ce qui change pour les entreprises et les acheteurs publics », mardi 29 décembre 2026, de 8 h 30 à 17 h 00, à Kinshasa (salle à préciser), pour les décideurs publics et les entreprises. Les inscriptions sont fermées : elles s'ouvriront quand l'administration publiera l'événement « Cap Contenu Local » dans « Agenda des événements » (le bouton « S'inscrire » apparaît alors). Les noms des autorités partenaires ne s'affichent qu'après leur accord écrit.",
        620,
      ),
      shot(
        "l13-04-agenda-elle-fournit.png",
        "Bootcamp Elle Fournit 2027",
        "/agenda/elle-fournit-2027 : deux éditions au choix, à Kolwezi (du lundi 8 au vendredi 12 mars 2027) et à Kinshasa (du lundi 29 au mercredi 31 mars 2027), salles à préciser. La page présente l'essentiel, la gratuité de la candidature et de la participation, qui peut candidater (catégorie A : entreprise de femmes ayant au moins un an d'activité ; catégorie B : jeune femme entrepreneure de 18 à 35 ans, activité de moins de deux ans), les secteurs recherchés, la sélection par un comité (capacité à fournir 30 points, adéquation aux besoins des acheteurs 25, existence légale et régularité 15, qualité et références 15, motivation 15), les pièces, le calendrier, les engagements, les données personnelles et les affiches. Depuis le 19 novembre 2026, un encadré en haut de la page renvoie vers la page du parcours Elle Fournit (chapitre {{lot19-elle-fournit}}), dont les règles de candidature priment. Candidature en ligne : chapitre {{lot13-elle-fournit}}.",
        620,
      ),
      shot(
        "l13-06-agenda-lcsa-2028.png",
        "Local Content Share Award 2028",
        "/agenda/local-content-share-award-2028 : le 30 juin 2028, à Kinshasa (salle à préciser), deuxième anniversaire de la loi relative au contenu local, le Programme remet le Local Content Share Award (Trophées du Contenu Local) et dévoile le premier Index public des Licences Sociales d'Opérer. Les modalités de participation seront publiées sur cette page. La Conférence nationale du financement participatif de la recherche en santé (première édition en février 2028 à Lubumbashi, jours et salle à préciser) est présentée sur la page IS-Santé GCL.",
        620,
      ),
    ],
  },
  {
    key: "lot13-elle-fournit",
    title: "Candidater à Elle Fournit 2027 : le formulaire en huit étapes",
    intro:
      "La candidature se dépose en ligne, gratuitement, du vendredi 20 novembre 2026 à 00 h 00 au vendredi 5 février 2027 à 23 h 59, heure de Kinshasa. Il faut un compte sur la plateforme, quel que soit le profil : le bouton « Je dépose ma candidature » des pages Elle Fournit (adresse /elle-fournit/candidature) conduit à la connexion ou à l'inscription, puis au formulaire (/candidatures/elle-fournit-2027). Depuis le 19 novembre 2026, le formulaire suit les huit étapes de la note du parcours (GCL-SITE-2026-11-EF) ; il remplace le formulaire en onze sections du 13 novembre. Avant l'ouverture et après la clôture, le serveur refuse brouillons, pièces, soumission et modifications. Résultats au plus tard le vendredi 19 février 2027. Les captures sont prises sur la plateforme de démonstration, où l'ouverture est forcée pour les essais ; la candidate et son entreprise sont fictives.",
    blocks: [
      {
        type: "table",
        heading: "Les huit étapes",
        columns: ["Étape", "Contenu et règles"],
        widths: [130, 345],
        rows: [
          ["1. Catégorie", "A : entreprise de femmes (détenue à au moins 51 % par une ou plusieurs femmes, qui la dirigent et la contrôlent) ; B : jeune entrepreneure de 18 à 35 ans, avec une entreprise ou un projet. Le choix conditionne la suite."],
          ["2. Candidate", "Nom, prénom, date de naissance, sexe, nationalité, téléphone, WhatsApp, courriel, province et ville. Catégorie B : 18 à 35 ans au 8 mars 2027, vérifié automatiquement."],
          ["3. Entreprise ou projet", "Raison sociale ou nom du projet, forme juridique (coopérative comprise), date de création, secteur parmi onze catégories d'achats, activités, effectif dont femmes, chiffre d'affaires par tranche. En catégorie B, un projet suffit. Compléments facultatifs : capacités, références, normes, acheteurs visés."],
          ["4. Propriété et direction", "Part du capital et des droits de vote détenue par des femmes, dirigeantes, associés, déclaration de contrôle et d'indépendance. Catégorie A : 51 % au moins, sinon message d'inéligibilité. Le modèle Word de la déclaration de propriété, de direction et de contrôle effectifs (GCL-EF-FORM-2026-01) se télécharge ici."],
          ["5. Documents", "Pièce d'identité (toujours exigée), registre du commerce, numéro d'impôt, CNSS, attestation ARSP, quitus fiscal, déclaration de propriété signée. Photo (JPEG, PNG) ou PDF, 10 Mo au plus par fichier. Pour chaque document de conformité qui manque, la case « je m'engage à l'obtenir avec la clinique de conformité » remplace le dépôt."],
          ["6. Profil d'inclusion", "Femme d'une communauté riveraine, coopérative minière artisanale, zone rurale, handicap, peuple autochtone : tout est facultatif ; la question sur le peuple autochtone n'apparaît qu'après un consentement. Handicap et peuple autochtone sont chiffrés et réservés aux comptes habilités."],
          ["7. Bootcamp", "Kolwezi (8 au 12 mars 2027), Kinshasa (29 au 31 mars 2027) ou les deux ; besoins particuliers. Transport et hébergement à la charge des candidates venant d'autres provinces."],
          ["8. Engagements et consentement", "« Zéro travail des enfants », exactitude des informations, traitement des données, vérification par le Programme, gratuité : cases obligatoires, non cochées d'avance, dont l'heure est enregistrée."],
        ],
      },
      shot(
        "l19-06-candidature-etape1.png",
        "Le formulaire, étape par étape",
        "Adresse /candidatures/elle-fournit-2027 (espace « Mes candidatures »). Étape 1, catégorie B choisie (candidate de démonstration). Le badge « Ouverture forcée (essai) » n'existe que sur la plateforme de démonstration. En haut, les huit étapes, cliquables ; sous le formulaire, la ligne « Besoin de parler ? » de la cellule d'écoute, puis les boutons « Précédent », « Enregistrer » et « Enregistrer et continuer ». Le formulaire tient sur un téléphone ; la liste de ce qui reste à compléter est mise à jour à chaque enregistrement.",
        700,
        [
          "Connectez-vous, puis ouvrez le formulaire depuis le bouton « Je dépose ma candidature » des pages Elle Fournit.",
          "Remplissez une étape, puis « Enregistrer et continuer » ; vous pouvez revenir en arrière et reprendre plus tard, votre brouillon est conservé.",
          "À l'étape 5, joignez vos pièces ou cochez l'engagement clinique pour celles qui manquent.",
          "À l'étape 8, cochez les engagements, puis cliquez sur « Soumettre ma candidature ». S'il manque quelque chose, la liste des points à corriger s'affiche, étape par étape.",
        ],
      ),
      shot(
        "l19-06b-candidature-documents.png",
        "Étape 5 : les documents",
        "Une ligne par document : bouton d'ajout de fichier et, pour les documents de conformité, la case « Ce document me manque : je m'engage à l'obtenir avec la clinique de conformité ». En catégorie A seulement, une ligne de plus pour la déclaration de propriété, avec la case « Je m'engage à déposer cette déclaration signée avant la clôture des candidatures ». Ici, candidate de catégorie B : seule la pièce d'identité est exigée, et une pièce fictive a été déposée. Les pièces d'identité et les documents fiscaux ne sont jamais transmis aux acheteurs.",
        700,
      ),
      shot(
        "l19-06c-candidature-soumise.png",
        "Candidature soumise",
        "« Votre candidature est soumise », avec son statut et son numéro de dossier au format EF27-000001. Le dossier reste modifiable jusqu'au 5 février 2027 à 23 h 59, tant que l'équipe ne l'a pas fait avancer au-delà du statut « Éligible » : « Enregistrer les modifications » ; chaque modification est enregistrée. Une seule candidature par compte ; les doublons sont contrôlés sur le téléphone, le courriel et les numéros RCCM, d'identification nationale et d'impôt. L'écran annonce un accusé de réception par SMS et par courriel : en production, ni l'un ni l'autre ne part pour l'instant (chapitre {{lot13-etat}}). Le numéro affiché à l'écran fait foi.",
        420,
      ),
    ],
  },
  {
    key: "lot13-ressources-code",
    title: "Les adresses /ressources/<code> des QR codes",
    intro:
      "Chaque document du Programme porte un QR code « Vérifier la version officielle : generationcontenulocal.cd/ressources/<code> ». Cette adresse ouvre la page du document : titre, référence, public, résumé et téléchargement s'il est publié. Un document en attente de sa version définitive ou de sa validation a sa page, mais sans aucun fichier : les versions de travail ne sont jamais mises en ligne.",
    blocks: [
      shot(
        "l13-07-ressources-code.png",
        "Un document publié",
        "Exemple : /ressources/GCL-EF-2027-FC, le formulaire de candidature au Bootcamp Elle Fournit 2027, avec ses fichiers à télécharger.",
        520,
      ),
      shot(
        "l13-07b-ressources-code-attente.png",
        "Un document en attente",
        "Exemple : /ressources/GCL-TRL-2026-01, la grille d'évaluation et d'attestation du niveau de maturité. Statut « À paraître » et la mention « Ce document sera publié ici après sa validation ». Il en va de même, au 13 novembre 2026, de la note méthodologique LSO (GCL-LSO-2026-01, retirée en attendant sa validation), du référentiel du Mémoire-projet et du modèle de DTI avec sa note d'utilisation.",
        520,
      ),
    ],
  },
  {
    key: "lot13-lso",
    title: "L'index public des LSO : en attente du 30 juin 2028",
    intro:
      "Les décisions de Licence Sociale d'Opérer (LSO) sont instruites par le Comité d'évaluation LSO du Programme. Un projet de décision est notifié à l'entreprise, qui dispose de 30 jours de contradiction pour déposer ses observations ; le Comité enregistre ensuite une décision motivée. Seules les décisions des classes A et B pourront être publiées, avec un numéro d'attestation GCL-LSO-AAAA-NNNNN attribué par le système, jamais saisi ; les classes C et D ne sont jamais publiées. L'index public ne s'ouvre jamais automatiquement : il sera dévoilé pendant la cérémonie du Local Content Share Award, le 30 juin 2028 à Kinshasa, par une activation à double validation de deux comptes distincts de la Coordination Générale, impossible avant cette date (chapitre {{lot13-admin}}). La LSO est un outil méthodologique propre au Programme : ni une autorisation administrative, ni une certification, elle ne remplace aucune décision de l'ARSP ni d'une autre autorité publique.",
    blocks: [
      shot(
        "l13-08-index-lso-attente.png",
        "La page /index-lso avant l'ouverture",
        "« Premier index : 30 juin 2028 ». La page explique pourquoi cette date, ce que mesure la LSO (cinq piliers notés sur 20 : retombées locales, dialogue et équité, respect des engagements, plaintes et impacts, confiance des parties prenantes), comment une décision est établie et l'engagement de rigueur. Le bouton « Être averti de la publication » inscrit une adresse : la confirmation part par courriel, donc elle n'arrive pas en production pour l'instant.",
        620,
      ),
      shot(
        "l13-22-lso-verifier.png",
        "Vérifier une attestation LSO",
        "Page /lso/verifier : le formulaire reste désactivé tant que l'index n'est pas publié, et aucune attestation GCL-LSO n'existe encore. Après l'ouverture, le numéro imprimé (et son QR code) mènera à /lso/verifier/<numéro>, avec le statut de l'attestation : en vigueur, expirée, retirée ou remplacée.",
        420,
      ),
    ],
  },
  {
    key: "lot13-ecoute",
    title: "Santé mentale et « Parler à quelqu'un »",
    intro:
      "La cellule d'écoute du Programme (psychologues et assistants sociaux) est gratuite et confidentielle : WhatsApp 24 heures sur 24 au 0999 900 057 (+243 999 900 057) et ecoute@generationcontenulocal.cd. Ce numéro dédié est distinct du numéro général du Programme (+243 82 999 0005). La plateforme n'enregistre rien du recours à la cellule. Depuis le 19 novembre 2026, la santé mentale est mise en avant sur tout le site : bandeau de la cellule en tête de chaque page publique, page publiée à /ecoute, carte « Santé mentale et bien-être » dans le bloc « À la une » de l'accueil.",
    blocks: [
      shot(
        "l13-18-parler-a-quelqu-un.png",
        "Le bouton « Parler à quelqu'un »",
        "En haut des espaces étudiant, KYU, chercheur, professeur, centre de recherche, MPME, fidèle, particulier et détenteur de technologie. Un clic affiche, sous la barre supérieure, les coordonnées de la cellule (WhatsApp, appel, courriel) et le rappel « En cas de danger immédiat, rendez-vous au service des urgences de l'hôpital le plus proche ». Le bouton n'envoie rien, n'enregistre rien et ne transmet aucune donnée du compte. Exemple : espace de l'étudiante de démonstration.",
        360,
      ),
      shot(
        "l19-09-ecoute.png",
        "La page « Santé mentale et bien-être » (/ecoute)",
        "Publiée le 19 novembre 2026 à l'adresse /ecoute (l'ancienne adresse /sante-mentale y mène automatiquement) : « Votre réussite est notre réussite », pourquoi ce service est indispensable, brisons le tabou, une équipe à votre service (psychologues, assistants sociaux, conseillers spirituels formés à la santé mentale), pour qui, nos engagements, comment nous joindre. Elle est accessible depuis le bandeau en tête de toutes les pages publiques, le bloc « À la une » de l'accueil, la liste « Participer », le pied de page (« Cellule d'écoute ») et la page Contact. Aucun outil de mesure d'audience, aucun enregistrement des clics vers WhatsApp.",
        620,
      ),
    ],
  },
];

export const LOT13_JURYS: GuideSection[] = [
  {
    key: "lot13-elle-fournit-comite",
    title: "Elle Fournit 2027 : l'équipe et le comité de sélection",
    intro:
      "Le responsable du suivi-évaluation et des jurys (double authentification obligatoire) et l'administration consultent les candidatures soumises dans le menu « Elle Fournit 2027 » de l'espace /suivi-jurys. Les brouillons ne sont jamais pris en compte. La plateforme ne note pas les dossiers : l'équipe lit les données déclarées et les pièces, puis fait avancer chaque dossier d'un statut à l'autre. Le handicap et l'appartenance à un peuple autochtone ne sont visibles que des comptes habilités (l'administration) et ne sont exportés qu'en chiffres agrégés. Chaque consultation de dossier ou de pièce, chaque changement de statut et chaque export est journalisé. Données de démonstration (candidate fictive).",
    blocks: [
      shot(
        "l19-21-comite-elle-fournit.png",
        "La liste des candidatures",
        "Compteurs (dossiers soumis, brouillons non pris en compte, catégorie A, catégorie B), tableau par catégorie et par site du Bootcamp (Kolwezi, Kinshasa, dont « les deux »), filtres (statut, catégorie, Bootcamp, province, secteur, profil d'inclusion), recherche, et deux exports : la liste des dossiers en CSV, sans données sensibles, et la « Synthèse agrégée ». Chaque ligne : numéro EF27, statut, catégorie, Bootcamp, candidate, entreprise, province, secteur, date de soumission, nombre de pièces. Sur la plateforme de démonstration, les compteurs comprennent des dossiers d'essais automatiques, masqués dans la liste ; le dossier « Couture Ngalula » a été déposé avec l'ancien formulaire (son secteur garde son ancien code).",
        620,
      ),
      shot(
        "l19-21b-comite-dossier.png",
        "Le dossier et le changement de statut",
        "Un clic sur la ligne ouvre le dossier : les réponses étape par étape, les pièces (déchiffrées à la demande), l'historique des statuts. Pour changer le statut, choisissez le nouveau statut et écrivez le motif (obligatoire), puis « Enregistrer le statut ». Statuts : Soumise, Incomplète, Éligible, Diagnostiquée, Sélectionnée, Liste d'attente, Non retenue, Exclue. Les messages automatiques à la candidate pour chaque statut, la grille de diagnostic et les quotas sont prévus pour février 2027.",
        700,
      ),
    ],
  },
];

export const LOT13_ADMIN: GuideSection[] = [
  {
    key: "lot13-admin",
    title: "Administration : sollicitations, index LSO, Comité LSO et classeurs",
    intro:
      "Quatre fonctions ajoutées les 12 et 13 novembre 2026 : la liste des sollicitations suspectes, l'index public des LSO (activation à double validation et répétition), l'espace du Comité d'évaluation LSO et le registre des classeurs du Programme.",
    blocks: [
      shot(
        "l13-15-admin-sollicitations.png",
        "Sollicitations suspectes",
        "Menu « Sollicitations suspectes » (/admin/sollicitations). Chaque signalement déposé depuis /transparence/signaler arrive ici, et chaque compte administrateur actif reçoit une notification dans la plateforme. Une carte par signalement : statut, référence SIG-..., date, lieu et nom ou numéro utilisé. Un clic déplie le détail (déclarant ou « Signalement anonyme », moyen de recontact, lieu, date, nom utilisé, description, destinataire), la pièce jointe à télécharger, les notes internes et les boutons de statut. Les données sont anonymisées 2 ans après le dernier échange. Exemple de démonstration.",
        620,
      ),
      shot(
        "l13-17-admin-index-lso.png",
        "Index public des LSO",
        "Menu « Moteur d'arbitrage », carte « Index public LSO » (/admin/arbitrage/index-lso). État de l'index (« Avant publication »), ouverture possible à partir du 30 juin 2028 à 00 h 00, heure de Kinshasa, jamais automatiquement : un compte de la Coordination Générale demande, un second compte distinct confirme. Le bouton « Demander l'ouverture de l'index » reste grisé avant cette date (l'API refuse aussi). « Demander une répétition » rejoue le même geste à double validation, à toute date, sans rien publier : la répétition est prévue la veille de la cérémonie. Plus bas : les décisions rendues et les attestations publiées, puis le journal des actions sur l'index (auteur, confirmateur, date, motif), non modifiable. Une désactivation exige la même double validation et un motif.",
        700,
      ),
      {
        type: "text",
        heading: "Le Comité d'évaluation LSO",
        paragraphs: [
          "Rôle interne attribué par l'administration (« Membre du Comité d'évaluation LSO »), avec double authentification obligatoire. Son espace /comite-lso liste les dossiers LSO (menu « Dossiers LSO ») et donne accès aux entités évaluées. Pour chaque dossier, le Comité saisit le site, la province, le secteur et les notes des cinq piliers (0 à 20 chacun), puis « Notifier le projet de décision » : la contradiction de 30 jours s'ouvre et l'entreprise peut déposer ses observations depuis son espace. Le Comité peut aussi enregistrer des observations reçues hors plateforme. À la fin de la contradiction, il enregistre la décision motivée (« Motifs de la décision, tenant compte des observations reçues »), puis la valide ; « Revenir à l'étape précédente » corrige une erreur. La publication, le retrait d'une attestation et la réévaluation relèvent de la Coordination Générale, et aucune publication n'est possible avant l'ouverture de l'index.",
          "Ce guide ne contient pas de capture de cet espace : la plateforme de démonstration n'a pas de compte de démonstration pour ce rôle.",
        ],
      },
      shot(
        "l13-21-admin-classeurs.png",
        "Classeurs du Programme (module fermé en production)",
        "Menu « Classeurs » (/admin/classeurs). Le contrôle des classeurs (spécification GCL-CLS-2026-01) délivre à chaque titulaire un exemplaire numéroté d'un classeur Excel du Programme (ici le classeur du Dossier technique d'industrialisation, DTI-2026-01), à partir d'une version de modèle enregistrée ; à chaque dépôt, la plateforme contrôle l'exemplaire et seuls les résultats qu'elle recalcule font foi. L'administration enregistre les versions de modèle, consulte le registre des exemplaires, révoque un exemplaire ou retire une version. Une page publique /verifier/classeur/<identifiant> vérifie un exemplaire sans jamais afficher de nom complet, de contenu ni de montant. Ce module est ouvert sur la plateforme de démonstration seulement : il est fermé en production (CLASSEURS_ENABLED faux) tant que la recette n'est pas faite, et aucune version de modèle n'est encore enregistrée.",
        700,
      ),
    ],
  },
];
