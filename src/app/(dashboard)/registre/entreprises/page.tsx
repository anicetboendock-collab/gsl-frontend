import type { Metadata } from "next";
import { CompaniesPage } from "@/components/ownership-registry/internal";

export const metadata: Metadata = { title: "Mesures et transmissions" };

export default function Page() {
  return <CompaniesPage />;
}
