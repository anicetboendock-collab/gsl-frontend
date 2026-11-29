import type { Metadata } from "next";
import { CommunityProjects } from "@/components/dcl/communaute";

export const metadata: Metadata = { title: "Projets de mes fidèles · Foi et Prospérité" };

export default async function CommunauteProjetsPage({ params }: { params: Promise<{ egliseId: string }> }) {
  const { egliseId } = await params;
  return <CommunityProjects id={egliseId} />;
}
