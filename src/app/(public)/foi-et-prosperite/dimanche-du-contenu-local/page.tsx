import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { SubEntryPage } from "@/components/dcl/subentry-page";

export const metadata: Metadata = pageMetadata({
  title: "Dimanche du Contenu Local",
  description: "La foi le dimanche, le travail toute la semaine. Foi et Prospérité : inscription libre, projet étudié et validé gratuitement par GCL, levée de fonds en fin de trimestre.",
  path: "/foi-et-prosperite/dimanche-du-contenu-local",
});

export default function DimanchePage() {
  return <SubEntryPage tradition="CHRETIEN_DIMANCHE" />;
}
