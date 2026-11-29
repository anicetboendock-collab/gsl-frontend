import type { Metadata } from "next";
import { TemoignagesComite } from "@/components/dcl/designation";

export const metadata: Metadata = { title: "Témoignages des fidèles · Prix du Bon Berger" };

export default function TemoignagesPage() {
  return <TemoignagesComite />;
}
