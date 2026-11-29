import type { Metadata } from "next";
import { ElleFournitApplicationForm } from "@/components/elle-fournit/application-form";

export const metadata: Metadata = { title: "Candidature Elle Fournit 2027" };

/** Formulaire de candidature en ligne au Bootcamp Elle Fournit 2027 (modèle GCL-EF-2027-FC). */
export default function ElleFournitCandidaturePage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Candidature au Bootcamp Elle Fournit 2027</h1>
        <p className="text-sm text-muted-foreground">Kolwezi, du 8 au 12 mars 2027 · Kinshasa, du 29 au 31 mars 2027</p>
      </div>
      <ElleFournitApplicationForm />
    </div>
  );
}
