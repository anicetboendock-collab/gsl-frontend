import type { Metadata } from "next";
import { EngineerForm } from "@/components/reserve-ingenieurs/engineer-form";

export const metadata: Metadata = { title: "Fiche FE-GCL-INGENIEUR-2026" };

/** Fiche d'enregistrement à la Réserve (annexe A de la note de cadrage GCL-RIT-2026-01), en huit étapes enregistrables. */
export default function IngenieurCandidaturePage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Fiche d&apos;enregistrement à la Réserve</h1>
        <p className="text-sm text-muted-foreground">
          Réserve des ingénieurs du transfert technologique · fiche FE-GCL-INGENIEUR-2026
        </p>
      </div>
      <EngineerForm />
    </div>
  );
}
