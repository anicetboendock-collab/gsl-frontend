import type { Metadata } from "next";
import { CommunityMembers } from "@/components/dcl/communaute";

export const metadata: Metadata = { title: "Membres · Foi et Prospérité" };

export default async function CommunauteMembresPage({ params }: { params: Promise<{ egliseId: string }> }) {
  const { egliseId } = await params;
  return <CommunityMembers id={egliseId} />;
}
