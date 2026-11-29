import type { Metadata } from "next";
import { CommunitySelector } from "@/components/dcl/communaute";

export const metadata: Metadata = { title: "Mes communautés · Foi et Prospérité" };

export default function CommunautesPage() {
  return <CommunitySelector />;
}
