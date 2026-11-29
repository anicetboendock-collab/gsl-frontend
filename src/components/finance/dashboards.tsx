"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  downloadFile,
  financeError,
  formatDate,
  formatDateTime,
  formatMoney,
  useExpenses,
  useFinanceDashboard,
  useReferentials,
  type ConventionBrief,
  type ExpenseBrief,
  type InternalDashboard,
} from "@/lib/finance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { BudgetChart, MonthlyChart } from "@/components/finance/charts";
import {
  AlertList,
  ErrorBlock,
  ExpenseTable,
  KpiTiles,
  LinesTable,
  LoadingBlock,
  PageHeader,
  RowsTable,
  Section,
  SyncBanner,
  TableWrap,
} from "@/components/finance/common";
import { CommitExpenseForm, FileImportForm, ReceiptForm } from "@/components/finance/forms";

export type Variant = "gestion" | "chef-projet" | "coordination" | "audit" | "validation";

const TITLES: Record<Variant, { title: string; description: string }> = {
  gestion: { title: "Gestion financière", description: "Toutes les écritures, la trésorerie, les budgets par convention, les pièces manquantes et les alertes." },
  "chef-projet": { title: "Tableau de bord de mon projet", description: "Le budget de votre seul projet, vos engagements, décaissements et pièces à fournir." },
  coordination: { title: "Vue consolidée de l'Incubateur", description: "Tous les projets et conventions : exécution, trésorerie, mobilisation des fonds et validations en attente." },
  audit: { title: "Audit financier", description: "Lecture complète des opérations, du journal d'audit et de son intégrité, pendant votre période d'accès." },
  validation: { title: "Validation des dépenses", description: "File des dépenses engagées à valider ; jamais les vôtres." },
};

function Filters({ conventions, value, onChange }: { conventions: ConventionBrief[]; value: Record<string, string>; onChange: (v: Record<string, string>) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div>
        <Label htmlFor="f-conv">Convention</Label>
        <Select id="f-conv" value={value.convention ?? ""} onChange={(e) => onChange({ ...value, convention: e.target.value })}>
          <option value="">Toutes les conventions</option>
          {conventions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.reference} · {c.partner.name}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="f-from">Du</Label>
        <Input id="f-from" type="date" value={value.from ?? ""} onChange={(e) => onChange({ ...value, from: e.target.value })} />
      </div>
      <div>
        <Label htmlFor="f-to">Au</Label>
        <Input id="f-to" type="date" value={value.to ?? ""} onChange={(e) => onChange({ ...value, to: e.target.value })} />
      </div>
    </div>
  );
}

