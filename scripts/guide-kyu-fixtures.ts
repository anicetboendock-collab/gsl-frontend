/**
 * Supports fictifs du parcours KYU de demonstration (guide utilisateur) :
 * - images servies par la fausse camera de Chromium (`--use-file-for-fake-video-capture`),
 *   dessinees ici (SVG -> PNG -> Y4M 1920 x 1080) : recto et verso d'une piece d'identite
 *   « SPECIMEN », recto et verso d'une carte d'etudiant, une silhouette pour la video de
 *   presence, et une version floue du recto (exemple de photo refusee) ;
 * - attestation de frequentation et releves de cotes en PDF.
 * Toutes les donnees sont fictives et marquees comme telles.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export type CameraFixture =
  | "idFront"
  | "idBack"
  | "cardFront"
  | "cardBack"
  | "face"
  | "idFrontBlurred";

const W = 1920;
const H = 1080;
// Carte au format ID-1 occupant le cadre de positionnement de l'ecran (84 % de la hauteur).
const CW = 1400;
const CH = Math.round(CW / (85.6 / 54));
const CX = (W - CW) / 2;
const CY = (H - CH) / 2;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function text(
  x: number,
  y: number,
  value: string,
  size: number,
  opts: { bold?: boolean; color?: string; anchor?: string } = {},
) {
  return `<text x="${x}" y="${y}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" font-weight="${opts.bold ? 700 : 400}" fill="${opts.color ?? "#1f2937"}" text-anchor="${opts.anchor ?? "start"}">${esc(value)}</text>`;
}

function frame(inner: string, accent: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#6b5a48"/>
  <rect x="0" y="0" width="${W}" height="${H}" fill="url(#grain)" opacity="0.25"/>
  <defs><pattern id="grain" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#6b5a48"/><path d="M0 12h24" stroke="#5c4c3c" stroke-width="3"/></pattern></defs>
  <rect x="${CX + 10}" y="${CY + 14}" width="${CW}" height="${CH}" rx="38" fill="#3b3128" opacity="0.6"/>
  <rect x="${CX}" y="${CY}" width="${CW}" height="${CH}" rx="38" fill="#ece6d6" stroke="#c9bfa6" stroke-width="4"/>
  <rect x="${CX}" y="${CY}" width="${CW}" height="120" rx="38" fill="${accent}"/>
  <rect x="${CX}" y="${CY + 80}" width="${CW}" height="40" fill="${accent}"/>
  ${inner}
  ${text(CX + CW / 2, CY + CH - 34, "SPÉCIMEN : DOCUMENT FICTIF DE DÉMONSTRATION (GUIDE GCL)", 30, { bold: true, color: "#b91c1c", anchor: "middle" })}
</svg>`;
}

function portrait(x: number, y: number, w: number, h: number): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#cfd8e3" stroke="#94a3b8" stroke-width="3"/>
  <circle cx="${x + w / 2}" cy="${y + h * 0.38}" r="${w * 0.22}" fill="#7c5a43"/>
  <path d="M ${x + w * 0.12} ${y + h} Q ${x + w / 2} ${y + h * 0.5} ${x + w * 0.88} ${y + h} Z" fill="#334155"/>`;
}

function rows(
  x: number,
  y: number,
  items: [string, string][],
  gap = 62,
): string {
  return items
    .map(
      ([label, value], i) =>
        text(x, y + i * gap, label, 24, { color: "#475569" }) +
        text(x, y + i * gap + 30, value, 32, { bold: true }),
    )
    .join("\n");
}

function barcode(
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
): string {
  let out = "";
  let cx = x;
  let n = seed;
  while (cx < x + w) {
    n = (n * 9301 + 49297) % 233280;
    const bw = 3 + (n % 4) * 3;
    out += `<rect x="${cx}" y="${y}" width="${bw}" height="${h}" fill="#111827"/>`;
    cx += bw + 4 + (n % 3) * 3;
  }
  return out;
}

const SVG: Record<Exclude<CameraFixture, "idFrontBlurred">, () => string> = {
  idFront: () =>
    frame(
      text(CX + 50, CY + 72, "CARTE D'ÉLECTEUR (SPÉCIMEN)", 46, {
        bold: true,
        color: "#ffffff",
      }) +
        portrait(CX + 60, CY + 170, 330, 420) +
        rows(CX + 450, CY + 190, [
          ["Nom", "TSHIBOLA"],
          ["Postnom", "KASONGO"],
          ["Prénom", "MERVEILLE"],
          ["Sexe / Né(e) le", "F, 21/03/2002 à LIKASI"],
          ["N° de la carte", "1027 4583 9061"],
        ]) +
        rows(CX + 1010, CY + 190, [
          ["Délivrée le", "15/06/2023"],
          ["Lieu", "LUBUMBASHI"],
        ]) +
        text(CX + 60, CY + 640, "Signature du titulaire", 22, {
          color: "#475569",
        }) +
        `<path d="M ${CX + 70} ${CY + 700} q 40 -50 80 0 t 80 0 t 90 -10" stroke="#1e3a8a" stroke-width="4" fill="none"/>`,
      "#1c2d9c",
    ),
  idBack: () =>
    frame(
      text(CX + 50, CY + 72, "VERSO (SPÉCIMEN)", 46, {
        bold: true,
        color: "#ffffff",
      }) +
        rows(
          CX + 70,
          CY + 200,
          [
            ["Adresse", "18, AVENUE KASA-VUBU, KAMPEMBA, LUBUMBASHI"],
            ["Autorité émettrice", "CENI, ANTENNE DE LUBUMBASHI"],
            ["Validité", "SANS DATE D'EXPIRATION"],
          ],
          80,
        ) +
        barcode(CX + 70, CY + 480, CW - 140, 140, 7) +
        text(
          CX + 70,
          CY + 680,
          "IDCOD<<TSHIBOLA<<MERVEILLE<<<<<<<<<102745839061<<<",
          30,
          { color: "#111827" },
        ),
      "#1c2d9c",
    ),
  cardFront: () =>
    frame(
      text(
        CX + 50,
        CY + 72,
        "INSTITUT SUPÉRIEUR POLYTECHNIQUE DE LA LUFIRA",
        40,
        { bold: true, color: "#ffffff" },
      ) +
        portrait(CX + 60, CY + 170, 300, 380) +
        text(CX + 420, CY + 190, "CARTE D'ÉTUDIANT 2026-2027", 40, {
          bold: true,
          color: "#0f766e",
        }) +
        rows(CX + 420, CY + 260, [
          ["Nom", "TSHIBOLA KASONGO Merveille"],
          ["Matricule", "ISPL-23-0417"],
          ["Faculté", "Sciences appliquées, Génie électrique"],
          ["Promotion", "Licence 3 (LMD)"],
        ]) +
        text(CX + 60, CY + 610, "Le Secrétaire général académique", 22, {
          color: "#475569",
        }) +
        `<circle cx="${CX + 1180}" cy="${CY + 560}" r="95" fill="none" stroke="#7c3aed" stroke-width="6" opacity="0.7"/>` +
        text(CX + 1180, CY + 570, "ISPL", 40, {
          bold: true,
          color: "#7c3aed",
          anchor: "middle",
        }),
      "#0f766e",
    ),
  cardBack: () =>
    frame(
      text(CX + 50, CY + 72, "CARTE D'ÉTUDIANT (VERSO)", 44, {
        bold: true,
        color: "#ffffff",
      }) +
        rows(
          CX + 70,
          CY + 200,
          [
            ["Établissement", "ISPL, Avenue de la Lufira 12, Likasi"],
            ["Valable pour l'année académique", "2026-2027"],
            ["En cas de perte", "scolarite@ispl-lufira.demo.cd"],
          ],
          80,
        ) +
        barcode(CX + 70, CY + 500, CW - 140, 120, 23),
      "#0f766e",
    ),
  face: () => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#d9dee5"/>
  <rect x="0" y="${H * 0.72}" width="${W}" height="${H * 0.28}" fill="#c3cad3"/>
  <ellipse cx="${W / 2}" cy="${H + 120}" rx="460" ry="420" fill="#1e3a8a"/>
  <rect x="${W / 2 - 70}" y="${H * 0.52}" width="140" height="160" fill="#7c5a43"/>
  <ellipse cx="${W / 2}" cy="${H * 0.38}" rx="185" ry="230" fill="#8a6249"/>
  <path d="M ${W / 2 - 195} ${H * 0.33} Q ${W / 2} ${H * 0.02} ${W / 2 + 195} ${H * 0.33} Q ${W / 2} ${H * 0.18} ${W / 2 - 195} ${H * 0.33} Z" fill="#1f1a17"/>
  <ellipse cx="${W / 2 - 70}" cy="${H * 0.38}" rx="22" ry="14" fill="#1f1a17"/>
  <ellipse cx="${W / 2 + 70}" cy="${H * 0.38}" rx="22" ry="14" fill="#1f1a17"/>
  <path d="M ${W / 2 - 60} ${H * 0.5} Q ${W / 2} ${H * 0.54} ${W / 2 + 60} ${H * 0.5}" stroke="#4a2c20" stroke-width="10" fill="none"/>
  <rect x="${W / 2 + 330}" y="${H * 0.28}" width="110" height="330" rx="50" fill="#8a6249"/>
  <ellipse cx="${W / 2 + 385}" cy="${H * 0.26}" rx="75" ry="95" fill="#8a6249"/>
</svg>`,
};

/** Video Y4M (2 images) servie par la fausse camera ; generee une fois. */
export async function cameraFixture(
  dir: string,
  kind: CameraFixture,
): Promise<string> {
  mkdirSync(dir, { recursive: true });
  const out = join(dir, `camera-${kind}.y4m`);
  if (existsSync(out)) return out;
  const source = kind === "idFrontBlurred" ? "idFront" : kind;
  const png = join(dir, `camera-${source}.png`);
  if (!existsSync(png))
    await sharp(Buffer.from(SVG[source]())).png().toFile(png);
  const filter =
    kind === "idFrontBlurred"
      ? "gblur=sigma=14,format=yuv420p"
      : "format=yuv420p";
  execFileSync(process.env.FFMPEG ?? "ffmpeg", [
    "-loglevel",
    "error",
    "-y",
    "-loop",
    "1",
    "-i",
    png,
    "-frames:v",
    "2",
    "-vf",
    filter,
    out,
  ]);
  return out;
}

