"use client";

import { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Ban, Download, Search } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { PROVINCES } from "@/lib/public-forms";
import {
  PME_ALERT_LABELS,
  RESERVE_ADMIN_API,
  formatBytes,
  formatDateTime,
  statusTone,
  type AdminDetail,
  type AdminList,
  type PmeCard,
} from "@/lib/reserve-ingenieurs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { FormModal, MotifModal } from "@/components/admin/motif-modal";
import { motifError, MOTIF_MAX_LENGTH } from "@/lib/admin-motif";
import { downloadFromApi } from "./use-engineer";

const SECTEURS: [string, string][] = [
  ["RAFFINAGE_MINERAIS", "Raffinage des minerais"],
  ["TRANSFORMATION_BOIS", "Transformation du bois"],
  ["BATTERIES_STOCKAGE", "Batteries et stockage"],
  ["APPAREILLAGE_ELECTRIQUE", "Appareillage électrique et hydroélectricité"],
  ["EQUIPEMENTS_INDUSTRIELS", "Équipements industriels et miniers"],
  ["PRODUCTION_PHARMACEUTIQUE", "Production pharmaceutique"],
  ["CHIMIE_ENGRAIS", "Chimie et engrais"],
  ["AGRO_INDUSTRIE_EAU", "Agro-industrie et eau"],
  ["PECHE_AQUACULTURE", "Pêche et aquaculture"],
  ["BIOTECHNOLOGIES_PALUDISME", "Biotechnologies et lutte contre le paludisme"],
];

/**
 * Écran minimal de l'administration (note GCL-SITE-2026-11-RIT, livrable du 30 novembre 2026) : dossiers inscrits (50 par
 * page), ouverture d'un dossier et lecture des pièces (journalisées), fiches PME et liste des PME exclues. Le circuit de
 * vérification (agent, confirmations, alertes, qualification) arrive le 15 janvier 2027.
 */
export function ReserveAdmin() {
  const [tab, setTab] = useState<"dossiers" | "pme">("dossiers");
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="space-y-6" data-testid="reserve-admin">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Réserve des ingénieurs du transfert technologique</h1>
        <p className="text-sm text-muted-foreground">
          Dossiers inscrits et fiches PME. Chaque ouverture de dossier et chaque lecture de pièce sont journalisées. Circuit de
          vérification complet : 15 janvier 2027.
        </p>
      </div>
      {openId ? (
        <DossierDetail id={openId} onBack={() => setOpenId(null)} />
      ) : (
        <>
          <div className="flex gap-2" role="tablist">
            <Button role="tab" aria-selected={tab === "dossiers"} variant={tab === "dossiers" ? "primary" : "outline"} size="sm" onClick={() => setTab("dossiers")}>
              Dossiers
            </Button>
            <Button role="tab" aria-selected={tab === "pme"} variant={tab === "pme" ? "primary" : "outline"} size="sm" onClick={() => setTab("pme")}>
              PME et exclusions
            </Button>
          </div>
          {tab === "dossiers" ? <DossierList onOpen={setOpenId} /> : <PmePanel />}
        </>
      )}
    </div>
  );
}

