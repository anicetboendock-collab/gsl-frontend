import type { Metadata } from "next";
import { FideleOverview } from "@/components/dcl/fidele";

export const metadata: Metadata = { title: "Foi et Prospérité · Mon tableau de bord" };

export default function EspaceFidelePage() {
  return <FideleOverview />;
}
