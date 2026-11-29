/**
 * Produit le guide technique PDF a partir des chapitres Markdown de
 * docs/technical-guide/ (source de verite, rendue telle quelle).
 *
 * Usage :
 *   npx tsx scripts/generate-technical-guide-pdf.ts                    # PDF seul
 *   npx tsx scripts/generate-technical-guide-pdf.ts --refresh-images   # recapture d'abord les figures
 *
 * Chaine : Markdown -> HTML (marked) -> diagrammes Mermaid rendus en SVG dans la
 * page (bundle local de `mermaid`, aucun CDN) -> impression A4 par le Chromium de
 * Playwright -> en-tetes et pieds de page poses par pdf-lib.
 *
 * Sommaire pagine en deux passes : la premiere impression porte des marqueurs
 * invisibles en position absolue (sans effet sur la mise en page) a cote de
 * chaque titre ; `pdftotext` (poppler) indique la page de chaque marqueur, et la
 * seconde impression, identique sans les marqueurs, ecrit ces numeros. Sans
 * `pdftotext`, le sommaire est produit sans numeros de page.
 *
 * Figures : une image seule dans un paragraphe Markdown devient une figure
 * numerotee ; son texte alternatif (« Figure : … ») fournit la legende. Les
 * diagrammes Mermaid sont numerotes dans la meme suite, legendes par le titre
 * de la section qui les contient.
 *
 * Autres documents : `--config <fichier.json>` remplace les sources, le titre, la
 * couverture, l'en-tete et le chemin de sortie (voir `GuideConfig`) ; utilise par
 * `npm run docs:presentation` (docs/presentation/config.json). Sans `--config`,
 * le guide technique est produit comme avant.
 *
 * Encadres : un bloc cite dont la premiere ligne est `[!DEFINITION]`, `[!RETENIR]`,
 * `[!DIRE]`, `[!ATTENTION]` ou `[!SOURCE]` devient un encadre titre. Un diagramme
 * Mermaid dont la premiere ligne est `%% Figure : <legende>` prend cette legende.
 *
 * --refresh-images (facultatif) regenere les figures du document produit.
 * Avec --config docs/presentation/config.json, il regenere docs/presentation/images/ : copies des
 * captures de docs/user-guide/screenshots/ (PRESENTATION_SCREENSHOTS), certificat LSO repris de
 * docs/technical-guide/images/ (lancer d'abord le guide technique avec --refresh-images) et ecrans
 * USSD *404# rendus a partir des reponses reelles de ussd.services.handle, campagnes de demonstration
 * rouvertes dans une transaction annulee (aucun vote ni changement n'est enregistre).
 * Guide technique : regenere docs/technical-guide/images/ :
 *   - copie de captures de docs/user-guide/screenshots/ ;
 *   - captures de pages PUBLIQUES seulement (aucune connexion) sur GUIDE_BASE_URL
 *     (defaut http://localhost:3004) : /api-docs, /guichets en 375 px et 1280 px ;
 *   - document de decision LSO (ancien certificat) : backend/.venv/bin/python appelle
 *     arbitrage.tasks.build_decision_pdf sur une decision de la base locale,
 *     puis pdftoppm rend ses deux pages.
 */
import { chromium, type Browser } from "@playwright/test";
import { Marked, type Tokens } from "marked";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { presetCookieConsent } from "../tests/support/cookie-consent";

const ROOT = process.cwd();
const TECH_GUIDE_DIR = join(ROOT, "docs", "technical-guide");
const IMAGES_DIR = join(TECH_GUIDE_DIR, "images");
const MERMAID_JS = join(ROOT, "node_modules", "mermaid", "dist", "mermaid.min.js");

/** Ce qui distingue un document produit par ce script (chemins relatifs a la racine du depot). */
interface GuideConfig {
  sourceDir: string;
  chapters: string[];
  outPath: string;
  /** Titre du PDF (metadonnees et balise <title>). */
  documentTitle: string;
  subject: string;
  coverKicker: string;
  coverTitle: string;
  coverSubtitle: string;
  coverLead: string;
  /** Libelle de l'en-tete et du pied de page, ex. « Génération Contenu Local : Guide technique ». */
  headerLabel: string;
}

const TECHNICAL_GUIDE: GuideConfig = {
  sourceDir: "docs/technical-guide",
  chapters: [
    "README.md",
    "01-architecture-fonctionnelle.md",
    "02-architecture-technique.md",
    "03-modele-donnees.md",
    "04-securite.md",
    "05-deploiement.md",
    "06-exploitation.md",
    "07-moteur-arbitrage.md",
    "08-kyu.md",
    "09-calculateurs-tco.md",
    "10-tableaux-de-bord.md",
    "11-site-public-formulaires-technologies.md",
    "12-suivi-boursiers.md",
    "13-tableaux-de-bord-internes.md",
    "14-transparence-financiere.md",
    "15-fiches-enregistrement.md",
    "16-soutiens-contributeurs-partenaires.md",
    "17-co-research.md",
    "18-ecoute-signalements-particuliers-parrains.md",
    "19-registre-propriete-reelle.md",
    "20-foi-et-prosperite.md",
    "21-manifeste-messagerie-matching.md",
    "22-index-lso-classeurs-ecoute.md",
    "23-elle-fournit-transparence-agenda.md",
    "24-barometre-appels-d-offres.md",
    "25-architecture-deploiement.md",
    "26-elle-fournit-carrieres-gouvernance.md",
    "27-guichet-brevets-reserve-documents.md",
  ],
  outPath: "docs/technical-guide/guide-technique-gcl.pdf",
  documentTitle: "Guide technique : Plateforme GCL",
  subject: "Documentation technique de la plateforme numérique du programme GCL",
  coverKicker: "PROGRAMME NATIONAL",
  coverTitle: "Génération Contenu Local",
  coverSubtitle: "Guide technique de la plateforme",
  coverLead:
    "Architecture fonctionnelle et technique, modèle de données, sécurité, déploiement, exploitation, règles du " +
    "moteur d'évaluation et d'arbitrage de la valeur partagée, vérification des étudiants (KYU), calculateurs TCO, " +
    "tableaux de bord et documents officiels, site public, formulaires et Guichet international, suivi des boursiers et " +
    "paiement de la bourse par livrable, tableaux de bord internes de l'Incubateur (suivi du Mémoire-projet, Parcours MPME, " +
    "jurys), transparence financière (circuit de la dépense, espace partenaire, journal infalsifiable), fiches " +
    "d'enregistrement des profils, fiches Contributeur santé et Partenaire/Sponsor, binômes Co-Research, écoute et " +
    "soutien, « Signaler » (registre unique des plaintes), Particuliers et Parrains, Registre de la propriété réelle, " +
    "Foi et Prospérité et assistant plan d'affaires, Manifeste et documents de référence vérifiables, messagerie " +
    "d'encadrement et matching par domaine, index public des Licences Sociales d'Opérer et Comité d'évaluation LSO, " +
    "contrôle des classeurs, cellule d'écoute, candidature Elle Fournit, signalement des sollicitations suspectes, " +
    "budget réservé aux partenaires validés, agenda et documents par code, Baromètre citoyen de l'acceptabilité et " +
    "page Appels d'offres, architecture de déploiement du serveur de production, parcours Elle Fournit 2027 (pages en " +
    "trois langues, partenaires, candidature en huit étapes), page Carrières et engagement et fiches de la page Gouvernance, " +
    "Guichet Brevets Clé en Main, Réserve des ingénieurs du transfert technologique et module Documents (registre, versions, " +
    "filigranes, QR code de vérification, accusés de lecture). " +
    "Destiné au référent technique du Commanditaire et aux équipes chargées de maintenir, faire évoluer ou auditer la plateforme.",
  headerLabel: "Génération Contenu Local : Guide technique",
};

