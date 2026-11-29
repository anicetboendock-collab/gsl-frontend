import type { Metadata } from "next";
import { CommunityCollections } from "@/components/dcl/communaute";

export const metadata: Metadata = { title: "Collectes · Foi et Prospérité" };

export default async function CommunauteCollectesPage({ params }: { params: Promise<{ egliseId: string }> }) {
  const { egliseId } = await params;
  return <CommunityCollections id={egliseId} />;
}
