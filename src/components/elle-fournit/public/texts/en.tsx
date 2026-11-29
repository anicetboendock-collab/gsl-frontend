import type { EfTexts } from "./types";

/**
 * English: faithful translation of annexes A and B of note GCL-SITE-2026-11-EF (no additions). Terms already printed
 * on the trilingual poster (Affiche_Elle_Fournit_2027_trilingue_A3_v2) are reused: tagline, "SheSupplies Bootcamp",
 * "Buyers: by invitation", "Free for selected businesses", "Listening line".
 */
export const EN: EfTexts = {
  langName: "English",
  switchLabel: "Page language",
  colon: ": ",
  projectOf: "A Génération Contenu Local project",
  tabsLabel: "Elle Fournit section",
  tabs: {
    accueil: "Elle Fournit",
    partenaires: "Become a partner",
    acheteurs: "Buyers",
    indice: "Gender Index",
  },
  meta: {
    accueil: {
      title: "Elle Fournit (SheSupplies): women at the heart of supply chains",
      description:
        "Elle Fournit supports women-led businesses for one year, from the first diagnostic to the first contracts. Applications from 20 November 2026 to 5 February 2027, online only.",
    },
    partenaires: {
      title: "Become a partner of Elle Fournit 2027",
      description:
        "Invest in the women who supply the Congolese economy: official partner, activity partner, partner pavilion at the Bootcamp, in-kind partner or media partner.",
    },
    acheteurs: {
      title: "Buyers: sign the Elle Fournit Commitments",
      description:
        "Private or public company, open your procurement to women-led businesses. You choose your own commitments from the nine Elle Fournit Commitments.",
    },
    indice: {
      title: "The Local Content Gender Index",
      description:
        "Every year, the Index measures the place each company, public or private, gives to women. A score out of 100 and a class from A to D. First public edition on 30 June 2028.",
    },
  },
  buttons: {
    candidature: "I am applying",
    acheteur: "I am a buyer",
    acheteurParticiper: "I am a buyer and I want to take part",
    partenaire: "I want to become a partner",
    envoyer: "Send my request",
    indice: "How the Index works",
    agenda: "The Bootcamp programme",
    whatsapp: "WhatsApp",
    whatsappAria: "Write on WhatsApp to +243 829 990 005",
    retour: "Elle Fournit",
    partenaires: "Become a partner",
  },
  countdown: {
    title: "Applications close in",
    deadline: "Friday 5 February 2027 at 11:59 pm, Kinshasa time.",
    closed:
      "Applications closed on Friday 5 February 2027 at 11:59 pm, Kinshasa time.",
    days: (n) => (n === 1 ? "day" : "days"),
    hours: (n) => (n === 1 ? "hour" : "hours"),
    minutes: (n) => (n === 1 ? "minute" : "minutes"),
    sentence: (d, h, m) =>
      `Applications close in ${d} ${d === 1 ? "day" : "days"}, ${h} ${h === 1 ? "hour" : "hours"} and ${m} ${m === 1 ? "minute" : "minutes"}.`,
  },
  organisedWith: (armp) =>
    armp
      ? "The Elle Fournit 2027 Bootcamp is organised with the ARSP (Authority for the Regulation of Subcontracting in the Private Sector) and the ARMP (Public Procurement Regulatory Authority)."
      : "The Elle Fournit 2027 Bootcamp is organised with the ARSP (Authority for the Regulation of Subcontracting in the Private Sector).",
  home: {
    title: "Elle Fournit",
    lead: "Women at the heart of supply chains, for inclusive, equitable and responsible participation",
    introTitle:
      "Women are not only beneficiaries of the economy: they are its suppliers.",
    intro: [
      "The local content law opens the markets of large companies and public buyers to Congolese businesses. Elle Fournit wants women to take their full share of them.",
      "Worldwide, women own one business in three, yet their businesses win barely 1% of the purchases made by large companies and governments. In the Congo, we want to change that.",
      "Elle Fournit supports women-led businesses for one year, from the first diagnostic to the first contracts.",
    ],
    parcoursTitle: "Your journey in eight steps",
    parcours: [
      {
        title: "Application and diagnostic.",
        text: "We assess your business and together we set your action plan.",
      },
      {
        title: "Compliance clinic.",
        text: "We help you obtain the documents buyers require: trade register, tax number, CNSS (social security), ARSP certificate, tax clearance certificate.",
      },
      {
        title: "Elle Fournit Academy.",
        text: "Short, practical training: quality, health and safety, responding to calls for tenders, cost price, cash management, digital tools.",
      },
      {
        title: "Mentoring.",
        text: "A woman manager from the procurement or operations team of a large company supports you.",
      },
      {
        title: "Supplier groups.",
        text: "You team up with other businesses to reach the volumes buyers ask for.",
      },
      {
        title: "Financing.",
        text: "We put you in touch with banks and guarantee funds, then with our Cash-Flow Direct service from 31 December 2027.",
      },
      {
        title: "Business meetings.",
        text: "The Bootcamp every year in March, buyer meetings every quarter, and your profile in the Elle Fournit directory of women suppliers.",
      },
      {
        title: "First contracts.",
        text: "We support you while you deliver your orders.",
      },
    ],
    whoTitle: "Who can take part?",
    categories: [
      {
        title: "Category A: women-led businesses.",
        text: "Businesses incorporated under Congolese law, at least 51% owned by one or more women who manage and control them and are independent. Women's cooperatives, including those in artisanal mining, are welcome.",
      },
      {
        title: "Category B: young women entrepreneurs.",
        text: "Women aged 18 to 35 who run a supply or subcontracting business or a business project.",
      },
    ],
    whoText: [
      "Half of the places go to each category. We pay particular attention to women from communities living near mining and industrial sites, indigenous women, women living with a disability and women from rural areas.",
      "Free for selected businesses.",
    ],
    bootcampTitle: "Elle Fournit 2027 Bootcamp (SheSupplies Bootcamp)",
    bootcampSites: [
      "Kolwezi (Lualaba): 8 to 12 March 2027",
      "Kinshasa: 29 to 31 March 2027",
    ],
    bootcampText: [
      "Workshops for buyers, workshops for women suppliers, business meetings and signing of the Elle Fournit Commitments.",
      "Applications: from 20 November 2026 to 5 February 2027, online only.",
      "Travel and accommodation costs for applicants coming from other provinces are at their own expense.",
    ],
    buyersTitle: "Are you a buyer? Sign the Elle Fournit Commitments",
    buyersIntro:
      "Private or public company, open your procurement to women-led businesses. You choose your own commitments from the following:",
    engagements: [
      "set a target for purchases from women-led businesses;",
      "reserve a share of your purchases for women from the communities near your sites;",
      "split some contracts into lots that small businesses can bid for;",
      "pay your women suppliers promptly;",
      "offer mentors from among your managers;",
      "train women and pass on your know-how to them;",
      "require that no child works for your suppliers;",
      "guarantee the safety of women on your sites;",
      "take part in the Local Content Gender Index;",
    ],
    buyersInvitation: "Buyers take part in the Bootcamp by invitation.",
    indexTitle: "The Local Content Gender Index",
    indexIntro:
      "Every year, the Index measures the place each company, public or private, gives to women in:",
    indexItems: [
      "its purchases, in all sectors;",
      "its purchases from women living near its sites;",
      "its jobs, including management positions;",
      "the transfer of technology and skills;",
      "its practices: payment times, women's safety, no child labour at its suppliers.",
    ],
    indexText:
      "Each company receives a score out of 100 and a class from A to D. A company where child labour is found and not corrected is placed in class D.",
    indexFirst:
      "First public edition: 30 June 2028, at the Local Content Share Award, in Kinshasa.",
    oursTitle: "Our commitments",
    ours: [
      {
        title: "Zero child labour.",
        text: "Every participant undertakes never to make children work.",
      },
      {
        title: "Women's safety.",
        text: "Suitable equipment, separate toilets, zero tolerance for harassment.",
      },
      { title: "Listening.", text: "" },
      { title: "Transparency.", text: "Our results are published every year." },
    ],
    ecouteItem: (phone) => (
      <>
        Participants have free access to the Programme&apos;s listening line:
        psychologists, social workers and spiritual counsellors, on {phone} on
        WhatsApp, 24 hours a day, in complete confidentiality.
      </>
    ),
    faqTitle: "Frequently asked questions",
    faq: [
      {
        q: "Do I have to pay to take part?",
        a: "No, it is free for selected businesses.",
      },
      {
        q: "My business does not yet have all its documents. Can I apply?",
        a: "Yes. The compliance clinic helps you obtain them during the programme.",
      },
      {
        q: "I only have a business project. Can I take part?",
        a: "Yes, if you are between 18 and 35 years old (category B).",
      },
      {
        q: "How do I apply?",
        a: "Online only, on this platform, before 5 February 2027.",
      },
    ],
    contactTitle: "Contact us",
    contactPhone: "Phone and WhatsApp",
    contactSocial: "Social media",
    contactEcoute: "Listening line (mental health, free and confidential)",
    contactEcouteValue: (phone) => <>{phone}, on WhatsApp, 24 hours a day</>,
  },
  partners: {
    title: "Become a partner of Elle Fournit 2027",
    lead: "Invest in the women who supply the Congolese economy",
    intro:
      "Elle Fournit 2027 prepares women-led businesses to become suppliers to large companies and public buyers, under the local content law. By becoming a partner or sponsor, you contribute to the inclusive, equitable and responsible participation of women in supply chains, and you associate your name with a measurable and transparent project.",
    whyTitle: "Why join us?",
    why: [
      {
        title: "Concrete, measured impact.",
        text: "Contracts won by women-led businesses, jobs created, skills passed on, published every year.",
      },
      {
        title: "Direct access to qualified women suppliers.",
        text: "You meet women-led businesses that are prepared, compliant and ready to deliver.",
      },
      {
        title: "Stronger compliance.",
        text: "You meet the expectations of your customers and investors on the responsibility of your supply chains and on the local content law.",
      },
      {
        title: "National and international visibility.",
        text: "The Bootcamp in Kolwezi and Kinshasa, materials in French, English and Chinese, the Local Content Share Award 2028.",
      },
    ],
    formulasTitle: "Partnership packages",
    formulas: [
      {
        title: "Official partner of Elle Fournit 2027.",
        text: "You support the whole project throughout the year. In return: logo on all materials, speaking slot at the opening ceremonies, pavilion at the Bootcamp, seat on the steering committee, detailed annual report.",
      },
      {
        title: "Activity partner.",
        text: "You choose the activity you support and give it your name: Compliance clinic, Elle Fournit Academy, mentoring programme, travel fund for applicants coming from the provinces, Local Content Gender Index, Elle Fournit Prize. In return: your name associated with the activity, visibility on its materials, report on its results.",
      },
      {
        title: "Partner pavilion at the Bootcamp.",
        text: "You have a space where your procurement managers meet women suppliers and present your commitments to women. In return: dedicated business meetings, access to the Elle Fournit directory of women suppliers.",
      },
      {
        title: "In-kind partner.",
        text: "Venues, transport, accommodation, connectivity, equipment, trainers or media coverage. In return: mention as a partner and visibility in proportion to your contribution.",
      },
      {
        title: "Media partner.",
        text: "You relay the call for applications, the Bootcamp and the results of the Index.",
      },
    ],
    formulasNote:
      "The partnership pack, with full details of the packages and what you receive in return, is sent to you on request.",
    commitmentsTitle: "Our commitments to our partners",
    commitments: [
      {
        title: "Transparency.",
        text: "You receive a report on how your contribution was used and on the results achieved, and you follow them from your partner area.",
      },
      {
        title: "Independence.",
        text: "Partners play no part in selecting participants or in calculating the Gender Index.",
      },
      {
        title: "Validation.",
        text: "Your name and logo are published only after written confirmation of your partnership.",
      },
      {
        title: "Shared values.",
        text: "No child labour, women's safety and dignity, responsible purchasing.",
      },
    ],
    whoTitle: "Who can become a partner?",
    who: "Private companies (mining, energy, telecommunications, banking, construction and public works, agribusiness, trade, hospitality); public companies and institutions; technical and financial partners and international institutions; foundations, embassies and chambers of commerce; media and civil society organisations.",
    howTitle: "How to become a partner",
    how: [
      "Fill in the form below.",
      "Our team contacts you within seven days and sends you the partnership pack.",
      "Together we choose the package that suits you.",
      "We sign a partnership agreement.",
    ],
    formTitle: "Form and contact",
  },
  buyers: {
    title: "Are you a buyer? Sign the Elle Fournit Commitments",
    lead: "Private or public company, open your procurement to women-led businesses. You choose your own commitments from the following:",
    engagementsTitle: "The nine Elle Fournit Commitments",
    engagements: [
      "Set a target for purchases from women-led businesses",
      "Reserve a share of your purchases for women from the communities near your sites",
      "Split some contracts into lots that small businesses can bid for",
      "Pay your women suppliers promptly",
      "Offer mentors from among your managers",
      "Train women and pass on your know-how to them",
      "Require that no child works for your suppliers",
      "Guarantee the safety of women on your sites",
      "Take part in the Local Content Gender Index",
    ],
    formTitle: "I am a buyer and I want to take part",
    formIntro:
      "Tell us about your organisation and how to reach you: our team will contact you.",
  },
  index: {
    title: "The Local Content Gender Index",
    lead: "Every year, the Index measures the place each company, public or private, gives to women in:",
    componentsTitle: "The eight components of the Index",
    componentsHeaders: ["Component", "Points", "What is measured"],
    components: [
      {
        name: "1. Purchases from women-led businesses",
        points: 25,
        measure:
          "Share of the year's purchases made from women-led businesses; full marks from 20% of purchases.",
      },
      {
        name: "2. Women from neighbouring communities",
        points: 15,
        measure:
          "Share of purchases from women living near the sites (target: 5%) and number of such women suppliers (target: 10).",
      },
      {
        name: "3. Sector diversity",
        points: 10,
        measure:
          "Number of purchasing categories, out of 11, with at least one woman supplier (target: 8).",
      },
      {
        name: "4. Active women suppliers",
        points: 10,
        measure:
          "Number of active women suppliers (target: 30) and of new women suppliers during the year (target: 10).",
      },
      {
        name: "5. Employment of women",
        points: 10,
        measure:
          "Share of women in Congolese jobs (target: 40%) and in management (target: 30%); share of women from neighbouring communities in local recruitment (target: 30%).",
      },
      {
        name: "6. Transfer of technology and skills",
        points: 10,
        measure:
          "Women who completed technical or certified training (target: 50), women engineers or technicians trained to acquire a technology (target: 5), transfers of know-how, licences or equipment to women-led businesses (target: 2), internships and apprenticeships offered to women (target: 20).",
      },
      {
        name: "7. Inclusive and responsible purchasing practices",
        points: 10,
        measure:
          "Average payment time for women suppliers of 30 days or less, contracts split into lots, mentoring and technical support for women suppliers, contract clauses and checks against child labour, protective equipment suited to women, separate toilets and a written anti-harassment policy.",
      },
      {
        name: "8. Transparency",
        points: 10,
        measure: "Complete declaration and supporting documents attached.",
      },
    ],
    total: "Total",
    classesTitle: "A score out of 100 and a class from A to D",
    classesHeaders: ["Class", "Score out of 100"],
    classes: [
      ["A", "75 and above"],
      ["B", "60 to under 75"],
      ["C", "40 to under 60"],
      ["D", "Under 40"],
    ],
    classesNote:
      "Each company receives a score out of 100 and a class from A to D. The calculation is carried out by the Génération Contenu Local measurement unit, which is separate from the support team; partners play no part in calculating the Gender Index.",
    ruleTitle: "Elimination rule",
    rule: "A proven case of child labour at the company or its direct suppliers that has not been corrected leads to class D, whatever the score.",
    publicationTitle: "Publication",
    publication: [
      "Only classes A and B are published. Classes C and D are communicated to the company alone, with recommendations.",
      "First public edition: 30 June 2028, at the Local Content Share Award, in Kinshasa.",
    ],
    source:
      "Weightings, targets and thresholds validated on 18 November 2026 (workbook GCL-EF-CL-2026-01, version 1.0).",
  },
  form: {
    legend: "Your details",
    organization: "Organisation",
    sector: "Sector",
    sectorHelp:
      "For example: mining, energy, banking, telecommunications, agribusiness.",
    organizationType: "Type of organisation",
    organizationTypes: {
      PRIVEE: "Private company",
      PUBLIQUE: "Public company or institution",
      PTF: "Technical and financial partner or international institution",
      FONDATION: "Foundation, embassy or chamber of commerce",
      MEDIA: "Media",
      SOCIETE_CIVILE: "Civil society organisation",
    },
    contactName: "Contact name",
    contactFunction: "Position",
    phone: "Phone",
    whatsapp: "WhatsApp",
    email: "Email",
    formula: "Package considered",
    formulas: {
      OFFICIEL: "Official partner of Elle Fournit 2027",
      ACTIVITE: "Activity partner (to be specified)",
      PAVILLON_KOLWEZI: "Partner pavilion at the Kolwezi Bootcamp",
      PAVILLON_KINSHASA: "Partner pavilion at the Kinshasa Bootcamp",
      EN_NATURE: "In-kind partner",
      MEDIA: "Media partner",
      A_DISCUTER: "To be discussed",
    },
    activity: "Activity supported",
    activities: {
      CLINIQUE: "Compliance clinic",
      ACADEMIE: "Elle Fournit Academy",
      MENTORAT: "Mentoring programme",
      FONDS_TRANSPORT: "Travel fund for applicants coming from the provinces",
      INDICE: "Local Content Gender Index",
      PRIX: "Elle Fournit Prize",
    },
    message: "Message",
    consent: (link) => <>I accept the {link("Privacy Policy")} (in French)</>,
    optional: " (optional)",
    choose: "Choose…",
    honeypot: "Do not fill in this field",
    errors: {
      required: "This field is required.",
      tooShort: (n) => `At least ${n} characters.`,
      tooLong: (n) => `${n} characters at most.`,
      html: "The text must not contain any HTML tags.",
      email: "Invalid email address.",
      phone: "Invalid phone number.",
      choose: "Please make a choice.",
      consent: "You must accept the Privacy Policy.",
      summaryOne: "One field needs correcting.",
      summaryMany: (n) => `${n} fields need correcting.`,
      network:
        "The connection failed. Your answers have been kept: check your connection and click the button again.",
      altcha:
        "The anti-robot check did not complete. Check your connection and try again.",
      tooMany:
        "Too many submissions from your connection. Please wait a few minutes and try again.",
      rejected:
        "Some information was not accepted. Check the form and try again.",
      server:
        "The service is temporarily unavailable. Your answers have been kept: try again in a moment.",
    },
    successTitle: "Your request has been sent",
    successPartner:
      "Our team will contact you within seven days and send you the partnership pack.",
    successBuyer:
      "Our team will contact you. Buyers take part in the Bootcamp by invitation.",
    reference: "Reference",
    chars: (n, max) => `${n} / ${max} characters`,
  },
};
