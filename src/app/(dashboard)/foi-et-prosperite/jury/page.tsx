import type { Metadata } from "next";
import { PrizeRanking } from "@/components/dcl/gcl";

export const metadata: Metadata = { title: "Classement du Prix du Bon Berger · Foi et Prospérité" };

export default function JuryDclPage() {
  return <PrizeRanking />;
}
