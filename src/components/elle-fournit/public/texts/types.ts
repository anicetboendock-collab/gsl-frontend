/**
 * Textes des pages publiques Elle Fournit, par langue. Le français reprend EXACTEMENT les annexes A et B de la note
 * GCL-SITE-2026-11-EF (seuls les libellés d'interface, compte à rebours, formulaire et sélecteur de langue sont propres
 * au site) ; l'anglais et le chinois en sont des traductions fidèles, sans ajout.
 */
import type { ReactNode } from "react";

export interface Titled {
  title: string;
  text: string;
}

export interface EfTexts {
  langName: string;
  switchLabel: string;
  /** Séparateur « libellé : valeur » de la langue. */
  colon: string;
  projectOf: string;
  /** Onglets de la rubrique (« onglet Devenir partenaire » de la note). */
  tabsLabel: string;
  tabs: Record<"accueil" | "partenaires" | "acheteurs" | "indice", string>;
  meta: Record<
    "accueil" | "partenaires" | "acheteurs" | "indice",
    { title: string; description: string }
  >;
  buttons: {
    candidature: string;
    acheteur: string;
    acheteurParticiper: string;
    partenaire: string;
    envoyer: string;
    indice: string;
    agenda: string;
    whatsapp: string;
    whatsappAria: string;
    retour: string;
    partenaires: string;
  };
  countdown: {
    title: string;
    deadline: string;
    closed: string;
    days: (n: number) => string;
    hours: (n: number) => string;
    minutes: (n: number) => string;
    sentence: (d: number, h: number, m: number) => string;
  };
  /** Mention des organisateurs (interrupteur PARTENAIRES_CONFIRMES de lib/agenda-programme.ts). */
  organisedWith: (armpConfirmed: boolean) => string;
  home: {
    title: string;
    lead: string;
    introTitle: string;
    intro: string[];
    parcoursTitle: string;
    parcours: Titled[];
    whoTitle: string;
    categories: Titled[];
    whoText: string[];
    bootcampTitle: string;
    bootcampSites: string[];
    bootcampText: string[];
    buyersTitle: string;
    buyersIntro: string;
    engagements: string[];
    buyersInvitation: string;
    indexTitle: string;
    indexIntro: string;
    indexItems: string[];
    indexText: string;
    indexFirst: string;
    oursTitle: string;
    ours: Titled[];
    faqTitle: string;
    faq: { q: string; a: string }[];
    contactTitle: string;
    contactPhone: string;
    contactSocial: string;
    contactEcoute: string;
    contactEcouteValue: (phone: ReactNode) => ReactNode;
    /** Bloc 8, « L'écoute » : texte avec le numéro (lien WhatsApp) inséré. */
    ecouteItem: (phone: ReactNode) => ReactNode;
  };
  partners: {
    title: string;
    lead: string;
    intro: string;
    whyTitle: string;
    why: Titled[];
    formulasTitle: string;
    formulas: Titled[];
    formulasNote: string;
    commitmentsTitle: string;
    commitments: Titled[];
    whoTitle: string;
    who: string;
    howTitle: string;
    how: string[];
    formTitle: string;
  };
  buyers: {
    title: string;
    lead: string;
    engagementsTitle: string;
    /** Annexe C.2 : les neuf Engagements Elle Fournit. */
    engagements: string[];
    formTitle: string;
    formIntro: string;
  };
  index: {
    title: string;
    lead: string;
    componentsTitle: string;
    componentsHeaders: [string, string, string];
    components: { name: string; points: number; measure: string }[];
    total: string;
    classesTitle: string;
    classesHeaders: [string, string];
    classes: [string, string][];
    classesNote: string;
    ruleTitle: string;
    rule: string;
    publicationTitle: string;
    publication: string[];
    source: string;
  };
  form: {
    legend: string;
    organization: string;
    sector: string;
    sectorHelp: string;
    organizationType: string;
    organizationTypes: Record<string, string>;
    contactName: string;
    contactFunction: string;
    phone: string;
    whatsapp: string;
    email: string;
    formula: string;
    formulas: Record<string, string>;
    activity: string;
    activities: Record<string, string>;
    message: string;
    consent: (link: (text: string) => ReactNode) => ReactNode;
    optional: string;
    choose: string;
    honeypot: string;
    errors: {
      required: string;
      tooShort: (n: number) => string;
      tooLong: (n: number) => string;
      html: string;
      email: string;
      phone: string;
      choose: string;
      consent: string;
      summaryOne: string;
      summaryMany: (n: number) => string;
      network: string;
      altcha: string;
      tooMany: string;
      rejected: string;
      server: string;
    };
    successTitle: string;
    successPartner: string;
    successBuyer: string;
    reference: string;
    chars: (n: number, max: number) => string;
  };
  chineseReview?: boolean;
}
