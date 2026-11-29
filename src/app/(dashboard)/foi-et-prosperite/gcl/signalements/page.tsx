import type { Metadata } from "next";
import { GclSignalements } from "@/components/dcl/gcl";

export const metadata: Metadata = { title: "Signalements · Foi et Prospérité" };

export default function GclSignalementsPage() {
  return <GclSignalements />;
}
