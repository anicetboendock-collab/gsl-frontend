import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { serverApi, type GuichetSummary } from "@/lib/server-api";
import { FORMS, contactHref } from "@/lib/public-links";
import {
  PUBLIC_FILES,
  RESOURCE_CATEGORIES,
  RESOURCE_ENTRIES,
  VALIDATED_DOCS,
  type ResourceEntry,
  type ValidatedDocItem,
} from "@/lib/public-downloads";
import { packMaturiteAvailable } from "@/lib/pack-maturite";
import { CODED_DOCUMENTS, fileHref, resourceCodeHref, type CodedDocument } from "@/lib/resource-codes";
import { CtaLink, CtaRow, DataTable, PageHero, Prose, Section } from "@/components/public/ui";
import { INFOGRAPHICS, infographicDownloads, type InfographicName } from "@/components/public/infographic";
import {
  ResourcesLibrary,
  SearchResourcesButton,
  type ResourceCardData,
  type ResourceGroup,
  type ResourceLink,
} from "@/components/public/resources-library";
import { SideIllustration } from "@/components/public/visuels";
import { ServiceUnavailable } from "@/components/verification/service-unavailable";

/**
 * Fiche B21 « Ressources à télécharger » du dossier complet développeur v7.5 (menu Ressources ; pied de page) :
 * huit rubriques, chaque ligne avec « Pour qui » et « Accès » de la fiche, et un résumé tiré du document.
 *
 * Le catalogue (rubriques, entrées, résumés) est dans `RESOURCE_ENTRIES` (src/lib/public-downloads.ts) ;
 * cette page résout les fichiers (taille, date, aperçu), les TDR des 12 guichets (API, commande
 * `load_guichet_tdr`) et le Pack Maturité 2027 (« Sur demande » : PDF remis s'il est publié, sinon envoyé
 * par courriel), puis la bibliothèque (client) gère la recherche et les filtres par rubrique.
 * La rubrique 09 de l'index (« Sur demande et tableau de bord ») n'est jamais publiée ici.
 * Présentation inspirée de la médiathèque du Ministère du Plan (plan.gouv.cd/mediateque) : filtres par
 * catégorie, grille de fiches avec couverture et badge de format, bouton de téléchargement direct.
 */
export const metadata: Metadata = pageMetadata({
  title: "Ressources à télécharger",
  description:
    "Tous les documents du Programme Génération Contenu Local au même endroit : textes de référence, guides, manuels, termes de référence des 12 guichets sectoriels et modèles.",
  path: "/ressources",
});

/** Taille d'un fichier en kilo-octets ou méga-octets, à la française. */
function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
  return `${Math.round(bytes / 1024)} Ko`;
}

// Tailles des PNG du pack (public/telechargements/infographies).
const INFOGRAPHIC_SIZES: Record<string, number> = {
  Infographie_Offre_GCL: 644524,
  Infographie_Offre_GCL_Mobile: 683549,
  Infographic_GCL_Offer_EN: 624436,
  Infographic_GCL_Offer_EN_Mobile: 675017,
  Infographie_Parcours_Etudiant_GCL: 392391,
  Infographie_Parcours_Etudiant_GCL_Mobile: 496802,
  Infographic_Student_Journey_GCL_EN: 380812,
  Infographic_Student_Journey_GCL_EN_Mobile: 477549,
  Infographie_Parcours_PME_GCL: 428171,
  Infographie_Parcours_PME_GCL_Mobile: 519939,
  Infographic_SME_Pathway_GCL_EN: 429546,
  Infographic_SME_Pathway_GCL_EN_Mobile: 527574,
};

const PACK_DATE = "octobre 2026";
// Index des documents validés pour mise en ligne : état au 29 octobre 2026.
const VALIDATED_DATE = "octobre 2026";
const PREVIEW_DIR = "/telechargements/apercus";

/** Nom de fichier d'une adresse (attribut `download`). */
function fileName(href: string): string {
  return decodeURIComponent((href.split("?")[0] ?? "").split("/").pop() ?? "");
}

function previewOf(file: string): string {
  return `${PREVIEW_DIR}/${file.replace(/\.[a-z]+$/i, "")}.webp`;
}