function loadConfig(): GuideConfig {
  const i = process.argv.indexOf("--config");
  if (i === -1) return TECHNICAL_GUIDE;
  const file = process.argv[i + 1];
  if (!file) throw new Error("--config attend le chemin d'un fichier JSON");
  const cfg = JSON.parse(readFileSync(resolve(ROOT, file), "utf8")) as Partial<GuideConfig>;
  const missing = (Object.keys(TECHNICAL_GUIDE) as (keyof GuideConfig)[]).filter((k) => cfg[k] === undefined);
  if (missing.length) throw new Error(`Configuration incomplete (${file}) : ${missing.join(", ")}`);
  return cfg as GuideConfig;
}

const CFG = loadConfig();
const GUIDE_DIR = join(ROOT, CFG.sourceDir);
const OUT_PATH = join(ROOT, CFG.outPath);
const CHAPTERS = CFG.chapters;

const CALLOUTS: Record<string, string> = {
  DEFINITION: "Définition",
  RETENIR: "À retenir",
  DIRE: "Ce qu'il faut dire",
  ATTENTION: "Attention",
  SOURCE: "Source",
};

// Identite visuelle du guide utilisateur (scripts/generate-user-guide-pdf.ts), alignee sur la charte de
// la plateforme (src/app/globals.css) : uniquement les couleurs du logo, bleu #0050B8 (couverture, titres,
// en-tetes de tableau, liens), jaune #F0C000 (decor) ; texte en quasi-noir et gris neutres, aucun bleu nuit.
const BRAND = "#0050B8";
const GOLD = "#F0C000";
const LINK = "#0050B8";
const INK = "#1C1C1C";
const MUTED = "#5C5C5C";
const LINE = "#DCE3EE";
const SOFT = "#EEF3FB";

const PROGRAMME_REF = "PNUD/YC/CNJ-GCL-2026-001";

// --- Utilitaires ---------------------------------------------------------------------------

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function chapterId(file: string): string {
  return file === "README.md" ? "ch-00" : `ch-${file.slice(0, 2)}`;
}

