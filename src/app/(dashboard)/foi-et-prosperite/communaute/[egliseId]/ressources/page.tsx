import type { Metadata } from "next";
import { CommunityResources } from "@/components/dcl/communaute";

export const metadata: Metadata = { title: "Ressources · Foi et Prospérité" };

export default async function CommunauteRessourcesPage({ params }: { params: Promise<{ egliseId: string }> }) {
  const { egliseId } = await params;
  return <CommunityResources id={egliseId} />;
}
