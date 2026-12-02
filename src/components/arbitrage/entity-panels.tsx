"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, ChevronRight, PlusCircle, UserPlus } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FieldError, HelpText, Input, Label, Select } from "@/components/ui/form-fields";
import { EmptyState } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import {
  ENTITY_KIND_LABELS,
  GRID_LABELS,
  currentPeriod,
  formatAmount,
  formatDate,
  formatScore,
  toNumber,
  type Decision,
  type Entity,
  type EntityDetail,
  type EntityKind,
  type Evaluation,
  type EvaluationDetail,
  type GridCode,
} from "@/lib/arbitrage";
import { ClassBadge, EvaluationStatusBadge, OutcomeBadge } from "./badges";
import { EvidenceUpload } from "./evidence-upload";
import { errorMessage } from "./queries";

// --- Creation de l'entite ------------------------------------------------------------

export function CreateEntityCard({ kind }: { kind: EntityKind }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: "", rccm: "", nif: "", arspNumber: "", sector: "", territory: "" });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      setError("Raison sociale requise.");
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      await apiClient.post<Entity>("/arbitrage/entites", { kind, ...form, name: form.name.trim() });
      push({ title: "Entité déclarée", variant: "success" });
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "entites"] });
    } catch (err) {
      push({ title: "Déclaration impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof typeof form, label: string, help?: string) => (
    <div>
      <Label htmlFor={`entity-${key}`}>{label}</Label>
      <Input id={`entity-${key}`} value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
      {help && <HelpText>{help}</HelpText>}
    </div>
  );

  return (
    <>
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Déclarer votre entité</CardTitle>
            <CardDescription>
              {kind === "SME"
                ? "Votre MPME doit être déclarée avant toute auto-évaluation IVP."
                : "Votre société doit être déclarée avant l'auto-évaluation PCL et la décision LSO."}
            </CardDescription>
          </div>
          <Button type="button" onClick={() => setOpen(true)}>
            <Building2 className="h-4 w-4" /> Déclarer votre entité
          </Button>
        </CardHeader>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Déclarer votre entité"
        description={
          kind === "SME"
            ? "Votre MPME doit être déclarée avant toute auto-évaluation IVP."
            : "Votre société doit être déclarée avant l'auto-évaluation PCL et la décision LSO."
        }
        size="lg"
        locked={busy}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Annuler
            </Button>
            <Button type="submit" form="create-entity-form" loading={busy}>
              <Building2 className="h-4 w-4" /> Déclarer l&apos;entité
            </Button>
          </>
        }
      >
        <form id="create-entity-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="entity-name">Raison sociale</Label>
            <Input id="entity-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            <FieldError message={error} />
          </div>
          {field("rccm", "RCCM")}
          {field("nif", "NIF")}
          {field("arspNumber", "N° d'agrément ARSP")}
          {field("sector", "Secteur")}
          {field("territory", "Territoire / province")}
        </form>
      </Modal>
    </>
  );
}

