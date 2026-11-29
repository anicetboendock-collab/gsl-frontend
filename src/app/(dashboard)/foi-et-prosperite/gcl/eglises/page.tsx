import type { Metadata } from "next";
import { GclChurches } from "@/components/dcl/gcl";

export const metadata: Metadata = { title: "Communautés · Foi et Prospérité" };

export default function GclChurchesPage() {
  return <GclChurches />;
}
