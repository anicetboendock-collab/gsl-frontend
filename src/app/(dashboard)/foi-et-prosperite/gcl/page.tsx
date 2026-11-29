import type { Metadata } from "next";
import { GclOverview } from "@/components/dcl/gcl";

export const metadata: Metadata = { title: "Suivi-évaluation · Foi et Prospérité" };

export default function GclOverviewPage() {
  return <GclOverview />;
}
