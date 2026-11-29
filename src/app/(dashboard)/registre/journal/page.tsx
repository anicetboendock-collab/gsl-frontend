import type { Metadata } from "next";
import { JournalPage } from "@/components/ownership-registry/internal";

export const metadata: Metadata = { title: "Journal d'audit" };

export default function Page() {
  return <JournalPage />;
}