function infographicLinks(name: InfographicName): ResourceLink[] {
  return (["fr", "en"] as const).flatMap((lang) => {
    const file = INFOGRAPHICS[name][lang];
    const urls = infographicDownloads(name, lang);
    const language = lang === "fr" ? "français" : "English";
    return [
      {
        href: urls.screen,
        label: `Version écran (${language})`,
        meta: `PNG · ${formatSize(INFOGRAPHIC_SIZES[file.base] ?? 0)}`,
        download: fileName(urls.screen),
        lang,
      },
      {
        href: urls.phone,
        label: `Version téléphone (${language})`,
        meta: `PNG · ${formatSize(INFOGRAPHIC_SIZES[`${file.base}_Mobile`] ?? 0)}`,
        download: fileName(urls.phone),
        lang,
      },
    ];
  });
}

async function loadGuichets(): Promise<GuichetSummary[] | null> {
  try {
    return await serverApi<GuichetSummary[]>("/guichets");
  } catch {
    return null;
  }
}

/** Fiche affichée d'une entrée du catalogue : fichiers, taille, date et aperçu. */
function resolveEntry(entry: ResourceEntry, guichets: GuichetSummary[], packAvailable: boolean): ResourceCardData {
  const base = {
    id: entry.id,
    title: entry.title,
    subtitle: entry.subtitle,
    reference: entry.reference,
    summary: entry.summary,
    audience: entry.audience,
    access: entry.access,
    accessNote: entry.accessNote,
  };
  const source = entry.source;
  switch (source.kind) {
    case "validated": {
      const item: ValidatedDocItem = VALIDATED_DOCS[source.doc];
      const href = `/telechargements/${item.file}`;
      return {
        ...base,
        reference: entry.reference ?? item.reference,
        version: item.version,
        date: item.date ?? VALIDATED_DATE,
        format: "PDF",
        size: formatSize(item.size),
        preview: previewOf(item.file),
        icon: "pdf",
        links: [{ href, label: "Télécharger", download: item.file }],
      };
    }
    case "public-file": {
      const file = PUBLIC_FILES[source.file];
      return {
        ...base,
        reference: entry.reference ?? (file.version.startsWith("Version") ? undefined : file.version),
        version: file.version.startsWith("Version") ? file.version : undefined,
        date: file.date,
        format: file.format,
        size: file.size,
        preview: previewOf(fileName(file.href)),
        icon: "pdf",
        links: [{ href: file.href, label: "Télécharger", download: fileName(file.href) }],
      };
    }
    case "tdr": {
      const links = guichets
        .filter((g) => g.tdrDownloadUrl)
        .map((g) => ({
          href: g.tdrDownloadUrl as string,
          label: `TDR-${g.code}-2026`,
          meta: ["PDF", g.tdrSizeBytes ? formatSize(g.tdrSizeBytes) : null].filter(Boolean).join(" · "),
          download: `TDR-${g.code}-2026.pdf`,
        }));
      if (links.length === 0) return { ...base, access: "À paraître", accessNote: entry.accessNote ?? entry.access, icon: "pending", links: [], pending: true };
      return { ...base, version: "Version 2026", date: PACK_DATE, format: `PDF (${links.length} fichiers)`, icon: "files", links };
    }
    case "infographic": {
      const fr = INFOGRAPHICS[source.name].fr;
      return { ...base, date: PACK_DATE, format: "PNG (écran et téléphone, FR et EN)", preview: previewOf(fr.base), icon: "files", links: infographicLinks(source.name) };
    }
    case "pack-maturite":
      return {
        ...base,
        format: "PDF",
        icon: "request",
        links: [{ href: FORMS.packMaturite, label: packAvailable ? "Télécharger le Pack Maturité 2027 (PDF)" : "Demander le Pack Maturité 2027" }],
      };
    case "links": {
      const docx = source.links.some((l) => l.meta?.includes("DOCX"));
      const dashboard = entry.access === "Tableau de bord";
      return {
        ...base,
        format: docx ? "Word (DOCX)" : dashboard ? "Outil en ligne" : undefined,
        icon: dashboard ? "dashboard" : entry.access === "Sur demande" || entry.access === "À paraître" ? "request" : "page",
        links: source.links.map((l) => ({ href: l.href, label: l.label })),
      };
    }
    case "coded": {
      // Registre des codes (mise à jour du 13 novembre 2026) : fichiers publiés, sinon page /ressources/<code> d'attente.
      const doc: CodedDocument = CODED_DOCUMENTS[source.doc];
      const coded = { ...base, summary: entry.summary ?? doc.summary, reference: entry.reference ?? doc.code, version: doc.version, date: doc.date };
      const [first] = doc.files;
      if (!first) {
        const links: ResourceLink[] = [
          ...(doc.related ?? []),
          ...(doc.code ? [{ href: resourceCodeHref(doc.code), label: "Fiche du document" }] : []),
        ];
        return { ...coded, icon: entry.access === "À paraître" ? "request" : "page", links };
      }
      return {
        ...coded,
        format: doc.files.map((f) => f.format).join(" et "),
        size: doc.files.length === 1 ? formatSize(first.size) : undefined,
        preview: first.format === "PDF" ? previewOf(first.file) : undefined,
        icon: doc.files.length > 1 ? "files" : "pdf",
        links: doc.files.map((f) => ({
          href: fileHref(f.file),
          label: doc.files.length > 1 ? `Télécharger (${f.format})` : "Télécharger",
          meta: doc.files.length > 1 ? `${f.format} · ${formatSize(f.size)}` : undefined,
          download: f.file,
        })),
      };
    }
    case "none":
      return { ...base, icon: "request", links: [] };
    case "pending":
      return { ...base, icon: "pending", links: [], pending: true };
  }
}

