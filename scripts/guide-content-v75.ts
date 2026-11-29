/**
 * Chapitres du guide utilisateur pour le dossier developpeur v7.5 (commit 3b252db), hors Registre de la propriete
 * reelle (guide-content-registre.ts) et Foi et Prosperite (guide-content-dcl.ts). Captures v75-*.png produites par
 * scripts/capture-guide-v75.ts.
 *
 * - V75_PUBLIC : place apres le chapitre « compte » (site public, inscription) ;
 * - V75_ESPACES : place apres le chapitre « documents » (nouveautes communes a tous les espaces) ;
 * - V75_PROFILS : place apres le chapitre « institutions » (ecoute, Signaler, Particuliers, Parrains, institutions).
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

export const V75_PUBLIC: GuideSection[] = [
  {
    key: "v75-public",
    title: "Le site public depuis le dossier v7.5",
    intro:
      "Le dossier v7.5 harmonise le vocabulaire (« MPME » pour micro, petites et moyennes entreprises, partout sauf dans les citations des lois), refond la page « À propos », publie les documents validés du Programme, ouvre la page Cash-Flow Direct et rappelle la ligne d'écoute sur toutes les pages. Les pages Foi et Prospérité sont décrites au chapitre {{fp-public}}.",
    blocks: [
      shot(
        "v75-01-a-propos.png",
        "À propos, refondue",
        "Menu « Le Programme », « À propos ». La page suit désormais le dossier v7.5 : qui sommes-nous, notre histoire (le Programme est né de l'expérience de YouthConnekt RDC ; il observe une stricte neutralité politique), mission, impact macroéconomique de la loi sur le contenu local, approche, deux voies d'excellence pour l'industrialisation nationale, Foi et Prospérité, offre (infographie « L'offre Génération Contenu Local »), cadre légal et stratégique, contribution au programme présidentiel « Debout Jeunes Congolais » et aux Objectifs de développement durable, ambitions à cinq ans (projections), vision Congo 2052 et Agenda Congo 2035, valeurs, engagement, appel aux bâtisseurs de la Nation et « Rejoignez-nous ». La section « Aller plus loin » propose le téléchargement direct du Manifeste et le lien vers sa page de signature (chapitre {{manifeste}}) et, depuis le 23 novembre 2026, celui de la Note technique (chapitre {{lot23-appels}}).",
        620,
      ),
      shot(
        "v75-02-mpme.png",
        "Le vocabulaire « MPME »",
        "Les pages, les menus et les espaces disent « MPME » (micro, petites et moyennes entreprises) : page « MPME et start-up » du menu « Participer », espace « MPME et start-up », Parcours MPME, grille IVP-MPME. Les citations des lois gardent leur libellé d'origine (« PME »).",
        480,
      ),
      shot(
        "v75-03-ressources.png",
        "Ressources : huit rubriques et documents validés",
        "Lien « Ressources » du menu. Un tableau rappelle les trois niveaux d'accès : « Libre » (téléchargement direct), « Sur demande » (après saisie du nom, de l'organisation et du courriel) et « Tableau de bord » (dans l'espace du profil concerné). Les documents sont rangés en huit rubriques : 1. Textes de référence, 2. Étudiants et chercheurs, 3. Encadreurs, universités et laboratoires, 4. MPME et start-up, 5. Entreprises donneuses d'ordre, 6. Détenteurs de technologies, 7. Partenaires et transparence, 8. Le Programme. Chaque fiche indique « Pour qui » et « Accès », la version, la date, le format et la taille, avec le bouton « Télécharger ». Un texte non encore publié (comme les lois, en attente du lien officiel) affiche « À paraître ». Une recherche et des filtres par rubrique affinent la liste (médiathèque, chapitre {{ressources-mediatheque}}).",
        620,
      ),
      shot(
        "v75-04-cash-flow-direct.png",
        "Cash-Flow Direct",
        "Menu « Le Programme », « Nos piliers », « Cash-Flow Direct » : la trésorerie au service de la production industrielle locale. La MPME cède une facture validée par son client donneur d'ordre et reçoit une avance de trésorerie. Un bandeau en haut de page annonce l'ouverture du service le 31 décembre 2027. La page suit dix sections : le problème, la solution, qui peut en bénéficier, comment ça marche, les avantages, le cadre légal, bien utiliser le préfinancement, où trouver les formulaires (seule l'adhésion des donneurs d'ordre CFD-DO-2026 est publiée pour information ; la demande de préfinancement CFD-PME-2026 n'est ni active ni publiée tant que le service n'est pas ouvert : « Le service Cash-Flow Direct ouvrira le 31 décembre 2027. Vous serez informé dès son ouverture. »), investir dans Cash-Flow Direct, accéder au service. Aucun délai ni taux n'est publié.",
        600,
      ),
      shot(
        "v75-05-cash-flow-direct-acces.png",
        "Accéder au service : dépôt fermé jusqu'au 31 décembre 2027",
        "Section 10. Le bouton « Soumettre une facture (à partir du 31 décembre 2027) » est désactivé (cadre en pointillés) : il ne s'ouvrira qu'à cette date, et seulement une fois l'établissement de crédit partenaire en place ; il sera alors réservé aux MPME connectées. « Obtenir l'Attestation GCL » et « Déclarer au Registre de la propriété réelle » ouvrent l'espace MPME (ou l'inscription des MPME pour un visiteur). « Donneurs d'ordre : adhérer à la convention » ouvre le formulaire de contact avec l'objet pré-rempli ; « Investir dans Cash-Flow Direct » mène à la section correspondante de la page Investisseurs.",
        300,
      ),
      shot(
        "v75-06-investisseurs-cash-flow-direct.png",
        "Investisseurs : « Faire fructifier son argent dans Cash-Flow Direct »",
        "Page Investisseurs, nouvelle section. Elle présente l'ouverture du 31 décembre 2027, les formes d'investissement envisagées et l'encadré « Ce qu'il faut savoir avant d'investir » : aucun rendement n'est garanti, le risque est encadré (factures validées, donneurs d'ordre labellisés, compte séquestre, plafond d'encours, MPME vérifiées au Registre), le cadre légal prime (appel public à l'épargne, autorisation de la Banque Centrale du Congo le cas échéant) et des rapports réguliers seront transmis. Le bouton « Être informé de l'ouverture aux investisseurs de Cash-Flow Direct » ouvre le formulaire suivant.",
        600,
      ),
      shot(
        "v75-07-formulaire-cash-flow-direct.png",
        "Formulaire « Être informé de l'ouverture »",
        "Simple inscription : nom, courriel, téléphone, type d'investisseur et montant envisagé (facultatif), consentement. Aucun engagement, aucune somme collectée, aucun taux publié ; l'avertissement rappelle le risque de perte en capital. La demande arrive dans « Formulaires publics » de l'administration (chapitre {{formulaires}}).",
        560,
      ),
      shot(
        "v75-08-contact-besoin-de-parler.png",
        "Contact : « Besoin de parler ? »",
        "Bas de la page Contact. La cellule d'écoute du Programme (psychologues et assistants sociaux) écoute gratuitement et en toute confidentialité : WhatsApp 24 heures sur 24 au 0999 900 057 (+243 999 900 057) et ecoute@generationcontenulocal.cd, avec les boutons « Écrire sur WhatsApp », « Appeler la cellule d'écoute » et « Écrire à la cellule d'écoute ». Ce numéro dédié est distinct du numéro général du Programme (+243 82 999 0005). Le lien « Santé mentale et bien-être » mène à la page de la cellule (chapitre {{lot13-ecoute}}) : il n'apparaît pas en production tant que cette page est masquée. Le formulaire de contact ne propose aucun objet « écoute » : le soutien passe uniquement par la ligne et l'adresse dédiées (chapitre {{ecoute}}).",
        320,
      ),
      shot(
        "v75-09-pied-de-page-ecoute.png",
        "La cellule d'écoute dans le pied de page",
        "Le pied de page de toutes les pages rappelle la cellule d'écoute (WhatsApp 24 h/24 : 0999 900 057), à côté des coordonnées générales du Programme (+243 82 999 0005).",
        360,
      ),
      shot(
        "v75-10-inscription-politiques.png",
        "Inscription : la case des politiques",
        "Tous les formulaires d'inscription (inscription libre, inscription par invitation, inscription étudiant) portent une seconde case, jamais pré-cochée : « J'ai 18 ans révolus, j'accepte la Politique anticorruption (GCL-POL-COR-2026-05) et la Politique de tolérance zéro (GCL-POL-ETH-2026-02) et je signe en ligne l'acte d'engagement individuel ». Les deux politiques s'ouvrent en PDF. Sans cette case, le compte n'est pas créé ; l'acceptation est horodatée avec la version des textes. Les comptes ouverts avant le 1er novembre 2026 acceptent ces politiques à leur prochaine connexion (chapitre {{v75-espaces}}).",
        620,
      ),
    ],
  },
];

export const V75_ESPACES: GuideSection[] = [
  {
    key: "v75-espaces",
    title: "Commun à tous les espaces depuis le dossier v7.5 : présentation, « Vos outils », « Signaler », politiques",
    intro:
      "Le dossier v7.5 renouvelle les messages de présentation et de bienvenue de chaque profil, ajoute à chaque espace le menu « Vos outils » avec un glossaire des sigles, un encadré « À quoi sert ce document ? » dans « Mes documents » et un bouton « Signaler » en haut de chaque tableau de bord. Un compte ouvert avant le 1er novembre 2026 accepte les politiques du Programme à sa prochaine connexion.",
    blocks: [
      shot(
        "v75-11-mpme-accueil.png",
        "Présentation et message de bienvenue (exemple de la MPME)",
        "En tête, le message de bienvenue court du dossier v7.5 rappelle la prochaine action utile (ici : un point à corriger pour l'Attestation GCL, et le bouton « Mes documents ») ; « Revoir le message de bienvenue » et « À propos de mon espace » rouvrent les textes complets. Le cadre « Propriété réelle » donne l'état de la déclaration au Registre et sa prochaine échéance (chapitre {{rpr-mpme}}). Le cadre « Outils » liste les outils du profil avec leur badge « Nouveau », leurs documents à télécharger et la dernière utilisation ; « Vos outils : ce que mesure chacun » ouvre la page suivante.",
        620,
      ),
      shot(
        "v75-12-vos-outils.png",
        "Vos outils",
        "Menu « Vos outils », présent dans tous les espaces. Un encadré d'accueil, propre au profil, explique à quoi servent les outils et rappelle la règle commune : celui qui est évalué fournit les données, un tiers les vérifie, un organe distinct décide ; aucun résultat portant sur moins de 5 personnes ou entreprises n'est communiqué en dehors de l'équipe chargée du suivi. Chaque carte porte le sigle et le nom de l'outil (pour une MPME : grille IVP-MPME version 4, RPR, argumentaire TCO, BDF, FEQ, QSP, IIT, ISF, RUP), son badge (« Nouveau », « Outil en cours d'intégration ») et l'état de son utilisation.",
        620,
      ),
      shot(
        "v75-13-vos-outils-carte.png",
        "Une carte d'outil dépliée",
        "Un clic sur la carte la déplie : sigle et signification, à quoi ça sert, ce que ça mesure (ici les cinq piliers de la grille IVP-MPME et les classes A à D), qui renseigne et qui vérifie, qui voit quoi, quand, pourquoi c'est utile pour vous. En bas, les boutons ouvrent l'outil (« Ouvrir mon diagnostic ») et téléchargent ses documents (grille vierge, manuel d'audit) ; « Glossaire des sigles » ouvre le glossaire.",
        420,
      ),
      shot(
        "v75-14-glossaire.png",
        "Le glossaire des sigles",
        "Le bouton « Glossaire des sigles » (en haut de « Vos outils », et depuis chaque carte) ouvre une fenêtre qui explique chaque sigle des tableaux de bord (IVP, ISF, IIAC, BDF, FEQ, RUP, TCO...). « Échap » ou la croix la ferme.",
        420,
      ),
      shot(
        "v75-15-mes-documents-a-quoi-sert.png",
        "« Mes documents » : « À quoi sert ce document ? »",
        "Dans les espaces MPME et donneur d'ordre, les documents nouveaux du dossier v7.5 portent un lien « À quoi sert ce document ? » qui déplie une courte explication de son usage : par exemple, pour une MPME, la déclaration au Registre GCL de la propriété réelle (DBE-GCL, avec le règlement GCL-RPR-2026-01 à télécharger) et la demande de préfinancement Cash-Flow Direct (CFD-PME-2026, facultative : « Le service Cash-Flow Direct ouvrira le 31 décembre 2027 », le dépôt est fermé jusqu'à cette date). Les documents « Tableau de bord » de la page Ressources sont servis dans cet espace, selon le profil.",
        420,
      ),
      shot(
        "v75-18-do-mes-documents.png",
        "Mes documents du donneur d'ordre",
        "Même organisation pour le donneur d'ordre : documents à consulter, pièces à déposer (avec « À quoi sert ce document ? » pour les documents du dossier v7.5, dont l'adhésion à la convention Cash-Flow Direct CFD-DO-2026) et documents officiels délivrés, dont le Label GCL quand il sera délivré.",
        600,
      ),
      shot(
        "v75-16-signaler-fenetre.png",
        "Le bouton « Signaler »",
        "Le bouton « Signaler », en haut à droite de chaque tableau de bord, ouvre le Registre unique des plaintes et signalements (RUP). La fenêtre rappelle la ligne d'écoute 24 h/24. Choisissez la catégorie (harcèlement ; corruption, prête-nom ou fraude ; retard de paiement ; nuisance ; qualité ; données) : la ligne d'aide indique l'organe qui recevra le signalement, et lui seul. Choisissez « Nominatif », « Sous pseudonyme » ou « Anonyme », décrivez ce qui s'est passé, indiquez éventuellement comment vous répondre et cochez « Un mineur est concerné » le cas échéant. Aucun nom n'apparaît dans le registre.",
        560,
      ),
      shot(
        "v75-17-signaler-suivi.png",
        "Suivre mes signalements",
        "Onglet « Suivre mes signalements » : vos signalements nominatifs ou sous pseudonyme avec leur statut et la réponse de l'organe ; un signalement anonyme se suit avec son code RUP-XXXX-XXXX.",
        360,
      ),
      shot(
        "v75-65-politiques-ecran.png",
        "Les politiques à accepter (compte ouvert avant le 1er novembre 2026)",
        "À la première connexion d'un compte ouvert avant l'entrée en vigueur des politiques, l'espace affiche d'abord « Politiques du Programme à accepter » : Politique anticorruption (GCL-POL-COR-2026-05) et Politique de tolérance zéro (harcèlement, abus et exploitation, GCL-POL-ETH-2026-02), chacune en lien. Le reste de l'espace n'est accessible qu'après l'acceptation.",
        460,
        [
          "Lisez les deux politiques (liens).",
          "Cochez « J'ai lu et j'accepte la Politique anticorruption et la Politique de tolérance zéro, et je signe en ligne l'acte d'engagement individuel » et « Je certifie avoir 18 ans révolus ».",
          "Cliquez sur « J'accepte et je continue » : l'acceptation est horodatée, avec la version des textes, et l'espace s'ouvre.",
        ],
      ),
      shot(
        "v75-67-politiques-acceptees.png",
        "Après l'acceptation",
        "L'espace s'ouvre normalement (ici l'espace entreprise d'un compte de démonstration ouvert le 15 octobre 2026). L'écran ne s'affiche plus aux connexions suivantes.",
        480,
      ),
    ],
  },
];

export const V75_PROFILS: GuideSection[] = [
  {
    key: "ecoute",
    part: "DOSSIER V7.5 : ÉCOUTE, SIGNALEMENTS ET NOUVEAUX PROFILS",
    title: "Écoute et soutien",
    intro:
      "Une cellule d'écoute en santé mentale (psychologues, assistants sociaux) est ouverte aux étudiants et chercheurs, aux encadreurs et aux laboratoires, 24 heures sur 24, gratuitement. Ce qui lui est confié n'a aucun lien avec l'évaluation, les livrables ou la bourse : le contenu des demandes est chiffré et n'est visible que de l'équipe d'écoute. L'administration du Programme n'y a pas accès, et un compte de l'équipe d'écoute ne peut cumuler aucun autre rôle.",
    blocks: [
      shot(
        "v75-20-etudiant-accueil-ecoute.png",
        "L'accès depuis l'accueil",
        "Dans les espaces étudiant, chercheur, encadreur et laboratoire, l'accueil porte un lien « Ouvrir la rubrique « Écoute et soutien » », aussi présent dans le menu.",
        520,
      ),
      shot(
        "v75-21-ecoute-rubrique.png",
        "La rubrique « Écoute et soutien »",
        "Bouton « Appeler la ligne d'écoute : +243 999 900 057 », lien « Écrire sur WhatsApp » (24 h/24), adresse ecoute@generationcontenulocal.cd, rappel « En cas de danger immédiat, contactez un service d'urgences » et garantie de confidentialité. Puis « Demander un soutien », « Mes demandes » (numéro ECO-..., date, canal, statut), les ateliers et groupes de parole (« M'inscrire » ; l'inscription n'est visible que de l'équipe d'écoute) et les ressources téléchargeables (chapitre 7 et annexe E du guide « Les obstacles qui vous attendent » : « À paraître » ; guide complet à télécharger).",
        620,
      ),
      shot(
        "v75-22-ecoute-demande.png",
        "Demander un soutien",
        "Le formulaire demande comment vous joindre, le moment préféré, le canal (rappel téléphonique ou message) et, facultativement, quelques mots. Un encadreur ou un laboratoire peut aussi demander un conseil pour un étudiant. « Envoyer ma demande » la transmet uniquement à l'équipe d'écoute.",
        620,
      ),
      shot(
        "v75-23-ecoute-demande-transmise.png",
        "Demande transmise",
        "Confirmation « Demande transmise à l'équipe d'écoute » ; la demande apparaît dans « Mes demandes » avec son numéro et son statut.",
        420,
      ),
      shot(
        "v75-24-equipe-ecoute.png",
        "Tableau de bord de l'équipe d'écoute",
        "Compte de l'équipe d'écoute (double authentification obligatoire), espace /espace-ecoute depuis le 19 novembre 2026 (l'adresse /ecoute est désormais celle de la page publique). « Demandes de soutien » : numéro, personne et son public, moyen de la joindre et moment préféré, statut (Nouvelle, En cours, Orientée, Close) et membre attribué ; filtre par statut et « Mes demandes attribuées ». Une demande sans prise en charge depuis plus de 24 heures est signalée. Chaque consultation est enregistrée au journal d'audit (qui, quand), sans son contenu.",
        480,
      ),
      shot(
        "v75-25-equipe-dossier.png",
        "Le dossier de suivi",
        "En ouvrant une demande : le message, puis « Statut et attribution » (statut, membre de l'équipe, thème pour les statistiques anonymes), « Rappels » (résultat de chaque appel), « Dossier de suivi » (notes d'entretien et plan d'accompagnement, chiffrés : « Ajouter au dossier (chiffré) ») et « Orientations » vers une structure de l'annuaire, avec leur traçabilité.",
        620,
      ),
      shot(
        "v75-26-equipe-annuaire.png",
        "L'annuaire d'orientation",
        "Menu « Orientation » : structures de santé, d'urgence et sociales par province, avec leur téléphone ; l'équipe ajoute et met à jour les structures.",
        420,
      ),
      shot(
        "v75-27-equipe-ateliers.png",
        "Ateliers et groupes de parole",
        "Programmation des ateliers et groupes de parole (date, lieu ou visioconférence, places), liste des inscrits et présences.",
        420,
      ),
      shot(
        "v75-28-equipe-statistiques.png",
        "Statistiques anonymes",
        "Nombre de demandes par statut, par public, par thème et par canal, délais de prise en charge. Les cases de moins de 5 sont masquées.",
        480,
      ),
      shot(
        "v75-29-coordination-ecoute.png",
        "Les statistiques du coordonnateur",
        "Le coordonnateur (espace « Coordination », double authentification) voit les mêmes statistiques anonymes, menu « Écoute et soutien » ; il n'a jamais accès aux demandes elles-mêmes.",
        480,
      ),
    ],
  },
  {
    key: "signaler",
    title: "« Signaler » : le Registre unique des plaintes et signalements (RUP)",
    intro:
      "Chaque signalement déposé par le bouton « Signaler » (chapitre {{v75-espaces}}) est transmis au seul organe compétent : harcèlement à la Cellule Éthique et Équité ; corruption, prête-nom ou fraude à la Cellule anticorruption ; autres catégories (retard de paiement, nuisance, qualité, données) à l'Incubateur. Les cellules ont chacune leur espace, à double authentification ; l'administration ne voit jamais les signalements des cellules. L'accusé de réception est attendu sous 48 heures. Les signalements publics du Baromètre citoyen de l'acceptabilité (anciennes doléances citoyennes, chapitre {{citoyens}}) restent un circuit distinct et entrent dans le bilan annuel.",
    blocks: [
      shot(
        "v75-30-signalement-harcelement-saisie.png",
        "Un signalement anonyme de harcèlement",
        "Une étudiante choisit « Harcèlement » : la ligne d'aide indique « Transmis à la seule Cellule Éthique et Équité ». Elle choisit « Anonyme » et décrit les faits.",
        560,
      ),
      shot(
        "v75-30-signalement-harcelement-transmis.png",
        "Signalement transmis, code de suivi",
        "« Votre signalement a été transmis à : Cellule Éthique et Équité », avec le code de suivi RUP-XXXX-XXXX (à noter : il permet de suivre un signalement anonyme) et la date limite de l'accusé de réception (48 heures).",
        360,
      ),
      shot(
        "v75-31-signalement-corruption-saisie.png",
        "Un signalement nominatif de corruption",
        "Une MPME signale, nominativement, une sollicitation de pot-de-vin : catégorie « Corruption, prête-nom ou fraude », transmise à la seule Cellule anticorruption (anticorruption@generationcontenulocal.cd).",
        560,
      ),
      shot(
        "v75-32-cellule-ethique.png",
        "Le registre de la Cellule Éthique et Équité",
        "Espace « Cellule Éthique et Équité » : les signalements de harcèlement relevant de la Politique de tolérance zéro, invisibles de toute autre fonction, administration comprise ; chaque consultation est tracée. Filtre par statut ; chaque ligne donne le code, la catégorie, le mode (ici « Anonyme »), l'origine, la date et le statut.",
        420,
      ),
      shot(
        "v75-33-cellule-ethique-dossier.png",
        "Traiter un signalement",
        "Le signalement ouvert : auteur (ici « Anonyme »), description, échéance de l'accusé de réception. La cellule choisit le nouveau statut (« Accusé de réception envoyé », « En traitement », « Clos (réponse motivée) »), rédige la réponse à l'auteur (visible avec son code de suivi) et une note interne chiffrée, puis « Enregistrer ».",
        560,
      ),
      shot(
        "v75-34-cellule-anticorruption.png",
        "Le registre de la Cellule anticorruption",
        "Même organisation pour la Cellule anticorruption : corruption, prête-nom et fraude.",
        420,
      ),
      shot(
        "v75-35-cellule-anticorruption-dossier.png",
        "Un signalement nominatif",
        "Pour un signalement nominatif, l'auteur est connu de la seule cellule. Le traitement suit les mêmes étapes.",
        560,
      ),
      shot(
        "v75-36-admin-signalements.png",
        "Les signalements de l'Incubateur",
        "Menu « Signalements (RUP) » de l'administration : uniquement les catégories confiées à l'Incubateur (retard de paiement, nuisance, qualité, données), ici le retard de paiement signalé par une MPME. Les signalements des deux cellules n'y figurent jamais. Le bilan annuel anonymisé (par catégorie et origine, cases de moins de 5 masquées) est présenté au Collège des Parrains (chapitre {{parrain}}).",
        480,
      ),
    ],
  },
  {
    key: "particulier",
    title: "Espace Particuliers",
    intro:
      "Tout Congolais peut contribuer au Programme : par un don, une idée de projet, un mentorat, ou en encourageant ses enfants vers les métiers techniques. Le compte « Particulier » s'ouvre librement (/inscription?profil=particulier), puis la fiche d'inscription FE-GCL-PARTICULIER-2026 se complète dans l'espace. Le tableau de bord n'affiche que les rubriques des usages choisis dans la fiche.",
    blocks: [
      shot(
        "v75-40-particulier-accueil.png",
        "L'accueil du particulier",
        "Message de présentation (« Le contenu local, l'affaire de chaque Congolais »), puis une carte par rubrique de ses usages : Mes dons, Transparence, Mes documents, Mon idée, Orientation, Mon mentorat (et Mon enfant pour le Guichet Adolescent, Mon projet / Ma communauté pour Foi et Prospérité). Le cadre Cash-Flow Direct rappelle que l'ouverture aux particuliers n'est envisagée qu'à partir de 2029 : « Être informé » enregistre seulement votre intérêt. « Règles propres au profil » : aucune offre de placement, aucun compte au nom d'un mineur, données minimales, gratuité.",
        620,
      ),
      shot(
        "v75-41-particulier-fiche.png",
        "Ma fiche d'inscription",
        "Fiche FE-GCL-PARTICULIER-2026 (libellés de la version papier) : identité, contact, usages (au moins un), rubriques propres à chaque usage coché (idée de projet, domaines de mentorat, enfant...), publication du nom et lettre d'information. Les données d'un usage non coché ne sont pas conservées ; celles d'un enfant sont chiffrées.",
        620,
      ),
      shot(
        "v75-42-particulier-dons.png",
        "Mes dons",
        "Historique des dons faits par la fiche Contributeur santé à la même adresse (chapitre {{soutiens}}), reçus et utilisation des fonds selon le Protocole de transparence financière. Aucun paiement ne passe par la plateforme ; un don n'est pas un investissement.",
        480,
      ),
      shot(
        "v75-43-particulier-idee.png",
        "Mon idée et orientation",
        "Présentez votre idée (secteur et province, description, stade) : l'Incubateur l'oriente vers le bon parcours (Parcours MPME, guichet sectoriel, Bootcamp) et sa réponse s'affiche ici.",
        480,
      ),
      shot(
        "v75-44-particulier-mentorat.png",
        "Mon mentorat",
        "Domaines, expérience, disponibilité et langues du mentor ; engagement de confidentialité et de gratuité ; MPME ou jeunes chercheurs accompagnés.",
        480,
      ),
      shot(
        "v75-58-admin-particuliers.png",
        "Les particuliers dans l'administration",
        "Menu « Particuliers » de l'administration : les fiches, leurs usages, les idées à orienter (réponse de l'Incubateur) et les mentors.",
        480,
      ),
    ],
  },
  {
    key: "parrain",
    title: "Collège des Parrains institutionnels",
    intro:
      "Les Parrains institutionnels, désignés par le Conseil d'administration, veillent à l'éthique du Programme, ouvrent des portes et assurent sa continuité, à titre personnel et sans pouvoir de décision sur les dossiers. Leur compte n'est ouvert que par l'équipe du Programme, sur invitation. Conformément à la Charte du Collège, un parrain n'a accès à aucun dossier individuel : il ne voit que des données agrégées ; toute tentative d'accès refusée est journalisée.",
    blocks: [
      shot(
        "v75-50-parrain-accueil.png",
        "Le Programme en chiffres",
        "Accueil du parrain : bienvenue et rappel de la Charte (« Ouvrir les portes, jamais les forcer »), mandat (dates, fronts d'engagement, « Signer l'acte d'acceptation »), prochaine réunion du Collège, échéance de la déclaration d'intérêts, bilan anonymisé du RUP de l'année (cases de moins de 5 masquées), puis les indicateurs nationaux agrégés (projets de recherche par guichet, province et université, MPME accompagnées par classe IVP-MPME, verrous par guichet et par statut...). Les cases de moins de 3 éléments sont masquées.",
        620,
      ),
      shot(
        "v75-51-parrain-college.png",
        "Le Collège et l'agenda",
        "Calendrier des réunions, ordres du jour, comptes rendus, avis du Collège et réponses du Conseil d'administration, publiés par l'administration.",
        480,
      ),
      shot(
        "v75-52-parrain-declarations.png",
        "Mes déclarations d'intérêts",
        "Déclaration d'intérêts, à renouveler chaque année avant la date indiquée ; historique des déclarations.",
        480,
      ),
      shot(
        "v75-53-parrain-engagement.png",
        "Mon engagement",
        "Comptes rendus des actions menées sur les fronts d'engagement du mandat.",
        480,
      ),
      shot(
        "v75-54-parrain-frais.png",
        "Mes frais",
        "Notes de frais avec justificatif ; l'administration indique le statut de remboursement. Après la fin du mandat, l'espace passe en lecture seule, puis est archivé par l'administration.",
        480,
      ),
      shot(
        "v75-56-admin-parrain-invitation.png",
        "Inviter un parrain (administration)",
        "Menu « Collège des Parrains » de l'administration, cadre « Inviter un parrain désigné par le Conseil d'administration » : titre, nom, adresse e-mail, date de désignation par le CA, début et fin du mandat, fronts d'engagement (séparés par des virgules). « Envoyer l'invitation » : le parrain reçoit un lien personnel valable 30 jours pour créer son compte.",
        620,
      ),
      shot(
        "v75-57-admin-parrains.png",
        "Mandats, Collège et frais (administration)",
        "La même page liste les mandats (statut de l'invitation, déclarations, comptes rendus, frais en attente), programme les réunions du Collège et y joint les documents (ordre du jour, compte rendu, avis, réponse du CA), traite les notes de frais (remboursement) et gère la fin de mandat (lecture seule, archivage).",
        620,
      ),
    ],
  },
  {
    key: "institutions-type",
    title: "Institutions : autorités et acheteurs publics",
    intro:
      "Depuis le dossier v7.5, chaque compte « Institutions » (chapitre {{institutions}}) a un type, choisi à l'invitation et validé par l'Incubateur : « Autorité » (ministère, régulateur, organisme de contrôle) ou « Acheteur public » (entreprise ou établissement public qui achète). Un acheteur public validé accède au calculateur TCO du donneur d'ordre ; une autorité n'a pas accès aux classeurs ISF et IIAC.",
    blocks: [
      shot(
        "v75-59-admin-institutions-type.png",
        "Le type d'institution (administration)",
        "Menu « Institutions » : le formulaire d'invitation demande le « Type d'institution (validé ensuite par l'Incubateur) ». Chaque compte « Institutions » affiche son type dans une liste ; « Valider le type choisi » confirme le type, qui porte ensuite le badge « Type validé ».",
        620,
      ),
      shot(
        "v75-60-acheteur-public-accueil.png",
        "L'accueil d'un acheteur public",
        "Le panneau de l'accueil indique le type et « Type validé par l'Incubateur » ; pour un acheteur public, le bouton « Ouvrir le calculateur TCO donneur d'ordre » mène au calculateur.",
        620,
      ),
      shot(
        "v75-61-acheteur-public-tco.png",
        "Le calculateur TCO de l'acheteur public",
        "Les dossiers TCO de l'acheteur public, avec les mêmes fonctions que pour un donneur d'ordre (chapitre {{tco}}).",
        480,
      ),
      shot(
        "v75-62-autorite-accueil.png",
        "L'accueil d'une autorité",
        "Le panneau « Institutions : autorités » (« Type validé par l'Incubateur ») liste ce que voit une autorité : indicateurs agrégés par guichet et par province, rapports du Baromètre citoyen (IAC) de son ressort, vérification des Attestations et des Labels. Il rappelle que les classeurs ISF et IIAC, outils privés et indicatifs, ne sont pas des instruments officiels de contrôle : seuls les acheteurs publics les utilisent, pour leurs propres achats ; les dossiers individuels ne sont communiqués que sur demande écrite et motivée. Suivent les verrous de l'institution et les indicateurs nationaux.",
        620,
      ),
    ],
  },
];
