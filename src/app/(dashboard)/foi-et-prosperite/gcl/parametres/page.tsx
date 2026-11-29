import type { Metadata } from "next";
import { GclSettings } from "@/components/dcl/gcl";

export const metadata: Metadata = { title: "Paramètres · Foi et Prospérité" };

export default function GclSettingsPage() {
  return <GclSettings />;
}
