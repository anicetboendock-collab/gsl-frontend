"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Gavel, UserCheck } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import {
  BeneficialOwnersCard,
  DecisionsTable,
  EntityProfileCard,
  EvaluationsTable,
  RseCard,
  StartEvaluation,
} from "@/components/arbitrage/entity-panels";
import { errorMessage, useEntity } from "@/components/arbitrage/queries";
import { FormDialog } from "@/components/arbitrage/form-dialog";
import { ReasonForm } from "@/components/arbitrage/reason-form";
import { currentPeriod, type Decision, type GridCode } from "@/lib/arbitrage";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

const BASE = "/tableau-de-bord/regulateur";

export default function RegulateurEntitePage() {
  const { id } = useParams<{ id: string }>();
  const { data: entity, isLoading, error, refetch } = useEntity(id);
  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!entity && error && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!entity) return <EmptyState title="Entité introuvable" description={error ? errorMessage(error) : undefined} />;

  const grids: GridCode[] = entity.kind === "PRINCIPAL" ? ["IIAC", "PCL", "SIC"] : ["IIAC", "IVP", "SIC"];

  return (
    <div className="space-y-8">
      <div>
        <Link href={`${BASE}/entites`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
          <ArrowLeft className="h-4 w-4" /> Entités
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-bold text-foreground">{entity.name}</h1>
          <Link href={`${BASE}/auditeurs?entite=${entity.id}`}>
            <Button variant="outline">
              <UserCheck className="h-4 w-4" /> Inviter un auditeur
            </Button>
          </Link>
        </div>
      </div>

      <EntityProfileCard entity={entity} />

      {entity.isBlocked && <UnblockCard entityId={entity.id} reason={entity.blockedReason} />}

      <Card>
        <CardHeader>
          <CardTitle>Évaluations</CardTitle>
          <CardDescription>
            Les comptes habilités administrent l&apos;IIAC (jamais l&apos;entité évaluée) et valide les grilles soumises. L&apos;IAC est calculé
            depuis une campagne de collecte recevable (Administration › Campagnes IAC).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <StartEvaluation entityId={entity.id} grids={grids} hrefFor={(e) => `${BASE}/evaluations/${e}`} disabled={entity.isBlocked} />
          <EvaluationsTable evaluations={entity.evaluations} hrefFor={(e) => `${BASE}/evaluations/${e}`} />
        </CardContent>
      </Card>

      {entity.kind === "PRINCIPAL" && (
        <Card>
          <CardHeader>
            <CardTitle>Décision LSO</CardTitle>
            <CardDescription>
              Requiert des évaluations IIAC et PCL validées pour la période, et un IAC validé (sauf disqualification du PCL).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <RenderDecision entityId={entity.id} />
            <DecisionsTable decisions={entity.decisions} hrefFor={(d) => `${BASE}/decisions/${d}`} />
          </CardContent>
        </Card>
      )}

      {entity.kind === "PRINCIPAL" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <BeneficialOwnersCard entity={entity} canEdit />
          <RseCard entity={entity} canEdit />
        </div>
      )}
    </div>
  );
}

function RenderDecision({ entityId }: { entityId: string }) {
  const { push } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState(currentPeriod());
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function render() {
    if (period.trim().length < 4) {
      setError("Période requise (4 caractères au moins).");
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      const res = await apiClient.post<Decision>(`/arbitrage/entites/${entityId}/decisions`, { period });
      push({ title: "Décision rendue", description: "L'attestation PDF est en cours de génération.", variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["arbitrage"] });
      setOpen(false);
      if (res.data) router.push(`${BASE}/decisions/${res.data.id}`);
    } catch (error) {
      push({ title: "Décision impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Gavel className="h-4 w-4" /> Rendre la décision
      </Button>
      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Rendre la décision LSO"
        description="Calculée par le moteur à partir des évaluations validées de la période. La décision reste interne : aucune publication avant le 30 juin 2028."
        icon={<Gavel />}
        submitLabel="Confirmer la décision"
        submitting={busy}
        onSubmit={render}
      >
        <div className="max-w-40">
          <Label htmlFor="decision-period">Période</Label>
          <Input
            id="decision-period"
            value={period}
            aria-invalid={error ? true : undefined}
            onChange={(e) => setPeriod(e.target.value)}
          />
          <FieldError message={error} />
        </div>
      </FormDialog>
    </>
  );
}

/** Levee motivee du blocage pose par le disjoncteur d'integrite (decision du regulateur, journalisee). */
function UnblockCard({ entityId, reason }: { entityId: string; reason: string }) {
  const { push } = useToast();
  const queryClient = useQueryClient();

  async function unblock(motive: string) {
    try {
      await apiClient.post(`/arbitrage/entites/${entityId}/debloquer`, { reason: motive });
      push({ title: "Entité débloquée", description: "Le motif est conservé dans le journal d'audit.", variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["arbitrage"] });
    } catch (error) {
      push({ title: "Déblocage impossible", description: errorMessage(error), variant: "error" });
      throw error;
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Entité bloquée</CardTitle>
        <CardDescription>
          {reason || "Disjoncteur d'intégrité."} Aucune nouvelle évaluation n&apos;est possible tant que le blocage est maintenu.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ReasonForm
          trigger="Débloquer l'entité"
          title="Débloquer l'entité"
          label="Motif du déblocage"
          help="Par exemple : nouvel IIAC validé après audit forensic. 10 caractères au moins, conservé au journal d'audit."
          submitLabel="Confirmer le déblocage"
          onSubmit={unblock}
        />
      </CardContent>
    </Card>
  );
}