export function InternalOverview({ variant, basePath }: { variant: Variant; basePath: string }) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const query = useFinanceDashboard(filters);
  const refs = useReferentials();
  const t = TITLES[variant];
  if (query.isLoading) return <LoadingBlock />;
  if (query.error || !query.data) return <ErrorBlock error={query.error} />;
  const d: InternalDashboard = query.data;
  const single = d.conventions.length === 1 ? d.conventions[0] : null;
  return (
    <div className="space-y-6">
      <PageHeader title={t.title} description={t.description} />
      <SyncBanner sync={d.sync} lastUpdate={d.lastUpdate} />
      <Filters conventions={refs.data?.conventions ?? []} value={filters} onChange={setFilters} />
      {d.consolidatedUsd && !single && (
        <Section title="Consolidé toutes conventions" description="Contre-valeurs en USD au taux BCC conservé avec chaque opération ; budgets en CDF au taux du jour de leur entrée en vigueur.">
          <KpiTiles currency="USD" showPending summary={d.consolidatedUsd} />
        </Section>
      )}
      {d.alerts.length > 0 && (
        <Section title="Alertes">
          <AlertList alerts={d.alerts} />
        </Section>
      )}
      {variant === "coordination" && d.awaitingDirection && (
        <Section title="Dépenses en attente de ma validation" description="Au-delà du seuil de double signature, la signature de la direction est requise.">
          <ExpenseTable rows={d.awaitingDirection} basePath={`${basePath}/depenses`} empty="Aucune dépense n'attend votre signature." />
        </Section>
      )}
      {d.conventions.map((c) => (
        <Section
          key={c.convention.id}
          title={`${c.convention.reference} · ${c.convention.partner.name}`}
          description={`${c.convention.title} · ${c.convention.accessLevelLabel} · montants en ${c.convention.currency}`}
          actions={c.thresholdsProvisional ? <Badge tone="primary">Seuils provisoires</Badge> : undefined}
        >
          <KpiTiles summary={c.summary} currency={c.convention.currency} showPending />
          <div className="mt-6 grid gap-6 2xl:grid-cols-2 [&>*]:min-w-0">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-foreground">Budget prévu et réalisé par rubrique</h3>
              <BudgetChart rows={c.rubriques} currency={c.convention.currency} />
            </div>
            <RowsTable rows={c.rubriques} label="Rubrique" />
          </div>
        </Section>
      ))}
      {single && (
        <Section title="Évolution mensuelle">
          <MonthlyChart rows={d.monthly} currency={single.convention.currency} withReceipts={d.scope === "ALL"} />
        </Section>
      )}
      <Section title="Exécution par ligne budgétaire" description="Disponible = prévu − engagements en cours ou validés.">
        <LinesTable rows={d.lines} />
      </Section>
      {d.myExpenses && (
        <Section title="Mes demandes de dépense">
          <ExpenseTable rows={d.myExpenses} basePath={`${basePath}/depenses`} empty="Aucune demande." />
        </Section>
      )}
      <Section title="Pièces manquantes">
        {d.missingDocuments.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune pièce manquante.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {d.missingDocuments.map((m) => (
              <li key={m.id} className="py-2">
                <a href={`${basePath}/depenses/${m.id}`} className="focus-ring font-medium text-primary-700 hover:underline">
                  {m.reference}
                </a>{" "}
                {m.label} · {formatMoney(m.amount, m.currency)}
                <span className="block text-xs text-warning">{m.missing.join(" ; ")}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {d.treasury && (
        <Section title="Trésorerie par compte" description="Banques, Mobile Money et caisse ; numéros masqués.">
          <TableWrap label="Trésorerie">
            <table className="w-full min-w-[480px] text-sm">
              <tbody className="divide-y divide-border">
                {d.treasury.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2">
                      {a.code} · {a.name} <span className="text-xs text-muted-foreground">{a.numberMasked}</span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMoney(a.balance, a.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Section>
      )}
      {d.mobilisation && (
        <Section title="Mobilisation des fonds" description="Versements reçus face à l'échéancier des conventions.">
          <TableWrap label="Mobilisation des fonds">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left">Convention</th>
                  <th className="px-3 py-2 text-right">Montant</th>
                  <th className="px-3 py-2 text-right">Attendu à ce jour</th>
                  <th className="px-3 py-2 text-right">Reçu</th>
                  <th className="px-3 py-2 text-left">Prochain versement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {d.mobilisation.map((m) => (
                  <tr key={m.conventionId}>
                    <td className="px-3 py-2">
                      {m.reference} {m.overdue && <Badge tone="warning">en retard</Badge>}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMoney(m.total, m.currency)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMoney(m.expectedToDate, m.currency)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatMoney(m.received, m.currency)} {m.mobilisationRate && <span className="text-xs text-muted-foreground">({m.mobilisationRate.replace(".", ",")} %)</span>}
                    </td>
                    <td className="px-3 py-2">{m.nextInstalment ? `${formatDate(m.nextInstalment.dueDate)} · ${formatMoney(m.nextInstalment.amount, m.currency)}` : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Section>
      )}
      <p className="text-xs text-muted-foreground">Tableau généré le {formatDateTime(d.generatedAt)}.</p>
    </div>
  );
}

export function ExpensesPage({ basePath, queue, allowCommit = false, title, description }: { basePath: string; queue?: string; allowCommit?: boolean; title: string; description: string }) {
  const [status, setStatus] = useState("");
  const query = useExpenses({ queue, status });
  const [showForm, setShowForm] = useState(false);
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        actions={allowCommit ? <Button onClick={() => setShowForm((v) => !v)}>{showForm ? "Fermer" : "Engager une dépense"}</Button> : undefined}
      />
      {allowCommit && showForm && (
        <Section title="Nouvel engagement" description="Contrôles automatiques : disponibilité de la ligne, plafond des espèces, taux BCC du jour.">
          <CommitExpenseForm basePath={basePath} />
        </Section>
      )}
      {!queue && (
        <div className="max-w-xs">
          <Label htmlFor="exp-status">Statut</Label>
          <Select id="exp-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tous</option>
            <option value="ENGAGEE">Engagée</option>
            <option value="A_CONTRESIGNER">Seconde signature</option>
            <option value="VALIDEE">Validée</option>
            <option value="PAYEE">Payée</option>
            <option value="REJETEE">Rejetée</option>
            <option value="CONTREPASSEE">Contre-passée</option>
          </Select>
        </div>
      )}
      <Section title={queue ? "File d'attente" : "Dépenses"}>
        {query.isLoading ? <LoadingBlock /> : query.error ? <ErrorBlock error={query.error} /> : <ExpenseTable rows={(query.data ?? []) as ExpenseBrief[]} basePath={basePath} empty="Rien à traiter." />}
      </Section>
    </div>
  );
}

interface ReceiptRow {
  id: string;
  reference: string;
  convention: { reference: string };
  account: { code: string };
  receivedOn: string;
  label: string;
  amount: string;
  currency: string;
  origin: string;
  isReversed: boolean;
  isExample: boolean;
}

export function ReceiptsPage() {
  const query = useQuery({ queryKey: ["finances", "recettes"], queryFn: async () => (await apiClient.get<ReceiptRow[]>("/finances/recettes")).data ?? [] });
  const lines = useQuery({
    queryKey: ["finances", "releves"],
    queryFn: async () => (await apiClient.get<{ rows: { id: string; date: string; label: string; amount: string; currency: string; reference: string; account: string }[] }>("/finances/releves/lignes")).data!.rows,
  });
  const refs = useReferentials();
  const { push } = useToast();
  const queryClient = useQueryClient();
  async function assign(lineId: string, conventionId: string) {
    try {
      await apiClient.post(`/finances/releves/lignes/${lineId}/affectation`, { conventionId });
      push({ title: "Recette créée", variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["finances"] });
    } catch (error) {
      push({ title: "Affectation refusée", description: financeError(error), variant: "error" });
    }
  }
  return (
    <div className="space-y-6">
      <PageHeader title="Recettes" description="Versements des partenaires, avec preuve jointe ; une recette enregistrée ne se modifie pas (contre-passation)." />
      <Section title="Saisir un versement reçu">
        <ReceiptForm />
      </Section>
      <Section title="Importer un relevé bancaire ou Mobile Money" description="CSV ou Excel : date, libellé, montant (ou crédit / débit), référence.">
        <FileImportForm kind="releve" />
        {(lines.data ?? []).length > 0 && (
          <ul className="mt-4 divide-y divide-border text-sm">
            {(lines.data ?? []).map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {formatDate(l.date)} · {l.label} · {formatMoney(l.amount, l.currency)} <span className="text-xs text-muted-foreground">{l.account}</span>
                </span>
                <Select aria-label={`Affecter ${l.label}`} className="w-auto" defaultValue="" onChange={(e) => e.target.value && void assign(l.id, e.target.value)}>
                  <option value="">Affecter à…</option>
                  {(refs.data?.conventions ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.reference}
                    </option>
                  ))}
                </Select>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Recettes enregistrées">
        {query.isLoading ? (
          <LoadingBlock />
        ) : (
          <TableWrap label="Recettes">
            <table className="w-full min-w-[640px] text-sm">
              <tbody className="divide-y divide-border">
                {(query.data ?? []).map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 whitespace-nowrap">{r.reference}</td>
                    <td className="px-3 py-2">{formatDate(r.receivedOn)}</td>
                    <td className="px-3 py-2">
                      {r.label} <span className="block text-xs text-muted-foreground">{r.convention.reference} · {r.account.code}</span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMoney(r.amount, r.currency)}</td>
                    <td className="px-3 py-2">{r.isReversed ? <Badge tone="muted">contre-passée</Badge> : r.origin === "STATEMENT" ? <Badge>relevé</Badge> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Section>
    </div>
  );
}

interface SyncData {
  status: InternalDashboard["sync"];
  health: { ok: boolean; message: string };
  runs: { id: string; trigger: string; status: string; startedAt: string; pulled: number; pushed: number; errors: string[] }[];
  reports: { id: string; date: string; status: string; maxGap: string; message: string; lines: { reference: string; metric: string; platform: string; connector: string; gap: string; currency: string }[] }[];
}

export function SyncPage({ canRun = true }: { canRun?: boolean }) {
  const query = useQuery({ queryKey: ["finances", "synchronisation"], queryFn: async () => (await apiClient.get<SyncData>("/finances/synchronisation")).data! });
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function act(path: string, title: string) {
    setBusy(true);
    try {
      await apiClient.post(path);
      push({ title, variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["finances"] });
    } catch (error) {
      push({ title: "Échec", description: financeError(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }
  if (query.isLoading) return <LoadingBlock />;
  if (query.error || !query.data) return <ErrorBlock error={query.error} />;
  const d = query.data;
  const report = d.reports[0];
  return (
    <div className="space-y-6">
      <PageHeader
        title="Logiciel comptable"
        description="La comptabilité est tenue dans le logiciel d'Achile ; la plateforme s'y connecte, synchronise au moins chaque jour et contrôle la concordance."
        actions={
          canRun ? (
            <>
              <Button onClick={() => void act("/finances/synchronisation", "Synchronisation terminée")} loading={busy}>
                Synchroniser maintenant
              </Button>
              <Button variant="outline" onClick={() => void act("/finances/concordance", "Rapport de concordance produit")} loading={busy}>
                Contrôler la concordance
              </Button>
            </>
          ) : undefined
        }
      />
      <SyncBanner sync={d.status} />
      <Section title="Liaison" description={d.status.connectorLabel}>
        <p className="text-sm">
          {d.health.ok ? <Badge tone="success">opérationnelle</Badge> : <Badge tone="danger">indisponible</Badge>} {d.health.message}
        </p>
      </Section>
      {report && (
        <Section title={`Dernier rapport de concordance (${formatDate(report.date)})`} description={report.message}>
          <TableWrap label="Concordance">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left">Convention</th>
                  <th className="px-3 py-2 text-left">Total</th>
                  <th className="px-3 py-2 text-right">Plateforme</th>
                  <th className="px-3 py-2 text-right">Logiciel</th>
                  <th className="px-3 py-2 text-right">Écart</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {report.lines.map((l, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2">{l.reference}</td>
                    <td className="px-3 py-2">{l.metric === "received" ? "Reçu" : "Décaissé"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMoney(l.platform, l.currency)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatMoney(l.connector, l.currency)}</td>
                    <td className={`px-3 py-2 text-right tabular-nums ${Number(l.gap) !== 0 ? "font-semibold text-danger" : ""}`}>{formatMoney(l.gap)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Section>
      )}
      {canRun && (
        <Section title="Échange de fichiers" description="Import du journal exporté par le logiciel comptable (quatre axes analytiques) ; fichier des opérations à lui transmettre.">
          <FileImportForm kind="comptabilite" />
          <Button
            className="mt-3"
            variant="outline"
            onClick={() => void downloadFile("/finances/comptabilite/export", "operations-plateforme.csv")}
          >
            Télécharger les opérations à transmettre (CSV)
          </Button>
        </Section>
      )}
      <Section title="Historique des synchronisations">
        <ul className="divide-y divide-border text-sm">
          {d.runs.map((r) => (
            <li key={r.id} className="py-2">
              {formatDateTime(r.startedAt)} · {r.trigger} · <Badge tone={r.status === "SUCCESS" ? "success" : r.status === "FAILED" ? "danger" : "warning"}>{r.status}</Badge> · {r.pulled} lue(s), {r.pushed}{" "}
              transmise(s)
              {r.errors.length > 0 && <span className="block text-xs text-danger">{r.errors.slice(0, 3).join(" ; ")}</span>}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

interface JournalData {
  count: number;
  entries: { sequence: number; createdAt: string; actor: { fullName: string | null } | null; actorRoles: string[]; action: string; objectType: string; objectId: string; payload: Record<string, unknown>; entryHash: string }[];
  verifications: { verifiedAt: string; intact: boolean; brokenAtSequence: number | null; entriesCount: number }[];
}

export function JournalPage() {
  const [before, setBefore] = useState<number | null>(null);
  const query = useQuery({
    queryKey: ["finances", "journal", before],
    queryFn: async () => (await apiClient.get<JournalData>(`/finances/journal${before ? `?before=${before}` : ""}`)).data!,
  });
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function verify() {
    setBusy(true);
    try {
      const res = await apiClient.post<{ intact: boolean; brokenAtSequence: number | null; entriesCount: number }>("/finances/journal/verification");
      const r = res.data!;
      push(
        r.intact
          ? { title: "Journal intact", description: `${r.entriesCount} écritures vérifiées.`, variant: "success" }
          : { title: "Altération détectée", description: `Première ligne incohérente : n° ${r.brokenAtSequence}.`, variant: "error" },
      );
      await queryClient.invalidateQueries({ queryKey: ["finances", "journal"] });
    } catch (error) {
      push({ title: "Vérification impossible", description: financeError(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }
  if (query.isLoading) return <LoadingBlock />;
  if (query.error || !query.data) return <ErrorBlock error={query.error} />;
  const d = query.data;
  const last = d.verifications[0];
  return (
    <div className="space-y-6">
      <PageHeader
        title="Journal d'audit infalsifiable"
        description="En ajout seul : chaque écriture est chaînée à la précédente par une empreinte cryptographique."
        actions={
          <Button onClick={() => void verify()} loading={busy}>
            Vérifier l&apos;intégrité
          </Button>
        }
      />
      {last && (
        <p className="text-sm">
          Dernière vérification : {formatDateTime(last.verifiedAt)} :{" "}
          {last.intact ? <Badge tone="success">intact ({last.entriesCount} écritures)</Badge> : <Badge tone="danger">altéré à la ligne n° {last.brokenAtSequence}</Badge>}
        </p>
      )}
      <Section title={`${d.count} écritures`}>
        <TableWrap label="Journal">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-border text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">N°</th>
                <th className="px-3 py-2 text-left">Date</th>
                <th className="px-3 py-2 text-left">Utilisateur</th>
                <th className="px-3 py-2 text-left">Action</th>
                <th className="px-3 py-2 text-left">Empreinte</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {d.entries.map((e) => (
                <tr key={e.sequence} className={e.action.startsWith("refused.") ? "bg-danger/5" : undefined}>
                  <td className="px-3 py-2 tabular-nums">{e.sequence}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(e.createdAt)}</td>
                  <td className="px-3 py-2">
                    {e.actor?.fullName ?? "Système"} <span className="block text-xs text-muted-foreground">{e.actorRoles.join(", ")}</span>
                  </td>
                  <td className="px-3 py-2">
                    {e.action}
                    {"code" in e.payload && <span className="block text-xs text-danger">{String(e.payload.code)}</span>}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-muted-foreground" title={e.entryHash}>
                    {e.entryHash.slice(0, 12)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        {d.entries.length === 100 && (
          <Button className="mt-3" variant="outline" onClick={() => setBefore(d.entries[d.entries.length - 1]!.sequence)}>
            Écritures plus anciennes
          </Button>
        )}
      </Section>
    </div>
  );
}

interface ConventionDetail {
  convention: ConventionBrief & {
    thresholds: { doubleSignatureUsd: string; competitionUsd: string; cashCeilingUsd: string; alertPct: string; reallocationPct: string; managementFeePct: string; provisional: boolean };
    committeeFrequency: string;
    financialContact: string;
  };
  budget: {
    activeVersion: number | null;
    versions: { id: string; number: number; status: string; reason: string; total: string; createdAt: string }[];
    reallocations: { id: string; fromLine: string; toLine: string; amount: string; reason: string; status: string; requiresPartnerAgreement: boolean; requestedAt: string }[];
  };
  routes: { id: string; origin: string; projectRef: string; line: string; nature: string }[];
}

/** Parametrage des conventions (coordination) et budget (versions, reaffectations). */
export function ConventionsPage({ canConfigure }: { canConfigure: boolean }) {
  const refs = useReferentials();
  const [id, setId] = useState("");
  const conventionId = id || refs.data?.conventions[0]?.id || "";
  const query = useQuery({
    queryKey: ["finances", "convention", conventionId],
    queryFn: async () => (await apiClient.get<ConventionDetail>(`/finances/conventions/${conventionId}`)).data!,
    enabled: !!conventionId,
  });
  return (
    <div className="space-y-6">
      <PageHeader title="Conventions et budgets" description="Fiche de paramétrage du protocole PTF-GCL-2026 : niveau d'accès, seuils, budget en vigueur et ses versions." />
      <div className="max-w-md">
        <Label htmlFor="conv-select">Convention</Label>
        <Select id="conv-select" value={conventionId} onChange={(e) => setId(e.target.value)}>
          {(refs.data?.conventions ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.reference} · {c.partner.name}
            </option>
          ))}
        </Select>
      </div>
      {query.isLoading ? <LoadingBlock /> : query.data ? <ConventionEditor key={conventionId} data={query.data} canConfigure={canConfigure} /> : null}
    </div>
  );
}

function ConventionEditor({ data, canConfigure }: { data: ConventionDetail; canConfigure: boolean }) {
  const c = data.convention;
  const refs = useReferentials();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    accessLevel: String(c.accessLevel),
    doubleSignatureThresholdUsd: c.thresholds.doubleSignatureUsd,
    competitionThresholdUsd: c.thresholds.competitionUsd,
    cashCeilingUsd: c.thresholds.cashCeilingUsd,
    alertThresholdPct: c.thresholds.alertPct,
    reallocationThresholdPct: c.thresholds.reallocationPct,
    managementFeeRatePct: c.thresholds.managementFeePct,
    thresholdsConfirmed: !c.thresholds.provisional,
  });
  const [realloc, setRealloc] = useState({ fromLineId: "", toLineId: "", amount: "", reason: "" });
  const lines = (refs.data?.lines ?? []).filter((l) => l.conventionId === c.id);
  async function call(fn: () => Promise<unknown>, title: string) {
    try {
      await fn();
      push({ title, variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["finances"] });
    } catch (error) {
      push({ title: "Refusé", description: financeError(error), variant: "error" });
    }
  }
  const field = (key: keyof typeof form, label: string) => (
    <div>
      <Label htmlFor={`cv-${key}`}>{label}</Label>
      <Input id={`cv-${key}`} inputMode="decimal" value={String(form[key])} disabled={!canConfigure} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value.replace(",", ".") }))} />
    </div>
  );
  return (
    <>
      <Section
        title="Fiche de paramétrage"
        description={`${c.title} · ${formatMoney(c.totalAmount, c.currency)}`}
        actions={c.thresholds.provisional ? <Badge tone="warning">Seuils provisoires, à valider par la direction</Badge> : <Badge tone="success">Seuils confirmés</Badge>}
      >
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            void call(() => apiClient.patch(`/finances/conventions/${c.id}`, { ...form, accessLevel: Number(form.accessLevel) }), "Convention mise à jour");
          }}
        >
          <div>
            <Label htmlFor="cv-level">Niveau d&apos;accès du partenaire</Label>
            <Select id="cv-level" value={form.accessLevel} disabled={!canConfigure} onChange={(e) => setForm((f) => ({ ...f, accessLevel: e.target.value }))}>
              <option value="1">Niveau 1 : Synthèse</option>
              <option value="2">Niveau 2 : Détail budgétaire</option>
              <option value="3">Niveau 3 : Opérations et pièces (lot 2)</option>
            </Select>
          </div>
          {field("doubleSignatureThresholdUsd", "Seuil de double signature (USD)")}
          {field("competitionThresholdUsd", "Seuil de mise en concurrence (USD)")}
          {field("cashCeilingUsd", "Plafond des espèces (USD)")}
          {field("alertThresholdPct", "Seuil d'alerte de dépassement (%)")}
          {field("reallocationThresholdPct", "Seuil de réaffectation (%)")}
          {field("managementFeeRatePct", "Taux plafond des frais de gestion (%)")}
          {canConfigure && (
            <>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" checked={form.thresholdsConfirmed} onChange={(e) => setForm((f) => ({ ...f, thresholdsConfirmed: e.target.checked }))} />
                Seuils fournis par la direction (fin du statut provisoire)
              </label>
              <div className="sm:col-span-2 lg:col-span-3">
                <Button type="submit">Enregistrer</Button>
              </div>
            </>
          )}
        </form>
      </Section>
      <Section title="Budget" description={data.budget.activeVersion ? `Version en vigueur : n° ${data.budget.activeVersion}. Les versions successives sont conservées.` : "Aucun budget en vigueur."}>
        <ul className="divide-y divide-border text-sm">
          {data.budget.versions.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="font-medium">Version {v.number}</span>
              <Badge tone={v.status === "ACTIVE" ? "success" : "muted"}>{v.status === "ACTIVE" ? "en vigueur" : v.status === "DRAFT" ? "projet" : "remplacée"}</Badge>
              <span className="tabular-nums">{formatMoney(v.total, c.currency)}</span>
              <span className="text-muted-foreground">{v.reason}</span>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Réaffectations" description={`Au-delà de ${c.thresholds.reallocationPct.replace(".", ",")} % de la ligne d'origine, l'accord du partenaire est enregistré avant prise d'effet.`}>
        <ul className="mb-4 divide-y divide-border text-sm">
          {data.budget.reallocations.map((r) => (
            <li key={r.id} className="py-2">
              {r.fromLine} → {r.toLine} · {formatMoney(r.amount, c.currency)} · {r.reason}{" "}
              <Badge tone={r.status === "APPLIED" ? "success" : r.status === "REJECTED" ? "danger" : "warning"}>
                {r.status === "APPLIED" ? "appliquée" : r.status === "REJECTED" ? "refusée" : "en attente du partenaire"}
              </Badge>
            </li>
          ))}
        </ul>
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            void call(() => apiClient.post(`/finances/conventions/${c.id}/reaffectations`, realloc), "Réaffectation enregistrée");
          }}
        >
          <div>
            <Label htmlFor="ra-from">De la ligne</Label>
            <Select id="ra-from" value={realloc.fromLineId} onChange={(e) => setRealloc((r) => ({ ...r, fromLineId: e.target.value }))} required>
              <option value="">Choisir…</option>
              {lines.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} · {l.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="ra-to">Vers la ligne</Label>
            <Select id="ra-to" value={realloc.toLineId} onChange={(e) => setRealloc((r) => ({ ...r, toLineId: e.target.value }))} required>
              <option value="">Choisir…</option>
              {lines.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} · {l.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="ra-amount">Montant</Label>
            <Input id="ra-amount" inputMode="decimal" value={realloc.amount} onChange={(e) => setRealloc((r) => ({ ...r, amount: e.target.value.replace(",", ".") }))} required />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <Label htmlFor="ra-reason">Motif</Label>
            <Textarea id="ra-reason" value={realloc.reason} onChange={(e) => setRealloc((r) => ({ ...r, reason: e.target.value }))} required />
          </div>
          <div>
            <Button type="submit">Demander la réaffectation</Button>
          </div>
        </form>
      </Section>
      <Section title="Routage des demandes de paiement" description="Les tranches de bourse validées par le suivi du Mémoire-projet entrent dans le circuit sur la ligne paramétrée.">
        {data.routes.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune règle sur cette convention.</p>
        ) : (
          <ul className="text-sm">
            {data.routes.map((r) => (
              <li key={r.id}>
                {r.origin} {r.projectRef ? `· dossier ${r.projectRef}` : "· règle par défaut"} → ligne {r.line} ({r.nature})
              </li>
            ))}
          </ul>
        )}
        {canConfigure && <RouteForm lines={lines} onSave={(body) => call(() => apiClient.post("/finances/routage-paiements", body), "Routage enregistré")} />}
      </Section>
    </>
  );
}

function RouteForm({ lines, onSave }: { lines: { id: string; code: string; label: string }[]; onSave: (body: Record<string, string>) => void }) {
  const [lineId, setLineId] = useState("");
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        onSave({ origin: "FOLLOWUP_TRANCHE", projectRef: "", budgetLineId: lineId, natureCode: "BOURSE" });
      }}
    >
      <div>
        <Label htmlFor="route-line">Ligne des tranches de bourse (règle par défaut)</Label>
        <Select id="route-line" value={lineId} onChange={(e) => setLineId(e.target.value)} required>
          <option value="">Choisir…</option>
          {lines.map((l) => (
            <option key={l.id} value={l.id}>
              {l.code} · {l.label}
            </option>
          ))}
        </Select>
      </div>
      <Button type="submit" variant="outline">
        Enregistrer le routage
      </Button>
    </form>
  );
}

interface AccessData {
  rows: {
    assignments: { id: string; user: string; email: string; project: string }[];
    auditors: { id: string; user: string; email: string; validFrom: string; validUntil: string; active: boolean }[];
    partnerMembers: { id: string; user: string; email: string; partner: string }[];
    candidates: Record<"projectManagers" | "auditors" | "partners", { id: string; fullName: string; email: string }[]>;
    partners: { id: string; name: string }[];
    projects: { id: string; code: string; name: string }[];
  };
}

/** Gestion des droits par projet, des fenetres d'audit et des comptes partenaires (administrateur technique, coordination). */
export function AccessPage() {
  const query = useQuery({ queryKey: ["finances", "acces"], queryFn: async () => (await apiClient.get<AccessData>("/finances/acces")).data!.rows });
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [pm, setPm] = useState({ userId: "", projectId: "" });
  const [aud, setAud] = useState({ userId: "", validFrom: "", validUntil: "" });
  const [pa, setPa] = useState({ userId: "", partnerId: "" });
  async function call(fn: () => Promise<unknown>, title: string) {
    try {
      await fn();
      push({ title, variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["finances", "acces"] });
    } catch (error) {
      push({ title: "Refusé", description: financeError(error), variant: "error" });
    }
  }
  if (query.isLoading) return <LoadingBlock />;
  if (query.error || !query.data) return <ErrorBlock error={query.error} />;
  const d = query.data;
  const pick = (id: string, label: string, value: string, onChange: (v: string) => void, options: { id: string; label: string }[]) => (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} required>
        <option value="">Choisir…</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  );
  const revoke = (path: string) => call(() => apiClient.delete(path), "Accès retiré");
  return (
    <div className="space-y-6">
      <PageHeader title="Accès financiers" description="Comptes nominatifs, droits par projet et par convention, révocation immédiate. Aucun droit de saisie financière pour l'administration technique." />
      <Section title="Chefs de projet (un projet chacun)">
        <ul className="mb-3 divide-y divide-border text-sm">
          {d.assignments.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 py-2">
              {a.user} ({a.email}) → {a.project}
              <Button size="sm" variant="ghost" onClick={() => void revoke(`/finances/acces/projets/${a.id}`)}>
                Retirer
              </Button>
            </li>
          ))}
        </ul>
        <form
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(ev) => (ev.preventDefault(), void call(() => apiClient.post("/finances/acces/projets", pm), "Chef de projet affecté"))}
        >
          {pick("acc-pm", "Chef de projet", pm.userId, (v) => setPm((s) => ({ ...s, userId: v })), d.candidates.projectManagers.map((u) => ({ id: u.id, label: u.fullName })))}
          {pick("acc-prj", "Projet", pm.projectId, (v) => setPm((s) => ({ ...s, projectId: v })), d.projects.map((p) => ({ id: p.id, label: `${p.code} · ${p.name}` })))}
          <Button type="submit">Affecter</Button>
        </form>
      </Section>
      <Section title="Auditeurs (accès limité dans le temps)">
        <ul className="mb-3 divide-y divide-border text-sm">
          {d.auditors.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 py-2">
              {a.user} · du {formatDate(a.validFrom)} au {formatDate(a.validUntil)} {!a.active && <Badge tone="muted">expiré</Badge>}
              <Button size="sm" variant="ghost" onClick={() => void revoke(`/finances/acces/auditeurs/${a.id}`)}>
                Clore
              </Button>
            </li>
          ))}
        </ul>
        <form
          className="grid gap-3 sm:grid-cols-4 sm:items-end"
          onSubmit={(ev) => (
            ev.preventDefault(),
            void call(() => apiClient.post("/finances/acces/auditeurs", { userId: aud.userId, validFrom: `${aud.validFrom}T00:00:00Z`, validUntil: `${aud.validUntil}T23:59:59Z` }), "Accès ouvert")
          )}
        >
          {pick("acc-aud", "Auditeur", aud.userId, (v) => setAud((s) => ({ ...s, userId: v })), d.candidates.auditors.map((u) => ({ id: u.id, label: u.fullName })))}
          <div>
            <Label htmlFor="acc-from">Du</Label>
            <Input id="acc-from" type="date" value={aud.validFrom} onChange={(e) => setAud((s) => ({ ...s, validFrom: e.target.value }))} required />
          </div>
          <div>
            <Label htmlFor="acc-until">Au</Label>
            <Input id="acc-until" type="date" value={aud.validUntil} onChange={(e) => setAud((s) => ({ ...s, validUntil: e.target.value }))} required />
          </div>
          <Button type="submit">Ouvrir</Button>
        </form>
      </Section>
      <Section title="Utilisateurs des partenaires">
        <ul className="mb-3 divide-y divide-border text-sm">
          {d.partnerMembers.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2 py-2">
              {m.user} ({m.email}) → {m.partner}
              <Button size="sm" variant="ghost" onClick={() => void revoke(`/finances/acces/partenaires/${m.id}`)}>
                Retirer
              </Button>
            </li>
          ))}
        </ul>
        <form
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(ev) => (ev.preventDefault(), void call(() => apiClient.post("/finances/acces/partenaires", pa), "Compte rattaché"))}
        >
          {pick("acc-pu", "Compte partenaire", pa.userId, (v) => setPa((s) => ({ ...s, userId: v })), d.candidates.partners.map((u) => ({ id: u.id, label: `${u.fullName} (${u.email})` })))}
          {pick("acc-pp", "Partenaire", pa.partnerId, (v) => setPa((s) => ({ ...s, partnerId: v })), d.partners.map((p) => ({ id: p.id, label: p.name })))}
          <Button type="submit">Rattacher</Button>
        </form>
      </Section>
    </div>
  );
}
