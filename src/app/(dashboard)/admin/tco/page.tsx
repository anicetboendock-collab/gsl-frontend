"use client";

import Link from "next/link";
import { Coins, SlidersHorizontal } from "lucide-react";
import { TcoDossierList } from "@/components/tco/dossier-list";
import { TcoReviewOverview } from "@/components/tco/jury-overview";

export default function AdminTcoPage() {
  return (
    <div className="space-y-10">
      <TcoReviewOverview
        title="Calculateurs TCO"
        description="Dossiers soumis au Jury Spécial par les donneurs d'ordre, les MPME et les étudiants-chercheurs (les brouillons restent privés à leur porteur)."
        dossierBase="/admin/tco/dossiers"
      >
        <div className="flex flex-wrap gap-3">
          <Link href="/admin/tco/parametres" className="focus-ring inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium hover:bg-surface-muted">
            <SlidersHorizontal className="h-4 w-4" aria-hidden /> Paramètres de référence
          </Link>
          <Link href="/admin/tco/taux-change" className="focus-ring inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium hover:bg-surface-muted">
            <Coins className="h-4 w-4" aria-hidden /> Taux de change BCC
          </Link>
        </div>
      </TcoReviewOverview>
      <TcoDossierList
        scope="jury"
        basePath="/admin/tco/dossiers"
        statuses={["SUBMITTED", "CHANGES_REQUESTED", "ACCEPTED"]}
        title="Tous les dossiers soumis"
        description="Lecture seule : versions, historique, échanges, signatures et décisions du Jury Spécial."
        emptyTitle="Aucun dossier soumis"
      />
    </div>
  );
}