function hasCommand(cmd: string): boolean {
  try {
    execFileSync("which", [cmd], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

// --- Markdown -> HTML ----------------------------------------------------------------------

interface TocEntry {
  id: string;
  level: 1 | 2;
  title: string;
  chapter: string;
}

interface RenderState {
  toc: TocEntry[];
  figure: number;
  lastHeading: string;
  chapterTitle: string;
}

function renderChapter(file: string, state: RenderState, withMarkers: boolean): string {
  const source = readFileSync(join(GUIDE_DIR, file), "utf8");
  const chId = chapterId(file);
  const usedIds = new Set<string>();
  let h1Count = 0;

  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading(this: { parser: { parseInline: (t: Tokens.Generic[]) => string } }, token: Tokens.Heading) {
        const inner = this.parser.parseInline(token.tokens);
        const plain = stripTags(inner);
        if (token.depth === 1) h1Count += 1;
        // Un fichier peut porter plusieurs chapitres : chacun des suivants ouvre une page.
        const extraChapter = token.depth === 1 && h1Count > 1;
        let id = token.depth === 1 && !extraChapter ? chId : `${chId}-${slugify(plain)}`;
        while (usedIds.has(id)) id += "-b";
        usedIds.add(id);
        state.lastHeading = plain.replace(/^\d+(\.\d+)*\s+/, "");
        let marker = "";
        if (token.depth <= 2) {
          if (token.depth === 1) state.chapterTitle = plain;
          state.toc.push({ id, level: token.depth as 1 | 2, title: plain, chapter: state.chapterTitle });
          if (withMarkers) marker = `<span class="pm">@@${id}@@</span>`;
        }
        if (token.depth === 1) {
          const cls = extraChapter ? "chapter-head newpage" : "chapter-head";
          return `<header class="${cls}" id="${id}">${marker}<h1>${inner}</h1><div class="rule"></div></header>\n`;
        }
        return `<h${token.depth} id="${id}">${marker}${inner}</h${token.depth}>\n`;
      },
      code(token: Tokens.Code) {
        if (token.lang === "mermaid") {
          state.figure += 1;
          const custom = /^%%\s*Figure\s*[—–:-]\s*(.+)$/m.exec(token.text.split("\n")[0] ?? "");
          const caption = custom?.[1]?.trim() ?? state.lastHeading;
          return (
            `<figure class="diagram"><div class="mermaid">${escapeHtml(token.text)}</div>` +
            `<figcaption>Figure ${state.figure} : ${escapeHtml(caption)}</figcaption></figure>\n`
          );
        }
        // Bloc dont la ligne la plus longue depasserait la largeur utile : police
        // reduite (jusqu'a 6,3 pt) pour garder l'alignement des colonnes ; au-dela,
        // la ligne est renvoyee a la ligne (pre-wrap).
        const longest = Math.max(...token.text.split("\n").map((l) => l.length));
        const size = Math.max(6.3, Math.min(7.6, 470 / (longest * 0.61)));
        const lang = token.lang ? ` data-lang="${escapeHtml(token.lang)}"` : "";
        return `<pre${lang} style="font-size:${size.toFixed(2)}pt"><code>${escapeHtml(token.text)}</code></pre>\n`;
      },
      paragraph(this: { parser: { parseInline: (t: Tokens.Generic[]) => string } }, token: Tokens.Paragraph) {
        const meaningful = token.tokens.filter((t) => !(t.type === "text" && t.raw.trim() === "") && t.type !== "br");
        if (meaningful.length > 0 && meaningful.every((t) => t.type === "image")) {
          return meaningful
            .map((t) => {
              const img = t as Tokens.Image;
              state.figure += 1;
              const caption = img.text.replace(/^Figure\s*[—–:-]\s*/i, "");
              const src = pathToFileURL(resolve(GUIDE_DIR, img.href)).href;
              return (
                `<figure class="shot"><img src="${src}" alt="${escapeHtml(caption)}">` +
                `<figcaption>Figure ${state.figure} : ${escapeHtml(caption)}</figcaption></figure>\n`
              );
            })
            .join("");
        }
        return `<p>${this.parser.parseInline(token.tokens)}</p>\n`;
      },
      link(this: { parser: { parseInline: (t: Tokens.Generic[]) => string } }, token: Tokens.Link) {
        const inner = this.parser.parseInline(token.tokens);
        const href = token.href;
        if (/^https?:|^mailto:/.test(href)) {
          return `<span class="ext">${inner}</span>`;
        }
        const [path = "", fragment] = href.split("#");
        const target = posix.basename(path);
        if (path === "" && fragment) return `<a href="#${chId}-${fragment}">${inner}</a>`;
        if (CHAPTERS.includes(target) && posix.dirname(path) === ".") {
          return `<a href="#${chapterId(target)}">${inner}</a>`;
        }
        // Lien vers un autre fichier du depot : non cliquable dans le PDF, chemin rappele.
        const repoPath = relative(ROOT, resolve(GUIDE_DIR, path)).split("\\").join("/");
        const alreadyNamed = stripTags(inner).includes(posix.basename(repoPath));
        return alreadyNamed
          ? `<span class="xref">${inner}</span>`
          : `<span class="xref">${inner}</span> <span class="path">(${escapeHtml(repoPath)})</span>`;
      },
      table(this: { parser: { parseInline: (t: Tokens.Generic[]) => string } }, token: Tokens.Table) {
        const cols = token.header.length;
        const cls = cols >= 6 ? "wide xwide" : cols >= 5 ? "wide" : "";
        const align = (i: number) => {
          const a = token.align[i];
          return a ? ` style="text-align:${a}"` : "";
        };
        const head = token.header.map((c, i) => `<th${align(i)}>${this.parser.parseInline(c.tokens)}</th>`).join("");
        const body = token.rows
          .map((row) => `<tr>${row.map((c, i) => `<td${align(i)}>${this.parser.parseInline(c.tokens)}</td>`).join("")}</tr>`)
          .join("\n");
        return `<table class="${cls}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>\n`;
      },
      codespan(token: Tokens.Codespan) {
        // Identifiants longs (chemins, routes, noms qualifies) : points de coupure
        // apres / . _ : afin qu'un tableau ne deborde jamais, sans pour autant
        // ecraser les colonnes qui ne contiennent que des identifiants courts.
        const text = escapeHtml(token.text);
        if (token.text.length <= 18) return `<code>${text}</code>`;
        return `<code class="long">${text.replace(/([/._:,=]|&amp;)/g, "$1<wbr>")}</code>`;
      },
      blockquote(this: { parser: { parse: (t: Tokens.Generic[]) => string } }, token: Tokens.Blockquote) {
        const first = token.tokens[0];
        const match = first?.type === "paragraph" ? /^\[!([A-Z]+)\][ \t]*\n?/.exec((first as Tokens.Paragraph).raw) : null;
        const kind = match?.[1];
        if (!match || !kind || !CALLOUTS[kind]) return `<blockquote>\n${this.parser.parse(token.tokens)}</blockquote>\n`;
        const para = first as Tokens.Paragraph;
        const rest = para.raw.slice(match[0].length);
        const head = rest.trim() ? marked.lexer(rest) : [];
        const body = this.parser.parse([...head, ...token.tokens.slice(1)] as Tokens.Generic[]);
        return `<aside class="callout ${kind.toLowerCase()}"><div class="callout-title">${CALLOUTS[kind]}</div>${body}</aside>\n`;
      },
      hr() {
        return `<hr>\n`;
      },
    },
  });

  return `<section class="chapter" data-chapter="${chId}">\n${marked.parse(source, { async: false }) as string}</section>\n`;
}

// --- Gabarit -------------------------------------------------------------------------------