export default async function RessourcesPage() {
  const [guichets, packAvailable] = await Promise.all([loadGuichets(), packMaturiteAvailable()]);
  const groups: ResourceGroup[] = RESOURCE_CATEGORIES.map((category) => ({
    id: category.id,
    title: category.title,
    label: category.label,
    // API injoignable : les fiches des TDR sont retirées plutôt qu'annoncées « À paraître ».
    rows: RESOURCE_ENTRIES.filter((entry) => entry.category === category.id && (guichets || entry.source.kind !== "tdr")).map((entry) =>
      resolveEntry(entry, guichets ?? [], packAvailable),
    ),
  }));

  return (
    <>
      <PageHero
        title="Ressources à télécharger"
        lead="Tous les documents du Programme, au même endroit."
        intro={
          <p>
            Cette bibliothèque réunit les textes de référence, les guides, les manuels, les termes de référence et les modèles
            du Programme Génération Contenu Local. Chaque document indique sa version et sa date ; seule la version publiée ici
            fait foi.
          </p>
        }
      />

      <Section title="Accès" muted>
        <DataTable
          caption="Modes d'accès aux documents"
          headers={["Accès", "Signification"]}
          rows={[
            ["Libre", "Téléchargement direct, sans inscription."],
            ["Sur demande", "Téléchargement après saisie de votre nom, de votre organisation et de votre courriel."],
            ["Tableau de bord", "Disponible dans votre espace, après connexion, selon votre profil."],
          ]}
        />
      </Section>

      <section className="py-16 sm:py-20" aria-label="Bibliothèque des documents">
        <div className="container">
          {!guichets && (
            <ServiceUnavailable className="mb-8">Les termes de référence (TDR) des guichets sont momentanément indisponibles.</ServiceUnavailable>
          )}
          <ResourcesLibrary groups={groups} />
        </div>
      </section>

      <Section title="Utiliser ces documents" muted illustration={<SideIllustration name="attestation" />}>
        <Prose>
          <p>
            Les documents du Programme peuvent être cités à des fins d&apos;information, d&apos;enseignement ou de recherche, avec
            mention de la source. Leur reproduction ou leur utilisation commerciale nécessite l&apos;accord écrit de
            l&apos;Incubateur Génération Contenu Local. Les outils de calcul sont fournis à titre indicatif.
          </p>
          <p>
            Vous ne trouvez pas un document ? Écrivez à{" "}
            <a href="mailto:contact@generationcontenulocal.cd" className="break-all font-medium text-primary hover:underline">
              contact@generationcontenulocal.cd
            </a>
            .
          </p>
        </Prose>
        <CtaRow className="mt-8">
          <SearchResourcesButton />
          <CtaLink href={contactHref()} variant="outline">
            Nous contacter
          </CtaLink>
        </CtaRow>
      </Section>
    </>
  );
}
