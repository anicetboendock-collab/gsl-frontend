"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileSpreadsheet } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  STATUS_LABEL,
  downloadFile,
  financeError,
  formatDate,
  formatDateTime,
  formatMoney,
  queryString,
  type TransparencyData,
} from "@/lib/finance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { BudgetChart, MonthlyChart } from "@/components/finance/charts-lazy";
import { ErrorBlock, KpiTiles, LinesTable, LoadingBlock, PageHeader, RowsTable, Section, SyncBanner, TableWrap } from "@/components/finance/common";

const RESEARCH_STATUS: Record<string, string> = {
  CONVENTION_SIGNEE: "Convention signée",
  EN_COURS: "En cours",
  SUSPENDU: "Suspendu",
  TERMINE: "Terminé",
  ABANDONNE: "Abandonné",
};

function Counter({ label, value }: { label: string; value?: number | null }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-display text-lg font-bold tabular-nums">{value ?? "-"}</p>
    </div>
  );
}

/**
 * Espace partenaire « Reseau de transparence » (E6, niveaux 1 et 2 ; le niveau 3 viendra au lot 2) :
 * lecture seule des fonds de l'organisation connectee, mise a jour immediate, date et heure de
 * derniere mise a jour affichees en permanence, exports Excel et PDF identiques a l'ecran.
 */