const CSS = `
@page { size: A4; margin: 22mm 18mm 20mm 18mm; }
@page cover { margin: 0; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: ${INK};
  font-size: 9.6pt; line-height: 1.45; hyphens: auto; }
.pm { position: absolute; font-size: 2px; color: #fff; }

/* Couverture */
.cover { page: cover; width: 210mm; height: 297mm; background: ${BRAND}; color: #fff; position: relative;
  padding: 0 21mm; overflow: hidden; break-after: page; }
.cover .kicker { position: absolute; top: 70mm; font-size: 13pt; letter-spacing: 2pt; }
.cover .title { position: absolute; top: 80mm; font-size: 38pt; font-weight: 700; line-height: 1.1; }
.cover .subtitle { position: absolute; top: 105mm; color: ${GOLD}; font-size: 22pt; }
.cover .lead { position: absolute; top: 125mm; width: 166mm; color: #E6EEF9; font-size: 11pt; line-height: 1.6; }
.cover .meta { position: absolute; bottom: 24mm; color: #E6EEF9; font-size: 10pt; line-height: 1.6; }

/* Sommaire */
.toc { break-after: page; }
.toc h1 { color: ${BRAND}; font-size: 24pt; font-weight: 400; margin: 0 0 8mm; }
.toc ol { list-style: none; margin: 0; padding: 0; }
.toc li { display: flex; align-items: baseline; gap: 2mm; }
.toc li a { color: inherit; text-decoration: none; }
.toc li .dots { flex: 1; border-bottom: 0.6pt dotted ${LINE}; transform: translateY(-2pt); }
.toc li .pg { min-width: 8mm; text-align: right; font-variant-numeric: tabular-nums; }
.toc li.l1 { font-size: 11.5pt; font-weight: 700; color: ${BRAND}; margin-top: 3.2mm; }
.toc li.l2 { font-size: 9.2pt; color: ${INK}; padding-left: 7mm; margin-top: 0.8mm; }
.toc li.l2 .pg { color: ${MUTED}; }

/* Chapitres */
.chapter { break-before: page; }
.chapter-head { margin: 0 0 6mm; }
.chapter-head h1 { color: ${BRAND}; font-size: 21pt; line-height: 1.2; margin: 0 0 3mm; font-weight: 700; }
.chapter-head .rule { width: 60pt; height: 3pt; background: ${GOLD}; }
.chapter-head.newpage { break-before: page; }
h2 { color: ${BRAND}; font-size: 14pt; margin: 7mm 0 2.5mm; line-height: 1.25; break-after: avoid; }
h3 { color: ${INK}; font-size: 11.5pt; margin: 5mm 0 2mm; break-after: avoid; }
h4 { color: ${BRAND}; font-size: 10pt; margin: 4mm 0 1.5mm; break-after: avoid; }
p { margin: 0 0 2.4mm; orphans: 3; widows: 3; }
ul, ol { margin: 0 0 2.6mm; padding-left: 6mm; }
li { margin: 0 0 1mm; }
li > p { margin: 0; }
strong { color: #111827; }
a { color: ${LINK}; text-decoration: none; }
.xref { color: ${LINK}; }
.ext { color: ${LINK}; }
.path { color: ${MUTED}; font-size: 8pt; font-family: Menlo, "SF Mono", Consolas, monospace; }
hr { border: 0; border-top: 0.6pt solid ${LINE}; margin: 5mm 0; }
code { font-family: Menlo, "SF Mono", Consolas, monospace; font-size: 0.86em; background: ${SOFT};
  color: #1C1C1C; padding: 0.2pt 1pt; border-radius: 2pt; overflow-wrap: break-word; hyphens: none; }
pre { background: #f6f7fb; border: 0.6pt solid ${LINE}; border-left: 2.5pt solid ${BRAND}; border-radius: 2pt;
  padding: 2.6mm 3mm; margin: 0 0 3mm; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 7.6pt;
  line-height: 1.45; break-inside: avoid; }
pre code { background: none; color: ${INK}; padding: 0; font-size: 1em; }

/* Tableaux */
table { width: 100%; border-collapse: collapse; margin: 1mm 0 3.5mm; font-size: 8.3pt; line-height: 1.35; }
table.wide { font-size: 7.6pt; }
table.xwide { font-size: 7.1pt; }
thead { display: table-header-group; }
th { background: ${BRAND}; color: #fff; text-align: left; font-weight: 700; padding: 1.6mm 1.8mm; vertical-align: bottom;
  hyphens: manual; }
th code { background: rgba(255,255,255,0.15); color: #fff; }
td { padding: 1.5mm 1.8mm; border-bottom: 0.6pt solid ${LINE}; vertical-align: top; overflow-wrap: break-word; }
tbody tr:nth-child(even) td { background: #f8f9fd; }
tr { break-inside: avoid; }
td:first-child { font-weight: 600; }

/* Figures */
figure { margin: 3mm 0 4.5mm; break-inside: avoid; text-align: center; }
figure.shot img { max-width: 100%; max-height: 150mm; border: 0.6pt solid ${LINE}; }
figure.diagram .mermaid { display: flex; justify-content: center; hyphens: manual; }
figure.diagram svg { max-width: 100% !important; height: auto; max-height: 215mm; }
figcaption { color: ${MUTED}; font-style: italic; font-size: 8.3pt; margin-top: 1.8mm; }

/* Blocs cites et encadres ([!DEFINITION], [!RETENIR], [!DIRE], [!ATTENTION], [!SOURCE]) */
blockquote { margin: 0 0 3mm; padding: 1mm 0 1mm 3.5mm; border-left: 2pt solid ${LINE}; color: #374151; }
.callout { margin: 1mm 0 3.5mm; padding: 2.4mm 3.2mm 1.2mm; border-radius: 2.5pt; border-left: 3pt solid ${BRAND};
  background: ${SOFT}; break-inside: avoid; }
.callout-title { font-weight: 700; font-size: 8pt; letter-spacing: 0.6pt; text-transform: uppercase; color: ${BRAND};
  margin-bottom: 1.2mm; }
.callout p, .callout ul, .callout ol, .callout table { margin-bottom: 1.6mm; }
.callout table { background: #fff; }
.callout.retenir { background: #fffbe0; border-left-color: ${GOLD}; }
.callout.retenir .callout-title { color: #B83200; }
.callout.dire { background: #ecfdf3; border-left-color: #15803d; }
.callout.dire .callout-title { color: #15803d; }
.callout.attention { background: #fef2f2; border-left-color: #b91c1c; }
.callout.attention .callout-title { color: #b91c1c; }
.callout.source { background: #f8fafc; border-left-color: #64748b; font-size: 8.6pt; }
.callout.source .callout-title { color: #475569; }
`;

function buildToc(toc: TocEntry[], pages: Map<string, number> | null): string {
  const items = toc
    .map((e) => {
      const pg = pages ? String(pages.get(e.id) ?? "") : "";
      return `<li class="l${e.level}"><a href="#${e.id}">${escapeHtml(e.title)}</a><span class="dots"></span><span class="pg">${pg}</span></li>`;
    })
    .join("\n");
  return `<section class="toc"><h1>Sommaire</h1><ol>${items}</ol></section>`;
}

