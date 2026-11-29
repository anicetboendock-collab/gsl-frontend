/**
 * Contenu du guide utilisateur pour le module « Foi et Prosperite » (commit 3b252db) : parcours de
 * demonstration s15 (du fidele au projet finance) et chapitres fp-public, fp-fidele, fp-assistant,
 * fp-communaute, fp-gcl. Les captures fp-*.png sont produites par scripts/capture-guide-dcl.ts, qui
 * execute reellement chaque etape avec le compte de l'acteur (donnees fictives, « (démonstration) »).
 */
import type { GuideSection, ShotBlock, StepBlock } from "./guide-scenarios-content";

const shot = (file: string, caption: string, body?: string, steps?: string[], maxHeight?: number): ShotBlock => ({
  type: "shot",
  file,
  caption,
  body,
  steps,
  maxHeight,
});

const step = (actor: StepBlock["actor"], title: string, actions: string[], file: string, happens: string, maxHeight?: number): StepBlock => ({
  type: "step",
  actor,
  title,
  actions,
  file,
  happens,
  maxHeight,
});

const DEMO = "Decouverte!2026#GCL (mot de passe de démonstration commun)";

export const DCL_SECTIONS: GuideSection[] = [
  // --- Parcours ---------------------------------------------------------------------------------------
  {
    key: "s15",
    part: "PARCOURS : FOI ET PROSPÉRITÉ",
    title: "Parcours 14 : Foi et Prospérité, du fidèle au projet financé",
    blocks: [
      {
        type: "context",
        who: "Une fidèle de la Paroisse de démonstration Saint-Paul (créée pendant le parcours), l'équipe Foi et Prospérité de GCL, le pasteur, le trésorier et le membre extérieur du comité de comptage de la paroisse ; en spectateurs, le public et le jury indépendant du Prix du Bon Berger.",
        shows:
          "La chaîne complète du module « Foi et Prospérité » : inscription libre d'une fidèle depuis la sous-entrée Dimanche du Contenu Local, plan d'affaires préparé avec l'assistant, dépôt du projet avec le code de l'Église, vérification de l'identité par GCL, validation de la qualité de membre par le pasteur, avis écrit de GCL (montant cible et tranches), envoi de la fiche-projet à la communauté, don Mobile Money et PV de comptage signé par trois personnes dont un membre extérieur, financement, double signature et versement de la première tranche, puis début de l'accompagnement de 24 mois. GCL ne reçoit jamais l'argent : tout reste sur le compte « Fonds des Bâtisseurs » de la communauté.",
        accounts: [
          "Fidèle : esther.kabongo@fidele.demo.cd (Esther Kabongo Ilunga, démonstration), créée pendant le parcours, mot de passe Kabongo!2026#Esther ; téléphone +243 81 000 0950",
          "Équipe Foi et Prospérité GCL : equipe.dcl@gcl.demo.cd (double authentification, chapitre {{internes}})",
          "Pasteur : pasteur.dcl@gcl.demo.cd ; trésorier : tresorier.dcl@gcl.demo.cd ; membre extérieur du comité de comptage : compteur.dcl@gcl.demo.cd",
          "Jury indépendant du Prix : jury.dcl@gcl.demo.cd (double authentification, chapitre {{internes}})",
          `Autres comptes : ${DEMO}`,
        ],
        duration: "30 à 40 minutes (dont 10 minutes d'assistant plan d'affaires si toutes les questions sont saisies en direct).",
      },
      step(
        "Public",
        "Découvrir le module et choisir sa sous-entrée",
        ["Ouvrez /foi-et-prosperite (pied de page, colonne « Participer », « Foi et Prospérité »).", "Cliquez sur « Dimanche du Contenu Local »."],
        "fp-01-accueil.png",
        "La page d'entrée présente les trois sous-entrées (Dimanche, Vendredi, Sabbat du Contenu Local) : le parcours est le même pour tous, seuls le jour et les mots changent.",
        420,
      ),
      step(
        "Public",
        "S'inscrire comme fidèle",
        [
          "Sur la page du Dimanche, cliquez sur « Je suis fidèle, je m'inscris ».",
          "Recherchez « Saint-Paul » et choisissez la Paroisse de démonstration ; remplissez la fiche (nom Kabongo, post-nom Ilunga (démonstration), prénom Esther, année 1994, membre depuis 2009, Lemba, Kinshasa, couturière, « Serviteur ou ouvrier », département « Mamans / femmes »).",
          "Saisissez le téléphone +243 81 000 0950, cliquez sur « Recevoir le code » ; en démonstration le code s'affiche sous le champ : recopiez-le.",
          "Saisissez l'adresse et le mot de passe, cochez les deux consentements, cliquez sur « Je m'inscris ».",
        ],
        "fp-11-inscription-remplie.png",
        "Le compte est actif dès la confirmation du téléphone, sans code d'Église : « Bienvenue ! Votre compte est actif. » Le code de l'Église ne sera demandé qu'au dépôt du projet.",
        420,
      ),
      step(
        "Fidèle",
        "Le tableau de bord de la fidèle",
        ["Connectez-vous avec esther.kabongo@fidele.demo.cd : vous arrivez sur « Mon tableau de bord »."],
        "fp-13-espace-fidele.png",
        "La communauté est « Déclarée » ; un bandeau rappelle que l'identité doit être vérifiée par GCL (palier 2) avant le dépôt. Prochain rendez-vous, levée de fonds du trimestre et clôture des soumissions sont calculés automatiquement.",
      ),
      step(
        "Fidèle",
        "Préparer son plan d'affaires avec l'assistant",
        [
          "Menu « Préparer mon plan d'affaires », « Commencer mon plan d'affaires ».",
          "Répondez aux questions une à une (nom du projet, métier, domaine ART-01 Couture et confection, clients...) : chaque réponse est enregistrée sans clic.",
          "Aux étapes 4 à 6, lisez les calculettes : marge, besoin total, montant demandé, seuil de rentabilité.",
        ],
        "fp-25-assistant-besoin-financement.png",
        "L'assistant calcule un besoin total de 13 400 USD et un montant demandé de 12 000 USD (apport de 1 400 USD déduit), dans la fourchette de 10 000 à 25 000 USD fixée par GCL.",
      ),
      step(
        "Fidèle",
        "Relire, s'engager, finaliser",
        ["Après la dernière question, « Relire mon plan » : vérifiez l'aperçu, cochez les quatre engagements, cliquez sur « Finaliser mon plan »."],
        "fp-31-assistant-plan-finalise.png",
        "Le plan est figé (version 1, référence d'empreinte) ; « Télécharger mon plan (PDF) » et « Déposer mon projet » apparaissent.",
      ),
      step(
        "Fidèle",
        "Créer le projet à partir du plan",
        [
          "Cliquez sur « Déposer mon projet » : le formulaire « Soumettre mon projet » s'ouvre avec la référence du plan déjà jointe.",
          "Remplissez les étapes « Mon idée », « Mon marché », « Mon besoin » (12 000 USD), passez « Pièces », puis « Enregistrer et passer à l'envoi ».",
          "Sur la page du projet, cliquez sur « Déposer mon projet » sans code.",
        ],
        "fp-35-depot-identite-requise.png",
        "Le dépôt est refusé : « Votre identité doit être vérifiée par GCL (palier 2) avant le dépôt de votre projet. » Le projet reste en brouillon.",
      ),
      step(
        "Équipe Foi et Prospérité",
        "Vérifier l'identité de la fidèle (palier 2)",
        ["Connectez-vous avec equipe.dcl@gcl.demo.cd (code de double authentification).", "Menu « Fidèles », filtre « Identité à vérifier » : sur la ligne d'Esther Kabongo Ilunga, cliquez sur « Identité vérifiée »."],
        "fp-50-gcl-fideles-a-verifier.png",
        "La fidèle passe dans le filtre « Identité vérifiée », avec la date. Elle peut maintenant déposer son projet.",
      ),
      step(
        "Fidèle",
        "Déposer avec le code de l'Église",
        ["Sur la page du projet, saisissez FP-DIM-KIN-0001 (code remis par le pasteur), cliquez sur « Vérifier » puis sur « Déposer mon projet »."],
        "fp-36-depot-code-verifie.png",
        "Le projet passe « En attente de votre communauté » : le pasteur a 5 jours pour confirmer qu'Esther est membre (date limite affichée).",
        300,
      ),
      step(
        "Communauté",
        "Le pasteur valide la qualité de membre",
        ["Connectez-vous avec pasteur.dcl@gcl.demo.cd, ouvrez la Paroisse, menu « Membres ».", "Sur la demande d'Esther, cliquez sur « J'atteste que cette personne est membre de notre communauté »."],
        "fp-62-communaute-membre-a-valider.png",
        "La demande passe « Membre validé » avec sa lettre de recommandation (PDF) ; le projet est « Soumis » et entre dans la file d'étude de GCL pour la levée de fonds 2026T4.",
      ),
      step(
        "Équipe Foi et Prospérité",
        "Rendre l'avis écrit de GCL",
        [
          "Menu « File d'étude », ouvrez « Atelier de confection Mama Esther (démonstration) ».",
          "Dans « Avis écrit de GCL », renseignez viabilité, marché, conformité, cochez « Absence de prête-nom constatée », décision « Validé », montant cible 12000, quatre postes budgétaires et trois tranches (6 000 USD au financement, 4 000 USD après M6, 2 000 USD après M12).",
          "Cliquez sur « Enregistrer l'avis ».",
        ],
        "fp-54-gcl-avis-validation.png",
        "Le projet passe « Validé » ; la fiche-projet PDF est générée et la fidèle est prévenue.",
        420,
      ),
      step(
        "Équipe Foi et Prospérité",
        "Envoyer la fiche-projet à la communauté",
        ["Sur la page du projet, cliquez sur « Envoyer à l'Église »."],
        "fp-56-gcl-projet-envoye.png",
        "Le projet est « Envoyé à la communauté » avec sa référence de collecte DCL-KIN-PDD-2026T4-001 ; il devient public sur /foi-et-prosperite/projets.",
      ),
      step(
        "Public",
        "La page publique de transparence du projet",
        ["Ouvrez /foi-et-prosperite/projets puis le projet."],
        "fp-08-projet-transparence.png",
        "Montant réuni publié, référence de collecte et Mobile Money du « Fonds des Bâtisseurs », tranches, jalons attestés, donateurs (seulement avec leur accord) et « Signaler un abus ».",
        420,
      ),
      step(
        "Communauté",
        "Le trésorier enregistre un don et saisit le PV de comptage",
        [
          "Connectez-vous avec tresorier.dcl@gcl.demo.cd, ouvrez la Paroisse, menu « Collectes ».",
          "« Enregistrer un don Mobile Money ou un virement » : projet DCL-KIN-PDD-2026T4-001, 3 400 USD, référence MP-DEMO-2026-0001, donateur Jean Mukendi (démonstration) qui accepte l'affichage de son nom.",
          "« Saisir le PV de comptage » : la dernière levée de fonds passée (27 septembre 2026, 2026T3), 8 600 USD ; « Enregistrer le PV », puis « Signer le PV ». Seules les levées de fonds déjà arrivées sont proposées : le PV se saisit le jour même de la levée, jamais avant.",
        ],
        "fp-71-collecte-saisie-pv.png",
        "Le PV est enregistré avec 1 signature sur 3. Il se verrouille à 3 signatures dont celle du membre extérieur.",
        300,
      ),
      step(
        "Communauté",
        "Le pasteur, puis le membre extérieur, signent le PV",
        ["Pasteur : menu « Collectes », « Signer le PV ».", "Connectez-vous avec compteur.dcl@gcl.demo.cd : le tableau de bord ne montre que les PV à signer ; cliquez sur « Signer le PV »."],
        "fp-74-compteur-pv-a-signer.png",
        "À la troisième signature, le PV est verrouillé (plus aucune modification, correction par PV rectificatif motivé). Avec le don, 12 000 USD sont réunis : le projet est « Financé » et la première tranche devient déblocable.",
      ),
      step(
        "Communauté",
        "Double signature et versement de la première tranche",
        ["Pasteur : tableau de bord, bloc « Tranches », « Signer ».", "Trésorier : bloc « Tranches », « Signer », puis « Marquer versée »."],
        "fp-78-tranche-double-signature.png",
        "La tranche 1 (6 000 USD au fournisseur des machines) est versée : le projet passe « En accompagnement » et les échéances des jalons M3 à M24 sont calculées à partir d'aujourd'hui.",
        260,
      ),
      step(
        "Fidèle",
        "La fidèle suit son financement et son accompagnement",
        ["Connectez-vous avec esther.kabongo@fidele.demo.cd, ouvrez le projet depuis le tableau de bord."],
        "fp-38-projet-finance.png",
        "Tranche 1 versée, tranches 2 et 3 prévues après M6 et M12, jalons avec leurs pièces à déposer, avis de GCL et messagerie avec l'équipe.",
      ),
      step(
        "Équipe Foi et Prospérité",
        "Suivre l'accompagnement",
        ["Menu « Accompagnement »."],
        "fp-58-gcl-accompagnement.png",
        "Le projet apparaît avec son prochain jalon (M3, 1er février 2027), son éventuel retard et son mentor. Les jalons s'attestent depuis la page du projet.",
      ),
      step(
        "Jury indépendant",
        "Le classement du Prix du Bon Berger",
        ["Connectez-vous avec jury.dcl@gcl.demo.cd (code de double authentification) : « Classement du Prix »."],
        "fp-80-jury-prix.png",
        "Un classement par sous-entrée, calculé uniquement à partir des données de la plateforme : la Paroisse Saint-Paul compte désormais 2 fidèles inscrits et validés, 1 projet validé et 1 projet financé.",
      ),
      {
        type: "highlights",
        items: [
          "Inscription libre et gratuite ; le code de l'Église n'est demandé qu'au dépôt du projet, et l'identité doit être vérifiée par GCL avant.",
          "La qualité de membre est toujours confirmée par une personne (pasteur ou Ambassadeur GCL), sous 5 jours, jamais automatiquement.",
          "L'étude par GCL est gratuite ; un projet n'est validé qu'avec un constat d'absence de prête-nom, un montant cible et des tranches liées à des jalons.",
          "GCL ne reçoit jamais l'argent : PV à trois signatures dont un membre extérieur, double signature pasteur-trésorier pour chaque tranche.",
          "Le PV de comptage se saisit le jour même de la levée de fonds : la plateforme refuse un PV avant la date de la levée. Dans ce parcours, il est rattaché à la dernière levée passée (27 septembre 2026). Les montants ne sont publiés qu'une semaine après la levée (PV) ou la réception (don).",
        ],
      },
    ],
  },

  // --- Chapitre : site public ----------------------------------------------------------------------------
  {
    key: "fp-public",
    part: "FOI ET PROSPÉRITÉ",
    title: "Foi et Prospérité : le site public",
    intro:
      "« Foi et Prospérité » fait de chaque communauté de foi partenaire le premier soutien de l'entreprise de ses fidèles : un rendez-vous mensuel pour comprendre la loi sur le contenu local, une levée de fonds chaque trimestre pour financer les projets validés gratuitement par GCL, puis un accompagnement de 24 mois. Trois sous-entrées suivent le même parcours : Dimanche du Contenu Local (Églises qui célèbrent le dimanche), Vendredi du Contenu Local (mosquées) et Sabbat du Contenu Local (Églises adventistes). Le parcours complet est montré au parcours [[s15]].",
    blocks: [
      shot(
        "fp-01-accueil.png",
        "La page d'entrée /foi-et-prosperite",
        "Accessible depuis le pied de page (colonne « Participer »). Elle présente la devise, désormais sans la mention « à valider » (« Pour tous les croyants : la foi au lieu de culte, le travail toute la semaine »), les trois sous-entrées, le parcours commun (inscription, projet étudié et validé gratuitement par GCL, levée de fonds en fin de trimestre, accompagnement de 24 mois) et « Comment entrer dans le parcours ? » : « Je représente une communauté » et « Je suis fidèle, je m'inscris » ouvrent d'abord le choix du volet (capture suivante). « Projets présentés aux levées de fonds » ouvre la liste publique des projets. Depuis le 13 novembre 2026, la page compte aussi les rubriques « Comment fonctionne le financement ? », « Les levées de fonds 2027 », « La Conférence Foi et Prospérité 2027 » et « Le Prix du Bon Berger ».",
        undefined,
        520,
      ),
      shot(
        "l13-11-foi-choix-volet.png",
        "Choisir son volet avant l'inscription",
        "/foi-et-prosperite/inscription (fidèle) et /foi-et-prosperite/inscrire-ma-communaute (communauté) : trois cartes, Dimanche du Contenu Local (Églises qui célèbrent le dimanche), Vendredi du Contenu Local (mosquées) et Sabbat du Contenu Local (communautés adventistes). « Choisir ce volet » ouvre le formulaire de la sous-entrée ; le volet choisi est enregistré dans le profil du fidèle ou dans la fiche de la communauté.",
        undefined,
        420,
      ),
      shot(
        "l13-12-foi-rubriques.png",
        "Financement, levées de fonds 2027, Conférence et Prix du Bon Berger",
        "Les fidèles d'une communauté financent, par leurs dons, les projets de membres de leur propre communauté ; le bénéficiaire reçoit un don et ne rembourse rien ; l'Incubateur n'apporte pas d'argent, il apporte l'étude du projet et deux ans d'accompagnement. Le tableau des levées de fonds 2027 donne, pour chaque trimestre, la date du Dimanche, du Vendredi et du Sabbat (28, 26 et 27 mars ; 27, 25 et 26 juin ; 26, 24 et 25 septembre ; 19, 17 et 18 décembre 2027). La Conférence Foi et Prospérité 2027 se tient du 22 au 25 novembre 2027 à Kinshasa, sur invitation (candidatures jusqu'au 30 juillet 2027, appel à candidatures et affiche à télécharger). Le Prix du Bon Berger, sans récompense en argent, repose en 2027 sur le nombre de fidèles inscrits et confirmés (80 %) et sur la désignation du responsable religieux par ses fidèles (20 %) ; toute campagne pour obtenir des désignations entraîne l'exclusion.",
        undefined,
        700,
      ),
      shot(
        "fp-02-dimanche.png",
        "Une sous-entrée : le Dimanche du Contenu Local",
        "Chaque sous-entrée a sa page (/foi-et-prosperite/dimanche-du-contenu-local, /vendredi-du-contenu-local, /sabbat-du-contenu-local) : les deux boutons d'inscription, « Informer ne suffit pas » (les lois n° 26/018 et 26/017 du 30 juin 2026), « Comment ça marche » en six étapes, puis « Les deux rendez-vous » : chaque mois, le dernier jour de culte, un culte thématique et une Session après le culte dans une Église hôte (réservée aux fidèles inscrits, inscription possible sur place) ; chaque trimestre, le dernier dimanche de mars, juin, septembre et décembre, la levée de fonds le même jour dans toutes les communautés partenaires. Les projets doivent être soumis au plus tard trois semaines avant la fin du trimestre.",
        undefined,
        560,
      ),
      shot(
        "fp-02b-dimanche-suite.png",
        "Où va l'argent, communautés partenaires, Prix et engagements",
        "Suite de la page : l'argent va au projet du fidèle, sur le compte « Fonds des Bâtisseurs » de son Église ; GCL ne le reçoit pas et ne le gère pas ; chaque collecte est comptée par trois personnes au moins, dont une extérieure à l'Église et à GCL ; les montants sont publiés une semaine après chaque levée ; l'argent est versé par tranches après vérification de l'avancement par GCL. « Pour les Églises » liste ce que reçoit une communauté inscrite et la recherche des communautés partenaires ; viennent ensuite le Prix du Bon Berger du Contenu Local (premier Prix à la conférence 2027) et « Nos engagements » : gratuité, solidarité (un don n'est jamais présenté comme une semence promettant un retour), liberté (aucun montant minimum), ouverture et respect des convictions (aucun intérêt, aucune collecte pendant le sabbat sans l'accord des responsables adventistes).",
        undefined,
        560,
      ),
      shot(
        "fp-03-vendredi.png",
        "Vendredi et Sabbat du Contenu Local",
        "Les pages des deux autres sous-entrées reprennent la même structure avec les mots de la tradition : mosquée et imam, prière du vendredi, aumône volontaire (sadaqa) pour le Vendredi ; Église adventiste, pasteur ou ancien, culte du sabbat pour le Sabbat (Session et collecte après le coucher du soleil le samedi, selon le paramètre fixé par GCL).",
        undefined,
        420,
      ),
      shot(
        "fp-04-sabbat.png",
        "La page du Sabbat du Contenu Local",
        "Même parcours, mêmes engagements ; seuls le jour de rendez-vous et les libellés changent.",
        undefined,
        380,
      ),
      shot(
        "fp-05-inscrire-communaute.png",
        "« Je représente une communauté » : inscrire sa communauté",
        "Formulaire public en quatre parties : la communauté (sous-entrée, nom, dénomination, ville, commune, adresse, téléphone, courriel, fuseau horaire, activités exclues : un projet dont le secteur figure dans cette liste ne peut pas être présenté à la communauté) ; les responsables (responsable religieux, référent local, trésorier, membre extérieur du comité de comptage) ; le compte « Fonds des Bâtisseurs » (intitulé et numéro du compte bancaire, conservés chiffrés et visibles seulement du pasteur, du trésorier et de GCL ; référence marchand Mobile Money, affichée aux donateurs) ; le compte du représentant, avec téléphone confirmé par un code SMS. La communauté est créée « En attente de vérification » : l'Incubateur appelle le responsable, contrôle les pièces et l'active (chapitre {{fp-gcl}}) ; elle reçoit alors son code. Ici le formulaire est rempli pour l'exemple, sans être envoyé.",
        undefined,
        560,
      ),
      shot(
        "fp-07-projets-publics.png",
        "Les projets présentés aux levées de fonds",
        "Page /foi-et-prosperite/projets, filtrable par sous-entrée : chaque projet envoyé à sa communauté par GCL (et au-delà : présenté, financé, en accompagnement) avec son statut, le trimestre de la levée, la communauté, le secteur et le montant réuni publié sur le montant cible. Seuls ces projets sont publics : un brouillon ou un projet en étude n'y figure jamais.",
        undefined,
        420,
      ),
      shot(
        "fp-08-projet-transparence.png",
        "La page de transparence d'un projet",
        "Ouverte depuis la liste ou par le QR code de la fiche-projet. Elle montre le montant réuni publié (mis à jour une semaine après chaque levée de fonds, en USD et en CDF), la référence de collecte du projet et la référence Mobile Money du « Fonds des Bâtisseurs » pour contribuer, le rappel que GCL ne reçoit pas cet argent (l'excédent va au prochain projet validé de la communauté ; en cas d'insuffisance, le projet est représenté au trimestre suivant ou réorganisé par phases), les tranches et leur état, les jalons attestés par GCL et les donateurs qui ont accepté l'affichage de leur nom. Aucune donnée personnelle du porteur n'y figure en dehors de son projet.",
        undefined,
        520,
      ),
      shot(
        "fp-09-signaler-abus.png",
        "Signaler un abus",
        "En bas de chaque page de projet (et par téléphone au +243 82 999 0005) : nature (pression sur les fidèles, faux agent GCL, détournement, autre), description et contact facultatif. Le signalement reçoit une référence (SIG-...) et arrive dans le menu « Signalements » de l'équipe GCL (chapitre {{fp-gcl}}). Le bouton « Signaler » en haut des espaces connectés ouvre le même service.",
        ["Cliquez sur « Signaler un abus », choisissez la nature, décrivez les faits, cliquez sur « Envoyer le signalement »."],
        300,
      ),
      shot("fp-09b-signalement-envoye.png", "Signalement enregistré", "Message « Signalement enregistré (référence SIG-...). L'équipe GCL le traite. »", undefined, 120),
    ],
  },

  // --- Chapitre : le fidele ----------------------------------------------------------------------------------
  {
    key: "fp-fidele",
    title: "Foi et Prospérité : l'espace du fidèle",
    intro:
      "Tout fidèle s'inscrit librement et gratuitement, sans code d'Église, en indiquant sa communauté (partenaire ou non). Il a aussitôt son tableau de bord, peut préparer son plan d'affaires (chapitre {{fp-assistant}}) et soumettre son projet. Au dépôt, deux conditions : son identité est vérifiée par GCL (palier 2) et il saisit le code de son Église, que lui remet son pasteur, son imam ou l'Ambassadeur GCL ; la communauté confirme sous 5 jours qu'il en est membre. Personne ne peut lui demander d'argent pour l'inscription ou l'étude de son projet.",
    blocks: [
      shot(
        "fp-10-inscription-vide.png",
        "« Je suis fidèle, je m'inscris »",
        "Formulaire public de la sous-entrée (ici /foi-et-prosperite/dimanche-du-contenu-local/inscription) : « Inscription libre et gratuite. Le code de votre Église ne vous sera demandé qu'au dépôt de votre projet. » Il comprend quatre parties : ma sous-entrée et ma communauté, ma fiche, mon téléphone et mon compte, consentement.",
        undefined,
        420,
      ),
      shot(
        "fp-11-inscription-remplie.png",
        "Le formulaire rempli",
        "Un numéro de téléphone ne peut ouvrir qu'un seul compte. Le premier consentement porte sur l'appartenance à une communauté de foi, donnée religieuse sensible : il est obligatoire et nomme le responsable du traitement (l'Incubateur Génération Contenu Local, protection.donnees@generationcontenulocal.cd). Un utilisateur déjà connecté (par exemple un particulier) ne ressaisit ni adresse ni mot de passe : sa fiche de fidèle est rattachée à son compte.",
        [
          "Choisissez la sous-entrée, recherchez votre communauté par nom ou ville et cochez-la ; si elle n'est pas encore partenaire, cochez « Ma communauté n'est pas encore partenaire » et saisissez son nom.",
          "Remplissez votre fiche : nom, post-nom, prénom, sexe, année de naissance, année depuis laquelle vous êtes membre, commune, ville, profession, responsabilité dans la communauté et départements ou ministères.",
          "Saisissez votre téléphone, cliquez sur « Recevoir le code » et recopiez le code reçu par SMS (sur la plateforme de démonstration, il s'affiche sous le champ).",
          "Saisissez votre adresse e-mail et un mot de passe (12 caractères au moins), cochez les deux consentements et cliquez sur « Je m'inscris ».",
        ],
        460,
      ),
      shot(
        "fp-12-inscription-confirmee.png",
        "Compte actif",
        "« Bienvenue ! Votre compte est actif. » Le compte est actif dès la confirmation du téléphone ; le lien mène à la connexion puis au tableau de bord.",
        undefined,
        140,
      ),
      shot(
        "fp-13-espace-fidele.png",
        "Mon tableau de bord",
        "Menu « Foi et Prospérité · Fidèle » : Mon tableau de bord, Soumettre mon projet, Préparer mon plan d'affaires, Ma communauté. Le tableau de bord regroupe : Ma communauté (communauté, sous-entrée, pasteur, statut « Déclarée » ou « Membre validé », prochain rendez-vous et Église hôte, prochaine levée de fonds, clôture des soumissions) ; Mon QR code (à présenter au stand pour la Session après le culte) ; Mon projet (statut, frise des étapes, rappel de la gratuité, lien vers l'assistant) ; Mon financement ; Mon accompagnement (mentor, prochain jalon, pièces à déposer, cellule SOS-Dirigeant) ; Mon parcours (liens vers le Parcours MPME, le Bootcamp et le Mémoire-Projet) ; Mes contributions (avec reçu PDF) ; Projets à soutenir de la communauté ; Enseignement du mois. Tant que l'identité n'est pas vérifiée, un bandeau le rappelle.",
      ),
      shot(
        "l13-19-fidele-designation.png",
        "Désigner mon responsable religieux (Prix du Bon Berger)",
        "Menu « Désigner mon responsable religieux » (/foi-et-prosperite/espace/designation). Un fidèle inscrit et confirmé par sa communauté désigne, une seule fois, le responsable religieux de la communauté qui l'a confirmé, et répond à trois questions courtes : comment il l'a encouragé à s'inscrire et à entreprendre, s'il a organisé ou relayé le rendez-vous mensuel et la levée de fonds, ce qui a changé dans sa vie ou son activité. La désignation est confidentielle : le responsable ne sait pas qui l'a désigné ni ce qui a été écrit. Désignations ouvertes jusqu'au 30 juillet 2027 à 23 h 59, heure de Kinshasa. La capture montre l'écran après la désignation (fidèle de démonstration) ; avant, l'écran propose la liste des responsables et les trois champs de réponse.",
        undefined,
        420,
      ),
      shot(
        "fp-14-profil-communaute.png",
        "Ma communauté : changer de communauté",
        "Menu « Ma communauté » : le changement est libre à tout moment (sous-entrée, communauté, année, responsabilité). Un membre déjà validé devra être validé par la nouvelle Église à son prochain dépôt.",
        undefined,
        360,
      ),
      shot(
        "fp-33-projet-etape-idee.png",
        "Soumettre mon projet : les étapes",
        "Menu « Soumettre mon projet » (ou « Déposer mon projet » depuis un plan d'affaires finalisé, qui pré-remplit la référence du plan). Le formulaire rappelle la gratuité et la prochaine clôture des soumissions, puis cinq étapes : Mon idée (titre, secteur, description), Mon marché (clients, concurrence, prix), Mon besoin (montant estimé en USD, détail, référence facultative du plan d'affaires), Pièces (devis, photos, en PDF ou image, facultatif), Envoi. Chaque étape est enregistrée : le projet reste un brouillon modifiable tant qu'il n'est pas déposé.",
        undefined,
        380,
      ),
      shot("fp-34-projet-etape-besoin.png", "Étape « Mon besoin »", "Besoin estimé (12 000 USD dans l'exemple) et son détail ; le lien « Préparer mon plan d'affaires » ouvre l'assistant. La référence du plan joint est reprise automatiquement.", undefined, 380),
      shot(
        "fp-35-depot-identite-requise.png",
        "Le dépôt refusé tant que l'identité n'est pas vérifiée",
        "Page du projet : le bloc « Déposer mon projet » (identité vérifiée requise) attend le code de l'Église. Avant la vérification de l'identité par GCL, le dépôt affiche « Votre identité doit être vérifiée par GCL (palier 2) avant le dépôt de votre projet. » ; un projet incomplet (idée, marché, besoin estimé) est aussi refusé. « Reprendre les étapes » rouvre le formulaire ; « Échanges avec l'équipe GCL » permet d'écrire à l'équipe.",
      ),
      shot(
        "fp-36-depot-code-verifie.png",
        "Le code de l'Église",
        "Le code (forme FP-DIM-KIN-0001) n'est jamais affiché publiquement : le pasteur, l'imam ou l'Ambassadeur GCL le remet aux fidèles. « Vérifier » affiche la communauté à laquelle le projet sera rattaché. Si elle diffère de la communauté déclarée, une case « Je confirme ce changement de communauté » est exigée. Après 5 codes erronés, la saisie est bloquée 30 minutes. Un membre déjà validé de son Église dépose sans code.",
        ["Saisissez le code, cliquez sur « Vérifier », puis sur « Déposer mon projet »."],
        300,
      ),
      shot(
        "fp-37-projet-attente-communaute.png",
        "En attente de la communauté",
        "Le projet est « En attente de votre communauté » avec la date limite (5 jours). Le pasteur ou l'Ambassadeur GCL confirme la qualité de membre (chapitre {{fp-communaute}}) ; le projet passe alors « Soumis » et entre dans la file d'étude de GCL.",
      ),
      shot(
        "fp-38-projet-finance.png",
        "Le projet financé, en accompagnement",
        "Après le financement : montant visé, montant réuni publié, référence de collecte, levée de fonds prévue, tranches (versée ou prévue après tel jalon), lien « Télécharger la fiche-projet (PDF) », jalons M3 à M24 avec leur échéance et les pièces à déposer, avis de GCL et messagerie.",
      ),
      shot(
        "fp-13-espace-fidele-apres.png",
        "Le tableau de bord après le financement",
        "La communauté est « Membre validé depuis le ... », le prochain rendez-vous mensuel indique l'Église hôte, la frise du projet est à « Accompagnement », « Mon financement » détaille les tranches et « Mon accompagnement » le prochain jalon (M3) et ses pièces. « Enseignement du mois » reprend le thème, les références, l'idée centrale et le thème de la Session du guide du mois publié par GCL.",
        undefined,
        520,
      ),
    ],
  },

  // --- Chapitre : assistant plan d'affaires -------------------------------------------------------------------
  {
    key: "fp-assistant",
    title: "Foi et Prospérité : l'assistant plan d'affaires",
    intro:
      "L'assistant transforme les réponses du fidèle à des questions simples en un plan d'affaires de deux pages, une fiche financière et un plan de trésorerie sur 24 mois. Le fidèle reste l'auteur de son projet : l'outil l'aide à structurer et à chiffrer, il ne décide pas à sa place. Huit étapes de 5 à 10 minutes (45 à 75 minutes au total, en une ou plusieurs fois), une question à la fois, enregistrement automatique et reprise sur un autre appareil. L'exemple est celui de l'atelier de confection fictif de la section 6 du document de conception.",
    blocks: [
      shot(
        "fp-20-assistant-depart.png",
        "Commencer mon plan d'affaires",
        "Menu « Préparer mon plan d'affaires ». L'écran de départ rappelle deux décisions de GCL : le montant demandé à la levée de fonds est compris entre 10 000 et 25 000 USD par projet (ou l'équivalent en francs congolais au taux du jour) ; aucun apport n'est exigé, mais un apport est un atout. « Mode accompagné » explique les règles quand un Ambassadeur ou un volontaire aide le fidèle (aide gratuite, réponses approuvées par le fidèle).",
      ),
      shot(
        "fp-21-assistant-question-texte.png",
        "Une question à la fois",
        "En-tête : pourcentage d'avancement, barre des 8 étapes plus la relecture (bleu : étape complète, jaune : commencée), mention « Réponse enregistrée ». Chaque question indique son étape et son objectif, son numéro dans l'étape, le type de réponse attendu et une aide ; un astérisque signale une réponse obligatoire. « Contrôles automatiques » détaille ce que l'assistant vérifie à l'étape. « Je suis accompagné(e) » ouvre une séance accompagnée.",
        ["Tapez la réponse : elle est enregistrée sans clic après une seconde.", "« Suivant » passe à la question suivante ; « Précédent » revient en arrière."],
      ),
      shot(
        "fp-22-assistant-metier.png",
        "Le domaine du projet : listes types pré-remplies",
        "Le choix d'un métier du catalogue (ici ART-01 Couture et confection) pré-remplit les listes types encore vides (matériel, stock, charges, unités de vente) et affiche le point de vigilance du métier. Tout reste modifiable.",
      ),
      shot("fp-23-assistant-choix-multiples.png", "Une question à choix multiples", "Exemple de l'étape 2 « Mes clients et mon marché » : cochez tous les types de clients visés (particuliers, écoles, commerçants, entreprises, administrations, grandes entreprises)."),
      shot(
        "fp-24-assistant-prix-marge.png",
        "Calculette : coût de revient, prix et marge",
        "Étape 4 « Ce que je vends et mes prix » : pour chaque produit, le prix de vente et le prix des concurrents ; l'assistant affiche le coût de revient, la marge et le taux de marge, et l'explique en une phrase (« Sur chaque pièce moyenne vendue à 13 USD, il vous reste 6 USD... »). Une marge négative ou un prix supérieur à celui des concurrents est signalé.",
      ),
      shot(
        "fp-25-assistant-besoin-financement.png",
        "Calculette : besoin de financement",
        "Étape 5 « Ce dont j'ai besoin pour démarrer » : matériel (en distinguant ce que le fidèle possède déjà), stock, frais de démarrage, fonds de roulement proposé, apport. Sous chaque question : besoin total et montant demandé à la levée de fonds (besoin moins apport et matériel déjà possédé), puis la position dans la fourchette de 10 000 à 25 000 USD (hors fourchette, un message l'explique ; GCL peut rendre la fourchette bloquante).",
      ),
      shot(
        "fp-26-assistant-seuil-rentabilite.png",
        "Calculette : seuil de rentabilité",
        "Étape 6 « Mes charges et mes ventes chaque mois » : charges fixes mensuelles (rémunération du porteur comprise) et phrase du seuil : « Vous devez vendre au moins 250 pièces par mois pour couvrir toutes vos charges... Vous en prévoyez 300 au début : votre projet couvre ses charges dès le premier mois, avec une marge de sécurité de 50 pièces. »",
      ),
      shot("fp-27-assistant-tresorerie.png", "Le plan de trésorerie sur 24 mois", "Sous la question de saisonnalité, « Plan de trésorerie sur 24 mois » : encaissements, décaissements et trésorerie de fin de mois ; un mois où la trésorerie devient négative est signalé en rouge.", undefined, 520),
      shot("fp-28-assistant-risques.png", "Risques et solutions", "Étape 8 : au moins deux risques (panne, clients, prix, maladie, vol, autre), chacun avec sa solution, puis la date de démarrage et le calendrier des jalons proposé (M3 à M24), modifiable.", undefined, 420),
      shot(
        "fp-29-assistant-relecture.png",
        "La relecture : aperçu du plan",
        "Après la dernière question, « Relire mon plan ». Ce qui manque encore est listé avec un bouton « Corriger » qui ramène à la question. L'aperçu présente le plan d'affaires simplifié : le porteur, le projet en une phrase, clients et marché, ce que je vends (tableau coût, prix, marge, ventes), comment je vais travailler, besoin de financement, chiffres clés, risques et solutions, calendrier, engagements ; chaque section a son lien « Corriger ». « Télécharger le brouillon (PDF) » produit un PDF marqué « BROUILLON ».",
        undefined,
        560,
      ),
      shot(
        "fp-30-assistant-engagements.png",
        "Engagements et finalisation",
        "Quatre engagements à cocher : informations sincères, projet en mon nom propre (pas de prête-nom), accepter l'étude de GCL et l'accompagnement de 24 mois, rendre compte à ma communauté. Rappel : « Votre plan sera étudié par GCL. Il peut être validé, à retravailler ou refusé. Aucun montant n'est garanti. » « Finaliser mon plan » n'est actif que lorsque rien ne manque et que tout est coché.",
        undefined,
        300,
      ),
      shot(
        "fp-31-assistant-plan-finalise.png",
        "Le plan finalisé",
        "Statut « Finalisé », version et date, référence du plan (empreinte des réponses et des calculs figés). « Télécharger mon plan (PDF) », « Partager » (sur téléphone), « Déposer mon projet » (ouvre « Soumettre mon projet » avec ce plan joint) et « Corriger mon plan (nouvelle version) » : le plan d'origine reste inchangé. Si GCL demande de retravailler le projet, ses remarques s'affichent ici, section par section.",
      ),
      shot("fp-32-plan-affaires-pdf.png", "Le plan d'affaires en PDF (première page)", "En-tête « Génération Contenu Local - Foi et Prospérité - Assistant plan d'affaires » avec la référence et la version, les sections du plan, puis la fiche financière et la trésorerie sur 24 mois aux pages suivantes. Le pied de page rappelle que le plan ne vaut pas validation et porte l'empreinte du plan.", undefined, 520),
    ],
  },

  // --- Chapitre : la communaute ------------------------------------------------------------------------------
  {
    key: "fp-communaute",
    title: "Foi et Prospérité : l'espace de la communauté",
    intro:
      "Chaque communauté partenaire a un compte « Foi et Prospérité » partagé entre plusieurs rôles : le responsable religieux (pasteur, prêtre, imam, ancien), l'Ambassadeur GCL (titulaire et suppléant au plus, après acceptation de sa charte : il valide les membres, gère le code et les annonces, mais ne signe jamais rien de financier), le référent local, le trésorier et le membre extérieur du comité de comptage. Le menu « Foi et Prospérité · Communauté » s'ouvre sur « Mes communautés », puis, pour la communauté choisie : Tableau de bord, Membres, Projets de mes fidèles, Collectes, Ressources, Compte.",
    blocks: [
      shot("fp-60-communaute-selecteur.png", "Mes communautés", "Les communautés où le compte a un rôle, avec la sous-entrée, la ville, le statut (seules les communautés actives reçoivent des projets) et les rôles. Un Ambassadeur dont la charte n'est pas acceptée est invité à le faire depuis l'onglet « Compte ».", undefined, 300),
      shot(
        "fp-61-communaute-tableau-de-bord.png",
        "Le tableau de bord de la communauté",
        "Prochains rendez-vous (mensuel, levée de fonds du trimestre, clôture des soumissions) ; Mes fidèles (inscrits déclarés, membres validés, présences à la dernière Session, répartition par département) ; Membres à valider (demandes en attente, en rouge si hors délai) ; Code de l'Église (à remettre aux fidèles, jamais affiché publiquement ; « Renouveler le code » pour le pasteur et l'Ambassadeur) ; Projets de mes fidèles par statut ; À présenter (fiches-projets PDF envoyées par GCL) ; Collectes ; Tranches ; Transparence (dernier rapport trimestriel) ; Entreprises créées ; Prix du Bon Berger (lecture seule) ; Ressources (guide du mois) ; numéro pour signaler un abus.",
        undefined,
        520,
      ),
      shot(
        "fp-62-communaute-membre-a-valider.png",
        "Membres : valider la qualité de membre",
        "Chaque fidèle qui dépose un projet avec le code demande la confirmation qu'il est membre : nom, projet, responsabilité, départements, année d'adhésion, jours restants sur les 5 jours (au-delà, la demande est signalée à GCL). Jamais de validation automatique ; un responsable ne valide pas sa propre demande. Plus bas : inscrits déclarés (non vérifiés), fidèles à relancer (projets en brouillon) et membres validés, avec la vérification de l'identité et le retrait motivé d'un membre (soumis à GCL s'il porte un projet en cours).",
        [
          "« J'atteste que cette personne est membre de notre communauté » : la demande est validée et le projet part à l'étude de GCL.",
          "« Conflit d'intérêts : je m'abstiens » : la décision revient à un autre responsable.",
          "Pour refuser, saisissez le motif (obligatoire) et cliquez sur « Refuser ».",
        ],
      ),
      shot("fp-63-communaute-membre-valide.png", "Après la validation", "La demande affiche « Membre validé » et le lien « Lettre de recommandation (PDF) » ; la fidèle rejoint la liste des membres validés.", undefined, 420),
      shot(
        "fp-72-collecte-pv-tresorier.png",
        "Collectes : PV, dons et présences",
        "Menu « Collectes ». GCL ne reçoit jamais l'argent : la plateforme enregistre les montants comptés et les dons déclarés sur le compte « Fonds des Bâtisseurs ». Le trésorier y saisit le PV de comptage, enregistre les dons Mobile Money ou virements, importe un relevé CSV de l'opérateur (date, référence de collecte, référence de l'opérateur, montant, devise, nom, contact, accord d'affichage) ; tous enregistrent les présences à la Session avec le code du QR du fidèle (un fidèle n'est compté qu'une fois par rendez-vous). « Dons enregistrés » (pasteur et trésorier seulement) donne le reçu PDF de chaque don.",
        undefined,
        520,
      ),
      shot(
        "fp-70-collecte-don.png",
        "Enregistrer un don",
        "Projet (par sa référence de collecte), canal, devise (USD ou CDF), montant, référence de l'opérateur (une même référence n'est enregistrée qu'une fois par projet), nom et téléphone du donateur (facultatifs, conservés chiffrés). Le nom n'est jamais affiché publiquement sans la case « J'accepte que mon nom soit affiché ».",
        undefined,
        320,
      ),
      shot(
        "fp-71-collecte-saisie-pv.png",
        "Saisir le PV de comptage",
        "Réservé au trésorier : choisir la levée de fonds, puis une ligne par projet présenté, en USD et en CDF. Un seul PV par levée et par communauté ; une fois verrouillé, il ne se corrige que par un PV rectificatif motivé.",
        ["Choisissez la levée de fonds, saisissez les montants comptés, cliquez sur « Enregistrer le PV », puis sur « Signer le PV »."],
        240,
      ),
      shot(
        "fp-73-collecte-pv-pasteur.png",
        "Les signatures du PV",
        "Le pasteur, le trésorier, le référent et le membre extérieur peuvent signer (l'Ambassadeur GCL jamais). Le PV se verrouille automatiquement à 3 signatures dont celle du membre extérieur (paramètre GCL). Une alerte part si les co-signatures tardent (48 heures par défaut). Le verrouillage met à jour le montant réuni : s'il atteint le montant cible, le projet est « Financé ».",
        undefined,
        200,
      ),
      shot("fp-74-compteur-pv-a-signer.png", "Le membre extérieur du comité de comptage", "Son tableau de bord ne montre que les PV qu'il doit encore signer, sans aucune autre donnée de la communauté.", ["Cliquez sur « Signer le PV »."]),
      shot("fp-76-collecte-pv-verrouille.png", "PV verrouillé", "« 3/3 signatures - PV verrouillé » : plus aucune modification possible.", undefined, 420),
      shot(
        "fp-77-tranche-deblocable.png",
        "Tranches : la première tranche déblocable",
        "Au financement, la tranche 1 devient « Déblocable ». Chaque tranche indique le projet, le montant, le bénéficiaire du paiement (par exemple le fournisseur des machines) et l'état des deux signatures. Les tranches suivantes ne deviennent déblocables qu'après l'attestation de leur jalon par GCL.",
        undefined,
        220,
      ),
      shot(
        "fp-78-tranche-double-signature.png",
        "Double signature et versement",
        "Le pasteur et le trésorier signent chacun (une même personne ne peut pas donner les deux signatures). « Marquer versée » n'apparaît qu'après les deux signatures. Le versement de la tranche 1 ouvre l'accompagnement de 24 mois ; les autres tranches ne sont versées que pendant l'accompagnement.",
        ["Pasteur : « Signer ».", "Trésorier : « Signer », puis « Marquer versée » une fois le paiement fait."],
        220,
      ),
      shot("fp-79-communaute-projets.png", "Projets de mes fidèles", "Chaque projet avec son statut, son porteur, sa référence de collecte, son montant cible et le montant réuni publié, et ses tranches. La fiche complète n'est visible qu'après l'envoi par GCL."),
      shot("fp-64-communaute-tableau-de-bord-apres.png", "Le tableau de bord après le financement", "Fiche à présenter, dons enregistrés par devise, PV en attente, tranches, et le guide du mois publié.", undefined, 520),
      shot("fp-66-communaute-ressources.png", "Ressources : le Kit Pasteur", "Le guide du mois (thème, textes, idée centrale, plan, illustration, appel à l'action, Session) et la bibliothèque du kit par catégorie (kit commun, modèles avec « PDF pré-rempli » au nom de la communauté, guides mensuels), avec « Partager sur WhatsApp ». Le nom du kit suit la tradition (Kit Pasteur, Kit de l'Imam, Kit Pasteur adventiste)."),
      shot(
        "fp-65-communaute-compte.png",
        "Compte de la communauté",
        "Rôles du compte (le pasteur les modifie, une ligne par personne : adresse;RÔLE), désignation de l'Ambassadeur GCL titulaire et suppléant parmi les membres validés dont l'identité est vérifiée (révocable à tout moment), rapports trimestriels à générer puis à afficher dans la communauté (« Confirmer l'affichage »), et journal des décisions avec le récapitulatif hebdomadaire de l'Ambassadeur.",
        undefined,
        520,
      ),
    ],
  },

  // --- Chapitre : equipe GCL et jury ----------------------------------------------------------------------------
  {
    key: "fp-gcl",
    title: "Foi et Prospérité : l'équipe GCL et le jury du Prix",
    intro:
      "L'équipe Foi et Prospérité de GCL (comptes à double authentification) vérifie et active les communautés, vérifie l'identité des fidèles, étudie gratuitement les projets, envoie les fiches-projets aux communautés, atteste les jalons de l'accompagnement, planifie les rendez-vous, publie le kit et traite les signalements. Menu « Foi et Prospérité · Équipe GCL » : Suivi-évaluation, Communautés, File d'étude, Accompagnement, Fidèles, Planning annuel, Kit Foi et Prospérité, Signalements, Prix du Bon Berger, Paramètres. Un validateur religieux désigné par GCL valide les guides du Vendredi ; le jury indépendant consulte le classement du Prix.",
    blocks: [
      shot("fp-40-gcl-tableau-de-bord.png", "Suivi-évaluation", "Indicateurs du TDR calculés à partir des données de la plateforme : fidèles inscrits, participants aux Sessions, projets soumis, validés, fiches envoyées, projets financés, jalons M12 attestés, projets matures ; tableau par sous-entrée (communautés actives, inscrits, soumis, validés, financés), part des femmes et des jeunes, export CSV."),
      shot(
        "fp-41-gcl-communautes.png",
        "Communautés : vérification et activation",
        "Liste filtrée par statut (en attente de vérification, active, suspendue, retirée) avec le code, les membres validés et inscrits. « Examiner » affiche les coordonnées, le compte « Fonds des Bâtisseurs », les contacts déclarés et les rôles. Après l'appel du responsable et le contrôle des pièces : « Activer » (la communauté reçoit son code et apparaît dans la liste publique), « Suspendre » ou « Retirer » (motif obligatoire).",
      ),
      shot(
        "fp-50-gcl-fideles-a-verifier.png",
        "Fidèles : vérifier l'identité (palier 2)",
        "Filtre « Identité à vérifier » ou « Identité vérifiée ». Après contrôle de la pièce d'identité, « Identité vérifiée » (ou « Annuler la vérification »). « Exporter » produit les données personnelles du fidèle, sur demande adressée à protection.donnees@generationcontenulocal.cd.",
      ),
      shot("fp-51-gcl-fideles-verifiee.png", "Identité vérifiée", "La fidèle apparaît dans le filtre « Identité vérifiée » avec la date de vérification.", undefined, 300),
      shot("fp-52-gcl-file-etude.png", "File d'étude des projets", "Projets filtrés par statut (soumis par défaut) : communauté, statut, date de soumission, trimestre visé. « J-10 » en rouge signale un projet soumis à moins de dix jours de sa levée de fonds.", undefined, 300),
      shot(
        "fp-53-gcl-projet-a-etudier.png",
        "Un projet à étudier",
        "Porteur et vérification de son identité, communauté, secteur, besoin estimé, plan d'affaires joint, description, marché, pièces ; « Statut et envoi » (passage en étude ou en structuration, abandon motivé) et l'historique des statuts ; tranches et jalons ; accompagnement ; messagerie avec le porteur.",
      ),
      shot(
        "fp-54-gcl-avis-validation.png",
        "L'avis écrit de GCL",
        "Viabilité, marché, conformité à la loi et constat d'absence de prête-nom (obligatoire pour valider). Décision « Validé » : montant cible, postes budgétaires et tranches (la première au financement, chaque suivante liée à un jalon M3 à M24, avec son bénéficiaire). Décision « À retravailler » : retour écrit motivé obligatoire, transmis au porteur et à son plan d'affaires.",
        ["Remplissez l'avis, choisissez la décision, cliquez sur « Enregistrer l'avis »."],
        420,
      ),
      shot("fp-55-gcl-projet-valide.png", "Projet validé", "Le projet est « Validé » ; « Fiche-projet (PDF) » et « Envoyer à l'Église » apparaissent.", undefined, 420),
      shot(
        "fp-56-gcl-projet-envoye.png",
        "Envoyer à l'Église",
        "« Envoyer à l'Église » (seulement pour un projet validé d'une communauté active qui n'a pas exclu son activité) attribue la référence de collecte (DCL-ville-initiales-trimestre-numéro) et le trimestre de la levée : la clôture des soumissions s'apprécie à la soumission et à l'envoi ; après la clôture, le projet passe au trimestre suivant. La communauté est prévenue.",
      ),
      shot("fp-57-fiche-projet-pdf.png", "La fiche-projet (PDF)", "Fiche remise à la communauté pour la levée de fonds : porteur, communauté, secteur, montant cible, référence de collecte, trimestre, projet, marché, tranches et jalons, rappel que GCL ne reçoit pas l'argent, et QR code vers la page publique du projet.", undefined, 480),
      shot(
        "fp-59-gcl-tranches-jalons.png",
        "Attester les jalons",
        "Pendant l'accompagnement, chaque jalon (M3 entreprise formalisée, M6 activité démarrée, M12 diagnostic IVP-MPME classe A ou B et Attestation GCL, M18 premier marché chez un donneur d'ordres, M24 bilan de maturité) s'atteste avec un commentaire sur les pièces vérifiées ; M12 exige l'identifiant de l'Attestation GCL. L'attestation rend déblocable la tranche liée.",
        undefined,
        480,
      ),
      shot("fp-58-gcl-accompagnement.png", "Suivi de l'accompagnement", "Projets en accompagnement : prochain jalon, échéance, retard en jours et mentor (attribué depuis la page du projet). La page du projet permet aussi de déclarer les emplois par trimestre et de cocher les conditions de maturité.", undefined, 300),
      shot(
        "fp-42-gcl-calendrier.png",
        "Planning annuel",
        "Par sous-entrée et par année : « Planifier un rendez-vous » (mois, rendez-vous mensuel ou levée de fonds, communauté hôte, thème, mois du cycle ; la date est calculée : dernier jour de culte du mois selon la tradition ; une levée de fonds n'a lieu qu'en mars, juin, septembre ou décembre) et « Calendrier des thèmes » (mois civil vers mois du cycle : toutes les communautés d'une tradition traitent le même thème le même mois).",
      ),
      shot("fp-43-gcl-kit-nouvelle-ressource.png", "Kit : nouvelle ressource", "Code, catégorie (kit commun, modèle, guide mensuel), tradition, mois du cycle, titre, textes ou références, idée centrale, thème de la Session et contenu en Markdown découpé par intertitres (Textes, Idée centrale, Plan, Illustration, Appel à l'action, Session ; pour le Sabbat : Pendant le sabbat, Après le sabbat). Le contenu est chargé ici, jamais codé en dur.", undefined, 520),
      shot(
        "fp-44-gcl-kit.png",
        "Bibliothèque du Kit Foi et Prospérité",
        "Filtres par statut, catégorie et tradition ; statistiques d'usage (consultations, téléchargements, partages WhatsApp). Cycle de vie : Brouillon, « À valider », « Valider », « Archiver » ; modifier une ressource validée crée une nouvelle version. Les guides du Vendredi restent « à valider » jusqu'à la validation religieuse, donnée par le validateur religieux désigné (son nom et la date sont enregistrés).",
      ),
      shot("fp-47-gcl-signalements.png", "Signalements et retraits", "Les signalements « Signaler un abus » (référence, nature, objet, description, contact) avec leur statut (ouvert, en traitement, clos), et les retraits de membres portant un projet en cours, à appliquer ou rejeter par GCL."),
      shot(
        "fp-45-gcl-prix-bon-berger.png",
        "Prix du Bon Berger du Contenu Local",
        "Classement par sous-entrée, calculé uniquement à partir des données de la plateforme (aucune saisie manuelle du score), selon la règle de l'édition (fidèles inscrits et validés, ou entreprises créées) et la date d'arrêt des chiffres, avec les critères de départage. L'équipe enregistre le résultat d'un sondage de contrôle (échantillon, non confirmés) : au-delà du seuil (10 % par défaut), la communauté est écartée.",
      ),
      shot(
        "fp-46-gcl-parametres.png",
        "Paramètres du module",
        "Points ouverts du pack, modifiables sans redéploiement : clôture des soumissions (21 jours avant la levée), publication du montant réuni (7 jours après), délai de co-signature d'un PV, envoi des fiches, délai de validation des membres (5 jours) et relance, nombre d'Ambassadeurs, essais de code et blocage, signatures minimales d'un PV (3), âge d'un porteur « jeune » (35 ans), options en attente (prise de participation, abondement), horaire du Sabbat, nom du Prix, devise affichée, conditions de maturité. Chaque champ indique s'il garde la valeur par défaut du pack.",
        undefined,
        520,
      ),
      shot("fp-80-jury-prix.png", "L'espace du jury indépendant", "Compte jury.dcl@gcl.demo.cd : menu « Classement du Prix », en lecture seule ; même classement que l'équipe GCL, sans le formulaire de sondage. Depuis le 13 novembre 2026, un second menu, « Témoignages des fidèles », s'y ajoute (capture suivante)."),
      shot(
        "l13-20-jury-temoignages.png",
        "Témoignages des fidèles, lus par le Comité du Prix",
        "/foi-et-prosperite/jury/temoignages, réservé au Comité du Prix (jury, responsable GCL du module, administration) : par communauté, le responsable désigné, le nombre de désignations et de fidèles confirmés, puis chaque témoignage (les trois réponses), sans l'identité de son auteur. Un filtre par volet ; chaque lecture est journalisée. Données de démonstration (Paroisse de démonstration Saint-Paul).",
        undefined,
        560,
      ),
    ],
  },
];
