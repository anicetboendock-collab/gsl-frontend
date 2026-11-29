import { VALIDATED_DOCS, type ValidatedDoc, type ValidatedDocItem } from "@/lib/public-downloads";
import { CODED_DOCUMENTS, fileHref, type CodedFile } from "@/lib/resource-codes";

/**
 * Guichet Brevets Clé en Main et Réserve des ingénieurs du transfert technologique (note GCL-SITE-2026-11-RIT,
 * chapitres 1 et 2, annexes A et B).
 *
 * Adresses imprimées dans les QR codes des documents : elles doivent rester valides dans la durée (les documents imprimés
 * ne peuvent pas être corrigés). En cas de changement, prévoir une redirection permanente (next.config.ts).
 */
export const GUICHET_BREVETS_PATH = "/guichet-brevets";
export const GUICHET_BREVETS_EN_PATH = "/en/guichet-brevets";
export const RESERVE_PATH = "/reserve-ingenieurs";
/** Formulaire de candidature de la Réserve (construit à part : profil « Ingénieur — Réserve du transfert »). */
export const RESERVE_CANDIDATURE_PATH = "/reserve-ingenieurs/candidature";
/** Bouton « Je dépose ma technologie » : inscription existante, profil Détenteur de technologie (rôle TECH_HOLDER). */
export const DEPOT_TECHNOLOGIE_PATH = "/inscription?profil=detenteur";
export const EMAIL_BREVETS = "brevets@generationcontenulocal.cd";

/* -------------------------------------------------------------------------------------------------
 * Dates (heure de Kinshasa, UTC+1)
 * ----------------------------------------------------------------------------------------------- */

/** Ouverture des inscriptions à la Réserve : 30 novembre 2026, jour du lancement. */
export const RESERVE_OUVERTURE = new Date("2026-11-30T00:00:00+01:00");
/** Bandeau d'accueil visible jusqu'au 31 janvier 2027 inclus : masqué à partir du 1er février 2027 à 0 h. */
export const RESERVE_BANDEAU_FIN = new Date("2027-02-01T00:00:00+01:00");

/** Bandeau « Nouveau : Réserve des ingénieurs » (note, chapitre 1) : du 30 novembre 2026 au 31 janvier 2027 inclus. */
export function reserveBannerVisible(now: Date = new Date()): boolean {
  return now >= RESERVE_OUVERTURE && now < RESERVE_BANDEAU_FIN;
}

/* -------------------------------------------------------------------------------------------------
 * Documents publiés (annexe B), fichiers de public/telechargements
 * ----------------------------------------------------------------------------------------------- */

export interface PublishedFile {
  href: string;
  /** Nom d'origine du fichier (attribut `download`). */
  file: string;
  format: "PDF" | "Word (DOCX)";
  size: number;
}

export interface GuichetDocument {
  key: string;
  title: string;
  /** Titre dans la langue du document (arabe, chinois), affiché avec son attribut `lang`. */
  nativeTitle?: { text: string; lang: string; dir?: "rtl" };
  reference?: string;
  pages: number;
  /** Date de la dernière mise à jour, affichée sous le document (note, chapitre 2.4). */
  updated: string;
  files: PublishedFile[];
}

function validated(key: ValidatedDoc): PublishedFile {
  const doc = VALIDATED_DOCS[key];
  return { href: fileHref(doc.file), file: doc.file, format: "PDF", size: doc.size };
}

function doc(key: ValidatedDoc, title: string, pages: number, extra?: Partial<GuichetDocument>): GuichetDocument {
  const item: ValidatedDocItem = VALIDATED_DOCS[key];
  return { key, title, reference: item.reference, pages, updated: item.date ?? "novembre 2026", files: [validated(key)], ...extra };
}

/** Lettre de la PME : Word et PDF (registre des codes). */
function lettreFile(format: CodedFile["format"]): PublishedFile {
  const found = CODED_DOCUMENTS.lettreRecommandationPme.files.find((f) => f.format === format);
  if (!found) throw new Error(`Modèle de lettre de la PME : fichier ${format} absent du registre des codes.`);
  return { href: fileHref(found.file), file: found.file, format: found.format, size: found.size };
}

export const LETTRE_PME_FILES: { pdf: PublishedFile; docx: PublishedFile } = {
  pdf: lettreFile("PDF"),
  docx: lettreFile("Word (DOCX)"),
};

export const RESERVE_DOCUMENTS = {
  appel: validated("reserveAppel"),
  noteCadrage: validated("reserveNoteCadrage"),
  lettre: LETTRE_PME_FILES.docx,
};

export type GuichetLang = "fr" | "en";
export type DocumentTab = "fr" | "en" | "ar" | "zh";

/** Bloc « Documents » du guichet : un onglet par langue (note, chapitre 2.1 : Français, English, العربية, 中文). */
export const DOCUMENT_TABS: { id: DocumentTab; label: string; lang: string; dir?: "rtl" }[] = [
  { id: "fr", label: "Français", lang: "fr" },
  { id: "en", label: "English", lang: "en" },
  { id: "ar", label: "العربية", lang: "ar", dir: "rtl" },
  { id: "zh", label: "中文", lang: "zh-Hans" },
];

/** Intitulés des documents dans la langue de la page (les fichiers sont les mêmes). */
export function guichetDocuments(lang: GuichetLang): Record<DocumentTab, GuichetDocument[]> {
  const fr = lang === "fr";
  return {
    fr: [
      doc("packBienvenue", fr ? "Pack Bienvenue : détenteurs de technologies et de brevets" : "Pack Bienvenue (French): technology and patent holders", 59),
      doc("packBienvenueCourt", fr ? "Pack Bienvenue : version courte, imprimable" : "Pack Bienvenue (French): short printable version", 10),
    ],
    en: [
      doc("welcomePack", "Welcome Pack: technology and patent holders", 58),
      doc("welcomePackShort", fr ? "Welcome Pack : version courte, imprimable" : "Welcome Pack: short printable version", 10),
    ],
    ar: [
      doc("syntheseArabe", fr ? "Synthèse du Pack Bienvenue en arabe" : "Summary of the Welcome Pack in Arabic", 4, {
        nativeTitle: { text: "حقيبة الترحيب", lang: "ar", dir: "rtl" },
      }),
    ],
    zh: [
      doc("syntheseChinois", fr ? "Synthèse du Pack Bienvenue en chinois" : "Summary of the Welcome Pack in Chinese", 4, {
        nativeTitle: { text: "欢迎手册", lang: "zh-Hans" },
      }),
    ],
  };
}

/** Bloc « Comprendre » : note GCL-GBC-2026-04 (français seulement). */
export const NOTE_TRANSFERT = doc("noteTransfertTechnologie", "Le transfert de technologie expliqué", 13);

/** Taille lisible (« 799 Ko », « 1,2 Mo »), comme la page /ressources. */
export function formatFileSize(bytes: number, lang: GuichetLang = "fr"): string {
  const fr = lang === "fr";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ${fr ? "Ko" : "KB"}`;
  const mb = (bytes / (1024 * 1024)).toFixed(1);
  return `${fr ? mb.replace(".", ",") : mb} ${fr ? "Mo" : "MB"}`;
}
