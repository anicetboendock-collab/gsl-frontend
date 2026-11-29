import type { Metadata } from "next";
import { GclQueue } from "@/components/dcl/gcl";

export const metadata: Metadata = { title: "File d'étude des projets · Foi et Prospérité" };

export default function GclQueuePage() {
  return <GclQueue />;
}
