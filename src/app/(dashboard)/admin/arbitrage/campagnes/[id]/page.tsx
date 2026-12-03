"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Calculator, Play, Square, UserPlus } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { HelpText, Label, Select } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { CampaignStatusBadge } from "@/components/arbitrage/badges";
import { PolygonPreview } from "@/components/arbitrage/polygon-editor";
import { errorMessage, useCampaign } from "@/components/arbitrage/queries";
import { formatDate, formatScore, type EvaluationDetail } from "@/lib/arbitrage";
import { LoadError, isRefusal, AnnexError } from "@/components/admin-programme/kit";

export default function AdminCampagnePage() {
  const { id } = useParams<{ id: string }>();
  const { data: c, isLoading, error, refetch } = useCampaign(id);
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [iac, setIac] = useState<EvaluationDetail | null>(null);

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!c && error && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!c) return <EmptyState title="Campagne introuvable" description={error ? errorMessage(error) : undefined} />;

  async function act(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try {
      await fn();
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "campagnes"] });
    } catch (err) {
      push({ title: "Action impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(null);
    }
  }

  const setStatus = (status: "OPEN" | "CLOSED") =>
    act(status, async () => {
      await apiClient.post(`/collecte/campagnes/${c.id}/statut`, { status });
      push({ title: status === "OPEN" ? "Collecte ouverte" : "Collecte close", variant: "success" });
    });

  const computeIac = () =>
    act("iac", async () => {
      const res = await apiClient.post<EvaluationDetail>(`/collecte/campagnes/${c.id}/iac`);
      setIac(res.data ?? null);
      push({ title: "IAC calculé", description: `Score ${formatScore(res.data?.totalScore)} / 100, à valider par le Comité d'évaluation LSO.`, variant: "success" });
    });

  const p = c.progress;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/arbitrage/campagnes" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
          <ArrowLeft className="h-4 w-4" /> Campagnes
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-bold text-foreground">{c.title}</h1>
          <CampaignStatusBadge status={c.status} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {c.entityName} · période {c.period} {c.territory && `· ${c.territory}`} · sondage USSD {c.ussdCode}
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Avancement et recevabilité</CardTitle>
            <CardDescription>
              Quorum : {c.minHouseholds} ménages et {c.minChefferies} chefferies distinctes (formulaires acceptés).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <Progress label="Ménages" value={p.households} target={c.minHouseholds} />
            <Progress label="Chefferies" value={p.chefferies} target={c.minChefferies} />
            <p>
              {p.quorumReached ? (
                <span className="font-medium text-success">Quorum atteint : campagne recevable.</span>
              ) : (
                <span className="text-warning">Non recevable : {p.missing.join(", ")}.</span>
              )}
            </p>
            <p className="text-muted-foreground">
              {p.rejected} formulaire(s) refusé(s) · USSD : {p.ussd.votes} vote(s), {formatScore(p.ussd.favorablePercent)} % favorables →{" "}
              {formatScore(p.ussd.ac13Points)} pt(s) au critère AC1.3
            </p>
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              {c.status === "DRAFT" && (
                <Button onClick={() => setStatus("OPEN")} loading={busy === "OPEN"}>
                  <Play className="h-4 w-4" /> Ouvrir la collecte
                </Button>
              )}
              {c.status === "OPEN" && (
                <Button variant="outline" onClick={() => setStatus("CLOSED")} loading={busy === "CLOSED"}>
                  <Square className="h-4 w-4" /> Clore la collecte
                </Button>
              )}
              {c.status === "CLOSED" && (
                <Button onClick={computeIac} loading={busy === "iac"} disabled={!p.quorumReached}>
                  <Calculator className="h-4 w-4" /> Calculer l&apos;IAC
                </Button>
              )}
            </div>
            {iac && (
              <p className="rounded-lg bg-success/10 p-3 text-success">
                IAC {iac.period} : {formatScore(iac.totalScore)} / 100 (classe {iac.classification || "–"}), évaluation soumise pour validation.
              </p>
            )}
            {c.closedAt && <p className="text-xs text-muted-foreground">Close le {formatDate(c.closedAt, true)}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Périmètre</CardTitle>
            <CardDescription>{c.chefferies.join(", ")}</CardDescription>
          </CardHeader>
          <CardContent>
            <PolygonPreview polygon={c.polygon} />
            <p className="mt-2 text-xs text-muted-foreground">
              GPS ≤ {formatScore(c.maxGpsAccuracyM)} m · {c.minPhotos} photo(s) min. {c.supervisorOrganization && `· supervision : ${c.supervisorOrganization}`}
            </p>
          </CardContent>
        </Card>
      </div>

      <Surveyors campaignId={c.id} assigned={c.surveyors ?? []} />

      <Card>
        <CardHeader>
          <CardTitle>Questionnaire des ménages</CardTitle>
          <CardDescription>Critères IAC notés de 0 à 4 par les ménages (AC1.3 provient du sondage USSD).</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {c.questions.map((q) => (
              <li key={q.ref}>
                <span className="font-mono text-xs font-semibold text-kicker">{q.ref}</span> {q.label}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

function Progress({ label, value, target }: { label: string; value: number; target: number }) {
  const pct = Math.min(100, Math.round((value / Math.max(1, target)) * 100));
  return (
    <div>
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium">
          {value} / {target}
        </span>
      </div>
      <div className="mt-1 h-2 rounded-full bg-surface-muted">
        <div className={`h-2 rounded-full ${pct >= 100 ? "bg-success" : "bg-primary"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Surveyors({ campaignId, assigned }: { campaignId: string; assigned: { id: string; fullName: string; email: string }[] }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [surveyorId, setSurveyorId] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const candidates = useQuery({
    queryKey: ["arbitrage", "enqueteurs", "comptes"],
    queryFn: async () => (await apiClient.get<{ id: string; fullName: string; email: string }[]>("/admin/users?role=FIELD_SURVEYOR")).data ?? [],
  });
  const available = (candidates.data ?? []).filter((u) => !assigned.some((a) => a.id === u.id));

  async function assign() {
    setBusy(true);
    try {
      await apiClient.post(`/collecte/campagnes/${campaignId}/enqueteurs`, { surveyorId });
      push({ title: "Enquêteur affecté", variant: "success" });
      setSurveyorId("");
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["arbitrage", "campagnes", campaignId] });
    } catch (err) {
      push({ title: "Affectation impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Brigades affectées</CardTitle>
        <CardDescription>Seuls les enquêteurs affectés peuvent synchroniser des formulaires pour cette campagne.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {assigned.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun enquêteur affecté.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {assigned.map((s) => (
              <li key={s.id} className="py-2">
                <span className="font-medium text-foreground">{s.fullName}</span> <span className="text-muted-foreground">({s.email})</span>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-border pt-4">
          <Button onClick={() => setOpen(true)} data-testid="surveyor-open">
            <UserPlus className="h-4 w-4" /> Affecter un enquêteur
          </Button>
        </div>
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          locked={busy}
          size="sm"
          title="Affecter un enquêteur de brigade"
          description="Il pourra synchroniser des formulaires pour cette campagne."
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy} className="text-muted-foreground">
                Annuler
              </Button>
              <Button onClick={assign} loading={busy} disabled={!surveyorId}>
                <UserPlus className="h-4 w-4" /> Affecter
              </Button>
            </>
          }
        >
          <Label htmlFor="surveyor">Enquêteur de brigade</Label>
          <Select id="surveyor" value={surveyorId} onChange={(e) => setSurveyorId(e.target.value)}>
            <option value="">Choisir…</option>
            {available.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName} ({u.email})
              </option>
            ))}
          </Select>
          {candidates.isLoading && <HelpText>Chargement des comptes…</HelpText>}
          <AnnexError query={candidates} message="La liste des enquêteurs n'a pas pu être chargée." />
          {!candidates.isLoading && !candidates.isError && available.length === 0 && <HelpText>Aucun enquêteur disponible à affecter.</HelpText>}
          <HelpText>Comptes ayant le rôle « Enquêteur de brigade » (Administration › Utilisateurs).</HelpText>
        </Modal>
      </CardContent>
    </Card>
  );
}