export function TransparencyDashboard() {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const params = queryString(filters);
  const query = useQuery({
    queryKey: ["transparence", filters],
    queryFn: async () => (await apiClient.get<TransparencyData>(`/partenaire/transparence${params}`)).data!,
    retry: false,
  });
  const { push } = useToast();
  const queryClient = useQueryClient();

  if (query.isLoading) return <LoadingBlock />;
  if (query.error || !query.data) return <ErrorBlock error={query.error} onRetry={() => void query.refetch()} />;
  const d = query.data;
  const cur = d.convention.currency;
  const detailed = d.level >= 2;
  const set = (key: string) => (e: { target: { value: string } }) => setFilters((f) => ({ ...f, [key]: e.target.value }));

  async function exportFile(kind: "xlsx" | "pdf") {
    try {
      await downloadFile(`/partenaire/transparence/export${queryString({ ...filters, convention: d.convention.id, fichier: kind })}`, `transparence.${kind}`);
    } catch (error) {
      push({ title: "Export impossible", description: financeError(error), variant: "error" });
    }
  }
  async function decide(id: string, agree: boolean) {
    try {
      if (agree) await apiClient.post(`/partenaire/transparence/reaffectations/${id}/accord`, { note: "Accord donné depuis l'espace partenaire" });
      else await apiClient.post(`/partenaire/transparence/reaffectations/${id}/refus`, { reason: "Refus du partenaire" });
      push({ title: agree ? "Accord enregistré" : "Refus enregistré", variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["transparence"] });
    } catch (error) {
      push({ title: "Opération impossible", description: financeError(error), variant: "error" });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Réseau de transparence"
        description={
          <>
            Suivi des fonds confiés par <strong>{d.partner.name}</strong> à l&apos;Incubateur, conformément au Protocole de transparence financière
            (PTF-GCL-2026).
          </>
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void exportFile("xlsx")}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Excel
            </Button>
            <Button variant="outline" size="sm" onClick={() => void exportFile("pdf")}>
              <Download className="h-4 w-4" aria-hidden="true" /> PDF
            </Button>
          </>
        }
      />
      <div className="sticky top-0 z-10 -mx-4 bg-surface-muted/90 px-4 py-1 backdrop-blur sm:static sm:mx-0 sm:bg-transparent sm:px-0">
        <SyncBanner sync={{ lastSuccessAt: d.sync.lastSuccessAt }} lastUpdate={d.lastUpdate} />
      </div>
      {d.partner.isExample && <p className="text-xs text-muted-foreground">Données fictives de démonstration (EXEMPLE).</p>}

      <Section title="Filtres" description={detailed ? "Période, projet, ligne et nature." : "Période (le détail par projet, ligne et nature relève du niveau 2)."}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {d.conventions.length > 1 && (
            <div>
              <Label htmlFor="t-conv">Convention</Label>
              <Select id="t-conv" value={filters.convention ?? d.convention.id} onChange={set("convention")}>
                {d.conventions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.reference}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <Label htmlFor="t-from">Du</Label>
            <Input id="t-from" type="date" value={filters.from ?? ""} onChange={set("from")} />
          </div>
          <div>
            <Label htmlFor="t-to">Au</Label>
            <Input id="t-to" type="date" value={filters.to ?? ""} onChange={set("to")} />
          </div>
          {detailed && d.filterOptions && (
            <>
              <div>
                <Label htmlFor="t-project">Projet</Label>
                <Select id="t-project" value={filters.project ?? ""} onChange={set("project")}>
                  <option value="">Tous</option>
                  {d.filterOptions.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="t-line">Ligne budgétaire</Label>
                <Select id="t-line" value={filters.line ?? ""} onChange={set("line")}>
                  <option value="">Toutes</option>
                  {d.filterOptions.lines.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} · {l.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="t-nature">Nature</Label>
                <Select id="t-nature" value={filters.nature ?? ""} onChange={set("nature")}>
                  <option value="">Toutes</option>
                  {d.filterOptions.natures.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.label}
                    </option>
                  ))}
                </Select>
              </div>
            </>
          )}
        </div>
      </Section>

      <Section
        title={`${d.convention.reference} · ${d.convention.title}`}
        description={`${d.convention.accessLevelLabel} · montants en ${cur}`}
        actions={<Badge tone="primary">Niveau {d.level}</Badge>}
      >
        {d.levelNote && <p className="mb-3 text-xs text-muted-foreground">{d.levelNote}</p>}
        {d.notice && <p className="mb-3 text-sm text-warning">{d.notice}</p>}
        <KpiTiles summary={d.summary} currency={cur} />
      </Section>

      <Section title="Budget prévu et réalisé par rubrique">
        <div className="grid gap-6 2xl:grid-cols-2 [&>*]:min-w-0">
          <BudgetChart rows={d.rubriques} currency={cur} />
          <RowsTable rows={d.rubriques} label="Rubrique" />
        </div>
      </Section>

      {d.pendingReallocations.length > 0 && (
        <Section title="Réaffectations soumises à votre accord" description="Au-delà du seuil de la convention, aucune réaffectation ne prend effet sans votre accord.">
          <ul className="divide-y divide-border text-sm">
            {d.pendingReallocations.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  Ligne {r.fromLine} → ligne {r.toLine} · {formatMoney(r.amount, cur)} · {r.reason}
                </span>
                <span className="flex gap-2">
                  <Button size="sm" onClick={() => void decide(r.id, true)}>
                    Donner mon accord
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void decide(r.id, false)}>
                    Refuser
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Avancement des dispositifs et résultats" description="Indicateurs agrégés : aucune donnée personnelle d'étudiant, d'encadreur ou de dirigeant de MPME.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {d.progress.research.available ? (
            <>
              <Counter label="Projets de recherche suivis" value={d.progress.research.projects} />
              <Counter label="Livrables validés" value={d.progress.research.deliverablesValidated} />
              <Counter label="Projets achevés" value={d.progress.research.completed} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Avancement des projets de recherche momentanément indisponible.</p>
          )}
          {d.progress.pme.available && (
            <>
              <Counter label="MPME accompagnées" value={d.progress.pme.accompanied} />
              <Counter label="MPME diagnostiquées" value={d.progress.pme.diagnosed} />
            </>
          )}
          {d.progress.results.available && (
            <>
              <Counter label="Entreprises créées" value={d.progress.results.companiesCreated} />
              <Counter label="Embauches" value={d.progress.results.jobs} />
              <Counter label="Contrats de sous-traitance" value={d.progress.results.subcontractsSigned} />
            </>
          )}
        </div>
        {d.progress.research.available && d.progress.research.byStatus && (
          <p className="mt-3 text-xs text-muted-foreground">
            Étapes :{" "}
            {Object.entries(d.progress.research.byStatus)
              .map(([k, v]) => `${RESEARCH_STATUS[k] ?? k} ${v}`)
              .join(" · ") || "-"}
            {d.progress.pme.available && d.progress.pme.byClass && Object.keys(d.progress.pme.byClass).length > 0 && (
              <> · Classes IVP-MPME : {Object.entries(d.progress.pme.byClass).map(([k, v]) => `${k} ${v}`).join(" · ")}</>
            )}
          </p>
        )}
      </Section>

      {detailed && d.monthly && (
        <Section title="Évolution mensuelle">
          <MonthlyChart rows={d.monthly} currency={cur} />
        </Section>
      )}
      {detailed && d.lines && (
        <Section title="Détail par ligne budgétaire">
          <LinesTable rows={d.lines} showPending={false} />
        </Section>
      )}
      {detailed && d.projects && (
        <Section title="Détail par projet">
          <RowsTable rows={d.projects} label="Projet" />
        </Section>
      )}
      {detailed && d.operations && (
        <Section
          title="Liste des opérations"
          description="Sans pièces. Bourses, indemnités et rémunérations individuelles sont agrégées par mois, ligne et nature."
        >
          <TableWrap label="Opérations">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-left">Référence</th>
                  <th className="px-3 py-2 text-left">Libellé</th>
                  <th className="px-3 py-2 text-left">Ligne</th>
                  <th className="px-3 py-2 text-right">Montant ({cur})</th>
                  <th className="px-3 py-2 text-left">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {d.operations.rows.map((o, i) => (
                  <tr key={`${o.reference}-${i}`}>
                    <td className="px-3 py-2 whitespace-nowrap">{o.count > 1 ? formatDate(o.date).replace(/^\d+ /, "") : formatDate(o.date)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{o.reference ?? "-"}</td>
                    <td className="px-3 py-2">
                      {o.label}
                      {o.nature && <span className="block text-xs text-muted-foreground">{o.nature}</span>}
                    </td>
                    <td className="px-3 py-2">{o.line ?? "-"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMoney(o.amountConvention)}</td>
                    <td className="px-3 py-2">{STATUS_LABEL[o.status] ?? o.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          {d.operations.truncated && <p className="mt-2 text-xs text-muted-foreground">Affichage limité aux 500 opérations les plus récentes : affinez la période ou exportez.</p>}
        </Section>
      )}
      <p className="text-xs text-muted-foreground">Généré le {formatDateTime(d.generatedAt)}.</p>
    </div>
  );
}
