import type { Metadata } from "next";
import { AppealsPage } from "@/components/ownership-registry/internal";

export const metadata: Metadata = { title: "Recours" };

export default function Page() {
  return <AppealsPage />;
}
