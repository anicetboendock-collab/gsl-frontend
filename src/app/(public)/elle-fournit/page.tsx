import type { Metadata } from "next";
import { ElleFournitHomePage } from "@/components/elle-fournit/public/pages";
import { elleFournitMetadata } from "@/components/elle-fournit/public/metadata";

/** Page « Elle Fournit » (fr) : annexe A de la note GCL-SITE-2026-11-EF. ?canal= (QR code de l'affiche : AFF) conservé. */
export const metadata: Metadata = elleFournitMetadata("fr", "accueil");

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ canal?: string | string[] }>;
}) {
  const { canal } = await searchParams;
  return (
    <ElleFournitHomePage
      lang="fr"
      canal={Array.isArray(canal) ? canal[0] : canal}
    />
  );
}