// --- Pieces PDF ------------------------------------------------------------------------------

async function letterhead(
  title: string,
  lines: [string, number, boolean][],
  stamp: boolean,
): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595, 842]);
  const teal = rgb(0.06, 0.46, 0.43);
  page.drawRectangle({ x: 0, y: 772, width: 595, height: 70, color: teal });
  page.drawText("INSTITUT SUPÉRIEUR POLYTECHNIQUE DE LA LUFIRA (ISPL)", {
    x: 40,
    y: 808,
    size: 13,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(
    "Avenue de la Lufira 12, Likasi - Haut-Katanga - scolarite@ispl-lufira.demo.cd",
    { x: 40, y: 788, size: 9, font, color: rgb(1, 1, 1) },
  );
  page.drawText(title, { x: 40, y: 720, size: 18, font: bold, color: teal });
  let y = 680;
  for (const [value, size, isBold] of lines) {
    page.drawText(value, {
      x: 40,
      y,
      size,
      font: isBold ? bold : font,
      color: rgb(0.12, 0.16, 0.22),
    });
    y -= size + 10;
  }
  if (stamp) {
    page.drawCircle({
      x: 450,
      y: 170,
      size: 55,
      borderColor: rgb(0.49, 0.23, 0.93),
      borderWidth: 3,
      opacity: 0,
      borderOpacity: 0.8,
    });
    page.drawText("ISPL", {
      x: 432,
      y: 165,
      size: 16,
      font: bold,
      color: rgb(0.49, 0.23, 0.93),
    });
    page.drawText("Le Secrétaire général académique", {
      x: 330,
      y: 95,
      size: 10,
      font,
    });
  }
  page.drawText("Document fictif de démonstration - Guide utilisateur GCL.", {
    x: 40,
    y: 40,
    size: 8,
    font,
    color: rgb(0.7, 0.1, 0.1),
  });
  return Buffer.from(await doc.save());
}

export function attestationPdf(academicYear: string): Promise<Buffer> {
  return letterhead(
    "ATTESTATION DE FRÉQUENTATION",
    [
      [
        "Le Secrétaire général académique de l'Institut Supérieur Polytechnique de la Lufira atteste que :",
        11,
        false,
      ],
      ["", 6, false],
      ["Mademoiselle TSHIBOLA KASONGO Merveille", 13, true],
      ["née le 21 mars 2002 à Likasi, matricule ISPL-23-0417,", 11, false],
      [
        `est régulièrement inscrite pour l'année académique ${academicYear}`,
        11,
        false,
      ],
      ["en Licence 3 (LMD), année terminale du cycle de licence,", 11, false],
      [
        "Faculté des sciences appliquées, département de génie électrique.",
        11,
        false,
      ],
      ["", 6, false],
      [
        "La présente attestation lui est délivrée pour servir et valoir ce que de droit.",
        11,
        false,
      ],
      ["Fait à Likasi, le 2 octobre 2026.", 11, false],
    ],
    true,
  );
}

export function transcriptPdf(
  academicYear: string,
  level: string,
  average: string,
): Promise<Buffer> {
  return letterhead(
    `RELEVÉ DE COTES - ${academicYear}`,
    [
      [
        "Étudiante : TSHIBOLA KASONGO Merveille - matricule ISPL-23-0417",
        11,
        true,
      ],
      [`Promotion : ${level} - Génie électrique`, 11, false],
      ["", 6, false],
      [
        "Électrotechnique fondamentale ................................ 14/20",
        11,
        false,
      ],
      [
        "Mathématiques appliquées ..................................... 13/20",
        11,
        false,
      ],
      [
        "Électronique analogique ...................................... 15/20",
        11,
        false,
      ],
      [
        "Machines électriques ......................................... 12/20",
        11,
        false,
      ],
      [
        "Dessin technique et DAO ...................................... 16/20",
        11,
        false,
      ],
      ["", 6, false],
      [
        `Moyenne annuelle : ${average} - Décision du jury : admise en promotion supérieure`,
        11,
        true,
      ],
    ],
    true,
  );
}
