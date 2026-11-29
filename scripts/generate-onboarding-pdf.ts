/**
 * Assemble le document d'integration du Coordonnateur national (theorique) a partir des chapitres
 * Markdown de docs/onboarding-coordinateur/chapitres/ et le rend en PDF avec Chromium (Playwright).
 *
 * Usage : npx tsx scripts/generate-onboarding-pdf.ts
 *
 * - Les commentaires de source `<!-- src: ... -->` servent a la relecture et ne s'impriment pas.
 * - Encadres : `> [!retenir]`, `> [!questions]`, `> [!attention]`, `> [!chiffre]`.
 * - Charte : uniquement les couleurs du logo (bleu #0050B8, rouge #E80000, jaune #F0C000).
 * - Polices du site (Public Sans, Lora) reprises du dernier build Next (.next/static), sinon polices systeme.
 */
import { chromium } from "@playwright/test";
import { marked } from "marked";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const BASE = join(ROOT, "docs", "onboarding-coordinateur");
const CHAPTERS_DIR = join(BASE, "chapitres");
const OUT_PDF = join(BASE, "Document_Integration_Coordonnateur_National_GCL.pdf");
const BUILD_DIR = join(BASE, ".build");
const LOGO_COLOR = join(ROOT, "public", "images", "logo", "gcl-logo-couleur-h320.png");
const LOGO_WHITE = join(ROOT, "public", "images", "logo", "gcl-logo-blanc-h320.png");

const EDITION = process.env.ONBOARDING_EDITION ?? "Édition du 23 novembre 2026";

const CALLOUTS: Record<string, string> = {
  retenir: "Ce qu'il faut retenir",
  questions: "Si l'on vous demande…",
  attention: "Attention",
  chiffre: "Chiffre clé",
};

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Convertit les blocs `> [!type]` en encadres HTML dont le contenu reste du Markdown. */
function convertCallouts(md: string): string {
  const lines = md.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^>\s*\[!(\w+)\]\s*(.*)$/.exec(lines[i] ?? "");
    if (!m) {
      out.push(lines[i] ?? "");
      continue;
    }
    const kind = (m[1] ?? "").toLowerCase();
    const title = m[2]?.trim() || CALLOUTS[kind] || kind;
    const body: string[] = [];
    while (i + 1 < lines.length && /^>/.test(lines[i + 1] ?? "")) {
      i += 1;
      body.push((lines[i] ?? "").replace(/^>\s?/, ""));
    }
    out.push("", `<div class="callout callout-${kind}"><div class="callout-title">${title}</div>`, "", ...body, "", "</div>", "");
  }
  return out.join("\n");
}

interface TocEntry {
  level: 1 | 2;
  text: string;
  id: string;
}

function renderChapter(md: string, number: number, toc: TocEntry[]): string {
  const clean = convertCallouts(md.replace(/<!--[\s\S]*?-->/g, ""));
  const used = new Set<string>();
  const renderer = new marked.Renderer();
  let section = 0;
  renderer.heading = ({ tokens, depth }) => {
    let inner = marked.Parser.parseInline(tokens);
    // Numerotation uniforme : on retire celle ecrite a la main (« 5. », « 5.1 ») des titres de chapitre et de
    // section, puis on numerote les sections « N.M ». Les titres de niveau 3 gardent la leur (questions numerotees).
    if (depth <= 2) inner = inner.replace(/^(?:\d+\.\s+|\d+\.\d+(?:\.\d+)*\.?\s+)/, "");
    if (depth === 2) {
      section += 1;
      inner = `${number}.${section} ${inner}`;
    }
    const plain = inner.replace(/<[^>]+>/g, "");
    let id = `c${number}-${slugify(plain)}`;
    while (used.has(id)) id += "-b";
    used.add(id);
    if (depth === 1) {
      toc.push({ level: 1, text: plain, id });
      return `<header class="chapter-head" id="${id}"><div class="chapter-kicker">Chapitre ${number}</div><h1>${inner}</h1></header>`;
    }
    if (depth === 2) toc.push({ level: 2, text: plain, id });
    return `<h${depth} id="${id}">${inner}</h${depth}>`;
  };
  return `<section class="chapter">${marked.parse(clean, { renderer, async: false }) as string}</section>`;
}

