import type { ReactNode } from "react";
import { SujetsTabs } from "@/components/sujets-mpme/shared";

/** Rubrique « Sujets » de l'espace MPME et start-up (module Sujets, Lot 2b). */
export default function SujetsMpmeLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-w-0">
      <SujetsTabs />
      {children}
    </div>
  );
}
