import type { Metadata } from "next";
import { PmeFile } from "@/components/pme-followup/pme-file";

export const metadata: Metadata = { title: "Fiche MPME" };

export default async function SuiviPmeFilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PmeFile id={id} />;
}
