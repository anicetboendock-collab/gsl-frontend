import type { Metadata } from "next";
import { StatsPage } from "@/components/ownership-registry/internal";

export const metadata: Metadata = { title: "Statistiques agrégées" };

export default function Page() {
  return <StatsPage />;
}
