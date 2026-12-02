"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FilePlus2 } from "lucide-react";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { FormError } from "@/components/admin-programme/kit";
import { AccessDenied, TcoAccessGuard } from "@/components/tco/access";
import { Modal } from "@/components/tco/dialog";
import { IndicativeNotice } from "@/components/tco/dossier-tools";
import { useTcoDossiers, useTcoTools, type DossierScope } from "@/components/tco/queries";
import {
  DOSSIER_STATUS_LABELS,
  formatDateTime,
  TOOL_SHORT_LABELS,
  type DossierStatus,
  type TcoDossierDetail,
  type TcoDossierSummary,
  type TcoTab,
  type TcoTool,
} from "@/lib/tco";
import { validateDossierTitle } from "@/lib/tco-forms";

interface OwnApplication {
  id: string;
  status: string;
  guichet: { name: string; code: string };
  problem: { title: string } | null;
}

function NewDossierDialog({ open, onClose, tool, basePath }: { open: boolean; onClose: () => void; tool: TcoTool; basePath: string }) {
  const tools = useTcoTools();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const tabs = tools.data?.find((t) => t.tool === tool)?.tabs ?? [];
  const [tab, setTab] = useState<TcoTab | "">("");
  const [title, setTitle] = useState("");
  const [applicationId, setApplicationId] = useState("");
  const [creating, setCreating] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const invalid = validateDossierTitle(title);
  const applications = useQuery({
    queryKey: ["applications", "own"],
    queryFn: async () => (await apiClient.get<OwnApplication[]>("/candidatures?scope=own")).data ?? [],
    enabled: open && tool === "ETU",
  });
  const chosenTab = tab || tabs[0]?.tab || "";

  async function create() {
    if (!chosenTab || invalid) return;
    setCreating(true);
    setFailure(null);
    try {
      const res = await apiClient.post<TcoDossierDetail>("/tco/dossiers", {
        tool,
        tab: chosenTab,
        title: title.trim(),
        ...(applicationId ? { applicationId } : {}),
      });
      await queryClient.invalidateQueries({ queryKey: ["tco", "dossiers"] });
      toast.push({ variant: "success", title: "Dossier créé", description: "Saisissez les hypothèses puis enregistrez une première version." });
      router.push(`${basePath}/${res.data!.id}`);
    } catch (error) {
      setFailure(errorMessage(error));
      toast.push({ variant: "error", title: "Création impossible", description: errorMessage(error) });
      setCreating(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={creating}
      title="Nouveau dossier"
      description="Un dossier regroupe les versions successives de vos hypothèses."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={creating}>
            Annuler
          </Button>
          <Button type="submit" form="tco-new-form" loading={creating} disabled={Boolean(invalid) || !chosenTab}>
            Créer le dossier
          </Button>
        </>
      }
    >
      <form
        id="tco-new-form"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        {tabs.length > 1 && (
          <fieldset>
            <legend className="text-sm font-medium text-foreground">Type d&apos;achat analysé</legend>
            <div className="mt-2 grid gap-2">
              {tabs.map((t) => (
                <label key={t.tab} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 py-2 text-sm has-[:checked]:border-primary-300 has-[:checked]:bg-primary-50/60">
                  <input type="radio" name="tco-tab" value={t.tab} checked={chosenTab === t.tab} onChange={() => setTab(t.tab)} className="h-4 w-4" />
                  {t.label}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div>
          <label htmlFor="tco-new-title" className="text-sm font-medium text-foreground">
            Intitulé du dossier
          </label>
          <input
            id="tco-new-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
            minLength={2}
            placeholder="Ex. : pompes de process, usine de Kolwezi"
            className="focus-ring mt-1 h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm"
          />
        </div>
        {tool === "ETU" && (
          <div>
            <label htmlFor="tco-new-application" className="text-sm font-medium text-foreground">
              Candidature rattachée (facultatif)
            </label>
            <select
              id="tco-new-application"
              value={applicationId}
              onChange={(e) => setApplicationId(e.target.value)}
              className="focus-ring mt-1 h-10 w-full min-w-0 rounded-lg border border-border bg-surface px-3 text-sm"
            >
              <option value="">Aucune</option>
              {(applications.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.guichet.code} · {a.problem?.title ?? a.guichet.name}
                </option>
              ))}
            </select>
            {applications.error && (
              <p role="alert" className="mt-1 text-xs text-danger">
                Vos candidatures n&apos;ont pas pu être chargées : le dossier peut être créé sans rattachement.
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              Rattachée à votre mémoire, la fiche est visible de votre encadreur et de votre centre de recherche.
            </p>
          </div>
        )}
      </form>
      <FormError message={failure} />
    </Modal>
  );
}

export interface DossierListProps {
  scope: DossierScope;
  basePath: string;
  title: string;
  description: string;
  /** Espace d'un porteur : limite la liste a cet outil et permet la creation. */
  tool?: TcoTool;
  /** Statuts proposes (et affiches par defaut, tous). */
  statuses?: DossierStatus[];
  emptyTitle?: string;
  emptyDescription?: string;
  /** Liste secondaire d'une page (ex. argumentaires partages sous la liste du donneur d'ordre). */
  heading?: "h1" | "h2";
}

function ListBody({ scope, basePath, title, description, tool, statuses, emptyTitle, emptyDescription, heading }: DossierListProps) {
  const [status, setStatus] = useState<string>("");
  const [toolFilter, setToolFilter] = useState<string>("");
  const [creating, setCreating] = useState(false);
  // Chaque ouverture repart d'une saisie vide (la clé change).
  const [session, setSession] = useState(0);
  const openCreation = () => {
    setSession((n) => n + 1);
    setCreating(true);
  };
  const uid = useId();
  const query = useTcoDossiers(scope);
  const allowed = statuses ?? (Object.keys(DOSSIER_STATUS_LABELS) as DossierStatus[]);

  const rows = useMemo(() => {
    let list: TcoDossierSummary[] = query.data ?? [];
    if (tool) list = list.filter((d) => d.tool === tool);
    list = list.filter((d) => allowed.includes(d.status));
    if (status) list = list.filter((d) => d.status === status);
    if (toolFilter) list = list.filter((d) => d.tool === toolFilter);
    return list;
  }, [query.data, tool, allowed, status, toolFilter]);

  const forbidden = query.error instanceof ApiClientError && query.error.status === 403;
  if (forbidden) {
    return <AccessDenied title="Accès refusé" description="Votre compte n'a pas accès à ces dossiers." />;
  }

  return (
    <div>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          {heading === "h2" ? (
            <h2 className="font-display text-xl font-bold text-foreground">{title}</h2>
          ) : (
            <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
          )}
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          {heading !== "h2" && (
            <div className="mt-3">
              <IndicativeNotice />
            </div>
          )}
        </div>
        {tool && scope === "own" && (
          <Button type="button" onClick={openCreation} className="shrink-0">
            <FilePlus2 className="h-4 w-4" aria-hidden />
            Nouveau dossier
          </Button>
        )}
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        {allowed.length > 1 && (
          <div className="min-w-0">
            <label htmlFor={`${uid}-status`} className="block text-xs font-medium text-muted-foreground">
              Statut
            </label>
            <select
              id={`${uid}-status`}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="focus-ring mt-1 h-9 rounded-lg border border-border bg-surface px-2.5 text-sm"
            >
              <option value="">Tous</option>
              {allowed.map((s) => (
                <option key={s} value={s}>
                  {DOSSIER_STATUS_LABELS[s].label}
                </option>
              ))}
            </select>
          </div>
        )}
        {!tool && (
          <div className="min-w-0">
            <label htmlFor={`${uid}-tool`} className="block text-xs font-medium text-muted-foreground">
              Outil
            </label>
            <select
              id={`${uid}-tool`}
              value={toolFilter}
              onChange={(e) => setToolFilter(e.target.value)}
              className="focus-ring mt-1 h-9 rounded-lg border border-border bg-surface px-2.5 text-sm"
            >
              <option value="">Tous</option>
              {(Object.keys(TOOL_SHORT_LABELS) as TcoTool[]).map((t) => (
                <option key={t} value={t}>
                  {TOOL_SHORT_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="mt-4">
        {query.isLoading ? (
          <div className="space-y-3" role="status" aria-label="Chargement en cours">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : query.error ? (
          <EmptyState
            title="Liste indisponible"
            description={errorMessage(query.error)}
            action={
              <Button type="button" variant="outline" onClick={() => void query.refetch()}>
                Réessayer
              </Button>
            }
          />
        ) : rows.length === 0 ? (
          <EmptyState
            title={emptyTitle ?? "Aucun dossier"}
            description={emptyDescription}
            action={
              tool && scope === "own" ? (
                <Button type="button" onClick={openCreation}>
                  Nouveau dossier
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Card>
            <CardContent className="p-0">
              <table className="table-stack w-full text-sm" data-testid={scope === "shared" ? "tco-dossiers-shared" : "tco-dossiers"}>
                <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Dossier</th>
                    {scope !== "own" && <th className="px-4 py-3 font-medium">Porteur</th>}
                    <th className="px-4 py-3 font-medium">Statut</th>
                    <th className="px-4 py-3 font-medium">Version</th>
                    <th className="px-4 py-3 font-medium">Mis à jour</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((d) => (
                    <tr key={d.id} className="border-b border-border last:border-0 hover:bg-surface-muted/40">
                      <td data-primary className="px-4 py-3">
                        <Link href={`${basePath}/${d.id}`} className="font-medium text-foreground hover:text-primary-700 hover:underline [overflow-wrap:anywhere]">
                          {d.title}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {tool ? d.tabLabel : `${TOOL_SHORT_LABELS[d.tool]} · ${d.tabLabel}`}
                        </p>
                      </td>
                      {scope !== "own" && (
                        <td data-label="Porteur" className="px-4 py-3">
                          {d.ownerName}
                        </td>
                      )}
                      <td data-label="Statut" className="px-4 py-3">
                        <Badge tone={DOSSIER_STATUS_LABELS[d.status].tone}>{DOSSIER_STATUS_LABELS[d.status].label}</Badge>
                      </td>
                      <td data-label="Version" className="px-4 py-3 tabular-nums">
                        {d.latestVersionNumber ? `v${d.latestVersionNumber}` : "-"}
                      </td>
                      <td data-label="Mis à jour" className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                        {formatDateTime(d.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>

      {tool && scope === "own" && (
        <NewDossierDialog key={session} open={creating} onClose={() => setCreating(false)} tool={tool} basePath={basePath} />
      )}
    </div>
  );
}

/** Liste de dossiers TCO (porteur, Jury Special, encadrement ou administration). */
export function TcoDossierList(props: DossierListProps) {
  if (props.tool && props.scope === "own") {
    return (
      <TcoAccessGuard tool={props.tool}>
        <ListBody {...props} />
      </TcoAccessGuard>
    );
  }
  return <ListBody {...props} />;
}
