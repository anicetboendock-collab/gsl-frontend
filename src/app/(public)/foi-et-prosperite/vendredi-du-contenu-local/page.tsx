import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { SubEntryPage } from "@/components/dcl/subentry-page";

export const metadata: Metadata = pageMetadata({
  title: "Vendredi du Contenu Local",
  description: "La foi le vendredi, le travail toute la semaine. Foi et Prospérité : inscription libre, projet étudié et validé gratuitement par GCL, levée de fonds en fin de trimestre.",
  path: "/foi-et-prosperite/vendredi-du-contenu-local",
});

export default function VendrediPage() {
  return <SubEntryPage tradition="MUSULMAN_VENDREDI" />;
}
