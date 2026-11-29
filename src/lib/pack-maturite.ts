import { serverApi } from "@/lib/server-api";

/**
 * Vrai si le PDF du Pack Maturité 2027 est publié (le bouton « Télécharger » s'affiche alors).
 * Fichier a part : `public-downloads.ts` est aussi importe par des composants clients, qui ne peuvent pas
 * embarquer `next/headers`.
 */
export async function packMaturiteAvailable(): Promise<boolean> {
  try {
    const status = await serverApi<{ available: boolean }>("/formulaires/pack-maturite/disponibilite");
    return status.available === true;
  } catch {
    return false;
  }
}
