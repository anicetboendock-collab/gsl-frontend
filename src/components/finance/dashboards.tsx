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
import {
  describeIntegrity,
  isRefusedAction,
  shortHash,
} from "@/lib/finance-forms";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { EmptyState } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { BudgetChart, MonthlyChart } from "@/components/finance/charts-lazy";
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
import {
  CommitExpenseModal,
  FileImportModal,
  ReceiptModal,
} from "@/components/finance/forms";
import { NoPaymentNotice } from "@/components/finance/modals";
import { AnnexError } from "@/components/admin-programme/kit";

export type Variant =
  | "gestion"
  | "chef-projet"
  | "coordination"
  | "audit"
  | "validation";

const TITLES: Record<Variant, { title: string; description: string }> = {
  gestion: {
    title: "Gestion financière",
    description:
      "Toutes les écritures, la trésorerie, les budgets par convention, les pièces manquantes et les alertes.",
  },
  "chef-projet": {
    title: "Tableau de bord de mon projet",
    description:
      "Le budget de votre seul projet, vos engagements, décaissements et pièces à fournir.",
  },
  coordination: {
    title: "Vue consolidée de l'Incubateur",
    description:
      "Tous les projets et conventions : exécution, trésorerie, mobilisation des fonds et validations en attente.",
  },
  audit: {
    title: "Audit financier",
    description:
      "Lecture complète des opérations, du journal d'audit et de son intégrité, pendant votre période d'accès.",
  },
  validation: {
    title: "Validation des dépenses",
    description: "File des dépenses engagées à valider ; jamais les vôtres.",
  },
};

function Filters({
  conventions,
  value,
  onChange,
}: {
  conventions: ConventionBrief[];
  value: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div>
        <Label htmlFor="f-conv">Convention</Label>
        <Select
          id="f-conv"
          value={value.convention ?? ""}
          onChange={(e) => onChange({ ...value, convention: e.target.value })}
        >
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
        <Input
          id="f-from"
          type="date"
          value={value.from ?? ""}
          onChange={(e) => onChange({ ...value, from: e.target.value })}
        />
      </div>
      <div>
        <Label htmlFor="f-to">Au</Label>
        <Input
          id="f-to"
          type="date"
          value={value.to ?? ""}
          onChange={(e) => onChange({ ...value, to: e.target.value })}
        />
      </div>
    </div>
  );
}

