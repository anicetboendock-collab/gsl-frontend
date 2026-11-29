import type { Metadata } from "next";
import { PrizeRanking } from "@/components/dcl/gcl";

export const metadata: Metadata = { title: "Prix du Bon Berger · Foi et Prospérité" };

export default function GclPrixPage() {
  return <PrizeRanking canSurvey />;
}
