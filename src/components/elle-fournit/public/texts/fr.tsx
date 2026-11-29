import type { EfTexts } from "./types";

/**
 * Français : texte EXACT des annexes A (page « Elle Fournit », blocs 1 à 10) et B (onglet « Devenir partenaire »,
 * blocs 1 à 7) de la note GCL-SITE-2026-11-EF, listes de l'annexe C (C.2 Engagements, C.3 composantes de l'Indice) et
 * chapitre 7 (classes). Valeurs de l'Indice reprises du classeur GCL-EF-CL-2026-01 (version 1.0, onglet Paramètres,
 * validé le 18 novembre 2026).
 */
export const FR: EfTexts = {
  langName: "Français",
  switchLabel: "Langue de la page",
  colon: " : ",
  projectOf: "Un projet de Génération Contenu Local",
  tabsLabel: "Rubrique Elle Fournit",
  tabs: {
    accueil: "Elle Fournit",
    partenaires: "Devenir partenaire",
    acheteurs: "Acheteurs",
    indice: "Indice Genre",
  },
  meta: {
    accueil: {
      title: "Elle Fournit : femmes au cœur des chaînes d'approvisionnement",
      description:
        "Elle Fournit accompagne les entreprises de femmes pendant un an, du premier diagnostic jusqu'aux premiers contrats. Candidatures du 20 novembre 2026 au 5 février 2027, uniquement en ligne.",
    },
    partenaires: {
      title: "Devenir partenaire d'Elle Fournit 2027",
      description:
        "Investissez dans les femmes qui fournissent l'économie congolaise : partenaire officiel, partenaire d'une activité, pavillon au Bootcamp, partenaire en nature ou partenaire média.",
    },
    acheteurs: {
      title: "Acheteurs : signez les Engagements Elle Fournit",
      description:
        "Entreprise privée ou publique, ouvrez vos achats aux entreprises de femmes. Vous choisissez vous-même vos engagements parmi les neuf Engagements Elle Fournit.",
    },
    indice: {
      title: "L'Indice Genre du Contenu Local",
      description:
        "Chaque année, l'Indice mesure la place que chaque entreprise, publique ou privée, fait aux femmes. Une note sur 100 et une classe, de A à D. Première édition publique le 30 juin 2028.",
    },
  },
  buttons: {
    candidature: "Je dépose ma candidature",
    acheteur: "Je suis acheteur",
    acheteurParticiper: "Je suis acheteur, je veux participer",
    partenaire: "Je deviens partenaire",
    envoyer: "Envoyer ma demande",
    indice: "La méthode de l'Indice",
    agenda: "Le programme du Bootcamp",
    whatsapp: "WhatsApp",
    whatsappAria: "Écrire sur WhatsApp au +243 829 990 005",
    retour: "Elle Fournit",
    partenaires: "Devenir partenaire",
  },
  countdown: {
    title: "Clôture des candidatures dans",
    deadline: "Le vendredi 5 février 2027 à 23 h 59, heure de Kinshasa.",
    closed:
      "Les candidatures sont closes depuis le vendredi 5 février 2027 à 23 h 59, heure de Kinshasa.",
    days: (n) => (n > 1 ? "jours" : "jour"),
    hours: (n) => (n > 1 ? "heures" : "heure"),
    minutes: (n) => (n > 1 ? "minutes" : "minute"),
    sentence: (d, h, m) =>
      `Clôture des candidatures dans ${d} ${d > 1 ? "jours" : "jour"}, ${h} ${h > 1 ? "heures" : "heure"} et ${m} ${m > 1 ? "minutes" : "minute"}.`,
  },
  organisedWith: (armp) =>
    armp
      ? "Le Bootcamp Elle Fournit 2027 est organisé avec l'ARSP et l'ARMP."
      : "Le Bootcamp Elle Fournit 2027 est organisé avec l'ARSP.",
  home: {
    title: "Elle Fournit",
    lead: "Femmes au cœur des chaînes d'approvisionnement, pour une participation inclusive, équitable et responsable",
    introTitle:
      "La femme n'est pas seulement bénéficiaire de l'économie : elle en est fournisseur.",
    intro: [
      "La loi sur le contenu local ouvre aux entreprises congolaises les marchés des grandes entreprises et des acheteurs publics. Elle Fournit veut que les femmes en prennent toute leur part.",
      "Dans le monde, les femmes possèdent une entreprise sur trois, mais leurs entreprises remportent à peine 1 % des achats des grandes entreprises et des États. Au Congo, nous voulons changer cela.",
      "Elle Fournit accompagne les entreprises de femmes pendant un an, du premier diagnostic jusqu'aux premiers contrats.",
    ],
    parcoursTitle: "Votre parcours en huit étapes",
    parcours: [
      {
        title: "Candidature et diagnostic.",
        text: "Nous évaluons votre entreprise et nous fixons ensemble votre plan d'action.",
      },
      {
        title: "Clinique de conformité.",
        text: "Nous vous aidons à obtenir les documents exigés par les acheteurs : registre du commerce, numéro d'impôt, CNSS, attestation de l'ARSP, quitus fiscal.",
      },
      {
        title: "Académie Elle Fournit.",
        text: "Des formations courtes et pratiques : qualité, hygiène et sécurité, réponse aux appels d'offres, prix de revient, trésorerie, numérique.",
      },
      {
        title: "Mentorat.",
        text: "Une femme cadre des achats ou des opérations d'une grande entreprise vous accompagne.",
      },
      {
        title: "Groupements de fournisseuses.",
        text: "Vous vous associez à d'autres entreprises pour atteindre les volumes demandés par les acheteurs.",
      },
      {
        title: "Financement.",
        text: "Nous vous mettons en relation avec les banques et les fonds de garantie, puis avec notre service Cash-Flow Direct dès le 31 décembre 2027.",
      },
      {
        title: "Rencontres d'affaires.",
        text: "Le Bootcamp chaque année en mars, des rencontres d'acheteurs chaque trimestre, et votre fiche dans le répertoire des fournisseuses Elle Fournit.",
      },
      {
        title: "Premiers contrats.",
        text: "Nous vous suivons pendant l'exécution de vos commandes.",
      },
    ],
    whoTitle: "Qui peut participer ?",
    categories: [
      {
        title: "Catégorie A : les entreprises de femmes.",
        text: "Entreprises de droit congolais détenues à au moins 51 % par une ou plusieurs femmes, qui les dirigent, les contrôlent et en sont indépendantes. Les coopératives de femmes, y compris celles de l'exploitation minière artisanale, sont les bienvenues.",
      },
      {
        title: "Catégorie B : les jeunes entrepreneures.",
        text: "Femmes de 18 à 35 ans qui portent une entreprise ou un projet d'entreprise de fourniture ou de sous-traitance.",
      },
    ],
    whoText: [
      "La moitié des places revient à chaque catégorie. Nous portons une attention particulière aux femmes des communautés qui vivent près des sites miniers et industriels, aux femmes autochtones, aux femmes vivant avec un handicap et aux femmes des zones rurales.",
      "Participation gratuite pour les entreprises sélectionnées.",
    ],
    bootcampTitle: "Bootcamp Elle Fournit 2027",
    bootcampSites: [
      "Kolwezi (Lualaba) : du 8 au 12 mars 2027",
      "Kinshasa : du 29 au 31 mars 2027",
    ],
    bootcampText: [
      "Ateliers pour les acheteurs, ateliers pour les fournisseuses, rencontres d'affaires et signature des Engagements Elle Fournit.",
      "Candidatures : du 20 novembre 2026 au 5 février 2027, uniquement en ligne.",
      "Les frais de transport et d'hébergement des candidates venant d'autres provinces sont à leur charge.",
    ],
    buyersTitle: "Vous êtes acheteur ? Signez les Engagements Elle Fournit",
    buyersIntro:
      "Entreprise privée ou publique, ouvrez vos achats aux entreprises de femmes. Vous choisissez vous-même vos engagements parmi les suivants :",
    engagements: [
      "fixer un objectif d'achats auprès d'entreprises de femmes ;",
      "réserver une part de vos achats aux femmes des communautés voisines de vos sites ;",
      "découper certains marchés en lots accessibles aux petites entreprises ;",
      "payer vos fournisseuses rapidement ;",
      "proposer des mentores parmi vos cadres ;",
      "former les femmes et leur transmettre vos savoir-faire ;",
      "exiger qu'aucun enfant ne travaille chez vos fournisseurs ;",
      "garantir la sécurité des femmes sur vos sites ;",
      "participer à l'Indice Genre du Contenu Local ;",
    ],
    buyersInvitation: "Les acheteurs participent au Bootcamp sur invitation.",
    indexTitle: "L'Indice Genre du Contenu Local",
    indexIntro:
      "Chaque année, l'Indice mesure la place que chaque entreprise, publique ou privée, fait aux femmes dans :",
    indexItems: [
      "ses achats, dans tous les secteurs ;",
      "ses achats auprès des femmes qui vivent près de ses sites ;",
      "ses emplois, y compris aux postes d'encadrement ;",
      "le transfert de technologies et de compétences ;",
      "ses pratiques : délais de paiement, sécurité des femmes, absence de travail des enfants chez ses fournisseurs.",
    ],
    indexText:
      "Chaque entreprise reçoit une note sur 100 et une classe, de A à D. Une entreprise chez qui l'on constate du travail des enfants, sans correction, est classée D.",
    indexFirst:
      "Première édition publique : le 30 juin 2028, au Local Content Share Award, à Kinshasa.",
    oursTitle: "Nos engagements",
    ours: [
      {
        title: "Zéro travail des enfants.",
        text: "Chaque participante s'engage à ne jamais faire travailler d'enfants.",
      },
      {
        title: "La sécurité des femmes.",
        text: "Équipements adaptés, sanitaires séparés, tolérance zéro pour le harcèlement.",
      },
      { title: "L'écoute.", text: "" },
      {
        title: "La transparence.",
        text: "Nos résultats sont publiés chaque année.",
      },
    ],
    ecouteItem: (phone) => (
      <>
        Les participantes ont accès gratuitement à la cellule d&apos;écoute du
        Programme : psychologues, assistants sociaux et conseillers spirituels,
        au {phone} sur WhatsApp, 24 h sur 24, en toute confidentialité.
      </>
    ),
    faqTitle: "Questions fréquentes",
    faq: [
      {
        q: "La participation est-elle payante ?",
        a: "Non, elle est gratuite pour les entreprises sélectionnées.",
      },
      {
        q: "Mon entreprise n'a pas encore tous ses documents. Puis-je postuler ?",
        a: "Oui. La clinique de conformité vous aide à les obtenir pendant le parcours.",
      },
      {
        q: "Je n'ai qu'un projet d'entreprise. Puis-je participer ?",
        a: "Oui, si vous avez entre 18 et 35 ans (catégorie B).",
      },
      {
        q: "Comment postuler ?",
        a: "Uniquement en ligne, sur cette plateforme, avant le 5 février 2027.",
      },
    ],
    contactTitle: "Nous contacter",
    contactPhone: "Téléphone et WhatsApp",
    contactSocial: "Réseaux sociaux",
    contactEcoute: "Cellule d'écoute (santé mentale, gratuit et confidentiel)",
    contactEcouteValue: (phone) => <>{phone}, sur WhatsApp, 24 h sur 24</>,
  },
  partners: {
    title: "Devenir partenaire d'Elle Fournit 2027",
    lead: "Investissez dans les femmes qui fournissent l'économie congolaise",
    intro:
      "Elle Fournit 2027 prépare les entreprises de femmes à devenir fournisseurs des grandes entreprises et des acheteurs publics, dans le cadre de la loi sur le contenu local. En devenant partenaire ou sponsor, vous contribuez à une participation inclusive, équitable et responsable des femmes aux chaînes d'approvisionnement, et vous associez votre nom à un projet mesurable et transparent.",
    whyTitle: "Pourquoi nous rejoindre ?",
    why: [
      {
        title: "Un impact concret et mesuré.",
        text: "Des contrats gagnés par des entreprises de femmes, des emplois créés, des compétences transmises, publiés chaque année.",
      },
      {
        title: "Un accès direct à des fournisseuses qualifiées.",
        text: "Vous rencontrez des entreprises de femmes préparées, en règle et prêtes à livrer.",
      },
      {
        title: "Votre conformité renforcée.",
        text: "Vous répondez aux attentes de vos clients et de vos investisseurs sur la responsabilité de vos chaînes d'approvisionnement et sur la loi sur le contenu local.",
      },
      {
        title: "Une visibilité nationale et internationale.",
        text: "Le Bootcamp à Kolwezi et à Kinshasa, des supports en français, en anglais et en chinois, le Local Content Share Award 2028.",
      },
    ],
    formulasTitle: "Les formules de partenariat",
    formulas: [
      {
        title: "Partenaire officiel d'Elle Fournit 2027.",
        text: "Vous soutenez l'ensemble du projet pendant toute l'année. Contreparties : logo sur tous les supports, prise de parole aux cérémonies d'ouverture, pavillon au Bootcamp, place au comité de pilotage, rapport annuel détaillé.",
      },
      {
        title: "Partenaire d'une activité.",
        text: "Vous choisissez l'activité que vous soutenez et vous lui donnez votre nom : Clinique de conformité, Académie Elle Fournit, programme de mentorat, fonds de transport des candidates venant des provinces, Indice Genre du Contenu Local, Prix Elle Fournit. Contreparties : votre nom associé à l'activité, visibilité sur ses supports, rapport sur ses résultats.",
      },
      {
        title: "Pavillon partenaire au Bootcamp.",
        text: "Vous disposez d'un espace où vos responsables des achats reçoivent les fournisseuses et présentent vos engagements en faveur des femmes. Contreparties : rencontres d'affaires dédiées, accès au répertoire des fournisseuses Elle Fournit.",
      },
      {
        title: "Partenaire en nature.",
        text: "Salles, transport, hébergement, connectivité, équipements, formateurs ou couverture médiatique. Contreparties : mention comme partenaire et visibilité proportionnée à votre apport.",
      },
      {
        title: "Partenaire média.",
        text: "Vous relayez l'appel à candidatures, le Bootcamp et les résultats de l'Indice.",
      },
    ],
    formulasNote:
      "Le dossier de partenariat, avec le détail des formules et des contreparties, vous est envoyé sur demande.",
    commitmentsTitle: "Nos engagements envers nos partenaires",
    commitments: [
      {
        title: "Transparence.",
        text: "Vous recevez un compte rendu de l'utilisation de votre contribution et des résultats obtenus, et vous les suivez depuis votre espace partenaire.",
      },
      {
        title: "Indépendance.",
        text: "Les partenaires n'interviennent pas dans la sélection des participantes ni dans le calcul de l'Indice Genre.",
      },
      {
        title: "Validation.",
        text: "Votre nom et votre logo ne sont publiés qu'après la confirmation écrite de votre partenariat.",
      },
      {
        title: "Valeurs partagées.",
        text: "Aucun travail des enfants, sécurité et dignité des femmes, achats responsables.",
      },
    ],
    whoTitle: "Qui peut devenir partenaire ?",
    who: "Entreprises privées (mines, énergie, télécommunications, banques, BTP, agro-industrie, commerce, hôtellerie) ; entreprises et établissements publics ; partenaires techniques et financiers et institutions internationales ; fondations, ambassades et chambres de commerce ; médias et organisations de la société civile.",
    howTitle: "Comment devenir partenaire ?",
    how: [
      "Remplissez le formulaire ci-dessous.",
      "Notre équipe vous contacte sous sept jours et vous envoie le dossier de partenariat.",
      "Nous choisissons ensemble la formule qui vous convient.",
      "Nous signons une convention de partenariat.",
    ],
    formTitle: "Formulaire et contact",
  },
  buyers: {
    title: "Vous êtes acheteur ? Signez les Engagements Elle Fournit",
    lead: "Entreprise privée ou publique, ouvrez vos achats aux entreprises de femmes. Vous choisissez vous-même vos engagements parmi les suivants :",
    engagementsTitle: "Les neuf Engagements Elle Fournit",
    engagements: [
      "Fixer un objectif d'achats auprès d'entreprises de femmes",
      "Réserver une part de vos achats aux femmes des communautés voisines de vos sites",
      "Découper certains marchés en lots accessibles aux petites entreprises",
      "Payer vos fournisseuses rapidement",
      "Proposer des mentores parmi vos cadres",
      "Former les femmes et leur transmettre vos savoir-faire",
      "Exiger qu'aucun enfant ne travaille chez vos fournisseurs",
      "Garantir la sécurité des femmes sur vos sites",
      "Participer à l'Indice Genre du Contenu Local",
    ],
    formTitle: "Je suis acheteur, je veux participer",
    formIntro:
      "Indiquez-nous votre organisation et vos coordonnées : notre équipe vous contacte.",
  },
  index: {
    title: "L'Indice Genre du Contenu Local",
    lead: "Chaque année, l'Indice mesure la place que chaque entreprise, publique ou privée, fait aux femmes dans :",
    componentsTitle: "Les huit composantes de l'Indice",
    componentsHeaders: ["Composante", "Points", "Ce qui est mesuré"],
    components: [
      {
        name: "1. Achats auprès d'entreprises de femmes",
        points: 25,
        measure:
          "Part des achats de l'année auprès d'entreprises de femmes ; note maximale à partir de 20 % des achats.",
      },
      {
        name: "2. Femmes des communautés riveraines",
        points: 15,
        measure:
          "Part des achats auprès de femmes riveraines (cible : 5 %) et nombre de fournisseuses riveraines (cible : 10).",
      },
      {
        name: "3. Diversité sectorielle",
        points: 10,
        measure:
          "Nombre de catégories d'achats, sur 11, comptant au moins une fournisseuse (cible : 8).",
      },
      {
        name: "4. Fournisseuses actives",
        points: 10,
        measure:
          "Nombre de fournisseuses actives (cible : 30) et de nouvelles fournisseuses dans l'année (cible : 10).",
      },
      {
        name: "5. Emploi des femmes",
        points: 10,
        measure:
          "Part des femmes dans les emplois congolais (cible : 40 %) et dans l'encadrement (cible : 30 %) ; part des femmes riveraines dans les recrutements locaux (cible : 30 %).",
      },
      {
        name: "6. Transfert de technologies et de compétences",
        points: 10,
        measure:
          "Femmes ayant suivi une formation technique ou certifiante (cible : 50), ingénieures ou techniciennes formées pour acquérir une technologie (cible : 5), transferts de savoir-faire, de licences ou d'équipements vers des entreprises de femmes (cible : 2), stages et apprentissages offerts à des femmes (cible : 20).",
      },
      {
        name: "7. Pratiques d'achat inclusives et responsables",
        points: 10,
        measure:
          "Délai moyen de paiement des fournisseuses de 30 jours au plus, marchés découpés en lots, mentorat et accompagnement technique des fournisseuses, clauses et contrôles contre le travail des enfants, équipements de protection adaptés aux femmes, sanitaires séparés et politique écrite contre le harcèlement.",
      },
      {
        name: "8. Transparence",
        points: 10,
        measure: "Déclaration complète et pièces justificatives jointes.",
      },
    ],
    total: "Total",
    classesTitle: "Une note sur 100 et une classe, de A à D",
    classesHeaders: ["Classe", "Score sur 100"],
    classes: [
      ["A", "75 et plus"],
      ["B", "60 à moins de 75"],
      ["C", "40 à moins de 60"],
      ["D", "Moins de 40"],
    ],
    classesNote:
      "Chaque entreprise reçoit une note sur 100 et une classe, de A à D. Le calcul est assuré par la cellule de mesure de Génération Contenu Local, distincte de l'équipe d'accompagnement ; les partenaires n'interviennent pas dans le calcul de l'Indice Genre.",
    ruleTitle: "Règle éliminatoire",
    rule: "Un cas avéré de travail des enfants chez l'entreprise ou ses fournisseurs directs, non corrigé, entraîne le classement en classe D, quel que soit le score.",
    publicationTitle: "Publication",
    publication: [
      "Seules les classes A et B sont publiées. Les classes C et D sont communiquées à l'entreprise seule, avec des recommandations.",
      "Première édition publique : le 30 juin 2028, au Local Content Share Award, à Kinshasa.",
    ],
    source:
      "Pondérations, cibles et seuils validés le 18 novembre 2026 (classeur GCL-EF-CL-2026-01, version 1.0).",
  },
  form: {
    legend: "Vos coordonnées",
    organization: "Organisation",
    sector: "Secteur",
    sectorHelp:
      "Par exemple : mines, énergie, banque, télécommunications, agro-industrie.",
    organizationType: "Type d'organisation",
    organizationTypes: {
      PRIVEE: "Entreprise privée",
      PUBLIQUE: "Entreprise ou établissement public",
      PTF: "Partenaire technique et financier ou institution internationale",
      FONDATION: "Fondation, ambassade ou chambre de commerce",
      MEDIA: "Média",
      SOCIETE_CIVILE: "Organisation de la société civile",
    },
    contactName: "Nom du contact",
    contactFunction: "Fonction",
    phone: "Téléphone",
    whatsapp: "WhatsApp",
    email: "Courriel",
    formula: "Formule envisagée",
    formulas: {
      OFFICIEL: "Partenaire officiel d'Elle Fournit 2027",
      ACTIVITE: "Partenaire d'une activité (à préciser)",
      PAVILLON_KOLWEZI: "Pavillon partenaire au Bootcamp de Kolwezi",
      PAVILLON_KINSHASA: "Pavillon partenaire au Bootcamp de Kinshasa",
      EN_NATURE: "Partenaire en nature",
      MEDIA: "Partenaire média",
      A_DISCUTER: "À discuter",
    },
    activity: "Activité soutenue",
    activities: {
      CLINIQUE: "Clinique de conformité",
      ACADEMIE: "Académie Elle Fournit",
      MENTORAT: "Programme de mentorat",
      FONDS_TRANSPORT: "Fonds de transport des candidates venant des provinces",
      INDICE: "Indice Genre du Contenu Local",
      PRIX: "Prix Elle Fournit",
    },
    message: "Message",
    consent: (link) => (
      <>J&apos;accepte la {link("Politique de confidentialité")}</>
    ),
    optional: " (facultatif)",
    choose: "Choisir…",
    honeypot: "Ne pas remplir ce champ",
    errors: {
      required: "Ce champ est obligatoire.",
      tooShort: (n) => `${n} caractères au moins.`,
      tooLong: (n) => `${n} caractères au plus.`,
      html: "Le texte ne doit contenir aucune balise HTML.",
      email: "Adresse de courriel invalide.",
      phone: "Numéro de téléphone invalide.",
      choose: "Faites un choix.",
      consent: "Vous devez accepter la Politique de confidentialité.",
      summaryOne: "Un champ est à corriger.",
      summaryMany: (n) => `${n} champs sont à corriger.`,
      network:
        "La connexion a échoué. Vos réponses sont conservées : vérifiez votre connexion puis cliquez de nouveau sur le bouton.",
      altcha:
        "La vérification anti-robot n'a pas abouti. Vérifiez votre connexion puis réessayez.",
      tooMany:
        "Trop d'envois depuis votre connexion. Patientez quelques minutes puis réessayez.",
      rejected:
        "Certaines informations n'ont pas été acceptées. Vérifiez le formulaire puis réessayez.",
      server:
        "Le service est momentanément indisponible. Vos réponses sont conservées : réessayez dans un instant.",
    },
    successTitle: "Votre demande a bien été envoyée",
    successPartner:
      "Notre équipe vous contacte sous sept jours et vous envoie le dossier de partenariat.",
    successBuyer:
      "Notre équipe vous contacte. Les acheteurs participent au Bootcamp sur invitation.",
    reference: "Référence",
    chars: (n, max) => `${n} / ${max} caractères`,
  },
};
