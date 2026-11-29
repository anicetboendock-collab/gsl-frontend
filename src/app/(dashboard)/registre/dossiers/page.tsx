import type { Metadata } from "next";
import { DossierList } from "@/components/ownership-registry/internal";

export const metadata: Metadata = { title: "Dossiers du Registre" };

export default function Page() {
  return <DossierList />;
}
