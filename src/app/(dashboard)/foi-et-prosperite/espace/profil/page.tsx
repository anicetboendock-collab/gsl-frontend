import type { Metadata } from "next";
import { ChangeCommunity } from "@/components/dcl/fidele";

export const metadata: Metadata = { title: "Ma communauté · Foi et Prospérité" };

export default function ProfilFidelePage() {
  return <ChangeCommunity />;
}
