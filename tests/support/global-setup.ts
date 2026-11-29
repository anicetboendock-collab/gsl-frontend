import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { cameraFixture, FIXTURE_DIR, kyuParam } from "./kyu";

/**
 * Preparation de la suite E2E : la suite cree de nombreux comptes etudiants
 * depuis la meme IP, au-dela de SEUIL_INSCRIPTIONS (3 par IP et par heure,
 * KYU-SEC-04). Le seuil est releve le temps de la suite, puis restaure par
 * global-teardown.ts (valeur precedente gardee dans test-results/). Les
 * fichiers de la camera simulee sont generes ici (ffmpeg).
 */
export default function globalSetup() {
  mkdirSync(FIXTURE_DIR, { recursive: true });
  const previous = kyuParam("SEUIL_INSCRIPTIONS", 1000);
  writeFileSync(path.join(FIXTURE_DIR, "seuil-inscriptions.json"), JSON.stringify({ previous }));
  for (const kind of ["sharp", "blurred", "dark"] as const) cameraFixture(kind);
}