export function EntityProfileCard({ entity }: { entity: Entity }) {
  const rows: [string, string][] = [
    ["Type", ENTITY_KIND_LABELS[entity.kind] ?? entity.kind],
    ["RCCM", entity.rccm || "–"],
    ["NIF", entity.nif || "–"],
    ["N° ARSP", entity.arspNumber || "–"],
    ["Secteur", entity.sector || "–"],
    ["Territoire", entity.territory || "–"],
  ];
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{entity.name}</CardTitle>
          {entity.isBlocked ? <Badge tone="danger">Compte bloqué</Badge> : <Badge tone="success">Actif</Badge>}
        </div>
        {entity.isBlocked && (
          <CardDescription className="text-danger">
            {entity.blockedReason || "Disjoncteur d'intégrité IIAC"} : aucune nouvelle évaluation possible.
          </CardDescription>
        )}
      </CardHeader>
      <CardContent>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

// --- Evaluations -------------------------------------------------------------------

export function StartEvaluation({
  entityId,
  grids,
  hrefFor,
  disabled,
}: {
  entityId: string;
  grids: GridCode[];
  hrefFor: (id: string) => string;
  disabled?: boolean;
}) {
  const { push } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [grid, setGrid] = useState<GridCode>(grids[0]!);
  const [period, setPeriod] = useState(currentPeriod());
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    try {
      const res = await apiClient.post<EvaluationDetail>("/arbitrage/evaluations", { entityId, gridCode: grid, period });
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "entites"] });
      if (res.data) router.push(hrefFor(res.data.id));
    } catch (error) {
      push({ title: "Évaluation impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-64">
        <Label htmlFor="start-grid">Grille</Label>
        <Select id="start-grid" value={grid} onChange={(e) => setGrid(e.target.value as GridCode)}>
          {grids.map((g) => (
            <option key={g} value={g}>
              {g} · {GRID_LABELS[g].long}
            </option>
          ))}
        </Select>
      </div>
      <div className="w-32">
        <Label htmlFor="start-period">Période</Label>
        <Input id="start-period" value={period} maxLength={16} onChange={(e) => setPeriod(e.target.value)} />
      </div>
      <Button onClick={start} loading={busy} disabled={disabled || period.trim().length < 4}>
        <PlusCircle className="h-4 w-4" /> Nouvelle évaluation
      </Button>
    </div>
  );
}

export function EvaluationsTable({ evaluations, hrefFor }: { evaluations: Evaluation[]; hrefFor: (id: string) => string }) {
  if (evaluations.length === 0) {
    return <EmptyState title="Aucune évaluation" description="Aucune grille n'a encore été renseignée pour cette entité." />;
  }
  const sorted = [...evaluations].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm table-stack">
        <thead className="text-xs uppercase text-muted-foreground">
          <tr className="border-b border-border">
            <th className="py-2 pr-3">Grille</th>
            <th className="py-2 pr-3">Période</th>
            <th className="py-2 pr-3">Statut</th>
            <th className="py-2 pr-3">Score</th>
            <th className="py-2 pr-3">Classe</th>
            <th className="py-2 pr-3">Créée le</th>
            <th className="py-2" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((e) => (
            <tr key={e.id} className="border-b border-border/60">
              <td data-primary className="py-2.5 pr-3 font-medium text-foreground">
                {e.gridCode} <span className="text-xs text-muted-foreground">v{e.gridVersion}</span>
                {e.revisionOfId && <Badge tone="muted" className="ml-2">Révision</Badge>}
              </td>
              <td data-label="Période" className="py-2.5 pr-3">{e.period}</td>
              <td data-label="Statut" className="py-2.5 pr-3">
                <EvaluationStatusBadge status={e.status} />
              </td>
              <td data-label="Score" className="py-2.5 pr-3">{formatScore(e.totalScore)}</td>
              <td data-label="Classe" className="py-2.5 pr-3">{e.totalScore !== null ? <ClassBadge value={e.isDisqualified ? "D" : e.classification} /> : "–"}</td>
              <td data-label="Créée le" className="py-2.5 pr-3 text-muted-foreground">{formatDate(e.createdAt)}</td>
              <td className="py-2.5 text-right">
                <Link href={hrefFor(e.id)} className="inline-flex items-center gap-1 text-primary hover:underline">
                  Ouvrir <ChevronRight className="h-4 w-4" />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DecisionsTable({ decisions, hrefFor }: { decisions: Decision[]; hrefFor: (id: string) => string }) {
  if (decisions.length === 0) {
    return <EmptyState title="Aucune décision LSO" description="Le Comité d'évaluation LSO du Programme rend la décision après validation des évaluations IIAC, PCL et IAC." />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm table-stack">
        <thead className="text-xs uppercase text-muted-foreground">
          <tr className="border-b border-border">
            <th className="py-2 pr-3">Période</th>
            <th className="py-2 pr-3">Classe</th>
            <th className="py-2 pr-3">Issue</th>
            <th className="py-2 pr-3">LSO</th>
            <th className="py-2 pr-3">Verrous</th>
            <th className="py-2 pr-3">Rendue le</th>
            <th className="py-2" />
          </tr>
        </thead>
        <tbody>
          {decisions.map((d) => (
            <tr key={d.id} className="border-b border-border/60">
              <td data-primary className="py-2.5 pr-3 font-medium">{d.period}</td>
              <td data-label="Classe" className="py-2.5 pr-3">
                <ClassBadge value={d.classification} />
              </td>
              <td data-label="Issue" className="py-2.5 pr-3">
                <OutcomeBadge outcome={d.outcome} />
              </td>
              <td data-label="LSO" className="py-2.5 pr-3">{formatScore(d.lsoScore)}</td>
              <td data-label="Verrous" className="py-2.5 pr-3">{d.locks.length === 0 ? "–" : d.locks.map((l) => l.code).join(", ")}</td>
              <td data-label="Rendue le" className="py-2.5 pr-3 text-muted-foreground">{formatDate(d.decidedAt)}</td>
              <td className="py-2.5 text-right">
                <Link href={hrefFor(d.id)} className="inline-flex items-center gap-1 text-primary hover:underline">
                  Détail <ChevronRight className="h-4 w-4" />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// --- Beneficiaires effectifs --------------------------------------------------------

export function BeneficialOwnersCard({ entity, canEdit }: { entity: EntityDetail; canEdit: boolean }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ fullName: "", nationality: "", sharePercent: "", isPep: false });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const declared = entity.beneficialOwners.reduce((s, b) => s + (toNumber(b.sharePercent) ?? 0), 0);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiClient.post(`/arbitrage/entites/${entity.id}/beneficiaires`, form);
      push({ title: "Bénéficiaire effectif ajouté", variant: "success" });
      setForm({ fullName: "", nationality: "", sharePercent: "", isPep: false });
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "entites", entity.id] });
    } catch (err) {
      push({ title: "Ajout impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Bénéficiaires effectifs</CardTitle>
          <CardDescription>
            Registre jusqu&apos;aux personnes physiques ultimes (IIAC AC1.1, contrôle des prête-noms). Parts déclarées :{" "}
            {formatScore(declared)} %.
          </CardDescription>
        </div>
        {canEdit && (
          <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
            <UserPlus className="h-4 w-4" /> Ajouter un bénéficiaire
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {entity.beneficialOwners.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun bénéficiaire déclaré.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {entity.beneficialOwners.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <span className="font-medium text-foreground">{b.fullName}</span>{" "}
                  <span className="text-muted-foreground">({b.nationality})</span>
                  {b.isPep && (
                    <Badge tone="warning" className="ml-2">
                      PPE
                    </Badge>
                  )}
                </span>
                <span className="font-medium">{formatScore(b.sharePercent)} %</span>
              </li>
            ))}
          </ul>
        )}
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Ajouter un bénéficiaire effectif"
          locked={busy}
          footer={
            <>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
                Annuler
              </Button>
              <Button type="submit" form="add-bo-form" loading={busy}>
                <UserPlus className="h-4 w-4" /> Ajouter
              </Button>
            </>
          }
        >
          <form id="add-bo-form" onSubmit={add} className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="bo-name">Nom complet</Label>
              <Input id="bo-name" required value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="bo-nat">Nationalité</Label>
              <Input id="bo-nat" required value={form.nationality} onChange={(e) => setForm((f) => ({ ...f, nationality: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="bo-share">Part (%)</Label>
              <Input
                id="bo-share"
                required
                type="number"
                min={0.01}
                max={100}
                step="0.01"
                value={form.sharePercent}
                onChange={(e) => setForm((f) => ({ ...f, sharePercent: e.target.value }))}
              />
            </div>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={form.isPep} onChange={(e) => setForm((f) => ({ ...f, isPep: e.target.checked }))} />
              Personne politiquement exposée (PPE)
            </label>
          </form>
        </Modal>
      </CardContent>
    </Card>
  );
}

// --- Dotation RSE ------------------------------------------------------------------------

export function RseCard({ entity, canEdit }: { entity: EntityDetail; canEdit: boolean }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ period: currentPeriod(), amountDue: "", dueDate: "", amountPaid: "0", paidAt: "" });
  const [proof, setProof] = useState<{ id: string; originalName: string; scanStatus: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function declare(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiClient.post(`/arbitrage/entites/${entity.id}/rse`, {
        ...form,
        paidAt: form.paidAt || null,
        proofId: proof[0]?.id ?? null,
      });
      push({ title: "Dotation RSE déclarée", variant: "success" });
      setForm({ period: currentPeriod(), amountDue: "", dueDate: "", amountPaid: "0", paidAt: "" });
      setProof([]);
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "entites", entity.id] });
    } catch (err) {
      push({ title: "Déclaration impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Dotation RSE (0,3 % du chiffre d&apos;affaires)</CardTitle>
          <CardDescription>
            Art. 258 bis du Code minier : un retard de versement au-delà du délai fixé par les seuils ramène le pilier PCL
            concerné à zéro (verrou RSE).
          </CardDescription>
        </div>
        {canEdit && (
          <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
            Déclarer une dotation
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {entity.rseDotations.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune dotation déclarée.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm table-stack">
              <thead className="text-xs uppercase text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="py-2 pr-3">Période</th>
                  <th className="py-2 pr-3">Due</th>
                  <th className="py-2 pr-3">Échéance</th>
                  <th className="py-2 pr-3">Versée</th>
                  <th className="py-2">Statut</th>
                </tr>
              </thead>
              <tbody>
                {entity.rseDotations.map((r) => {
                  const due = toNumber(r.amountDue) ?? 0;
                  const paid = toNumber(r.amountPaid) ?? 0;
                  const late = paid < due && new Date(r.dueDate).getTime() < Date.now();
                  return (
                    <tr key={r.id} className="border-b border-border/60">
                      <td data-primary className="py-2 pr-3">{r.period}</td>
                      <td data-label="Due" className="py-2 pr-3">{formatAmount(r.amountDue)}</td>
                      <td data-label="Échéance" className="py-2 pr-3">{formatDate(r.dueDate)}</td>
                      <td data-label="Versée" className="py-2 pr-3">{formatAmount(r.amountPaid)}</td>
                      <td data-label="Statut" className="py-2">
                        {paid >= due ? <Badge tone="success">Soldée</Badge> : late ? <Badge tone="danger">En retard</Badge> : <Badge tone="warning">À verser</Badge>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Déclarer une dotation RSE"
          size="lg"
          locked={busy}
          footer={
            <>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
                Annuler
              </Button>
              <Button type="submit" form="declare-rse-form" loading={busy}>
                Déclarer la dotation
              </Button>
            </>
          }
        >
          <form id="declare-rse-form" onSubmit={declare} className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="rse-period">Période</Label>
              <Input id="rse-period" required minLength={4} value={form.period} onChange={(e) => setForm((f) => ({ ...f, period: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="rse-due">Montant dû</Label>
              <Input id="rse-due" required type="number" min={0} step="0.01" value={form.amountDue} onChange={(e) => setForm((f) => ({ ...f, amountDue: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="rse-date">Échéance</Label>
              <Input id="rse-date" required type="date" value={form.dueDate} onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="rse-paid">Montant versé</Label>
              <Input id="rse-paid" type="number" min={0} step="0.01" value={form.amountPaid} onChange={(e) => setForm((f) => ({ ...f, amountPaid: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="rse-paidat">Versé le</Label>
              <Input id="rse-paidat" type="date" value={form.paidAt} onChange={(e) => setForm((f) => ({ ...f, paidAt: e.target.value }))} />
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium text-foreground">Preuve de versement</p>
              <EvidenceUpload value={proof} onChange={setProof} max={1} />
            </div>
          </form>
        </Modal>
      </CardContent>
    </Card>
  );
}