export function InternalOverview({
  variant,
  basePath,
}: {
  variant: Variant;
  basePath: string;
}) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const query = useFinanceDashboard(filters);
  const refs = useReferentials();
  const t = TITLES[variant];
  if (query.isLoading) return <LoadingBlock />;
  if (query.error || !query.data) return <ErrorBlock error={query.error} onRetry={() => void query.refetch()} />;
  const d: InternalDashboard = query.data;
  const single = d.conventions.length === 1 ? d.conventions[0] : null;
  return (
    <div className="space-y-6">
      <PageHeader title={t.title} description={t.description} />
      <SyncBanner sync={d.sync} lastUpdate={d.lastUpdate} />
      <Filters
        conventions={refs.data?.conventions ?? []}
        value={filters}
        onChange={setFilters}
      />
      <AnnexError query={refs} message="La liste des conventions n'a pas pu être chargée." />
      {d.consolidatedUsd && !single && (
        <Section
          title="Consolidé toutes conventions"
          description="Contre-valeurs en USD au taux BCC conservé avec chaque opération ; budgets en CDF au taux du jour de leur entrée en vigueur."
        >
          <KpiTiles currency="USD" showPending summary={d.consolidatedUsd} />
        </Section>
      )}
      {d.alerts.length > 0 && (
        <Section title="Alertes">
          <AlertList alerts={d.alerts} />
        </Section>
      )}
      {variant === "coordination" && d.awaitingDirection && (
        <Section
          title="Dépenses en attente de ma validation"
          description="Au-delà du seuil de double signature, la signature de la direction est requise."
        >
          <ExpenseTable
            rows={d.awaitingDirection}
            basePath={`${basePath}/depenses`}
            empty="Aucune dépense n'attend votre signature."
          />
        </Section>
      )}
      {d.conventions.map((c) => (
        <Section
          key={c.convention.id}
          title={`${c.convention.reference} · ${c.convention.partner.name}`}
          description={`${c.convention.title} · ${c.convention.accessLevelLabel} · montants en ${c.convention.currency}`}
          actions={
            c.thresholdsProvisional ? (
              <Badge tone="primary">Seuils provisoires</Badge>
            ) : undefined
          }
        >
          <KpiTiles
            summary={c.summary}
            currency={c.convention.currency}
            showPending
          />
          <div className="mt-6 grid gap-6 2xl:grid-cols-2 [&>*]:min-w-0">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Budget prévu et réalisé par rubrique
              </h3>
              <BudgetChart
                rows={c.rubriques}
                currency={c.convention.currency}
              />
            </div>
            <RowsTable rows={c.rubriques} label="Rubrique" />
          </div>
        </Section>
      ))}
      {single && (
        <Section title="Évolution mensuelle">
          <MonthlyChart
            rows={d.monthly}
            currency={single.convention.currency}
            withReceipts={d.scope === "ALL"}
          />
        </Section>
      )}
      <Section
        title="Exécution par ligne budgétaire"
        description="Disponible = prévu − engagements en cours ou validés."
      >
        <LinesTable rows={d.lines} />
      </Section>
      {d.myExpenses && (
        <Section title="Mes demandes de dépense">
          <ExpenseTable
            rows={d.myExpenses}
            basePath={`${basePath}/depenses`}
            empty="Aucune demande."
          />
        </Section>
      )}
      <Section title="Pièces manquantes">
        {d.missingDocuments.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucune pièce manquante.
          </p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {d.missingDocuments.map((m) => (
              <li key={m.id} className="py-2">
                <a
                  href={`${basePath}/depenses/${m.id}`}
                  className="focus-ring font-medium text-primary-700 hover:underline"
                >
                  {m.reference}
                </a>{" "}
                {m.label} · {formatMoney(m.amount, m.currency)}
                <span className="block text-xs text-warning">
                  {m.missing.join(" ; ")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {d.treasury && (
        <Section
          title="Trésorerie par compte"
          description="Banques, Mobile Money et caisse ; numéros masqués."
        >
          <TableWrap label="Trésorerie">
            <table className="w-full min-w-[480px] text-sm">
              <tbody className="divide-y divide-border">
                {d.treasury.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2">
                      {a.code} · {a.name}{" "}
                      <span className="text-xs text-muted-foreground">
                        {a.numberMasked}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatMoney(a.balance, a.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Section>
      )}
      {d.mobilisation && (
        <Section
          title="Mobilisation des fonds"
          description="Versements reçus face à l'échéancier des conventions."
        >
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
                      {m.reference}{" "}
                      {m.overdue && <Badge tone="warning">en retard</Badge>}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatMoney(m.total, m.currency)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatMoney(m.expectedToDate, m.currency)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatMoney(m.received, m.currency)}{" "}
                      {m.mobilisationRate && (
                        <span className="text-xs text-muted-foreground">
                          ({m.mobilisationRate.replace(".", ",")} %)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {m.nextInstalment
                        ? `${formatDate(m.nextInstalment.dueDate)} · ${formatMoney(m.nextInstalment.amount, m.currency)}`
                        : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Section>
      )}
      <p className="text-xs text-muted-foreground">
        Tableau généré le {formatDateTime(d.generatedAt)}.
      </p>
    </div>
  );
}

export function ExpensesPage({
  basePath,
  queue,
  allowCommit = false,
  title,
  description,
}: {
  basePath: string;
  queue?: string;
  allowCommit?: boolean;
  title: string;
  description: string;
}) {
  const [status, setStatus] = useState("");
  const query = useExpenses({ queue, status });
  const [showForm, setShowForm] = useState(false);
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        actions={
          allowCommit ? (
            <Button onClick={() => setShowForm(true)}>
              Engager une dépense
            </Button>
          ) : undefined
        }
      />
      {allowCommit && (
        <CommitExpenseModal
          basePath={basePath}
          open={showForm}
          onClose={() => setShowForm(false)}
        />
      )}
      {!queue && (
        <div className="max-w-xs">
          <Label htmlFor="exp-status">Statut</Label>
          <Select
            id="exp-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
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
        {query.isLoading ? (
          <LoadingBlock />
        ) : query.error ? (
          <ErrorBlock
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <ExpenseTable
            rows={(query.data ?? []) as ExpenseBrief[]}
            basePath={basePath}
            empty={queue ? "Rien à traiter" : "Aucune dépense"}
          />
        )}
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
  const query = useQuery({
    queryKey: ["finances", "recettes"],
    queryFn: async () =>
      (await apiClient.get<ReceiptRow[]>("/finances/recettes")).data ?? [],
  });
  const lines = useQuery({
    queryKey: ["finances", "releves"],
    queryFn: async () =>
      (
        await apiClient.get<{
          rows: {
            id: string;
            date: string;
            label: string;
            amount: string;
            currency: string;
            reference: string;
            account: string;
          }[];
        }>("/finances/releves/lignes")
      ).data!.rows,
  });
  const refs = useReferentials();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [modal, setModal] = useState<null | "receipt" | "import">(null);
  async function assign(lineId: string, conventionId: string) {
    try {
      await apiClient.post(`/finances/releves/lignes/${lineId}/affectation`, {
        conventionId,
      });
      push({ title: "Recette créée", variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["finances"] });
    } catch (error) {
      push({
        title: "Affectation refusée",
        description: financeError(error),
        variant: "error",
      });
    }
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title="Recettes"
        description="Versements des partenaires, avec preuve jointe ; une recette enregistrée ne se modifie pas (contre-passation)."
        actions={
          <>
            <Button
              onClick={() => setModal("receipt")}
              data-testid="receipt-open"
            >
              Saisir un versement reçu
            </Button>
            <Button variant="outline" onClick={() => setModal("import")}>
              Importer un relevé
            </Button>
          </>
        }
      />
      <NoPaymentNotice>
        Les recettes sont des saisies de versements déjà reçus sur un compte.
      </NoPaymentNotice>
      <ReceiptModal open={modal === "receipt"} onClose={() => setModal(null)} />
      <FileImportModal
        kind="releve"
        open={modal === "import"}
        onClose={() => setModal(null)}
      />
      <Section
        title="Lignes de relevé à affecter"
        description="Relevé bancaire ou Mobile Money importé (CSV ou Excel : date, libellé, montant, référence)."
      >
        {lines.isLoading && <LoadingBlock />}
        {lines.error && (
          <ErrorBlock
            error={lines.error}
            onRetry={() => void lines.refetch()}
          />
        )}
        {!lines.isLoading &&
          !lines.error &&
          (lines.data ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">
              Aucune ligne en attente d&apos;affectation.
            </p>
          )}
        <AnnexError query={refs} message="La liste des conventions n'a pas pu être chargée : l'affectation attend son chargement." />
        {(lines.data ?? []).length > 0 && (
          <ul className="mt-4 divide-y divide-border text-sm">
            {(lines.data ?? []).map((l) => (
              <li
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <span>
                  {formatDate(l.date)} · {l.label} ·{" "}
                  {formatMoney(l.amount, l.currency)}{" "}
                  <span className="text-xs text-muted-foreground">
                    {l.account}
                  </span>
                </span>
                <Select
                  aria-label={`Affecter ${l.label}`}
                  className="w-auto"
                  defaultValue=""
                  onChange={(e) =>
                    e.target.value && void assign(l.id, e.target.value)
                  }
                >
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
        ) : query.error ? (
          <ErrorBlock
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        ) : (query.data ?? []).length === 0 ? (
          <EmptyState
            title="Aucune recette enregistrée"
            description="Saisissez un versement reçu pour le voir apparaître ici."
          />
        ) : (
          <TableWrap label="Recettes">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left">Référence</th>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-left">Libellé</th>
                  <th className="px-3 py-2 text-right">Montant</th>
                  <th className="px-3 py-2 text-left">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(query.data ?? []).map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {r.reference}
                    </td>
                    <td className="px-3 py-2">{formatDate(r.receivedOn)}</td>
                    <td className="px-3 py-2">
                      {r.label}{" "}
                      <span className="block text-xs text-muted-foreground">
                        {r.convention.reference} · {r.account.code}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatMoney(r.amount, r.currency)}
                    </td>
                    <td className="px-3 py-2">
                      {r.isReversed ? (
                        <Badge tone="muted">contre-passée</Badge>
                      ) : r.origin === "STATEMENT" ? (
                        <Badge>relevé</Badge>
                      ) : (
                        <Badge tone="success">enregistrée</Badge>
                      )}
                      {r.isExample && (
                        <Badge tone="muted" className="ml-1">
                          EXEMPLE
                        </Badge>
                      )}
                    </td>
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
  runs: {
    id: string;
    trigger: string;
    status: string;
    startedAt: string;
    pulled: number;
    pushed: number;
    errors: string[];
  }[];
  reports: {
    id: string;
    date: string;
    status: string;
    maxGap: string;
    message: string;
    lines: {
      reference: string;
      metric: string;
      platform: string;
      connector: string;
      gap: string;
      currency: string;
    }[];
  }[];
}

export function SyncPage({ canRun = true }: { canRun?: boolean }) {
  const query = useQuery({
    queryKey: ["finances", "synchronisation"],
    queryFn: async () =>
      (await apiClient.get<SyncData>("/finances/synchronisation")).data!,
  });
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  async function act(path: string, title: string) {
    setBusy(true);
    try {
      await apiClient.post(path);
      push({ title, variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["finances"] });
    } catch (error) {
      push({
        title: "Échec",
        description: financeError(error),
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }
  if (query.isLoading) return <LoadingBlock />;
  if (query.error || !query.data)
    return (
      <ErrorBlock error={query.error} onRetry={() => void query.refetch()} />
    );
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
              <Button
                onClick={() =>
                  void act(
                    "/finances/synchronisation",
                    "Synchronisation terminée",
                  )
                }
                loading={busy}
              >
                Synchroniser maintenant
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  void act(
                    "/finances/concordance",
                    "Rapport de concordance produit",
                  )
                }
                loading={busy}
              >
                Contrôler la concordance
              </Button>
            </>
          ) : undefined
        }
      />
      <SyncBanner sync={d.status} />
      <p
        className="rounded-lg border border-warning/40 bg-warning/5 px-3 py-2 text-sm text-foreground"
        role="note"
        data-testid="sync-example-warning"
      >
        <Badge tone="warning">EXEMPLE</Badge> La liaison comptable est un
        connecteur de démonstration : les montants synchronisés, les écarts et
        les rapports de concordance ci-dessous sont fictifs et ne reflètent
        aucune comptabilité réelle.
      </p>
      <Section title="Liaison" description={d.status.connectorLabel}>
        <p className="text-sm">
          {d.health.ok ? (
            <Badge tone="success">opérationnelle</Badge>
          ) : (
            <Badge tone="danger">indisponible</Badge>
          )}{" "}
          {d.health.message}
        </p>
      </Section>
      {report && (
        <Section
          title={`Dernier rapport de concordance (${formatDate(report.date)})`}
          description={report.message}
        >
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
                    <td className="px-3 py-2">
                      {l.metric === "received" ? "Reçu" : "Décaissé"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatMoney(l.platform, l.currency)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatMoney(l.connector, l.currency)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right tabular-nums ${Number(l.gap) !== 0 ? "font-semibold text-danger" : ""}`}
                    >
                      {formatMoney(l.gap)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Section>
      )}
      {canRun && (
        <Section
          title="Échange de fichiers"
          description="Import du journal exporté par le logiciel comptable (quatre axes analytiques) ; fichier des opérations à lui transmettre."
        >
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setImportOpen(true)}>
              Importer le journal comptable
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                void downloadFile(
                  "/finances/comptabilite/export",
                  "operations-plateforme.csv",
                )
              }
            >
              Télécharger les opérations à transmettre (CSV)
            </Button>
          </div>
          <FileImportModal
            kind="comptabilite"
            open={importOpen}
            onClose={() => setImportOpen(false)}
          />
        </Section>
      )}
      <Section title="Historique des synchronisations">
        {d.runs.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Aucune synchronisation lancée pour l&apos;instant.
          </p>
        )}
        <ul className="divide-y divide-border text-sm">
          {d.runs.map((r) => (
            <li key={r.id} className="py-2">
              {formatDateTime(r.startedAt)} · {r.trigger} ·{" "}
              <Badge
                tone={
                  r.status === "SUCCESS"
                    ? "success"
                    : r.status === "FAILED"
                      ? "danger"
                      : "warning"
                }
              >
                {r.status}
              </Badge>{" "}
              · {r.pulled} lue(s), {r.pushed} transmise(s)
              {r.errors.length > 0 && (
                <span className="block text-xs text-danger">
                  {r.errors.slice(0, 3).join(" ; ")}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

interface JournalData {
  count: number;
  entries: {
    sequence: number;
    createdAt: string;
    actor: { fullName: string | null } | null;
    actorRoles: string[];
    action: string;
    objectType: string;
    objectId: string;
    payload: Record<string, unknown>;
    entryHash: string;
  }[];
  verifications: {
    verifiedAt: string;
    intact: boolean;
    brokenAtSequence: number | null;
    entriesCount: number;
  }[];
}

export function JournalPage() {
  const [before, setBefore] = useState<number | null>(null);
  const query = useQuery({
    queryKey: ["finances", "journal", before],
    queryFn: async () =>
      (
        await apiClient.get<JournalData>(
          `/finances/journal${before ? `?before=${before}` : ""}`,
        )
      ).data!,
  });
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function verify() {
    setBusy(true);
    try {
      const res = await apiClient.post<{
        intact: boolean;
        brokenAtSequence: number | null;
        entriesCount: number;
      }>("/finances/journal/verification");
      const r = res.data!;
      push(
        r.intact
          ? {
              title: "Journal intact",
              description: describeIntegrity(r),
              variant: "success",
            }
          : {
              title: "Altération détectée",
              description: describeIntegrity(r),
              variant: "error",
            },
      );
      await queryClient.invalidateQueries({
        queryKey: ["finances", "journal"],
      });
    } catch (error) {
      push({
        title: "Vérification impossible",
        description: financeError(error),
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }
  if (query.isLoading) return <LoadingBlock />;
  if (query.error || !query.data)
    return (
      <ErrorBlock error={query.error} onRetry={() => void query.refetch()} />
    );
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
      {!last && (
        <p className="text-sm text-muted-foreground">
          Le journal n&apos;a encore jamais été vérifié.
        </p>
      )}
      {last && (
        <p className="text-sm" role="status">
          Dernière vérification : {formatDateTime(last.verifiedAt)} :{" "}
          {last.intact ? (
            <Badge tone="success">intact ({last.entriesCount} écritures)</Badge>
          ) : (
            <Badge tone="danger">
              altéré à la ligne n° {last.brokenAtSequence}
            </Badge>
          )}
        </p>
      )}
      <Section
        title={`${d.count} écritures`}
        description="Chaque empreinte couvre l'écriture et l'empreinte de la précédente : modifier ou retirer une ligne casse la chaîne. La vérification recalcule toute la chaîne côté serveur."
      >
        {d.entries.length === 0 && (
          <EmptyState
            title="Journal vide"
            description="Aucune écriture enregistrée pour l'instant."
          />
        )}
        {d.entries.length > 0 && (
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
                  <tr
                    key={e.sequence}
                    className={
                      isRefusedAction(e.action) ? "bg-danger/5" : undefined
                    }
                  >
                    <td className="px-3 py-2 tabular-nums">{e.sequence}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {formatDateTime(e.createdAt)}
                    </td>
                    <td className="px-3 py-2">
                      {e.actor?.fullName ?? "Système"}{" "}
                      <span className="block text-xs text-muted-foreground">
                        {e.actorRoles.join(", ")}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      {e.action}
                      {isRefusedAction(e.action) && (
                        <Badge tone="danger" className="ml-2">
                          refusée
                        </Badge>
                      )}
                      {"code" in e.payload && (
                        <span className="block text-xs text-danger">
                          {String(e.payload.code)}
                        </span>
                      )}
                    </td>
                    <td
                      className="px-3 py-2 font-mono text-xs text-muted-foreground"
                      title={e.entryHash}
                    >
                      {shortHash(e.entryHash)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
        {d.entries.length === 100 && (
          <Button
            className="mt-3"
            variant="outline"
            onClick={() => setBefore(d.entries[d.entries.length - 1]!.sequence)}
          >
            Écritures plus anciennes
          </Button>
        )}
      </Section>
    </div>
  );
}

export { ConventionsPage } from "@/components/finance/conventions";
export { AccessPage } from "@/components/finance/access";
