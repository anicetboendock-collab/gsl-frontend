"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  FolderPlus,
  GraduationCap,
  SlidersHorizontal,
  Wallet,
} from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/dashboard";
import {
  FOLLOWUP_STATUS,
  formatMoney,
  type EligibleApplication,
  type FollowUpDetail,
  type FollowUpItem,
  type FollowUpKpis,
  type FollowUpStatus,
} from "@/lib/followup";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

const EMPTY_FILTER = {
  status: "",
  guichet: "",
  funder: "",
  search: "",
  late: false,
  toPay: false,
};

function Kpi({
  icon: Icon,
  label,
  value,
  tone = "primary",
}: {
  icon: typeof Wallet;
  label: string;
  value?: number;
  tone?: "primary" | "danger" | "accent" | "warning";
}) {
  const toneCls = {
    primary: "bg-primary-50 text-primary-700",
    danger: "bg-danger/10 text-danger",
    accent: "bg-accent-100 text-accent-foreground",
    warning: "bg-warning/10 text-warning",
  }[tone];
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-5">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${toneCls}`}
        >
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0">
          <p className="text-2xl font-bold tabular-nums text-foreground">
            {value === undefined ? "–" : value.toLocaleString("fr-FR")}
          </p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

/** Suivi des boursiers (Programme) : indicateurs, candidatures retenues sans dossier, liste filtrable des dossiers. */
export default function AdminSuiviPage() {
  const router = useRouter();
  const { push } = useToast();
  const [filter, setFilter] = useState(EMPTY_FILTER);
  const [opening, setOpening] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const kpis = useQuery({
    queryKey: ["admin", "suivis", "kpis"],
    queryFn: async () =>
      (await apiClient.get<FollowUpKpis>("/admin/suivis/indicateurs")).data!,
  });
  const eligible = useQuery({
    queryKey: ["admin", "suivis", "eligibles"],
    queryFn: async () =>
      (
        await apiClient.get<EligibleApplication[]>(
          "/admin/suivis/candidatures-eligibles",
        )
      ).data ?? [],
  });
  const list = useQuery({
    queryKey: ["admin", "suivis", "list", filter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filter.status) params.set("status", filter.status);
      if (filter.guichet) params.set("guichet", filter.guichet);
      if (filter.funder) params.set("funder", filter.funder);
      if (filter.search.trim()) params.set("search", filter.search.trim());
      if (filter.late) params.set("late", "1");
      if (filter.toPay) params.set("toPay", "1");
      return (
        (await apiClient.get<FollowUpItem[]>(`/admin/suivis?${params}`)).data ??
        []
      );
    },
  });

  async function open(applicationId: string) {
    setOpening(applicationId);
    try {
      const res = await apiClient.post<FollowUpDetail>("/admin/suivis", {
        applicationId,
      });
      push({
        variant: "success",
        title: "Dossier de suivi ouvert",
        description: "Complétez la convention et le plan de livrables.",
      });
      router.push(`/admin/suivi/${res.data!.id}`);
    } catch (error) {
      push({
        variant: "error",
        title: "Ouverture impossible",
        description: errorMessage(error),
      });
      setOpening(null);
    }
  }

  const k = kpis.data;
  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">
            Suivi des boursiers
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            La bourse d&apos;amorçage est versée par livrable : chaque tranche
            devient « à verser » quand le Programme valide le livrable qui la
            porte. Les montants restent confidentiels (boursier, Programme et
            financeur du projet).
          </p>
        </div>
        <Link
          href="/admin/suivi/grilles"
          className="focus-ring inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-muted sm:self-auto"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden /> Grille
          d&apos;évaluation
        </Link>
      </div>

      <div
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        data-testid="followup-kpis"
      >
        <Kpi
          icon={GraduationCap}
          label="Boursiers en cours"
          value={k?.running}
        />
        <Kpi
          icon={AlertTriangle}
          label="Livrables en retard"
          value={k?.lateDeliverables}
          tone="danger"
        />
        <Kpi
          icon={ClipboardCheck}
          label="Livrables à évaluer"
          value={k?.deliverablesToReview}
          tone="accent"
        />
        <Kpi
          icon={Wallet}
          label="Tranches en paiement (circuit de la dépense)"
          value={k?.tranchesToPay}
          tone="warning"
        />
      </div>

      {kpis.isError && !k && <LoadError error={kpis.error} onRetry={() => void kpis.refetch()} />}

      <Card>
        <CardHeader>
          <CardTitle>Montants des bourses</CardTitle>
          <CardDescription>
            Engagés (conventions signées), versés et restant à verser, par
            devise.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {kpis.isError && !k ? (
            <p className="text-sm text-muted-foreground">Montants indisponibles.</p>
          ) : !k ? (
            <Skeleton className="h-16 w-full" />
          ) : k.amounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucune convention signée pour le moment.
            </p>
          ) : (
            <div
              className="grid gap-3 sm:grid-cols-2"
              data-testid="followup-amounts"
            >
              {k.amounts.map((a) => (
                <dl
                  key={a.currency}
                  className="grid grid-cols-3 gap-2 rounded-xl border border-border p-3 text-sm"
                >
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">
                      Engagé ({a.currency})
                    </dt>
                    <dd className="truncate font-semibold tabular-nums">
                      {formatMoney(a.committed, a.currency)}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">Versé</dt>
                    <dd className="truncate font-semibold tabular-nums text-success">
                      {formatMoney(a.paid, a.currency)}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">Restant</dt>
                    <dd className="truncate font-semibold tabular-nums">
                      {formatMoney(a.remaining, a.currency)}
                    </dd>
                  </div>
                </dl>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <h2 className="font-display text-lg font-semibold text-foreground">
        Dossiers de suivi
      </h2>
      <div
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        role="search"
        aria-label="Filtrer les dossiers"
      >
        <div className="min-w-0">
          <Label htmlFor="filter-status">Statut</Label>
          <Select
            id="filter-status"
            value={filter.status}
            onChange={(e) => setFilter({ ...filter, status: e.target.value })}
          >
            <option value="">Tous</option>
            {(Object.keys(FOLLOWUP_STATUS) as FollowUpStatus[]).map((s) => (
              <option key={s} value={s}>
                {FOLLOWUP_STATUS[s].label}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-0">
          <Label htmlFor="filter-guichet">Guichet</Label>
          <Select
            id="filter-guichet"
            value={filter.guichet}
            onChange={(e) => setFilter({ ...filter, guichet: e.target.value })}
          >
            <option value="">Tous</option>
            {(k?.facets.guichets ?? []).map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-0">
          <Label htmlFor="filter-funder">Financeur</Label>
          <Select
            id="filter-funder"
            value={filter.funder}
            onChange={(e) => setFilter({ ...filter, funder: e.target.value })}
          >
            <option value="">Tous</option>
            {(k?.facets.funders ?? []).map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-0">
          <Label htmlFor="filter-search">Recherche</Label>
          <Input
            id="filter-search"
            value={filter.search}
            onChange={(e) => setFilter({ ...filter, search: e.target.value })}
            placeholder="Boursier ou projet"
          />
        </div>
        <div className="flex flex-wrap gap-4 sm:col-span-2 lg:col-span-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={filter.late}
              onChange={(e) => setFilter({ ...filter, late: e.target.checked })}
              className="h-4 w-4"
            />
            En retard
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={filter.toPay}
              onChange={(e) =>
                setFilter({ ...filter, toPay: e.target.checked })
              }
              className="h-4 w-4"
            />
            Tranches en paiement
          </label>
        </div>
      </div>

      {list.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : list.isError && !list.data ? (
        <LoadError error={list.error} onRetry={() => void list.refetch()} />
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState
          title="Aucun dossier"
          description="Aucun dossier de suivi ne correspond à ces critères."
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <table
              className="table-stack w-full text-sm"
              data-testid="followups-table"
            >
              <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Boursier et projet</th>
                  <th className="px-4 py-3 font-medium">Financeur</th>
                  <th className="px-4 py-3 font-medium">Avancement</th>
                  <th className="px-4 py-3 font-medium">Prochaine échéance</th>
                  <th className="px-4 py-3 font-medium">Bourse</th>
                  <th className="px-4 py-3 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody>
                {(list.data ?? []).map((f) => {
                  const status = FOLLOWUP_STATUS[f.status];
                  return (
                    <tr
                      key={f.id}
                      className="border-b border-border align-top last:border-0"
                      data-testid="followup-row"
                    >
                      <td data-primary className="px-4 py-3">
                        <Link
                          href={`/admin/suivi/${f.id}`}
                          className="font-medium text-foreground hover:text-primary-700 hover:underline"
                        >
                          {f.scholar.fullName}
                        </Link>
                        <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                          {f.guichet.code} · {f.projectTitle}
                        </p>
                      </td>
                      <td
                        data-label="Financeur"
                        className="px-4 py-3 [overflow-wrap:anywhere]"
                      >
                        {f.funder.name}
                      </td>
                      <td data-label="Avancement" className="px-4 py-3">
                        <span className="tabular-nums">
                          {f.progress.validated}/{f.progress.total} validés
                        </span>
                        {f.toReviewCount > 0 && (
                          <p className="text-xs font-medium text-kicker">
                            {f.toReviewCount} à évaluer
                          </p>
                        )}
                      </td>
                      <td data-label="Prochaine échéance" className="px-4 py-3">
                        {f.nextDeliverable ? (
                          <>
                            <p className="[overflow-wrap:anywhere]">
                              {f.nextDeliverable.title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatDate(f.nextDeliverable.dueDate)}
                            </p>
                          </>
                        ) : (
                          "-"
                        )}
                        {f.lateCount > 0 && (
                          <Badge tone="danger" className="mt-1">
                            <AlertTriangle className="h-3 w-3" aria-hidden />{" "}
                            {f.lateCount} en retard
                          </Badge>
                        )}
                      </td>
                      <td
                        data-label="Bourse"
                        className="px-4 py-3 tabular-nums"
                      >
                        <p>{formatMoney(f.totalAmount, f.currency)}</p>
                        <p className="text-xs text-muted-foreground">
                          versé {formatMoney(f.paidAmount, f.currency)} · reste{" "}
                          {formatMoney(f.remainingAmount, f.currency)}
                        </p>
                        {(f.toPayCount ?? 0) > 0 && (
                          <Badge tone="warning" className="mt-1">
                            {f.toPayCount} en paiement
                          </Badge>
                        )}
                      </td>
                      <td data-label="Statut" className="px-4 py-3">
                        <Badge tone={status.tone} className="whitespace-nowrap">{status.label}</Badge>
                        <Link
                          href={`/admin/suivi/${f.id}`}
                          className="mt-2 flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline"
                          aria-label={`Ouvrir le dossier de ${f.scholar.fullName}`}
                        >
                          Ouvrir{" "}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Candidatures retenues sans dossier de suivi</CardTitle>
          <CardDescription>
            Ouvrez le dossier : convention tripartite, montant de la bourse et
            plan de livrables (proposé à partir du modèle D1).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {eligible.isLoading ? (
            <Skeleton className="h-16 w-full" />
          ) : eligible.isError && !eligible.data ? (
            <LoadError error={eligible.error} onRetry={() => void eligible.refetch()} />
          ) : (eligible.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Toutes les candidatures retenues ont leur dossier de suivi.
            </p>
          ) : (
            <ul
              className="divide-y divide-border"
              data-testid="eligible-applications"
            >
              {(showAll
                ? (eligible.data ?? [])
                : (eligible.data ?? []).slice(0, 5)
              ).map((a) => (
                <li
                  key={a.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {a.scholar.fullName}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        · {a.guichet.code}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                      {a.problem
                        ? `${a.problem.title} · ${a.problem.company.name}`
                        : "Candidature libre (financement du Programme)"}
                      {a.decidedAt
                        ? ` · retenue le ${formatDate(a.decidedAt)}`
                        : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    className="shrink-0 whitespace-nowrap"
                    onClick={() => void open(a.id)}
                    loading={opening === a.id}
                    disabled={opening !== null}
                  >
                    <FolderPlus className="h-4 w-4" aria-hidden /> Ouvrir le
                    dossier
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {(eligible.data ?? []).length > 5 && (
            <Button
              variant="ghost"
              size="sm"
              className="mt-2"
              onClick={() => setShowAll(!showAll)}
            >
              {showAll
                ? "Afficher moins"
                : `Afficher les ${(eligible.data ?? []).length} candidatures`}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
