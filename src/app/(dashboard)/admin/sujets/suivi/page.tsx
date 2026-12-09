"use client";

import Link from "next/link";
import { useState } from "react";
import { Megaphone } from "lucide-react";
import { AdminHeading } from "@/components/public-forms/admin-kit";
import { EmptyState } from "@/components/ui/misc";
import { useSujetsEnabled, useSujetsReferentiels } from "@/components/sujets/use-sujets";
import { FILTRES_VIDES, type FiltresSuivi } from "@/components/sujets-suivi/api";
import { AppuisPanel } from "@/components/sujets-suivi/appuis";
import { ExportButtons, FiltresBar, SuiviTableau } from "@/components/sujets-suivi/suivi-tableau";
import { IndicateursPanel, PortefeuillesPanel, SynthesePanel, useSynthese } from "@/components/sujets-suivi/synthese";
import { LoadError } from "@/components/admin-programme/kit";

const ONGLETS = [
  { id: "tableau", label: "Tableau de suivi" },
  { id: "responsables", label: "Par responsable" },
  { id: "appuis", label: "Offres d'appui" },
  { id: "synthese", label: "Synthèse" },
  { id: "indicateurs", label: "Indicateurs" },
] as const;
type Onglet = (typeof ONGLETS)[number]["id"];

/**
 * Tableau de suivi des sujets (GCL-SPEC-VAL-2026-01 §7.6, GCL-SPEC-DASH-2026-01 §4.9) : remplace le classeur Excel de
 * transition ; export au format du fichier 7. Accès vérifié par l'API (personnel interne ; responsable de suivi :
 * sujets de ses guichets).
 */
export default function SujetsSuiviPage() {
  const referentiels = useSujetsReferentiels();
  const { isLoading } = referentiels;
  const enabled = useSujetsEnabled();
  const [onglet, setOnglet] = useState<Onglet>("tableau");
  const [filtres, setFiltres] = useState<FiltresSuivi>(FILTRES_VIDES);
  const synthese = useSynthese(filtres);

  if (referentiels.isError && referentiels.data === undefined) return <LoadError error={referentiels.error} onRetry={() => void referentiels.refetch()} />;
  if (!isLoading && !enabled) return <EmptyState title="Module non ouvert" description="Le module des sujets n'est pas encore ouvert." />;

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <AdminHeading title="Suivi de la validation des sujets">
          Un sujet par ligne, avec les colonnes du tableau de suivi GCL (état, validations obtenues ou requises, consultations, lettres
          d&apos;intérêt, engagements, porteur retenu). L&apos;export Excel reproduit le classeur du Programme.
        </AdminHeading>
        <div className="flex flex-wrap gap-2">
          <ExportButtons filtres={filtres} />
          <Link
            href="/admin/sujets/suivi/campagnes"
            className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-surface-muted"
          >
            <Megaphone className="h-4 w-4" aria-hidden /> Campagnes d&apos;invitation
          </Link>
        </div>
      </div>
      <div className="dash-filter-pill inline-flex w-fit flex-wrap items-center gap-2 rounded-lg px-3.5 py-2 text-xs">
        <span className="font-semibold uppercase tracking-wide opacity-80">Filtré automatiquement par :</span>
        <span className="font-semibold">tous les sujets, par responsable de suivi et validation</span>
      </div>
      <div role="tablist" aria-label="Vues du suivi" className="flex gap-1 overflow-x-auto rounded-lg border border-border bg-surface p-1">
        {ONGLETS.map((o) => (
          <button
            key={o.id}
            type="button"
            role="tab"
            id={`onglet-${o.id}`}
            aria-selected={onglet === o.id}
            aria-controls={`panneau-${o.id}`}
            className={`focus-ring min-h-10 shrink-0 rounded-md px-3 text-sm font-medium transition-colors ${
              onglet === o.id ? "bg-[var(--dash-active-bg)] text-[var(--dash-active-fg)] font-semibold" : "text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setOnglet(o.id)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {onglet !== "responsables" && <FiltresBar value={filtres} onChange={setFiltres} portefeuilles={synthese.data?.portefeuilles} />}
      <div role="tabpanel" id={`panneau-${onglet}`} aria-labelledby={`onglet-${onglet}`}>
        {onglet === "tableau" && <SuiviTableau filtres={filtres} />}
        {onglet === "responsables" && (
          <PortefeuillesPanel
            filtres={FILTRES_VIDES}
            onSelect={(responsable) => {
              setFiltres({ ...FILTRES_VIDES, responsable });
              setOnglet("tableau");
            }}
          />
        )}
        {onglet === "appuis" && <AppuisPanel filtres={filtres} />}
        {onglet === "synthese" && <SynthesePanel filtres={filtres} />}
        {onglet === "indicateurs" && <IndicateursPanel filtres={filtres} />}
      </div>
    </div>
  );
}