function buildHtml(pages: Map<string, number> | null, withMarkers: boolean): { html: string; toc: TocEntry[] } {
  const state: RenderState = { toc: [], figure: 0, lastHeading: "", chapterTitle: "" };
  const body = CHAPTERS.map((f) => renderChapter(f, state, withMarkers)).join("\n");
  const date = new Date().toLocaleDateString("fr-FR", { year: "numeric", month: "long", day: "numeric" });
  const cover = `
<section class="cover">
  <div class="kicker">${escapeHtml(CFG.coverKicker)}</div>
  <div class="title">${escapeHtml(CFG.coverTitle)}</div>
  <div class="subtitle">${escapeHtml(CFG.coverSubtitle)}</div>
  <div class="lead">${escapeHtml(CFG.coverLead)}</div>
  <div class="meta">Référence programme : ${PROGRAMME_REF}<br>${date}</div>
</section>`;
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${escapeHtml(CFG.documentTitle)}</title>
<style>${CSS}</style></head><body>${cover}${buildToc(state.toc, pages)}${body}</body></html>`;
  return { html, toc: state.toc };
}

// --- Impression ----------------------------------------------------------------------------

async function printPdf(browser: Browser, html: string, workDir: string, name: string): Promise<Buffer> {
  const htmlPath = join(workDir, `${name}.html`);
  writeFileSync(htmlPath, html);
  const page = await browser.newPage();
  try {
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
    await page.addScriptTag({ path: MERMAID_JS });
    await page.evaluate(async () => {
      const w = window as unknown as {
        mermaid: { initialize: (c: unknown) => void; run: (o: unknown) => Promise<void> };
      };
      w.mermaid.initialize({
        startOnLoad: false,
        theme: "base",
        securityLevel: "strict",
        fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
        themeVariables: {
          fontSize: "14px",
          primaryColor: "#EFF5FF",
          primaryBorderColor: "#0057B8",
          primaryTextColor: "#1f2937",
          lineColor: "#0057B8",
          secondaryColor: "#fff4e0",
          tertiaryColor: "#f8fafc",
          clusterBkg: "#f8f9fd",
          clusterBorder: "#E6EEF9",
          actorBkg: "#EFF5FF",
          actorBorder: "#0057B8",
          signalColor: "#1f2937",
          noteBkgColor: "#fff4e0",
          edgeLabelBackground: "#ffffff",
        },
        flowchart: { useMaxWidth: true, htmlLabels: true },
        sequence: { useMaxWidth: true, mirrorActors: false },
        er: { useMaxWidth: true },
        state: { useMaxWidth: true },
      });
      await w.mermaid.run({ querySelector: ".mermaid" });
    });
    const failed = await page.$$eval(".mermaid", (els) => els.filter((e) => !e.querySelector("svg")).length);
    if (failed > 0) throw new Error(`${failed} diagramme(s) Mermaid non rendu(s)`);
    await page.evaluate(() => document.fonts.ready);
    return Buffer.from(await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true }));
  } finally {
    await page.close();
  }
}

/** Page (1-based) de chaque marqueur, via pdftotext. */
function locateMarkers(pdfPath: string): Map<string, number> {
  const text = execFileSync("pdftotext", ["-enc", "UTF-8", pdfPath, "-"], { maxBuffer: 64 * 1024 * 1024 }).toString("utf8");
  const pages = new Map<string, number>();
  text.split("\f").forEach((pageText, i) => {
    for (const m of pageText.matchAll(/@@([a-z0-9-]+)@@/g)) {
      if (m[1] && !pages.has(m[1])) pages.set(m[1], i + 1);
    }
  });
  return pages;
}

// --- En-tetes et pieds de page --------------------------------------------------------------

/** Polices standard PDF : encodage WinAnsi. */
function winAnsi(value: string): string {
  return value
    .replace(/[≥]/g, ">=")
    .replace(/[≤]/g, "<=")
    .replace(/[−]/g, "-")
    .replace(/[→]/g, "->")
    .replace(/[’]/g, "'")
    .replace(/[^\x20-\x7e\u00a0-\u00ff\u2013\u2014\u2018-\u201e\u2026\u0152\u0153]/g, "");
}

function hex(color: string) {
  const n = parseInt(color.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

async function stampPages(pdfBytes: Buffer, toc: TocEntry[], pages: Map<string, number> | null): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes);
  const font: PDFFont = await doc.embedFont(StandardFonts.Helvetica);
  const bold: PDFFont = await doc.embedFont(StandardFonts.HelveticaBold);
  const chapterStarts = toc
    .filter((e) => e.level === 1)
    .map((e) => ({ title: e.title, page: pages?.get(e.id) ?? Number.POSITIVE_INFINITY }));
  const firstChapterPage = Math.min(...chapterStarts.map((c) => c.page));

  doc.setTitle(CFG.documentTitle);
  doc.setAuthor("Programme Génération Contenu Local");
  doc.setSubject(CFG.subject);
  doc.setLanguage("fr-FR");

  doc.getPages().forEach((page, index) => {
    const n = index + 1;
    if (n === 1) return; // couverture
    const { width, height } = page.getSize();
    const left = 51; // 18 mm
    const right = width - 51;

    let running = "Sommaire";
    if (n >= firstChapterPage) {
      for (const c of chapterStarts) if (c.page <= n) running = c.title;
    }
    const label = winAnsi(CFG.headerLabel);
    page.drawText(label, { x: left, y: height - 40, size: 7.5, font, color: hex(MUTED) });
    const chapter = winAnsi(running);
    const cw = bold.widthOfTextAtSize(chapter, 7.5);
    page.drawText(chapter, { x: right - cw, y: height - 40, size: 7.5, font: bold, color: hex(BRAND) });
    page.drawLine({ start: { x: left, y: height - 45 }, end: { x: right, y: height - 45 }, thickness: 0.5, color: hex(LINE) });
    page.drawRectangle({ x: left, y: height - 46, width: 24, height: 1.6, color: hex(GOLD) });

    const footer = winAnsi(`${CFG.headerLabel}, page ${n}`);
    const fw = font.widthOfTextAtSize(footer, 8);
    page.drawText(footer, { x: (width - fw) / 2, y: 28, size: 8, font, color: hex(MUTED) });
  });
  return doc.save();
}

// --- Figures (--refresh-images) ---------------------------------------------------------------

const REUSED_SCREENSHOTS: Record<string, string> = {
  "24-admin-audit.png": "admin-journal-audit.png",
  "57-admin-grille-detail.png": "admin-grille-ivp.png",
  "58-admin-seuils.png": "admin-seuils.png",
  "60-admin-campagne-detail.png": "admin-campagne-iac.png",
  "36-do-decision-histogramme.png": "decision-histogramme.png",
  "42-reg-tableau-de-bord.png": "regulateur-tableau-de-bord.png",
  "43-reg-ecarts.png": "regulateur-ecarts.png",
  "38-verification-certificat.png": "verification-certificat.png",
  // KYU (captures de scripts/capture-guide-kyu.ts).
  "s6-04-code-sms-demonstration.png": "kyu-etape1-code-demo.png",
  "s6-17-dossier-alertes.png": "kyu-revue-alertes.png",
  "s6-18-presence-video.png": "kyu-revue-presence.png",
  "k-20-enregistrer-cle.png": "kyu-cle-securite.png",
  "k-32-tableau-de-bord-72h.png": "kyu-tableau-72h.png",
  "k-40-admin-parametres.png": "kyu-admin-parametres.png",
  // Dossier des contenus v1.8 (captures de scripts/capture-guide-v18.ts et capture-user-guide-screenshots.ts).
  "01b-menu-programme.png": "site-menu-programme.png",
  "100-admin-routage.png": "admin-routage.png",
  "85-agenda.png": "agenda-public.png",
  "s13-09-admin-rapprochement.png": "admin-technologie-appariement.png",
  "105-verifier-revoque.png": "verifier-revoque.png",
  "102-pme-mes-documents.png": "pme-mes-documents.png",
  // Dossier developpeur v3.1 (captures de scripts/capture-guide-v31.ts).
  "167-institution-indicateurs.png": "institution-indicateurs.png",
  "171-suivi-memoire-projet.png": "suivi-memoire-projet.png",
  "213-suivi-jurys-pv-signe.png": "jurys-pv-signe.png",
  "227-validation-double-signature.png": "finance-double-signature.png",
  "235-audit-journal-verifie.png": "finance-journal-verifie.png",
  "238-partenaire-niveau-2.png": "partenaire-transparence.png",
  // Fiches d'enregistrement, fiches de soutien et binomes Co-Research (captures de scripts/capture-guide-fiches.ts).
  "fe-23-admin-cadre-reserve.png": "fiches-cadre-reserve.png",
  "ps-11-admin-cadre-reserve.png": "soutiens-partenaire-cadre.png",
  "cr-12-admin-capital-51-49.png": "coresearch-capital-51-49.png",
  // Integration du 6 novembre 2026 (chapitre 21).
  "in-15-verification-note.png": "verification-reference.png",
  "in-09-admin-manifeste-a-valider.png": "admin-manifeste.png",
  "in-32-etudiant-fil.png": "messagerie-fil.png",
  "in-40-suivi-message-lu.png": "messagerie-signalement-suivi.png",
  "in-43-etudiant-suggestions.png": "matching-suggestions.png",
  // Lots des 12 et 13 novembre 2026 (chapitres 22 et 23).
  "l13-08-index-lso-attente.png": "index-lso-attente.png",
  "l13-17-admin-index-lso.png": "admin-index-lso.png",
  "l13-21-admin-classeurs.png": "admin-classeurs.png",
  "l13-02-transparence-signaler.png": "transparence-signaler.png",
  "l13-15-admin-sollicitations.png": "admin-sollicitations.png",
  "l13-16-partenaire-budget.png": "partenaire-budget.png",
  "l13-07-ressources-code.png": "ressources-code.png",
  "l13-07b-ressources-code-attente.png": "ressources-code-attente.png",
  "l13-19-fidele-designation.png": "fidele-designation.png",
  // Lot du 14 novembre 2026 (commit f0092f3, chapitre 24).
  "l14-01-barometre.png": "barometre.png",
  "l14-02-barometre-faire-entendre.png": "barometre-faire-entendre.png",
  "l14-04-barometre-suivi.png": "barometre-suivi.png",
  "l14-10-programme-signalements.png": "barometre-signalements-programme.png",
  "l14-07-appels-d-offres.png": "appels-d-offres.png",
  "l14-07b-offres-en-cours.png": "offres-en-cours.png",
  "l14-03-barometre-envoye.png": "barometre-envoye.png",
  "l14-08-admin-appels-d-offres.png": "admin-appels-d-offres.png",
  // Envois des 18 et 19 novembre 2026 (commits e1f1b88 et c8b3cf3, chapitre 26). Le formulaire et le comite Elle Fournit
  // remplacent les captures du lot du 13 novembre (l13-13, l13-14).
  "l19-01-accueil.png": "accueil-a-la-une.png",
  "l19-02-elle-fournit.png": "elle-fournit-page.png",
  "l19-03-elle-fournit-partenaires.png": "elle-fournit-partenaires.png",
  "l19-06-candidature-etape1.png": "elle-fournit-formulaire.png",
  "l19-21-comite-elle-fournit.png": "comite-elle-fournit.png",
  "l19-20-admin-elle-fournit.png": "admin-elle-fournit.png",
  "l19-24-do-elle-fournit.png": "do-elle-fournit.png",
  "l19-07-carrieres.png": "carrieres.png",
  "l19-22-admin-carrieres.png": "admin-carrieres.png",
  "l19-08-gouvernance.png": "gouvernance-equipe.png",
  "l19-23-admin-equipe.png": "admin-equipe.png",
  "l19-09-ecoute.png": "ecoute-page.png",
  // Envoi du 23 novembre 2026 (commit 234faf2, chapitre 27) : Guichet Brevets, Reserve des ingenieurs, module Documents.
  "l23-01-guichet-brevets.png": "guichet-brevets.png",
  "l23-03-reserve-ingenieurs.png": "reserve-ingenieurs.png",
  "l23-05-appels-a-candidatures.png": "appels-a-candidatures.png",
  "l23-10-ingenieur-tableau-de-bord.png": "ingenieur-tableau-de-bord.png",
  "l23-11-ingenieur-fiche-etape1.png": "ingenieur-fiche.png",
  "l23-20-admin-reserve.png": "admin-reserve-ingenieurs.png",
  "l23-21-admin-canaux.png": "admin-canaux-pages.png",
  "l23-22-do-lettres.png": "do-lettres-guichet-brevets.png",
  "l23-30-documentaire-registre.png": "documentaire-registre.png",
  "l23-30b-documentaire-fiche.png": "documentaire-fiche.png",
  "l23-31-espace-administrateurs.png": "espace-administrateurs.png",
  "l23-32-documentaire-journal.png": "documentaire-journal.png",
  "l23-33-verifier-document.png": "verifier-document-qr.png",
};

/** Figures du document de presentation (docs/presentation/images/) : captures du guide utilisateur. */
const PRESENTATION_SCREENSHOTS: Record<string, string> = {
  "57-admin-grille-detail.png": "admin-grille-ivp.png",
  "55-admin-arbitrage.png": "admin-moteur.png",
  "58-admin-seuils.png": "admin-seuils.png",
  "s5-07-certification.png": "auditeur-certification.png",
  "51-aud-missions.png": "auditeur-missions.png",
  "s2-16-brigade-avancement.png": "brigade-avancement.png",
  "60-admin-campagne-detail.png": "campagne-iac-nzuri.png",
  "s5-11-regulateur-tranche.png": "contestation-tranchee.png",
  "36-do-decision-histogramme.png": "decision-histogramme-nzuri.png",
  "37-do-decision-verrous.png": "decision-kitoko.png",
  "48-reg-decision-mwinda.png": "decision-mwinda.png",
  "35-do-decision.png": "decision-nzuri.png",
  "48b-reg-decision-publication.png": "decision-publication.png",
  "s5-03-declencher-audit.png": "declencher-audit.png",
  "32-do-tableau-de-bord.png": "do-tableau-de-bord.png",
  // Ancienne capture 64-citoyen-doleance-code.png remplacee par l'accuse du Barometre citoyen (14 novembre 2026).
  "l14-03-barometre-envoye.png": "doleance-code.png",
  "63-citoyen-doleance-formulaire.png": "doleance-formulaire.png",
  "50-reg-doleances.png": "doleances-regulateur.png",
  "41-do-doleances-traitement.png": "doleances-traitement.png",
  "28-pme-evaluation-validee.png": "evaluation-scellee.png",
  "27-pme-grille-saisie.png": "grille-saisie-ivp.png",
  "65-citoyen-index-lso.png": "index-public.png",
  "30-pme-bloquee.png": "pme-bloquee.png",
  "25-pme-tableau-de-bord.png": "pme-tableau-de-bord.png",
  "s2-17-admin-quorum-atteint.png": "quorum-atteint.png",
  "49-reg-auditeurs.png": "regulateur-auditeurs.png",
  "43-reg-ecarts.png": "regulateur-ecarts.png",
  "45-reg-entite-detail.png": "regulateur-fiche-mwinda.png",
  "46-reg-file.png": "regulateur-file.png",
  "47-reg-evaluation-iiac.png": "regulateur-iiac-mwinda.png",
  "42-reg-tableau-de-bord.png": "regulateur-tableau-de-bord.png",
  "38-verification-certificat.png": "verification-certificat.png",
  "s2-27-verification-falsifie.png": "verification-falsifie.png",
};

function backendPython(code: string, args: string[] = []): string {
  const backend = join(ROOT, "backend");
  return execFileSync(join(backend, ".venv", "bin", "python"), ["-c", code, ...args], {
    cwd: backend,
    env: { ...process.env, DJANGO_SETTINGS_MODULE: "config.settings" },
    encoding: "utf8",
  });
}

/**
 * Ecrans du sondage USSD *404# : reponses reelles de `ussd.services.handle` pour un menage de Nzuri
 * (choix de la concession, trois questions, vote, second appel du meme numero), dans une transaction
 * annulee a la fin (aucun vote ni session conserves). Mis en page aux couleurs du logo.
 */
async function renderUssdScreens(browser: Browser, out: string): Promise<void> {
  const code = [
    "import django, json",
    "django.setup()",
    "from django.db import transaction",
    "from ussd.services import handle",
    "from collecte.models import Campaign",
    "class Rollback(Exception):",
    "    pass",
    "replies = []",
    "try:",
    "    with transaction.atomic():",
    "        # Campagnes du jeu de demonstration rouvertes le temps de la transaction (annulee) : les",
    "        # campagnes sont closes en base, le menu montre les concessions comme pendant une collecte.",
    "        Campaign.objects.filter(entity__name__in=['Nzuri Cuivre & Cobalt SA', 'Kitoko Mining Resources SARL', 'Mwinda Metals SA']).update(status=Campaign.Status.OPEN, ussd_code='*404#')",
    "        first = handle('guide-ussd-figure', '+243990009999', '*404#', '')",
    "        replies.append(first)",
    "        lines = [l for l in first.splitlines() if 'Nzuri' in l]",
    "        text = lines[0].split('.')[0].strip() if lines else ''",
    "        steps = [text, text + '*1', text + '*1*2', text + '*1*2*1'] if text else ['1', '1*2', '1*2*1']",
    "        for s in steps:",
    "            replies.append(handle('guide-ussd-figure', '+243990009999', '*404#', s))",
    "        replies.append(handle('guide-ussd-figure-2', '+243990009999', '*404#', text))",
    "        raise Rollback()",
    "except Rollback:",
    "    pass",
    "print('USSD=' + json.dumps(replies))",
  ].join("\n");
  const line = backendPython(code).split("\n").find((l) => l.startsWith("USSD="));
  if (!line) throw new Error("Reponses USSD introuvables");
  const replies = JSON.parse(line.slice(5)) as string[];
  const hasMenu = replies[0]!.includes("Choisissez la concession");
  const screens = hasMenu
    ? [
        { title: "1. Le ménage compose *404#", reply: replies[0]!, answer: "1" },
        { title: "2. Question qui compte pour AC1.3", reply: replies[1]!, answer: "1", note: "(favorable)" },
        { title: "3. Question conservée", reply: replies[2]!, answer: "2" },
        { title: "4. Question conservée", reply: replies[3]!, answer: "1" },
        { title: "5. Vote enregistré", reply: replies[4]!, second: replies[5]! },
      ]
    : [
        { title: "1. Question qui compte pour AC1.3", reply: replies[0]!, answer: "1", note: "(favorable)" },
        { title: "2. Question conservée", reply: replies[1]!, answer: "2" },
        { title: "3. Question conservée", reply: replies[2]!, answer: "1" },
        { title: "4. Vote enregistré", reply: replies[3]!, second: replies[4]! },
      ];
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const body = (reply: string) => {
    const [kind, ...rest] = reply.split(" ");
    return `<span class="tag">${esc(kind!)}</span><div class="txt">${esc(rest.join(" "))}</div>`;
  };
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body { margin: 0; padding: 4px; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; background: #fff; }
    .row { display: flex; gap: 22px; width: max-content; }
    .card { width: 330px; border: 3px solid ${BRAND}; border-radius: 26px; padding: 20px 18px 16px; display: flex; flex-direction: column; }
    h3 { margin: 0 0 18px; min-height: 44px; color: ${BRAND}; font-size: 17px; text-align: center; }
    .screen { background: #1C1C1C; color: #fff; border-radius: 12px; padding: 16px; height: 350px; font: 17px/1.6 Menlo, Consolas, monospace; }
    .tag { display: inline-block; background: ${GOLD}; color: #1C1C1C; font-weight: 700; padding: 0 6px; border-radius: 4px; }
    .txt { white-space: pre-wrap; margin-top: 4px; }
    .sub { color: #B3B3B3; margin-top: 30px; font-size: 15px; }
    .foot { margin-top: 16px; text-align: center; color: #1C1C1C; font-size: 17px; }
    .key { display: inline-block; border: 1.5px solid ${BRAND}; border-radius: 6px; padding: 1px 10px; font-weight: 700; margin-left: 4px; }
  </style></head><body><div class="row">${screens
    .map(
      (s) => `<div class="card"><h3>${esc(s.title)}</h3><div class="screen">${body(s.reply)}${
        "second" in s && s.second ? `<div class="sub">Second appel du même numéro :</div>${body(s.second)}` : ""
      }</div><div class="foot">${
        "answer" in s && s.answer ? `Réponse : <span class="key">${s.answer}</span> ${"note" in s && s.note ? s.note : ""}` : "Numéro haché, un vote"
      }</div></div>`,
    )
    .join("")}</div></body></html>`;
  const context = await browser.newContext({ deviceScaleFactor: 1.1 });
  const page = await context.newPage();
  await page.setContent(html);
  await page.locator(".row").screenshot({ path: out });
  await context.close();
}

