import type { Metadata } from "next";
import { ElleFournitBuyersPage } from "@/components/elle-fournit/public/pages";
import { elleFournitMetadata } from "@/components/elle-fournit/public/metadata";

/** Acheteurs : bloc 6 de l'annexe A, Engagements de l'annexe C.2 et demande de participation (en). */
export const metadata: Metadata = elleFournitMetadata("en", "acheteurs");

export default function Page() {
  return <ElleFournitBuyersPage lang="en" />;
}
