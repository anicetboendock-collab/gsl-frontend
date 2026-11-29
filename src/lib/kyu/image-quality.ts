/**
 * Controles de qualite d'une capture, sur l'appareil, avant tout envoi (KYU-CAP-03).
 *
 * L'image est reduite (grand cote `analysisSize`) puis convertie en niveaux de gris :
 * - nettete : variance du laplacien (noyau 4-voisins) ; une image floue a peu de
 *   transitions franches, donc une variance faible ;
 * - luminosite : moyenne de la luminance (Rec. 601), refusee hors [min, max] ;
 * - reflets : part des pixels satures (luminance >= `glareLevel`).
 *
 * Seuils configurables a la construction (variables `NEXT_PUBLIC_KYU_*`) ; les
 * valeurs par defaut acceptent une photo de piece prise de jour a 20-30 cm et
 * refusent une image bougee, prise dans la penombre ou sous un reflet de lampe.
 */

export interface QualityThresholds {
  /** Variance minimale du laplacien (nettete). */
  minSharpness: number;
  /** Luminance moyenne minimale (0-255). */
  minBrightness: number;
  /** Luminance moyenne maximale (0-255). */
  maxBrightness: number;
  /** Niveau a partir duquel un pixel est considere sature. */
  glareLevel: number;
  /** Part maximale de pixels satures (0-1). */
  maxGlareRatio: number;
  /** Grand cote de l'image analysee, en pixels. */
  analysisSize: number;
}

function envNumber(value: string | undefined, fallback: number): number {
  const n = value === undefined ? NaN : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export const DEFAULT_QUALITY_THRESHOLDS: QualityThresholds = {
  minSharpness: envNumber(process.env.NEXT_PUBLIC_KYU_MIN_SHARPNESS, 40),
  minBrightness: envNumber(process.env.NEXT_PUBLIC_KYU_MIN_BRIGHTNESS, 60),
  maxBrightness: envNumber(process.env.NEXT_PUBLIC_KYU_MAX_BRIGHTNESS, 225),
  glareLevel: envNumber(process.env.NEXT_PUBLIC_KYU_GLARE_LEVEL, 250),
  maxGlareRatio: envNumber(process.env.NEXT_PUBLIC_KYU_MAX_GLARE_RATIO, 0.04),
  analysisSize: envNumber(process.env.NEXT_PUBLIC_KYU_ANALYSIS_SIZE, 800),
};

export type QualityProblem = "BLUR" | "DARK" | "BRIGHT" | "GLARE";

export interface QualityReport {
  sharpness: number;
  brightness: number;
  glareRatio: number;
  problems: { code: QualityProblem; message: string }[];
  ok: boolean;
}

export const QUALITY_HELP: Record<QualityProblem, string> = {
  BLUR: "Image floue : tenez l'appareil immobile, à 20-30 cm de la pièce, et attendez que la mise au point se fasse avant de déclencher.",
  DARK: "Image trop sombre : placez-vous près d'une fenêtre ou dans une pièce bien éclairée, sans contre-jour.",
  BRIGHT: "Image surexposée : évitez le soleil direct sur la pièce et éloignez-la de la source de lumière.",
  GLARE: "Reflets détectés : inclinez légèrement la pièce ou changez de position pour faire disparaître la tache brillante.",
};

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Luminance (0-255) de chaque pixel d'une region de la source, reduite a `analysisSize`. */
function grayscale(source: CanvasImageSource, region: Region, analysisSize: number): { data: Float32Array; w: number; h: number } {
  const scale = Math.min(1, analysisSize / Math.max(region.width, region.height));
  const w = Math.max(8, Math.round(region.width * scale));
  const h = Math.max(8, Math.round(region.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Analyse d'image indisponible sur ce navigateur.");
  ctx.drawImage(source, region.x, region.y, region.width, region.height, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const data = new Float32Array(w * h);
  for (let i = 0, p = 0; i < rgba.length; i += 4, p++) {
    data[p] = 0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!;
  }
  return { data, w, h };
}

/** Calcul pur (testable sans DOM) a partir d'une image en niveaux de gris. */
export function measureGray(data: Float32Array, w: number, h: number, t: QualityThresholds = DEFAULT_QUALITY_THRESHOLDS) {
  let sum = 0;
  let saturated = 0;
  for (let i = 0; i < data.length; i++) {
    const v = data[i]!;
    sum += v;
    if (v >= t.glareLevel) saturated++;
  }
  const brightness = sum / data.length;

  let lapSum = 0;
  let lapSq = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = data[i - w]! + data[i + w]! + data[i - 1]! + data[i + 1]! - 4 * data[i]!;
      lapSum += lap;
      lapSq += lap * lap;
      n++;
    }
  }
  const mean = lapSum / n;
  const sharpness = lapSq / n - mean * mean;
  return { sharpness, brightness, glareRatio: saturated / data.length };
}

export function analyzeCapture(
  source: CanvasImageSource,
  region: Region,
  thresholds: QualityThresholds = DEFAULT_QUALITY_THRESHOLDS,
): QualityReport {
  const { data, w, h } = grayscale(source, region, thresholds.analysisSize);
  const { sharpness, brightness, glareRatio } = measureGray(data, w, h, thresholds);
  const problems: QualityReport["problems"] = [];
  if (brightness < thresholds.minBrightness) problems.push({ code: "DARK", message: QUALITY_HELP.DARK });
  else if (brightness > thresholds.maxBrightness) problems.push({ code: "BRIGHT", message: QUALITY_HELP.BRIGHT });
  if (sharpness < thresholds.minSharpness) problems.push({ code: "BLUR", message: QUALITY_HELP.BLUR });
  if (glareRatio > thresholds.maxGlareRatio) problems.push({ code: "GLARE", message: QUALITY_HELP.GLARE });
  return { sharpness, brightness, glareRatio, problems, ok: problems.length === 0 };
}
