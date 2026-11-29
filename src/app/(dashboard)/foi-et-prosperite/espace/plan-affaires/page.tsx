import type { Metadata } from "next";
import { PlanAssistant } from "@/components/plan-affaires/assistant";

export const metadata: Metadata = { title: "Foi et Prospérité · Mon plan d'affaires" };

/** Assistant plan d'affaires du fidèle (document de conception, version 2 du 29 octobre 2026). */
export default function PlanAffairesPage() {
  return <PlanAssistant />;
}
