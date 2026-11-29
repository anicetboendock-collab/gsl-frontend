/**
 * Documents identifiés par leur code (/ressources/<code>) : adresse exacte imprimée dans les QR codes « Vérifier la
 * version officielle : generationcontenulocal.cd/ressources/<code> » des documents du Programme.
 *
 * Trois cas :
 * - document publié : `files` liste les fichiers servis depuis /public/telechargements ;
 * - document en attente de sa version définitive (`waiting: "definitive"`) ou de sa validation
 *   (`waiting: "validation"`) : la page présente le document sans aucun fichier. Les versions de travail qui
 *   contiennent encore un encadré « Point à valider » ne sont jamais mises en ligne ;
 * - documents déjà publiés dans /ressources avec une référence : leur page est construite à partir du catalogue
 *   (src/lib/public-downloads.ts), voir `findCodedDocument`.
 *
 * PUBLIER PLUS TARD UN DOCUMENT EN ATTENTE : déposer le PDF dans public/telechargements/, puis remplacer la ligne
 * `files: []` du document par la ligne indiquée en commentaire (nom du fichier et taille en octets, `ls -l`).
 * L'aperçu de la page 1 se génère avec `node scripts/generate-resource-thumbnails.mjs`.
 */
import { RESOURCE_ENTRIES, VALIDATED_DOCS, PUBLIC_FILES, type ResourceEntry, type ValidatedDocItem } from "@/lib/public-downloads";

export interface CodedFile {
  /** Nom du fichier dans public/telechargements. */
  file: string;
  format: "PDF" | "Word (DOCX)";
  /** Taille en octets. */
  size: number;
}

export interface CodedDocument {
  code?: string;
  title: string;
  subtitle?: string;
  version?: string;
  date?: string;
  summary: string;
  audience: string;
  files: CodedFile[];
  /** Tant qu'aucun fichier n'est publié : version définitive attendue, ou validation attendue. */
  waiting?: "definitive" | "validation";
  related?: { href: string; label: string }[];
}

export const pdf = (file: string, size: number): CodedFile => ({ file, format: "PDF", size });
export const docx = (file: string, size: number): CodedFile => ({ file, format: "Word (DOCX)", size });

export const WAITING_TEXT: Record<NonNullable<CodedDocument["waiting"]>, string> = {
  definitive: "La version définitive de ce document sera publiée ici prochainement.",
  validation: "Ce document sera publié ici après sa validation.",
};

