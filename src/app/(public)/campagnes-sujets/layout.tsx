import type { Metadata } from "next";
import type { ReactNode } from "react";

/** Liens personnels des campagnes d'invitation (Lot 3b) : jamais indexés, jamais transmis en référent. */
export const metadata: Metadata = {
  title: "Invitation à valider des sujets",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function CampagnesSujetsLayout({ children }: { children: ReactNode }) {
  return children;
}
