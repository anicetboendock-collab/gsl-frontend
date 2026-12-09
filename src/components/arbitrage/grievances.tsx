"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquareWarning } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FieldError, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { RevealGroup, RevealItem } from "@/components/motion/reveal";
import { GRIEVANCE_CLOSED_STATUSES, validateGrievanceResponse } from "@/lib/arbitrage-forms";
import {
  GRIEVANCE_CATEGORY_LABELS,
  GRIEVANCE_STATUS_LABELS,
  formatDate,
  formatScore,
  type Grievance,
  type GrievanceStatistics,
} from "@/lib/arbitrage";
import { StatCard } from "./badges";
import { FormDialog } from "./form-dialog";
import { errorMessage } from "./queries";
import { LoadError } from "@/components/admin-programme/kit";

const CLOSED = GRIEVANCE_CLOSED_STATUSES;

/**
 * Signalements du Barometre citoyen deposes sans compte (page publique /barometre/faire-entendre-votre-voix,
 * anciennes doleances) : traitement par l'entreprise concernee, suivi par le Programme (qui seul voit les
 * signalements visant une entreprise hors liste et telecharge les photos).
 * Les indicateurs alimentent la notation du critere IAC AC5.1.
 */
export function GrievancesPanel({ showEntity = false }: { showEntity?: boolean }) {
  const [status, setStatus] = useState("");
  const list = useQuery({
    queryKey: ["arbitrage", "doleances", status],
    queryFn: async () =>
      (await apiClient.get<Grievance[]>(`/doleances${status ? `?status=${status}` : ""}`)).data ?? [],
  });
  const stats = useQuery({
    queryKey: ["arbitrage", "doleances", "statistiques"],
    queryFn: async () => (await apiClient.get<GrievanceStatistics>("/doleances/statistiques")).data ?? null,
  });
  const s = stats.data;

  return (
    <div className="space-y-6">
      {stats.isError && !s && <LoadError error={stats.error} onRetry={() => void stats.refetch()} />}

      <RevealGroup className="grid auto-rows-fr gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <RevealItem>
          <StatCard icon={MessageSquareWarning} label="Signalements reçus" value={s?.total} />
        </RevealItem>
        <RevealItem>
          <StatCard icon={MessageSquareWarning} label="En cours" value={s?.open} hint={s ? `${s.overdueAcknowledgements} sans accusé dans le délai` : undefined} />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={MessageSquareWarning}
            label="Taux de résolution"
            value={s?.resolutionRate === null || s?.resolutionRate === undefined ? "–" : `${formatScore(s.resolutionRate, 1)} %`}
          />
        </RevealItem>
        <RevealItem>
          <StatCard
            icon={MessageSquareWarning}
            label="Délai médian de clôture"
            value={s?.medianClosingDays === null || s?.medianClosingDays === undefined ? "–" : `${formatScore(s.medianClosingDays, 1)} j`}
            hint={s?.medianAcknowledgementHours != null ? `accusé en ${formatScore(s.medianAcknowledgementHours, 1)} h` : undefined}
          />
        </RevealItem>
      </RevealGroup>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <CardTitle>Signalements du Baromètre citoyen</CardTitle>
              <CardDescription>Le contact éventuel du citoyen reste chiffré et n&apos;est jamais affiché.</CardDescription>
            </div>
            <div className="w-56">
              <Label htmlFor="grievance-status">Statut</Label>
              <Select id="grievance-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Tous</option>
                {Object.entries(GRIEVANCE_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {list.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : list.isError ? (
            <EmptyState
              title="Signalements indisponibles"
              description={errorMessage(list.error)}
              action={
                <Button variant="outline" onClick={() => void list.refetch()}>
                  Réessayer
                </Button>
              }
            />
          ) : (list.data ?? []).length === 0 ? (
            <EmptyState title="Aucun signalement" description="Les signalements déposés sur la page « Faire entendre votre voix » apparaîtront ici." />
          ) : (
            <ul className="space-y-4">
              {list.data!.map((g) => (
                <GrievanceItem key={g.id} grievance={g} showEntity={showEntity} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function GrievanceItem({ grievance: g, showEntity }: { grievance: Grievance; showEntity: boolean }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<string>(g.status === "RECEIVED" ? "ACKNOWLEDGED" : g.status);
  const [response, setResponse] = useState(g.response);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const st = GRIEVANCE_STATUS_LABELS[g.status] ?? { label: g.status, tone: "default" as const };

  async function submit() {
    const message = validateGrievanceResponse(status, response);
    if (message) {
      setError(message);
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      await apiClient.post(`/doleances/${g.id}/traiter`, { status, response: response.trim() });
      push({ title: "Signalement mis à jour", variant: "success" });
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "doleances"] });
    } catch (err) {
      push({ title: "Mise à jour impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-xl border border-border p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <code className="font-mono text-xs font-semibold text-kicker">{g.trackingCode}</code>
          <Badge tone={st.tone}>{st.label}</Badge>
          <Badge tone="default">{GRIEVANCE_CATEGORY_LABELS[g.category] ?? g.category}</Badge>
          {g.channel === "APP" && <Badge tone="muted">Brigade</Badge>}
        </div>
        <span className="text-xs text-muted-foreground">
          {showEntity && `${g.entityName} · `}
          {g.chefferie} · {formatDate(g.createdAt, true)}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-line text-foreground">{g.description}</p>
      {g.hasPhoto &&
        (showEntity ? (
          <a
            href={`/api/v1/doleances/${g.id}/photo`}
            className="mt-2 inline-block text-sm font-medium text-primary hover:underline"
            data-testid="grievance-photo"
          >
            Télécharger la photo jointe
          </a>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">Une photo est jointe ; elle reste consultable par le Programme seulement.</p>
        ))}
      {g.response && (
        <p className="mt-2 text-muted-foreground">
          <span className="font-medium text-foreground">Réponse : </span>
          {g.response}
        </p>
      )}
      {!CLOSED.includes(g.status) && (
        <>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => setOpen(true)}>
            Traiter
          </Button>
          <FormDialog
            open={open}
            onClose={() => setOpen(false)}
            title={`Traiter le signalement ${g.trackingCode}`}
            description="Accusez réception, suivez l'avancement et répondez au citoyen. Une clôture exige une réponse motivée."
            submitLabel="Enregistrer"
            submitting={busy}
            onSubmit={submit}
          >
            <div>
              <Label htmlFor={`g-status-${g.id}`}>Nouveau statut</Label>
              <Select id={`g-status-${g.id}`} value={status} onChange={(e) => setStatus(e.target.value)}>
                {["ACKNOWLEDGED", "IN_PROGRESS", "RESOLVED", "REJECTED"].map((k) => (
                  <option key={k} value={k}>
                    {GRIEVANCE_STATUS_LABELS[k]?.label ?? k}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor={`g-response-${g.id}`}>Réponse au citoyen</Label>
              <Textarea
                id={`g-response-${g.id}`}
                value={response}
                maxLength={3000}
                aria-invalid={error ? true : undefined}
                onChange={(e) => setResponse(e.target.value)}
              />
              <FieldError message={error} />
            </div>
          </FormDialog>
        </>
      )}
    </li>
  );
}
