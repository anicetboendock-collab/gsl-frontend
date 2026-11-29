import type { Metadata } from "next";
import { ReserveAdmin } from "@/components/reserve-ingenieurs/admin";

export const metadata: Metadata = { title: "Réserve des ingénieurs : dossiers" };

/** Écran minimal de l'administration (livrable du 30 novembre 2026) : dossiers inscrits, dossier, pièces, PME exclues. */
export default function AdminReserveIngenieursPage() {
  return <ReserveAdmin />;
}
