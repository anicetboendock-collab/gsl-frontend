import type { Metadata } from "next";
import { CommunityAccount } from "@/components/dcl/communaute";

export const metadata: Metadata = { title: "Compte de la communauté · Foi et Prospérité" };

export default async function CommunauteComptePage({ params }: { params: Promise<{ egliseId: string }> }) {
  const { egliseId } = await params;
  return <CommunityAccount id={egliseId} />;
}
