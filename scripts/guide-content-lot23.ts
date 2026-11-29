/**
 * Chapitres du guide utilisateur pour l'envoi du 23 novembre 2026 (commit 234faf2 : Guichet Brevets Cle en Main,
 * Reserve des ingenieurs du transfert technologique, sous-rubrique « Appels a candidatures », lettres d'accompagnement
 * du Pack Bienvenue, module Documents, Note technique de nouveau publique). Captures l23-NN-*.png produites par
 * scripts/capture-guide-lot23.ts.
 *
 * - LOT23_PUBLIC : place apres les chapitres publics du lot du 19 novembre (Guichet Brevets, Reserve des ingenieurs,
 *   Appels a candidatures, verification d'un document du module Documents) ;
 * - LOT23_INGENIEUR : place apres le chapitre « binome » (espace de l'ingenieur de la Reserve) ;
 * - LOT23_DO : place apres le chapitre « lot19-do » (lettres d'accompagnement du donneur d'ordre) ;
 * - LOT23_INSTITUTION : place apres le chapitre « institutions » (memes lettres, espace des institutions) ;
 * - LOT23_ADMIN : place apres le chapitre « lot19-admin » (Reserve des ingenieurs, statistiques des canaux) ;
 * - LOT23_DOCUMENTS : place apres LOT23_ADMIN (module Documents : registre, espace des administrateurs, journal).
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

export const LOT23_PUBLIC: GuideSection[] = [
  {
    key: "lot23-guichet-brevets",
    title: "Le Guichet Brevets Clé en Main (23 novembre 2026)",
    intro:
      "Depuis le 23 novembre 2026, le Guichet Brevets Clé en Main a sa page, en français (/guichet-brevets) et en anglais (/en/guichet-brevets) : menu « Le Programme », entrée « Guichet Brevets Clé en Main » sous « Guichet international » ; la page du Guichet international y renvoie aussi. Il s'adresse aux détenteurs d'une technologie éprouvée qui veulent la voir produite en RDC par une entreprise congolaise qualifiée, sous licence ou au sein d'une société commune. La page n'affiche aucun montant : les conditions financières sont négociées pour chaque partenariat et écrites dans la convention. Contact : brevets@generationcontenulocal.cd.",
    blocks: [
      shot(
        "l23-01-guichet-brevets.png",
        "La page du guichet",
        "En tête : « Produire au Congo ce que le Congo achète ailleurs. », trois repères (objectif : 100 brevets transférés, partenaire congolais vérifié, propriété intellectuelle respectée) et deux boutons : « Je dépose ma technologie », qui ouvre l'inscription avec le profil « Détenteur de technologie » (la fiche FE-GCL-BREVET-2026 se remplit ensuite dans l'espace, chapitre {{detenteur}}), et « Rejoindre la Réserve des ingénieurs ». Puis : ce que le guichet résout, pour le détenteur et pour l'entreprise congolaise ; les trois formules (A. licence, B. cession, C. société commune) ; les sept étapes, de l'inscription gratuite à la production et au marché. Le sélecteur FR / EN, en haut à droite, passe d'une langue à l'autre.",
        700,
      ),
      shot(
        "l23-01b-guichet-documents-ar.png",
        "Les documents, par langue",
        "Plus bas, le bloc « Documents » a quatre onglets : Français (Pack Bienvenue et sa version courte imprimable), English (Welcome Pack et sa version courte), العربية (synthèse en arabe) et 中文 (synthèse en chinois). Chaque document indique son format, son nombre de pages, sa taille et sa date de mise à jour ; « Télécharger » l'enregistre sans compte. Le bloc « Comprendre » propose la note « Le transfert de technologie expliqué » (investisseur ou détenteur de technologie ?). Ici, l'onglet arabe.",
        220,
      ),
      shot(
        "l23-02-guichet-brevets-en.png",
        "La page en anglais",
        "/en/guichet-brevets (« Turnkey Patent Desk ») : même contenu en anglais, avec les mêmes documents.",
        420,
      ),
      {
        type: "note",
        title: "Les QR codes des documents",
        text: "Chaque document du guichet porte un QR code qui ouvre la page avec un code propre au document et à sa langue (par exemple /guichet-brevets?canal=PB-FR pour le Pack Bienvenue en français). La page s'affiche normalement ; la plateforme compte la visite, une fois par session, sans aucune donnée personnelle. L'administration en voit les chiffres (chapitre {{lot23-admin}}).",
      },
    ],
  },
  {
    key: "lot23-reserve",
    title: "La Réserve des ingénieurs du transfert technologique",
    intro:
      "La Réserve recense, vérifie et prépare des ingénieurs, techniciens supérieurs et spécialistes congolais, au pays ou dans la diaspora, pour qu'ils puissent partir se former chez un détenteur de technologie dès qu'une opportunité se présente. Chaque formation est rattachée à une entreprise congolaise qui emploiera l'ingénieur. Sa page (/reserve-ingenieurs) est une sous-page du Guichet Brevets. La candidature est gratuite et se fait uniquement en ligne ; la soumission des dossiers ouvre le 30 novembre 2026 à 0 h (heure de Kinshasa), et les dossiers complets reçus avant le 31 janvier 2027 sont traités en priorité. Du 30 novembre 2026 au 31 janvier 2027, un bandeau « Nouveau : Réserve des ingénieurs, candidatez » s'affiche en haut de la page d'accueil.",
    blocks: [
      shot(
        "l23-03-reserve-ingenieurs.png",
        "La page de la Réserve",
        "Les conditions : nationalité congolaise ; diplôme dans une discipline technique ou scientifique ; recommandation d'une PME congolaise (le lien « modèle de lettre à télécharger » donne le modèle en Word) ; maîtrise du français et engagement à présenter, avant le départ en formation seulement, un TOEFL iBT d'au moins 4,0 sur 6 ; engagements de 24 mois de service au Congo après la formation et de cinq techniciens à former. Puis les dates, et quatre boutons : « Je candidate », « Télécharger l'appel à candidatures », « Télécharger le modèle de lettre de la PME » et « Lire la note de cadrage ». En bas, la mention : personne n'est autorisé à demander de l'argent au nom du Programme ; une recommandation fausse ou achetée entraîne le rejet de la candidature et l'exclusion de la PME.",
        700,
      ),
      shot(
        "l23-04-reserve-candidature.png",
        "« Je candidate »",
        "Le bouton mène à cette page. Un visiteur sans compte choisit « Créer mon compte » (le profil « Ingénieur (Réserve du transfert) » est déjà choisi dans le formulaire d'inscription) ou « J'ai déjà un compte » ; après la connexion, la fiche s'ouvre directement. Un ingénieur déjà connecté arrive tout de suite sur sa fiche. Une personne connectée avec un autre profil est invitée à créer un compte d'ingénieur avec une autre adresse électronique. Les quatre étapes rappellent ce qu'il faut préparer, dont la lettre signée et cachetée de la PME.",
        520,
      ),
      {
        type: "note",
        title: "La lettre de la PME",
        text: "La PME recopie le modèle GCL-RIT-2026-03 sur son papier à en-tête, complète les passages entre crochets, signe, appose son cachet et remet la lettre au candidat, qui la téléverse en PDF. Elle y atteste que le candidat n'est ni son dirigeant, ni un associé, ni un membre de leur famille, et qu'aucune somme n'a été demandée ni versée. Sans cette lettre, le dossier ne peut pas être soumis.",
      },
    ],
  },
  {
    key: "lot23-appels",
    title: "Appels à candidatures, Note technique et vérification des documents",
    intro:
      "Trois changements plus courts du 23 novembre 2026 : une troisième sous-rubrique sur la page Appels d'offres, la Note technique de nouveau téléchargeable sur la page « À propos », et une nouvelle forme de vérification, par QR code, pour les documents internes gérés par le module Documents (chapitre {{lot23-documents}}).",
    blocks: [
      shot(
        "l23-05-appels-a-candidatures.png",
        "« Appels à candidatures »",
        "Page /appels-d-offres : un troisième lien en haut de page, « Appels à candidatures », mène à la partie C. Chaque appel ouvert y est annoncé en quelques lignes (public, dates, conditions) avec un bouton vers sa page, seul endroit où l'on dépose sa candidature : aujourd'hui la Réserve des ingénieurs (GCL-RIT-2026-02) et Elle Fournit 2027 (chapitre {{lot19-elle-fournit}}).",
        620,
      ),
      shot(
        "l23-06-a-propos-telechargements.png",
        "À propos : la Note technique de nouveau publique",
        "Depuis le 23 novembre 2026, sur décision du propriétaire, la Note technique « Notre modèle économique et l'Indice de Valeur Partagée » (GCL-NT-2026-01) se télécharge de nouveau sans compte : le lien « Explorer notre modèle économique et l'Indice de Valeur Partagée » de la page l'ouvre, et elle figure dans ce bloc à côté du Manifeste, avec son numéro et le lien « Vérifier l'authenticité ». Elle est aussi en accès libre sur la page Ressources. Le budget prévisionnel du Programme reste réservé aux partenaires validés (chapitre {{documents-programme}}).",
        420,
      ),
      shot(
        "l23-33-verifier-document.png",
        "Vérifier un document du module Documents",
        "Le QR code imprimé en bas de la première page d'un document diffusé par le module Documents ouvre cette page publique, sans connexion. Elle répond sans jamais montrer le contenu : « version en vigueur », « remplacé par la version… », « abrogé » ou, comme ici, « projet soumis à l'adoption, non adopté ». Le titre ne s'affiche que pour un document public. Exemple : la politique de protection des données GCL-PDS-2026-01, version 2.0, au stade de projet.",
        360,
      ),
      shot(
        "l23-33b-verifier-non-reconnu.png",
        "Document non reconnu",
        "Si la référence, la version ou le code ne correspondent à aucun document enregistré (copie modifiée, faux document), la page affiche « Document non reconnu : ne vous y fiez pas et signalez-le à ethique@generationcontenulocal.cd ».",
        360,
      ),
    ],
  },
];

export const LOT23_INGENIEUR: GuideSection[] = [
  {
    key: "lot23-ingenieur",
    title: "Espace de l'ingénieur de la Réserve",
    intro:
      "Le profil « Ingénieur (Réserve du transfert) » a son espace (/ingenieur) : « Mon tableau de bord », « Ma fiche FE-GCL-INGENIEUR-2026 » et « Mes données », avec le bouton « Parler à quelqu'un » de la cellule d'écoute. Avant le 30 novembre 2026, l'ingénieur peut préparer sa fiche, mais pas la soumettre : un message rappelle la date d'ouverture et le bouton « Soumettre mon dossier » reste inactif. Comptes de démonstration : ingenieur@gcl.demo.cd (dossier soumis RIT-000001) et ingenieur.brouillon@gcl.demo.cd (aucun dossier commencé).",
    blocks: [
      shot(
        "l23-11-ingenieur-fiche-etape1.png",
        "La fiche en huit étapes",
        "Huit étapes, enregistrées une par une (« Enregistrer » ou « Enregistrer et continuer ») : on peut reprendre plus tard, sur téléphone ou sur ordinateur. Les champs marqués d'un astérisque sont obligatoires. Compte de démonstration sans dossier, étape 1.",
        700,
        [
          "Identité et coordonnées : nom, post-nom, prénom, sexe, date de naissance, nationalité, province, ville, adresse, téléphone, courriel.",
          "Formation : diplôme le plus élevé, discipline, établissement, année.",
          "Expérience professionnelle (facultative) : employeur, poste, durée, réalisations.",
          "Secteurs (trois au plus), fonctions, niveau de français et d'anglais déclarés, autres langues. Aucun score TOEFL n'est demandé.",
          "Disponibilité et situation : passeport, disponibilité pour une formation à l'étranger, situation, lauréat du Mémoire-projet ou du NMVF.",
          "Recommandation de la PME : raison sociale, numéro RCCM (format CD/KNG/RCCM/23-B-01234), identification nationale, numéro d'impôt, dirigeant signataire, contacts, lien avec vous.",
          "Pièces justificatives, en PDF de 10 Mo au plus : pièce d'identité, diplôme, CV, lettre de la PME ; références d'employeurs si vous avez déclaré une expérience ; passeport (facultatif).",
          "Engagement et signature : cochez chacun des cinq engagements, signez de votre nom, cochez le consentement et les deux déclarations, puis « Soumettre mon dossier ».",
        ],
      ),
      shot(
        "l23-10-ingenieur-tableau-de-bord.png",
        "Le tableau de bord après la soumission",
        "Statut « Inscrit », numéro du dossier (RIT-000001) et date de soumission, prochaine étape, parcours dans la Réserve (Inscrit, Vérifié, Qualifié, Mobilisable, En mission, Référent), recommandation de la PME (« À confirmer » : le Programme contactera la PME), pièces déposées et historique. « Corriger mon dossier » rouvre la fiche : l'ingénieur peut la corriger lui-même jusqu'au début de la vérification, à condition que le dossier reste complet (pour remplacer une pièce, déposer d'abord la nouvelle). Dossier de démonstration.",
        700,
      ),
      shot(
        "l23-12-ingenieur-mes-donnees.png",
        "Mes données",
        "Quatre droits : consulter (le tableau de bord et la fiche), corriger (jusqu'au début de la vérification ; ensuite, écrire à protection.donnees@generationcontenulocal.cd), exporter (« Exporter mes données » : un fichier JSON avec le compte, les réponses, la liste des pièces, l'historique et les demandes) et demander la suppression (une demande à la fois, transmise à la protection des données du Programme).",
        620,
      ),
      {
        type: "note",
        title: "Accusé de réception",
        text: "À la soumission, la plateforme prépare un accusé de réception par courriel (numéro, statut, PME, prochaines étapes) et une notification dans la cloche. Tant que l'envoi des courriels depuis le serveur est refusé par la messagerie du domaine, le courriel ne part pas : le numéro affiché dans le tableau de bord et la notification font foi.",
      },
    ],
  },
];

export const LOT23_DO: GuideSection[] = [
  {
    key: "lot23-do",
    title: "Espace donneur d'ordre : les lettres du Guichet Brevets",
    intro:
      "Depuis le 23 novembre 2026, le menu « Guichet Brevets : lettres » de l'espace donneur d'ordre (/tableau-de-bord/donneur-ordre/guichet-brevets) propose les lettres d'accompagnement du Pack Bienvenue (GCL-GBC-2026-03). Le donneur d'ordre les signe ou les relaie : la lettre 1 et la lettre 1 bis l'invitent à associer ses fournisseurs étrangers actuels au Guichet Brevets Clé en Main, pour qu'ils viennent produire au Congo avec une MPME congolaise (chapitre {{lot23-guichet-brevets}}).",
    blocks: [
      shot(
        "l23-22-do-lettres.png",
        "Les lettres d'accompagnement",
        "Compte de démonstration de Nzuri Cuivre & Cobalt SA. Le fichier (neuf modèles en français et en anglais, projet version 1.0) se télécharge depuis la bibliothèque protégée : il n'est pas publié sur le site. Le message type de la lettre 1 bis, en anglais, s'adapte et s'envoie sur le papier de l'entreprise ou par courriel, avec la version courte du Pack Bienvenue, téléchargeable sur la page du guichet. Les mentions entre crochets sont à compléter.",
        480,
      ),
    ],
  },
];

export const LOT23_INSTITUTION: GuideSection[] = [
  {
    key: "lot23-institution",
    title: "Espace des institutions : les lettres du Guichet Brevets",
    intro:
      "Le même document est proposé, depuis le 23 novembre 2026, dans l'espace des institutions (menu « Guichet Brevets : lettres », /institution/guichet-brevets), que partagent les acheteurs publics. Les modèles servent à relayer le Pack Bienvenue auprès des ambassades, des chambres de commerce, des agences de promotion des investissements et des partenaires de coopération.",
    blocks: [
      shot(
        "l23-23-institution-lettres.png",
        "Les lettres, vues par une institution",
        "Compte de démonstration institution@ministere.demo.cd. Les Packs Bienvenue (français, anglais, arabe, chinois) se téléchargent sur la page du Guichet Brevets Clé en Main.",
        480,
      ),
    ],
  },
];

export const LOT23_ADMIN: GuideSection[] = [
  {
    key: "lot23-admin",
    title: "Administration : Réserve des ingénieurs et canaux d'accès",
    intro:
      "Le menu « Réserve des ingénieurs » de l'administration (/admin/reserve-ingenieurs) est l'écran minimal prévu pour l'ouverture du 30 novembre 2026 : liste des dossiers soumis, dossier complet et pièces, fiches des PME et liste des PME exclues. Il est réservé aux administrateurs : les agents de vérification et le responsable du guichet n'ont pas encore de profil, et le circuit de vérification (diplômes, expérience, appel de la PME, entretien) est prévu pour le 15 janvier 2027. Chaque ouverture de dossier et chaque lecture de pièce sont journalisées.",
    blocks: [
      shot(
        "l23-20-admin-reserve.png",
        "Les dossiers",
        "Onglet « Dossiers » : nombre de dossiers soumis, d'inscrits et de brouillons en cours (les brouillons sont seulement comptés, jamais listés). Filtres par statut, province et secteur ; recherche par numéro RIT, nom ou PME. Chaque ligne : numéro, candidat, province, secteurs, PME, date de soumission, statut. Dossier de démonstration.",
        520,
      ),
      shot(
        "l23-20b-admin-reserve-dossier.png",
        "Un dossier",
        "Un clic sur le numéro ouvre le dossier : compte, canal d'arrivée (le QR code par lequel l'ingénieur est arrivé), coordonnées, diplôme, situation ; recommandation de la PME (nombre de recommandations de cette PME, signataire, contact, lien avec le candidat, disposition à l'accueillir, confirmation « À confirmer ») ; pièces, avec le bouton « Lire » (lecture journalisée) ; historique des statuts, éventuelles demandes de suppression des données, et réponses complètes.",
        700,
      ),
      shot(
        "l23-20c-admin-reserve-pme.png",
        "PME et exclusions",
        "Onglet « PME et exclusions » : une fiche par PME, reconnue par son numéro RCCM, avec le nombre de recommandations. Le formulaire « Exclure une PME » demande le RCCM, la raison sociale si la PME n'est pas encore connue, et un motif ; une PME exclue ne peut plus recommander : toute soumission ou correction qui la désigne est refusée. L'exclusion se lève de la même façon, avec un motif. Chaque décision est journalisée.",
        520,
      ),
      shot(
        "l23-21-admin-canaux.png",
        "Les canaux du Guichet Brevets et de la Réserve",
        "Menu « Elle Fournit : partenaires et acheteurs », onglet « Canaux d'accès », bloc « Guichet Brevets et Réserve des ingénieurs » : pour chaque code de QR code, le document qui le porte, la page visée, les visites (au total et par page, une fois par session de navigation) et la colonne « Dossiers Réserve » (dossiers soumis et commencés venus de ce canal). Un code inconnu apparaît comme « Canal non répertorié ». Sur la plateforme de démonstration, ces chiffres comprennent les essais automatiques.",
        620,
      ),
    ],
  },
];

export const LOT23_DOCUMENTS: GuideSection[] = [
  {
    key: "lot23-documents",
    title: "Module Documents : registre, espace des administrateurs et journal",
    intro:
      "Le module Documents tient les documents internes de l'Incubateur : statuts, règlements, politiques, manuels, procédures, plans. Chaque document a une fiche (référence, niveau de confidentialité, fonction propriétaire, instance d'adoption) et des versions : brouillon, projet, adopté, remplacé, abrogé. Un fichier déposé n'est jamais remplacé (toute correction est une nouvelle version) et une référence n'est jamais réutilisée. Cinq comptes internes, tous à double authentification, s'en servent : Secrétariat Général (secretariat.general@gcl.demo.cd en démonstration), administrateur du Conseil (administrateur.conseil@gcl.demo.cd), F4, administrateur technique (f4.technique@gcl.demo.cd), Référent protection des données (referent.donnees@gcl.demo.cd) et audit interne (audit.interne@gcl.demo.cd). Les comptes réels sont créés par l'administration.",
    blocks: [
      shot(
        "l23-30-documentaire-registre.png",
        "Le registre documentaire",
        "Secrétariat Général, menu « Registre documentaire » (/documentaire) : les 28 fiches du chargement initial, avec leur niveau (public, interne, confidentiel, strictement confidentiel), leur statut et l'état du fichier. Deux politiques ont été déposées en version 2.0 au statut de projet (archivage GCL-ARC-2026-01, protection des données GCL-PDS-2026-01) ; les 26 autres fiches portent « Fichier attendu ». « Nouvelle fiche » crée une fiche ; la référence est contrôlée sur les formats de la politique d'archivage. F4 voit aussi ce registre, pour régler les droits.",
        700,
      ),
      shot(
        "l23-30b-documentaire-fiche.png",
        "La fiche d'un document",
        "Un clic sur la référence ouvre la fiche : versions (« Adopter… » demande la date et la délibération, au format GCL/CA/DEL/AAAA/NN ou procès-verbal ; la version adoptée précédente passe alors à « remplacé »), « Déposer une version » (PDF obligatoire, 10 Mo au plus ; source Word facultative, visible du seul propriétaire et du Secrétariat Général), droits (profils autorisés ou exclus, liste nominative, comptes titulaires de la fonction propriétaire), fiche (titre, famille, rubrique, niveau, instance, prochaine révision, espaces de destination, résumé public) et accusés de lecture. Toute modification est journalisée.",
        700,
      ),
      shot(
        "l23-31-espace-administrateurs.png",
        "L'espace des administrateurs",
        "Administrateur du Conseil (/espace-administrateurs), « Documents du Conseil d'Administration » : les projets soumis au Conseil et les documents adoptés destinés à cet espace, par rubrique. Compte de démonstration.",
        620,
      ),
      shot(
        "l23-31b-administrateurs-fiche.png",
        "Lire un projet",
        "La fiche d'un projet : « Projet soumis à l'adoption : chaque page porte le filigrane « PROJET, non adopté » ». « Lire à l'écran » affiche le PDF dans la page ; « Télécharger le PDF » enregistre une copie qui porte le filigrane et, en bas de la première page, le QR code de vérification (chapitre {{lot23-appels}}). Sur un document confidentiel, la copie porte le nom du lecteur, la date et l'heure ; un document strictement confidentiel se lit à l'écran seulement.",
        520,
      ),
      shot(
        "l23-32-documentaire-journal.png",
        "Le journal",
        "Audit interne, Référent protection des données et F4 : « Journal du module Documents » (/documentaire/journal). Créations, dépôts, statuts, droits, consultations et téléchargements des documents non publics, refus d'accès, accusés de lecture et alertes, avec le compte, le document et le détail ; filtres par référence et par période. Compte de démonstration de l'audit interne.",
        620,
      ),
      {
        type: "note",
        title: "Accusés de lecture et alertes",
        text: "Pour un document adopté à lecture obligatoire, les personnes concernées confirment « J'ai lu et j'accepte » ; une relance part après sept jours, et le Secrétariat Général voit qui n'a pas encore accusé lecture. Une alerte prévient F4 et le Référent quand un document strictement confidentiel est ouvert hors des heures de travail, ou quand une même personne télécharge plus de 30 documents non publics en une heure. F4 règle les droits mais n'a jamais accès au contenu d'un document strictement confidentiel. Aucun document n'est encore adopté.",
      },
    ],
  },
];