async function refreshPresentationImages(browser: Browser): Promise<void> {
  const dir = join(GUIDE_DIR, "images");
  mkdirSync(dir, { recursive: true });
  const shots = join(ROOT, "docs", "user-guide", "screenshots");
  for (const [from, to] of Object.entries(PRESENTATION_SCREENSHOTS)) copyFileSync(join(shots, from), join(dir, to));
  copyFileSync(join(IMAGES_DIR, "certificat-lso.png"), join(dir, "certificat-lso.png"));
  await renderUssdScreens(browser, join(dir, "ussd-ecrans.png"));
  console.log(`Figures regenerees dans ${relative(ROOT, dir)}/`);
}

/** Juxtapose des images a hauteur egale, chacune cernee d'un filet gris. */
async function sideBySide(inputs: Buffer[], height: number, out: string, gap = 40): Promise<void> {
  const framed = await Promise.all(
    inputs.map(async (buf) => {
      const resized = await sharp(buf).resize({ height: height - 4 }).png().toBuffer();
      return sharp(resized).extend({ top: 2, bottom: 2, left: 2, right: 2, background: LINE }).png().toBuffer();
    }),
  );
  const metas = await Promise.all(framed.map((b) => sharp(b).metadata()));
  const total = metas.reduce((s, m) => s + (m.width ?? 0), 0) + gap * (framed.length - 1);
  let x = 0;
  const composites = framed.map((input, i) => {
    const entry = { input, left: x, top: 0 };
    x += (metas[i]?.width ?? 0) + gap;
    return entry;
  });
  await sharp({ create: { width: total, height, channels: 4, background: "#ffffff" } })
    .composite(composites)
    .png()
    .toFile(out);
}