/** Documents enregistrés (mise à jour du 13 novembre 2026). Clé : identifiant stable. */
export const CODED_DOCUMENTS = {
  appelElleFournit2027: {
    code: "GCL-EF-2027-AC",
    title: "Appel à candidatures Elle Fournit 2027",
    subtitle: "Bootcamp Elle Fournit 2027 (SheSupplies Bootcamp) : Kolwezi, du 8 au 12 mars 2027 ; Kinshasa, du 29 au 31 mars 2027",
    date: "novembre 2026",
    summary:
      "Appel aux entreprises congolaises dirigées par des femmes, et aux jeunes femmes entrepreneures de 18 à 35 ans, qui veulent devenir fournisseurs des grands acheteurs publics et privés : préparation, ateliers, rencontres d'affaires avec les directeurs des achats et des approvisionnements, et visites des pavillons internationaux. Les candidatures se font uniquement en ligne, du vendredi 20 novembre 2026 au vendredi 5 février 2027.",
    audience: "Entreprises dirigées par des femmes, jeunes femmes entrepreneures de 18 à 35 ans",
    // Pour publier : files: [pdf("Appel_a_candidatures_Elle_Fournit_2027_GCL-EF-2027-AC.pdf", <taille en octets>)],
    files: [],
    waiting: "definitive",
    related: [{ href: "/agenda/elle-fournit-2027", label: "Lire l'appel en ligne : Bootcamp Elle Fournit 2027" }],
  },
  formulaireElleFournit2027: {
    code: "GCL-EF-2027-FC",
    title: "Modèle de formulaire Elle Fournit 2027",
    subtitle: "Formulaire de candidature au Bootcamp Elle Fournit 2027, modèle pour préparer la candidature en ligne",
    date: "novembre 2026",
    summary:
      "Ce modèle vous permet de préparer vos réponses avant de les saisir sur la plateforme ; il n'est pas accepté sous forme papier. La candidature se fait uniquement en ligne sur generationcontenulocal.cd, du 20 novembre 2026 au 5 février 2027. La candidature est gratuite.",
    audience: "Entreprises dirigées par des femmes, jeunes femmes entrepreneures de 18 à 35 ans",
    files: [
      pdf("Formulaire_candidature_Elle_Fournit_2027_GCL-EF-2027-FC.pdf", 175031),
      docx("Formulaire_candidature_Elle_Fournit_2027_GCL-EF-2027-FC.docx", 54633),
    ],
    related: [{ href: "/agenda/elle-fournit-2027", label: "Bootcamp Elle Fournit 2027 : présentation et candidature" }],
  },
  guideBienEtre: {
    code: "GCL-GUIDE-BE-2026-01",
    title: "Guide du bien-être de l'entrepreneur et du chercheur",
    subtitle: "Prendre soin de son esprit pour réussir son projet",
    date: "novembre 2026",
    summary:
      "Ce guide est écrit pour vous aider à reconnaître quand la pression devient trop lourde, à prendre soin de vous au quotidien, et à oser demander de l'aide. Il vous présente aussi la cellule d'écoute du Programme : des psychologues, des assistants sociaux et des conseillers spirituels formés à la santé mentale, qui sont là pour vous. Il ne remplace ni un avis médical, ni l'accompagnement d'un professionnel.",
    audience:
      "Étudiants-chercheurs, encadreurs et laboratoires ; dirigeants et personnel des MPME accompagnées ; fidèles porteurs de projets Foi et Prospérité ; participants aux bootcamps ; Ambassadeurs GCL",
    // Pour publier : files: [pdf("Guide_bien-etre_entrepreneur_chercheur_GCL-GUIDE-BE-2026-01.pdf", <taille en octets>)],
    files: [],
    waiting: "definitive",
  },
  noteLso: {
    code: "GCL-LSO-2026-01",
    title: "Note méthodologique de la Licence Sociale d'Opérer (LSO)",
    subtitle: "Ce que mesure la LSO, critères et indicateurs, clauses éliminatoires, classes et décisions",
    summary:
      "La Licence Sociale d'Opérer mesure, de manière indépendante et vérifiable, si une entreprise a gagné la confiance de son environnement humain, et sur quels points elle doit progresser. Elle est un outil méthodologique propre au Programme : ni une autorisation administrative, ni une certification, ni un agrément.",
    audience: "Entreprises donneuses d'ordres, communautés riveraines, MPME et fournisseurs locaux, autorités locales et coutumières, partenaires, public",
    files: [],
    waiting: "validation",
    related: [{ href: "/index-lso", label: "Index public des Licences Sociales d'Opérer" }],
  },
  grilleTrl: {
    code: "GCL-TRL-2026-01",
    title: "Grille d'évaluation et d'attestation du niveau de maturité",
    subtitle: "Niveau de maturité de la solution, registre des preuves, attestation GCL de niveau de maturité",
    summary:
      "La grille répond à trois questions : que faut-il avoir démontré pour atteindre chaque niveau de maturité, quelles preuves faut-il fournir et comment sont-elles enregistrées et conservées, qui vérifie, quand, et comment le niveau est-il attesté. Pas de niveau sans preuve.",
    audience: "Étudiants-chercheurs, encadreurs scientifiques et laboratoires, MPME et start-up porteuses de sujets, entreprises donneuses d'ordres et institutions",
    files: [],
    waiting: "validation",
  },
  referentielMpe: {
    code: "GCL-REF-MPE-2026-01",
    title: "Référentiel du parcours Mémoire-projet d'entreprise",
    summary:
      "Le référentiel fixe, en un seul texte, les règles communes que tous les acteurs du Mémoire-projet d'entreprise doivent appliquer de la même manière. Il dit qui fait quoi, à quel moment, avec quels livrables, selon quels critères et sous quelles conditions.",
    audience: "Étudiants-chercheurs, encadreurs scientifiques, laboratoires et centres de recherche, universités, entreprises donneuses d'ordres et institutions, MPME et start-up porteuses de sujets",
    files: [],
    waiting: "validation",
  },
  modeleDti: {
    code: "GCL-DTI-2026-01",
    title: "Modèle de Dossier technique d'industrialisation (DTI)",
    subtitle: "Nomenclature chiffrée, gamme de fabrication, AMDEC, plan de contrôle, coût de revient",
    summary:
      "Un DTI est complet lorsqu'il réussit un test simple : un atelier compétent, qui n'a jamais vu le prototype, doit pouvoir fabriquer le produit à l'identique, au coût prévu, à partir du seul DTI. Le modèle fixe la structure du DTI, les règles de rédaction et la grille d'évaluation ; le classeur associé contient les tableaux de travail.",
    audience: "Étudiants-chercheurs, encadreurs scientifiques et laboratoires porteurs de sujets industriels, MPME et start-up porteuses de sujets, entreprises en co-incubation",
    files: [],
    waiting: "validation",
  },
  noteClasseurDti: {
    code: "GCL-DTI-2026-01-NOTE",
    title: "Note d'utilisation du classeur du Dossier technique d'industrialisation",
    subtitle: "À qui il est destiné, comment le remplir, comment le vérifier avant dépôt",
    summary:
      "Le classeur rassemble, dans un seul fichier, tous les chiffres qui permettent de fabriquer votre produit : la nomenclature, la gamme, l'AMDEC, le plan de contrôle et le coût de revient. Il est la source unique des données chiffrées de votre Dossier technique d'industrialisation (DTI).",
    audience: "Étudiants-chercheurs, encadreurs et MPME porteurs d'un Dossier technique d'industrialisation",
    files: [],
    waiting: "validation",
  },
  // Note GCL-SITE-2026-11-AO : appel du Corps des Pionniers GCL, publié aussi dans « Offres en cours » (/appels-d-offres).
  appelCorpsDesPionniers2026: {
    code: "GCL-AC-PIONNIERS-2026",
    title: "Corps des Pionniers GCL",
    subtitle: "Appel à candidatures pour 120 volontaires experts et bénévoles, en RDC et dans la diaspora",
    date: "novembre 2026",
    summary:
      "Pour son lancement, le Programme ouvre en même temps l'ensemble de ses activités. Il fait appel à des femmes et des hommes engagés, en RDC et dans la diaspora, pour former la première cohorte du Corps des Pionniers GCL.",
    audience:
      "Des volontaires experts, qui mettent une expérience professionnelle au profit de la communauté, et des bénévoles, qui donnent de leur temps",
    files: [pdf("GCL-AC-PIONNIERS-2026_Appel_Candidatures_Corps_des_Pionniers.pdf", 222909)],
    related: [{ href: "/appels-d-offres#jobs-carrieres-stages", label: "Jobs, carrières et stages : offres en cours" }],
  },
  appelConferenceFoiProsperite2027: {
    title: "Appel à candidatures : Conférence annuelle Foi et Prospérité 2027",
    subtitle: "« Croire et bâtir : les communautés de foi, moteur du contenu local et de la prospérité partagée »",
    date: "novembre 2026",
    summary:
      "Première Conférence annuelle Foi et Prospérité : quatre jours de plénière, d'ateliers, de rencontres d'affaires, de Pitch Day et de remise du Prix du Bon Berger du Contenu Local, à Kinshasa, du lundi 22 au jeudi 25 novembre 2027 (dates à confirmer). Candidature en ligne, rubrique « Foi et Prospérité » ; clôture des candidatures pour toutes les catégories : 30 juillet 2027.",
    audience: "Responsables religieux et communautés de foi, Ambassadeurs GCL, fidèles porteurs de projets, donneurs d'ordres, institutions et partenaires",
    files: [pdf("Appel_a_candidatures_Conference_Foi_et_Prosperite_2027.pdf", 123084)],
  },
  // Note GCL-SITE-2026-11-RIT (annexe B) : modèle de lettre de la PME, publié en Word et en PDF (seul document de la note
  // publié aussi en Word). Le PDF d'abord : il fournit l'aperçu de la page /ressources.
  lettreRecommandationPme: {
    code: "GCL-RIT-2026-03",
    title: "Modèle de lettre de recommandation de la PME",
    subtitle: "Réserve des ingénieurs du transfert technologique",
    date: "novembre 2026",
    summary:
      "Recopiez ce texte sur le papier à en-tête de votre entreprise, complétez les passages entre crochets, signez, apposez le cachet, puis remettez la lettre au candidat, qui la téléverse en PDF. La PME atteste que le candidat n'est ni dirigeant, ni associé, ni membre de la famille de ses dirigeants, et qu'aucune somme n'a été demandée ni versée en contrepartie de la recommandation.",
    audience: "PME congolaises qui recommandent un candidat à la Réserve des ingénieurs",
    files: [
      pdf("Modele_Lettre_Recommandation_PME_Reserve_Ingenieurs_GCL-RIT-2026-03.pdf", 66051),
      docx("Modele_Lettre_Recommandation_PME_Reserve_Ingenieurs_GCL-RIT-2026-03.docx", 12536),
    ],
    related: [{ href: "/reserve-ingenieurs", label: "Réserve des ingénieurs du transfert technologique : candidater en ligne" }],
  },
} satisfies Record<string, CodedDocument>;

