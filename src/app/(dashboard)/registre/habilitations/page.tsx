import type { Metadata } from "next";
import { HabilitationsPage } from "@/components/ownership-registry/internal";

export const metadata: Metadata = { title: "Habilitations" };

export default function Page() {
  return <HabilitationsPage />;
}
