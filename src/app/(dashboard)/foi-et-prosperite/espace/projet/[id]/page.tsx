import type { Metadata } from "next";
import { MyProject } from "@/components/dcl/fidele";

export const metadata: Metadata = { title: "Mon projet · Foi et Prospérité" };

export default async function MonProjetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MyProject id={id} />;
}
