import type { Metadata } from "next";
import { PmeList } from "@/components/pme-followup/pme-list";

export const metadata: Metadata = { title: "MPME suivies" };

export default function SuiviPmeListPage() {
  return <PmeList />;
}
