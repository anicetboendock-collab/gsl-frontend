#!/usr/bin/env node
/**
 * Aperçus de la page /ressources : rend la page 1 de chaque PDF de public/telechargements (et la version
 * écran française de chaque infographie) en une petite image WebP dans public/telechargements/apercus.
 *
 * Usage : node scripts/generate-resource-thumbnails.mjs [--force]
 * Prérequis : pdftoppm (poppler) et sharp (dépendance de Next). Les aperçus existants sont conservés
 * sauf avec --force. Le total doit rester sous 3 Mo (vérifié à la fin).
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SOURCE_DIR = path.join(ROOT, "public/telechargements");
const INFOGRAPHIC_DIR = path.join(SOURCE_DIR, "infographies");
const OUT_DIR = path.join(SOURCE_DIR, "apercus");
const WIDTH = 320;
const QUALITY = 68;
const MAX_TOTAL = 3 * 1024 * 1024;
const force = process.argv.includes("--force");

mkdirSync(OUT_DIR, { recursive: true });
const work = mkdtempSync(path.join(tmpdir(), "apercus-"));

async function toWebp(input, base) {
  const out = path.join(OUT_DIR, `${base}.webp`);
  if (!force && existsSync(out)) return;
  await sharp(input).resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: QUALITY }).toFile(out);
  console.log(`${base}.webp`);
}

try {
  for (const name of readdirSync(SOURCE_DIR).filter((f) => f.toLowerCase().endsWith(".pdf")).sort()) {
    const base = name.replace(/\.pdf$/i, "");
    const prefix = path.join(work, base);
    execFileSync("pdftoppm", ["-f", "1", "-l", "1", "-r", "60", "-png", "-singlefile", path.join(SOURCE_DIR, name), prefix]);
    await toWebp(`${prefix}.png`, base);
  }
  for (const name of ["Infographie_Offre_GCL", "Infographie_Parcours_Etudiant_GCL", "Infographie_Parcours_PME_GCL"]) {
    await toWebp(path.join(INFOGRAPHIC_DIR, `${name}.png`), name);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

const total = readdirSync(OUT_DIR).reduce((sum, f) => sum + statSync(path.join(OUT_DIR, f)).size, 0);
console.log(`Total : ${(total / 1024).toFixed(0)} Ko`);
if (total > MAX_TOTAL) {
  console.error("Les aperçus dépassent 3 Mo : réduire WIDTH ou QUALITY.");
  process.exit(1);
}
