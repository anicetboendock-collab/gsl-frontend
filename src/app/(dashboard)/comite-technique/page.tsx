"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { AdminHeading } from "@/components/public-forms/admin-kit";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useSujetsEnabled, useSujetsReferentiels } from "@/components/sujets/use-sujets";
import { dateFr, useFileComite, usd } from "@/components/sujets-comite/api";
import { PlafondCard } from "@/components/sujets-comite/plafond";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Comité technique (GCL-SPEC-VAL-2026-01 §7.4) : sujets restés sans validation au terme du délai de consultation,
 * examen des preuves et décision motivée. Accès vérifié par l'API (comité ; administration et coordination en lecture).
 */
export default function ComiteTechniquePage() {
  const referentiels = useSujetsReferentiels();
  const { isLoading: refLoading } = referentiels;
  const enabled = useSujetsEnabled();
  const [tous, setTous] = useState(false);
  const { data, isLoading, error, refetch } = useFileComite(tous);

  if (referentiels.isError && referentiels.data === undefined) return <LoadError error={referentiels.error} onRetry={() => void referentiels.refetch()} />;
  if (!refLoading && !enabled) return <EmptyState title="Module non ouvert" description="Le module des sujets n'est pas encore ouvert." />;

  return (
    <div className="min-w-0 space-y-6">
      <AdminHeading title="Sujets à examiner">
        Sujets publiés restés sans validation au terme du délai de consultation{data ? ` (${data.delaiJours} jours après la première invitation)` : ""}.
        Le comité dépose les preuves, puis rend une décision motivée ; un procès-verbal est généré.
      </AdminHeading>
      {data && <PlafondCard plafond={data.plafond} />}
      <label className="flex min-h-10 items-center gap-2 text-sm text-foreground">
        <input type="checkbox" className="h-4 w-4" checked={tous} onChange={(e) => setTous(e.target.checked)} />
        Afficher aussi les sujets dont le délai de consultation court encore
      </label>
      {isLoading && <Skeleton className="h-64" />}
      {error && !data && <LoadError error={error} onRetry={() => void refetch()} />}
      {data && data.items.length === 0 && (
        <EmptyState title="Aucun sujet à examiner" description="Aucun sujet n'est resté sans validation au terme du délai." />
      )}
      {data && data.items.length > 0 && (
        <ul className="space-y-3" data-testid="file-comite">
          {data.items.map((s) => (
            <li key={s.code}>
              <Link
                href={`/comite-technique/sujets/${encodeURIComponent(s.code)}`}
                className="focus-ring flex min-w-0 items-center gap-3 rounded-lg border border-border bg-surface p-4 hover:bg-surface-muted"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{s.code}</span>
                    <Badge tone={s.consultation.echu ? "warning" : "muted"}>
                      {s.consultation.echu ? "Délai écoulé" : `${s.consultation.joursRestants ?? "?"} j restants`}
                    </Badge>
                    {s.ajourne && <Badge tone="default">Ajourné</Badge>}
                    {s.reponsesNegatives > 0 && <Badge tone="danger">{s.reponsesNegatives} réponse(s) négative(s)</Badge>}
                  </div>
                  <p className="mt-1 break-words font-medium text-foreground">{s.titre}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {s.guichetCode} · apport {usd(s.apportUsd)} · {s.preuves} pièce(s) · première invitation le{" "}
                    {dateFr(s.consultation.premiereInvitationLe)}
                  </p>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
