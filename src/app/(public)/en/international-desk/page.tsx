import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { InternationalDesk } from "@/components/public/international-desk";

/** Fiche B3, English version (« International Desk — Technology Transfer »). */
export const metadata: Metadata = pageMetadata({
  title: "International Desk: Technology Transfer",
  description:
    "Your technology has proven itself elsewhere. Have it manufactured in the Congo: the International Desk connects holders of proven technologies with the real needs of Congolese industry.",
  path: "/en/international-desk",
  locale: "en_GB",
  languages: { fr: "/guichet-international", en: "/en/international-desk" },
});

export default function InternationalDeskPage() {
  return <InternationalDesk lang="en" />;
}
