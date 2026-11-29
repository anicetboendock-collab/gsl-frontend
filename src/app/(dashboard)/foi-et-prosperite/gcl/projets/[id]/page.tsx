import type { Metadata } from "next";
import { GclProject } from "@/components/dcl/gcl";

export const metadata: Metadata = { title: "Projet · Foi et Prospérité" };

export default async function GclProjetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GclProject id={id} />;
}