function DossierList({ onOpen }: { onOpen: (id: string) => void }) {
  const [filters, setFilters] = useState({ statut: "", province: "", secteur: "", q: "" });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ page: String(page) });
  for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
  const query = useQuery({
    queryKey: ["reserve-admin", "dossiers", params.toString()],
    queryFn: async () => (await apiClient.get<AdminList>(`${RESERVE_ADMIN_API}/dossiers?${params.toString()}`)).data as AdminList,
    placeholderData: keepPreviousData,
  });
  const data = query.data;
  const setFilter = (key: keyof typeof filters, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {data && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Dossiers soumis" value={data.counts.submitted} />
          <Stat label="Inscrits" value={data.counts.byStatus.INSCRIT ?? 0} />
          <Stat label="Brouillons en cours" value={data.counts.drafts} />
        </div>
      )}
      <Card>
        <CardContent className="grid gap-3 pt-5 md:grid-cols-4">
          <div className="min-w-0">
            <Label htmlFor="f-statut">Statut</Label>
            <Select id="f-statut" value={filters.statut} onChange={(e) => setFilter("statut", e.target.value)}>
              <option value="">Tous</option>
              {(data?.statuses ?? []).map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="f-province">Province</Label>
            <Select id="f-province" value={filters.province} onChange={(e) => setFilter("province", e.target.value)}>
              <option value="">Toutes</option>
              {PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="f-secteur">Secteur</Label>
            <Select id="f-secteur" value={filters.secteur} onChange={(e) => setFilter("secteur", e.target.value)}>
              <option value="">Tous</option>
              {SECTEURS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
          <form
            className="min-w-0"
            onSubmit={(e) => {
              e.preventDefault();
              setFilter("q", search.trim());
            }}
          >
            <Label htmlFor="f-q">Recherche</Label>
            <div className="flex gap-2">
              <Input id="f-q" placeholder="N° RIT, nom, PME" value={search} onChange={(e) => setSearch(e.target.value)} />
              <Button type="submit" variant="outline" size="icon" aria-label="Rechercher">
                <Search className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {query.isLoading ? (
        <Skeleton className="h-64" />
      ) : query.isError || !data ? (
        <p role="alert" className="text-sm text-danger">
          Les fiches PME n&apos;ont pas pu être chargées : {errorMessage(query.error)}
        </p>
      ) : data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun dossier ne correspond.</p>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto pt-5">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Dossier</th>
                  <th className="py-2 pr-3 font-medium">Candidat</th>
                  <th className="py-2 pr-3 font-medium">Province</th>
                  <th className="py-2 pr-3 font-medium">Secteurs</th>
                  <th className="py-2 pr-3 font-medium">PME</th>
                  <th className="py-2 pr-3 font-medium">Soumis le</th>
                  <th className="py-2 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id} className="border-b border-border/60 align-top">
                    <td className="py-2 pr-3">
                      <button type="button" className="font-medium text-primary underline-offset-2 hover:underline" onClick={() => onOpen(item.id)}>
                        {item.reference}
                      </button>
                    </td>
                    <td className="py-2 pr-3">{item.fullName}</td>
                    <td className="py-2 pr-3">{item.province || "Diaspora"}</td>
                    <td className="py-2 pr-3">{item.sectorLabels.join(", ")}</td>
                    <td className="py-2 pr-3">
                      {item.pmeName}
                      {item.pmeExcluded && (
                        <Badge tone="danger" className="ml-2">
                          Exclue
                        </Badge>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-muted-foreground">{formatDateTime(item.submittedAt)}</td>
                    <td className="py-2">
                      <Badge tone={statusTone(item.status)}>{item.statusLabel}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
              <span>
                {data.total} dossier{data.total > 1 ? "s" : ""} · page {data.page} sur {data.pages}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>
                  Précédente
                </Button>
                <Button variant="outline" size="sm" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}>
                  Suivante
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="pt-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="font-display text-2xl font-bold text-foreground">{value.toLocaleString("fr-FR")}</p>
      </CardContent>
    </Card>
  );
}

function DossierDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const { push } = useToast();
  const query = useQuery({
    queryKey: ["reserve-admin", "dossier", id],
    queryFn: async () => (await apiClient.get<AdminDetail>(`${RESERVE_ADMIN_API}/dossiers/${id}`)).data as AdminDetail,
    staleTime: Infinity,
  });
  const d = query.data;

  async function download(pieceId: string, name: string) {
    try {
      await downloadFromApi(`${RESERVE_ADMIN_API}/dossiers/${id}/pieces/${pieceId}`, name);
    } catch (e) {
      push({ title: "Téléchargement impossible", description: errorMessage(e), variant: "error" });
    }
  }

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack}>
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Retour à la liste
      </Button>
      {query.isLoading ? (
        <Skeleton className="h-96" />
      ) : query.isError || !d ? (
        <p className="text-sm text-danger">{errorMessage(query.error)}</p>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-3">
                {d.reference} · {String(d.answers.prenom ?? "")} {String(d.answers.nom ?? "")} {String(d.answers.post_nom ?? "")}
                <Badge tone={statusTone(d.status)}>{d.statusLabel}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-x-6 gap-y-2 text-sm md:grid-cols-2">
              <Row label="Compte" value={`${d.accountName} (${d.accountEmail})`} />
              <Row label="Soumis le" value={formatDateTime(d.submittedAt)} />
              <Row label="Canal d'arrivée" value={d.canal || "Aucun"} />
              <Row label="Téléphone" value={String(d.answers.telephone ?? "")} />
              <Row label="Province, ville" value={[d.answers.province, d.answers.ville].filter(Boolean).join(", ")} />
              <Row label="Diplôme" value={[d.answers.diplome_niveau, d.answers.diplome_discipline, d.answers.diplome_etablissement, d.answers.diplome_annee].filter(Boolean).join(" · ")} />
              <Row label="Anglais déclaré" value={String(d.answers.anglais_niveau ?? "")} />
              <Row label="Situation" value={[d.answers.situation, d.answers.situation_entreprise, d.answers.situation_pays].filter(Boolean).join(" · ")} />
            </CardContent>
          </Card>

          {d.pme && (
            <Card>
              <CardHeader>
                <CardTitle>Recommandation de la PME</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid gap-x-6 gap-y-2 md:grid-cols-2">
                  <Row label="PME" value={`${d.pme.name} (${d.pme.rccm})`} />
                  <Row label="Recommandations de cette PME" value={String(d.pme.recommendationsCount)} />
                  <Row label="Signataire" value={`${d.pme.signatoryName}, ${d.pme.signatoryFunction}`} />
                  <Row label="Contact" value={`${d.pme.phone} · ${d.pme.email}`} />
                  <Row label="Lien avec le candidat" value={d.pme.relationshipLabel} />
                  <Row label="Disposée à l'accueillir" value={d.pme.hostWilling ? "Oui" : "Non"} />
                  <Row label="Confirmation" value={d.pme.confirmationLabel} />
                </div>
                {d.pme.excluded && (
                  <p className="flex items-center gap-2 text-danger">
                    <Ban className="h-4 w-4" aria-hidden />
                    PME exclue : {d.pme.excludedReason}
                  </p>
                )}
                {d.pme.alerts.map((a) => (
                  <p key={a} className="flex items-center gap-2 text-warning">
                    <AlertTriangle className="h-4 w-4" aria-hidden />
                    {PME_ALERT_LABELS[a] ?? a}
                  </p>
                ))}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Pièces</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm">
                {d.pieces.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block font-medium text-foreground">{p.slotLabel}</span>
                      <span className="block truncate text-muted-foreground">
                        {p.originalName} · {formatBytes(p.sizeBytes)} · {p.scanStatus}
                      </span>
                    </span>
                    <Button variant="outline" size="sm" onClick={() => download(p.id, p.originalName)}>
                      <Download className="h-4 w-4" aria-hidden />
                      Lire
                    </Button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Historique des statuts</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1 text-sm">
                {d.history.map((h) => (
                  <li key={h.createdAt + h.toStatus}>
                    <span className="text-muted-foreground">{formatDateTime(h.createdAt)}</span> · <strong>{h.toStatusLabel}</strong> · {h.changedBy} ·{" "}
                    {h.reason}
                  </li>
                ))}
              </ul>
              {d.dataRequests.map((r) => (
                <p key={r.createdAt} className="mt-3 text-sm text-warning">
                  Demande de suppression des données du {formatDateTime(r.createdAt)} : {r.status}.
                </p>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Réponses complètes</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface-muted p-3 text-xs">{JSON.stringify(d.answers, null, 2)}</pre>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <p className="min-w-0">
      <span className="text-muted-foreground">{label} : </span>
      <span className="break-words text-foreground">{value || "Non renseigné"}</span>
    </p>
  );
}

function PmePanel() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [onlyExcluded, setOnlyExcluded] = useState(false);
  const [form, setForm] = useState({ rccm: "", raisonSociale: "", motif: "" });
  const [busy, setBusy] = useState(false);
  const [excluding, setExcluding] = useState(false);
  const [motifTouched, setMotifTouched] = useState(false);
  const [lifting, setLifting] = useState<PmeCard | null>(null);
  const query = useQuery({
    queryKey: ["reserve-admin", "pme", onlyExcluded],
    queryFn: async () =>
      (await apiClient.get<{ total: number; items: PmeCard[] }>(`${RESERVE_ADMIN_API}/pme${onlyExcluded ? "?exclues=1" : ""}`)).data as {
        total: number;
        items: PmeCard[];
      },
  });

  async function setExclusion(rccm: string, exclue: boolean, motif: string, raisonSociale?: string): Promise<boolean> {
    setBusy(true);
    try {
      await apiClient.post(`${RESERVE_ADMIN_API}/pme/exclusion`, { rccm, exclue, motif, ...(raisonSociale ? { raisonSociale } : {}) });
      await queryClient.invalidateQueries({ queryKey: ["reserve-admin"] });
      push({ title: exclue ? "PME exclue" : "Exclusion levée", variant: "success" });
      setForm({ rccm: "", raisonSociale: "", motif: "" });
      return true;
    } catch (e) {
      push({ title: "Opération impossible", description: errorMessage(e), variant: "error" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Exclure une PME</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            Recommandation jugée fausse ou de complaisance : les nouvelles recommandations de la PME sont bloquées. Motif obligatoire,
            journalisé.
          </p>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              setMotifTouched(false);
              setExcluding(true);
            }}
          >
            <Ban className="h-4 w-4" aria-hidden />
            Exclure une PME
          </Button>
        </CardContent>
      </Card>
      <FormModal
        open={excluding}
        onClose={() => setExcluding(false)}
        title="Exclure une PME"
        description="Les nouvelles recommandations de la PME seront bloquées. La décision est journalisée."
        submitLabel="Exclure"
        canSubmit={Boolean(form.rccm.trim()) && !busy}
        onSubmit={async () => {
          setMotifTouched(true);
          if (motifError(form.motif)) return;
          if (await setExclusion(form.rccm.trim(), true, form.motif.trim(), form.raisonSociale.trim())) setExcluding(false);
        }}
      >
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="min-w-0">
              <Label htmlFor="ex-rccm">RCCM</Label>
              <Input id="ex-rccm" placeholder="CD/KNG/RCCM/23-B-01234" value={form.rccm} onChange={(e) => setForm((f) => ({ ...f, rccm: e.target.value }))} />
            </div>
            <div className="min-w-0">
              <Label htmlFor="ex-name">Raison sociale (si la PME est inconnue)</Label>
              <Input id="ex-name" value={form.raisonSociale} onChange={(e) => setForm((f) => ({ ...f, raisonSociale: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label htmlFor="ex-motif">Motif (obligatoire, 10 caractères au moins)</Label>
            <Textarea
              id="ex-motif"
              rows={3}
              maxLength={Math.min(MOTIF_MAX_LENGTH, 2000)}
              value={form.motif}
              aria-invalid={motifTouched && motifError(form.motif) ? true : undefined}
              onChange={(e) => setForm((f) => ({ ...f, motif: e.target.value }))}
            />
            <FieldError message={motifTouched ? (motifError(form.motif) ?? undefined) : undefined} />
          </div>
        </div>
      </FormModal>
      <MotifModal
        open={lifting !== null}
        onClose={() => setLifting(null)}
        title="Lever l'exclusion"
        description={lifting ? `${lifting.name} (${lifting.rccm}) pourra de nouveau être recommandée.` : undefined}
        confirmLabel="Lever l'exclusion"
        motifLabel="Motif de la levée"
        help="Au moins 10 caractères. Le motif est journalisé avec la décision."
        onConfirm={async (motif) => {
          if (lifting && (await setExclusion(lifting.rccm, false, motif))) setLifting(null);
        }}
      />

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={onlyExcluded} onChange={(e) => setOnlyExcluded(e.target.checked)} />
        PME exclues seulement
      </label>
      {query.isLoading ? (
        <Skeleton className="h-40" />
      ) : query.isError || !query.data ? (
        <p className="text-sm text-danger">{errorMessage(query.error)}</p>
      ) : query.data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{onlyExcluded ? "Aucune PME n'est exclue." : "Aucune fiche PME."}</p>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto pt-5">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">PME</th>
                  <th className="py-2 pr-3 font-medium">RCCM</th>
                  <th className="py-2 pr-3 font-medium">Recommandations</th>
                  <th className="py-2 font-medium">Exclusion</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((p) => (
                  <tr key={p.id} className="border-b border-border/60 align-top">
                    <td className="py-2 pr-3">{p.name}</td>
                    <td className="py-2 pr-3">{p.rccm}</td>
                    <td className="py-2 pr-3">{p.recommendationsCount}</td>
                    <td className="py-2">
                      {p.excluded ? (
                        <span className="space-y-1">
                          <Badge tone="danger">Exclue</Badge>
                          <span className="block text-muted-foreground">{p.excludedReason}</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() => setLifting(p)}
                          >
                            Lever l&apos;exclusion
                          </Button>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Non</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