async function refreshImages(browser: Browser): Promise<void> {
  mkdirSync(IMAGES_DIR, { recursive: true });
  const shots = join(ROOT, "docs", "user-guide", "screenshots");
  for (const [from, to] of Object.entries(REUSED_SCREENSHOTS)) {
    copyFileSync(join(shots, from), join(IMAGES_DIR, to));
  }

  const base = process.env.GUIDE_BASE_URL ?? "http://localhost:3004";

  // Documentation OpenAPI (page publique).
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  // Choix du bandeau cookies deja enregistre : le bandeau ne masque pas le bas des captures.
  await presetCookieConsent(desktop, base);
  const docsPage = await desktop.newPage();
  await docsPage.goto(`${base}/api-docs`, { waitUntil: "networkidle" });
  await docsPage.waitForSelector(".swagger-ui .opblock", { timeout: 30_000 });
  await docsPage.screenshot({ path: join(IMAGES_DIR, "api-docs.png") });

  // Meme page publique a 375 px et 1280 px (conventions responsive, §2.7.1).
  const wide = await desktop.newPage();
  await wide.goto(`${base}/guichets`, { waitUntil: "networkidle" });
  const wideShot = await wide.screenshot();
  await desktop.close();
  const phone = await browser.newContext({ viewport: { width: 375, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await presetCookieConsent(phone, base);
  const narrow = await phone.newPage();
  await narrow.goto(`${base}/guichets`, { waitUntil: "networkidle" });
  const narrowShot = await narrow.screenshot();
  await phone.close();
  await sideBySide([narrowShot, wideShot], 1400, join(IMAGES_DIR, "responsive-telephone-bureau.png"));

  // Document de decision LSO (ancien « certificat ») genere depuis la base locale (decision de Nzuri Cuivre & Cobalt).
  const work = mkdtempSync(join(tmpdir(), "gcl-cert-"));
  try {
    const pdfPath = join(work, "certificat.pdf");
    const code = [
      "import django, sys",
      "django.setup()",
      "from arbitrage.models import Decision",
      "from arbitrage.tasks import build_decision_pdf",
      "d = Decision.objects.select_related('entity', 'threshold_set').filter(entity__name__icontains='Nzuri').order_by('-decided_at').first()",
      "assert d is not None, 'Aucune decision Nzuri : lancer seed_demo'",
      "open(sys.argv[1], 'wb').write(build_decision_pdf(d))",
    ].join("\n");
    const backend = join(ROOT, "backend");
    execFileSync(join(backend, ".venv", "bin", "python"), ["-c", code, pdfPath], {
      cwd: backend,
      env: { ...process.env, DJANGO_SETTINGS_MODULE: "config.settings" },
      stdio: ["ignore", "inherit", "inherit"],
    });
    execFileSync("pdftoppm", ["-r", "130", "-png", pdfPath, join(work, "page")]);
    const pagesPng = ["page-1.png", "page-2.png"].map((f) => readFileSync(join(work, f)));
    await sideBySide(pagesPng, 1500, join(IMAGES_DIR, "certificat-lso.png"), 60);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  console.log(`Figures regenerees dans ${relative(ROOT, IMAGES_DIR)}/`);
}

// --- Principal -----------------------------------------------------------------------------

async function main(): Promise<void> {
  const browser = await chromium.launch();
  const work = mkdtempSync(join(tmpdir(), "gcl-guide-"));
  try {
    if (process.argv.includes("--refresh-images")) {
      if (CFG === TECHNICAL_GUIDE) await refreshImages(browser);
      else if (CFG.sourceDir === "docs/presentation") await refreshPresentationImages(browser);
      else throw new Error("--refresh-images : aucune figure a regenerer pour ce document");
    }

    let pages: Map<string, number> | null = null;
    const first = buildHtml(null, true);
    if (hasCommand("pdftotext")) {
      const pass1 = join(work, "pass1.pdf");
      writeFileSync(pass1, await printPdf(browser, first.html, work, "pass1"));
      pages = locateMarkers(pass1);
      const missing = first.toc.filter((e) => !pages?.has(e.id)).map((e) => e.title);
      if (missing.length) console.warn(`Titres non localises (sans numero de page) : ${missing.join(" | ")}`);
    } else {
      console.warn("pdftotext introuvable (poppler) : sommaire sans numeros de page.");
    }

    const final = buildHtml(pages, false);
    const pdf = await printPdf(browser, final.html, work, "final");
    const stamped = await stampPages(pdf, final.toc, pages);
    mkdirSync(dirname(OUT_PATH), { recursive: true });
    writeFileSync(OUT_PATH, stamped);
    const count = (await PDFDocument.load(stamped)).getPageCount();
    console.log(`Document genere : ${relative(ROOT, OUT_PATH)} (${count} pages)`);
  } finally {
    await browser.close();
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
