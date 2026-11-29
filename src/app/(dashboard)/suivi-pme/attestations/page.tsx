import type { Metadata } from "next";
import { DossiersPage } from "@/components/pme-followup/dossiers";

export const metadata: Metadata = { title: "Dossiers d'Attestation GCL" };

export default function SuiviPmeAttestationsPage() {
  return <DossiersPage />;
}
