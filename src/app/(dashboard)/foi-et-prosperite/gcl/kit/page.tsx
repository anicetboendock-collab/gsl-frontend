import type { Metadata } from "next";
import { GclKit } from "@/components/dcl/gcl";

export const metadata: Metadata = { title: "Kit Foi et Prospérité · Foi et Prospérité" };

export default function GclKitPage() {
  return <GclKit />;
}
