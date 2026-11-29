import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { SubEntryPage } from "@/components/dcl/subentry-page";

export const metadata: Metadata = pageMetadata({
  title: "Sabbat du Contenu Local",
  description: "La foi le samedi, le travail toute la semaine. Foi et Prospérité : inscription libre, projet étudié et validé gratuitement par GCL, levée de fonds en fin de trimestre.",
  path: "/foi-et-prosperite/sabbat-du-contenu-local",
});

export default function SabbatPage() {
  return <SubEntryPage tradition="ADVENTISTE_SABBAT" />;
}