export type CodedDocumentKey = keyof typeof CODED_DOCUMENTS;

/** Adresse publique d'un fichier publié. */
export const fileHref = (file: string) => `/telechargements/${file}`;

/** Adresse publique de l'appel Foi et Prospérité 2027 (page Foi et Prospérité). */
export const APPEL_FOI_PROSPERITE_2027_HREF = fileHref("Appel_a_candidatures_Conference_Foi_et_Prosperite_2027.pdf");

export const resourceCodeHref = (code: string) => `/ressources/${code}`;

/** Fiche du catalogue /ressources publiée (PDF), avec sa référence. */
function catalogDocument(entry: ResourceEntry): CodedDocument | null {
  const source = entry.source;
  if (source.kind === "validated") {
    const item: ValidatedDocItem | undefined = VALIDATED_DOCS[source.doc];
    if (!item) return null;
    const code = entry.reference ?? item.reference;
    if (!code) return null;
    return {
      code,
      title: entry.title,
      subtitle: entry.subtitle,
      version: item.version,
      date: item.date,
      summary: entry.summary ?? "",
      audience: entry.audience,
      files: [pdf(item.file, item.size)],
    };
  }
  if (source.kind === "public-file") {
    const file: { href: string; version: string; date: string } | undefined = PUBLIC_FILES[source.file];
    if (!file || !entry.reference) return null;
    return {
      code: entry.reference,
      title: entry.title,
      subtitle: entry.subtitle,
      version: file.version.startsWith("Version") ? file.version : undefined,
      date: file.date,
      summary: entry.summary ?? "",
      audience: entry.audience,
      files: [pdf(decodeURIComponent(file.href.split("/").pop() ?? ""), 0)],
    };
  }
  return null;
}

/** Tous les documents qui répondent à /ressources/<code> : registre ci-dessus, puis documents publiés du catalogue. */
export function codedDocuments(): Map<string, CodedDocument> {
  const map = new Map<string, CodedDocument>();
  for (const doc of Object.values(CODED_DOCUMENTS) as CodedDocument[]) if (doc.code) map.set(doc.code.toUpperCase(), doc);
  for (const entry of RESOURCE_ENTRIES) {
    const doc = catalogDocument(entry);
    if (doc?.code && !map.has(doc.code.toUpperCase())) map.set(doc.code.toUpperCase(), doc);
  }
  return map;
}

export function findCodedDocument(code: string): CodedDocument | null {
  return codedDocuments().get(code.trim().toUpperCase()) ?? null;
}
