import type { Metadata } from "next";
import { PmeOverview } from "@/components/pme-followup/overview";

export const metadata: Metadata = { title: "Suivi-évaluation du Parcours MPME" };

export default function SuiviPmePage() {
  return <PmeOverview />;
}
