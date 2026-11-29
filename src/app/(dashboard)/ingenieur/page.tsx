import type { Metadata } from "next";
import { EngineerDashboard } from "@/components/reserve-ingenieurs/engineer-dashboard";

export const metadata: Metadata = { title: "Réserve des ingénieurs : mon tableau de bord" };

/** Tableau de bord de l'ingénieur (note GCL-SITE-2026-11-RIT, chapitre 6, partie disponible au 30 novembre 2026). */
export default function IngenieurPage() {
  return <EngineerDashboard />;
}
