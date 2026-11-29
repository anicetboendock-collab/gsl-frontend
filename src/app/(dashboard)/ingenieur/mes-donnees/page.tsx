import type { Metadata } from "next";
import { EngineerDataRights } from "@/components/reserve-ingenieurs/data-rights";

export const metadata: Metadata = { title: "Réserve des ingénieurs : mes données" };

/** Droits de l'ingénieur sur ses données (note GCL-SITE-2026-11-RIT, chapitre 7). */
export default function IngenieurDonneesPage() {
  return <EngineerDataRights />;
}
