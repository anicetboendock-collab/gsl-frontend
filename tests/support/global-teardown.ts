import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { FIXTURE_DIR, kyuParam } from "./kyu";

/** Restaure SEUIL_INSCRIPTIONS tel qu'il etait avant la suite (voir global-setup.ts). */
export default function globalTeardown() {
  const file = path.join(FIXTURE_DIR, "seuil-inscriptions.json");
  if (!existsSync(file)) return;
  const { previous } = JSON.parse(readFileSync(file, "utf8")) as { previous: number };
  if (previous !== 1000) kyuParam("SEUIL_INSCRIPTIONS", previous);
}
