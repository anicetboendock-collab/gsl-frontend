import type { Metadata } from "next";
import { MyLinksPage } from "@/components/ownership-registry/internal";

export const metadata: Metadata = { title: "Mes liens déclarés" };

export default function Page() {
  return <MyLinksPage />;
}