/** Retrouve les fichiers woff2 latins de Public Sans et Lora dans le dernier build Next. */
function siteFonts(): string {
  const cssDir = join(ROOT, ".next", "static", "css");
  if (!existsSync(cssDir)) return "";
  const faces: string[] = [];
  for (const file of readdirSync(cssDir).filter((f) => f.endsWith(".css"))) {
    const css = readFileSync(join(cssDir, file), "utf8");
    for (const block of css.match(/@font-face\{[^}]+\}/g) ?? []) {
      const family = /font-family:['"]?([^;'"]+)/.exec(block)?.[1] ?? "";
      const target = /Public.?Sans/i.test(family) ? "GCL Sans" : /Lora/i.test(family) ? "GCL Serif" : null;
      if (!target) continue;
      const range = /unicode-range:([^;}]+)/.exec(block)?.[1];
      const url = /url\(([^)]+)\)/.exec(block)?.[1]?.replace(/['"]/g, "") ?? "";
      const path = join(ROOT, ".next", url.replace(/^\/_next\//, ""));
      if (!existsSync(path)) continue;
      const weight = /font-weight:([^;]+)/.exec(block)?.[1] ?? "400";
      const style = /font-style:([^;]+)/.exec(block)?.[1] ?? "normal";
      faces.push(`@font-face{font-family:'${target}';src:url('${pathToFileURL(path).href}') format('woff2');font-weight:${weight};font-style:${style};${range ? `unicode-range:${range};` : ""}}`);
    }
  }
  return faces.join("\n");
}

const STYLE = `
:root{--blue:#0050B8;--red:#E80000;--kicker:#B80000;--gold:#F0C000;--ink:#1C1C1C;--muted:#5C5C5C;--line:#DCE3EE;--soft:#EEF3FB;}
@page{size:A4;margin:22mm 20mm 20mm 20mm;}
*{box-sizing:border-box;}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact;}
body{font-family:'GCL Sans','Helvetica Neue',Arial,sans-serif;color:var(--ink);font-size:10.5pt;line-height:1.55;margin:0;background:#fff;}
h1,h2,h3,h4{font-family:'GCL Serif',Georgia,serif;color:var(--blue);line-height:1.25;break-after:avoid;}
h2{font-size:15pt;margin:22pt 0 6pt;padding-bottom:3pt;border-bottom:1.5pt solid var(--line);}
h3{font-size:12pt;margin:14pt 0 4pt;}
h4{font-size:10.5pt;margin:10pt 0 3pt;color:var(--ink);}
p{margin:0 0 7pt;text-align:justify;hyphens:auto;}
ul,ol{margin:0 0 8pt;padding-left:16pt;}
li{margin-bottom:2.5pt;}
strong{color:#000;}
a{color:var(--blue);text-decoration:none;}
table{width:100%;border-collapse:collapse;margin:6pt 0 10pt;font-size:9pt;break-inside:auto;}
thead{display:table-header-group;}
tr{break-inside:avoid;}
th{background:var(--blue);color:#fff;text-align:left;padding:4pt 6pt;font-weight:600;}
td{border-bottom:0.6pt solid var(--line);padding:4pt 6pt;vertical-align:top;}
tbody tr:nth-child(even) td{background:#F7F9FD;}
blockquote{margin:8pt 0;padding:6pt 10pt;border-left:3pt solid var(--line);color:var(--muted);}
code{font-size:9pt;background:var(--soft);padding:0 2pt;border-radius:2pt;}
.cover{height:297mm;width:210mm;position:relative;background:var(--blue);color:#fff;padding:30mm 22mm;break-after:page;overflow:hidden;}
.cover .band{position:absolute;left:0;right:0;bottom:0;height:12mm;display:flex;}
.cover .band span{flex:1;}
.cover img{height:26mm;}
.cover .kicker{margin-top:48mm;font-size:11pt;letter-spacing:2pt;text-transform:uppercase;color:var(--gold);font-weight:700;}
.cover h1{font-family:'GCL Serif',Georgia,serif;color:#fff;font-size:30pt;margin:6mm 0 4mm;line-height:1.15;}
.cover .sub{font-size:13pt;max-width:140mm;line-height:1.5;}
.cover .meta{position:absolute;left:22mm;bottom:24mm;font-size:10pt;line-height:1.6;}
.toc{break-after:page;}
.toc h2{border:none;font-size:20pt;}
.toc ol{list-style:none;padding:0;}
.toc li.l1{margin-top:7pt;font-weight:700;color:var(--blue);font-size:11pt;}
.toc li.l2{padding-left:16pt;font-size:9.5pt;color:var(--muted);margin:1pt 0;}
.toc li.l1 .n{display:inline-block;width:20pt;color:var(--kicker);}
.intro{break-after:page;}
.chapter{break-before:page;}
.chapter-head{margin:0 0 14pt;padding:0 0 10pt;border-bottom:3pt solid var(--blue);}
.chapter-kicker{color:var(--kicker);text-transform:uppercase;letter-spacing:1.5pt;font-size:9pt;font-weight:700;}
.chapter-head h1{font-size:22pt;margin:3pt 0 0;}
.callout{border-radius:4pt;padding:8pt 12pt 4pt;margin:12pt 0;break-inside:avoid-page;}
.callout-title{font-weight:700;font-size:10pt;text-transform:uppercase;letter-spacing:0.8pt;margin-bottom:5pt;}
.callout-retenir{background:var(--soft);border-left:4pt solid var(--blue);}
.callout-retenir .callout-title{color:var(--blue);}
.callout-questions{background:#FFFBEA;border-left:4pt solid var(--gold);break-inside:auto;}
.callout-questions .callout-title{color:#6B5300;}
.callout-attention{background:#FFF1F1;border-left:4pt solid var(--red);}
.callout-attention .callout-title{color:var(--kicker);}
.callout-chiffre{background:var(--soft);border-left:4pt solid var(--gold);}
.callout-chiffre .callout-title{color:var(--blue);}
.callout p:last-child,.callout ul:last-child{margin-bottom:4pt;}
`;

function coverHtml(): string {
  const logo = existsSync(LOGO_WHITE) ? `<img src="${pathToFileURL(LOGO_WHITE).href}" alt="Génération Contenu Local">` : "";
  return `<div class="cover">
  ${logo}
  <div class="kicker">Document d'intégration</div>
  <h1>Le Programme Génération Contenu Local, de A à Z</h1>
  <div class="sub">Document théorique destiné au Coordonnateur national : comprendre l'ensemble du programme, le présenter en tout lieu et répondre à toutes les questions.</div>
  <div class="meta">Incubateur Génération Contenu Local (IGCL-ASBL)<br>${EDITION}<br>Document interne : la pratique de la plateforme fait l'objet du guide d'utilisation.</div>
  <div class="band"><span style="background:#0050B8"></span><span style="background:#F0C000"></span><span style="background:#E80000"></span></div>
</div>`;
}

function introHtml(): string {
  return `<section class="intro">
<h2>Comment lire ce document</h2>
<p>Ce document rassemble tout ce qu'il faut savoir du Programme Génération Contenu Local pour le porter au quotidien : sa raison d'être, son cadre légal, sa stratégie, sa gouvernance, chacun de ses publics et de ses instruments, ses règles d'éthique, sa mesure d'impact et la plateforme qui le met en œuvre.</p>
<p>Il a été établi à partir des documents officiels du programme : le dossier de référence de la plateforme (version 7.5 du 30 octobre 2026), les documents validés pour mise en ligne au 29 octobre 2026 (plan stratégique, manuels, chartes, politiques, notes méthodologiques, termes de référence) et le module Foi et Prospérité, complétés par les documents du 6 novembre 2026 : la Note technique GCL-NT-2026-01 sur le modèle économique, le Manifeste des Transformateurs et Pionniers Industriels du Congo (GCL-MAN-2026-01) et les nouvelles fonctions de la plateforme. Lorsqu'une information n'est pas encore arrêtée par la direction, le document le dit.</p>
<p>Chaque chapitre se termine par deux encadrés : <strong>« Ce qu'il faut retenir »</strong>, à relire avant une intervention, et <strong>« Si l'on vous demande… »</strong>, qui prépare aux questions les plus probables. Le chapitre 1 donne le programme en une phrase, en une minute et en cinq minutes ; le chapitre 17 réunit les questions difficiles ; le chapitre 18 contient le glossaire des sigles et la liste des documents de référence.</p>
<p>La manipulation de la plateforme (connexion, tableaux de bord, formulaires) n'est pas décrite ici : elle fait l'objet du <strong>guide d'utilisation</strong>.</p>
</section>`;
}

async function main(): Promise<void> {
  const files = readdirSync(CHAPTERS_DIR).filter((f) => /^\d{2}-.+\.md$/.test(f)).sort();
  if (files.length === 0) throw new Error(`Aucun chapitre dans ${CHAPTERS_DIR}`);
  const toc: TocEntry[] = [];
  const chapters = files.map((f, idx) => renderChapter(readFileSync(join(CHAPTERS_DIR, f), "utf8"), idx + 1, toc));

  let n = 0;
  const tocHtml = `<section class="toc"><h2>Sommaire</h2><ol>${toc
    .map((e) => (e.level === 1 ? `<li class="l1"><span class="n">${(n += 1)}</span><a href="#${e.id}">${e.text}</a></li>` : `<li class="l2"><a href="#${e.id}">${e.text}</a></li>`))
    .join("")}</ol></section>`;

  const head = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Document d'intégration du Coordonnateur national</title><style>${siteFonts()}\n${STYLE}</style></head>`;
  mkdirSync(BUILD_DIR, { recursive: true });
  const bodyPath = join(BUILD_DIR, "onboarding.html");
  const coverPath = join(BUILD_DIR, "couverture.html");
  writeFileSync(bodyPath, `${head}<body>${tocHtml}${introHtml()}${chapters.join("\n")}</body></html>`, "utf8");
  writeFileSync(coverPath, `${head}<body><style>@page{margin:0;}</style>${coverHtml()}</body></html>`, "utf8");

  const browser = await chromium.launch();
  let bodyPdf: Uint8Array;
  let coverPdf: Uint8Array;
  try {
    const page = await browser.newPage();
    // Logo d'en-tete reduit (repete sur chaque page : la version pleine taille alourdirait le PDF de plusieurs Mo).
    const logo = existsSync(LOGO_COLOR)
      ? `data:image/png;base64,${(await sharp(LOGO_COLOR).resize({ height: 48 }).png({ compressionLevel: 9, palette: true }).toBuffer()).toString("base64")}`
      : "";
    await page.goto(pathToFileURL(bodyPath).href, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    bodyPdf = await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: `<div style="width:100%;font-size:7pt;color:#5C5C5C;padding:0 20mm;display:flex;justify-content:space-between;align-items:center;font-family:Arial,sans-serif">${logo ? `<img src="${logo}" style="height:5mm">` : "<span></span>"}<span>Document d'intégration du Coordonnateur national</span></div>`,
      footerTemplate: `<div style="width:100%;font-size:7pt;color:#5C5C5C;padding:0 20mm;display:flex;justify-content:space-between;font-family:Arial,sans-serif"><span>Génération Contenu Local est une initiative portée par l'Incubateur Génération Contenu Local (document interne)</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
      margin: { top: "22mm", bottom: "20mm", left: "20mm", right: "20mm" },
    });
    await page.goto(pathToFileURL(coverPath).href, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    coverPdf = await page.pdf({ format: "A4", printBackground: true, margin: { top: "0", bottom: "0", left: "0", right: "0" }, pageRanges: "1" });
  } finally {
    await browser.close();
  }

  // Couverture sans en-tete ni pied de page, inseree devant le corps (les liens du sommaire sont conserves).
  const doc = await PDFDocument.load(bodyPdf);
  const cover = await PDFDocument.load(coverPdf);
  const [coverPage] = await doc.copyPages(cover, [0]);
  if (coverPage) doc.insertPage(0, coverPage);
  doc.setTitle("Document d'intégration du Coordonnateur national : Programme Génération Contenu Local");
  doc.setAuthor("Incubateur Génération Contenu Local (IGCL-ASBL)");
  doc.setLanguage("fr");
  writeFileSync(OUT_PDF, await doc.save());
  console.log(`PDF : ${OUT_PDF} (${files.length} chapitres)`);
}

void main();
