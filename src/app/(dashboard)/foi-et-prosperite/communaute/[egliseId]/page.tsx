import type { Metadata } from "next";
import { CommunityDashboard } from "@/components/dcl/communaute";

export const metadata: Metadata = { title: "Tableau de bord de la communauté · Foi et Prospérité" };

export default async function CommunauteAccueilPage({ params }: { params: Promise<{ egliseId: string }> }) {
  const { egliseId } = await params;
  return <CommunityDashboard id={egliseId} />;
}
