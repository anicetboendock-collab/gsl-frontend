import type { Metadata } from "next";
import { ElleFournitCommittee } from "@/components/elle-fournit/committee";

export const metadata: Metadata = { title: "Candidatures Elle Fournit 2027" };

/** Comité de sélection du Bootcamp Elle Fournit 2027 : candidatures validées, pièces, export CSV. */
export default function ElleFournitCommitteePage() {
  return <ElleFournitCommittee />;
}
