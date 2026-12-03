"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { BINOME_STEP_LABELS, type Binome, type BinomeListItem } from "@/lib/coresearch";
import { formatDateTime } from "@/lib/technologies";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { PageHeading } from "@/components/technologies/shared";
import { BinomeReadOnly, BinomeStatusBadge, BinomeStepper } from "@/components/technologies/coresearch-shared";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * « Mon binôme Co-Research » : page commune au détenteur (`/detenteur/binome`) et au membre congolais
 * (`/etudiant/binome`, `/chercheur/binome`). Lecture seule : le Guichet international pilote le parcours.
 */
export function MyBinomePage({ audience }: { audience: "holder" | "candidate" }) {
  const { data: list, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["co-research", "binomes"],
    queryFn: async () => (await apiClient.get<BinomeListItem[]>("/co-research/binomes")).data ?? [],
  });
  const [selected, setSelected] = useState<string | null>(null);
  const rows = list ?? [];
  const currentId = selected ?? rows.find((b) => b.status === "ACTIVE")?.id ?? rows[0]?.id ?? null;

  return (
    <div className="min-w-0 space-y-6">
      <PageHeading
        title="Mon binôme Co-Research"
        description={
          audience === "holder"
            ? "Binôme d'innovation du Guichet international : vous êtes associé à un jeune chercheur ou diplômé congolais pour co-créer une MPME technologique de droit congolais."
            : "Binôme d'innovation du Guichet international : vous êtes associé à un chercheur étranger détenteur d'une technologie pour co-créer une MPME technologique de droit congolais."
        }
      />
      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : isError && !list ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Aucun binôme pour le moment"
          description="Le Guichet international constitue les binômes à partir des technologies appariées aux verrous des industriels. Vous serez notifié si vous êtes retenu."
        />
      ) : (
        <>
          {rows.length > 1 && (
            <nav aria-label="Mes binômes" className="flex flex-wrap gap-2">
              {rows.map((b) => (
                <Button key={b.id} variant={b.id === currentId ? "primary" : "outline"} size="sm" onClick={() => setSelected(b.id)} aria-pressed={b.id === currentId}>
                  {b.reference}
                </Button>
              ))}
            </nav>
          )}
          {currentId && <BinomeDetail id={currentId} />}
        </>
      )}
    </div>
  );
}

function BinomeDetail({ id }: { id: string }) {
  const { data: binome, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["co-research", "binome", id],
    queryFn: async () => (await apiClient.get<Binome>(`/co-research/binomes/${id}`)).data ?? null,
  });
  if (isError && !binome) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (isLoading || !binome) return <Skeleton className="h-64 w-full" />;
  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-mono text-xs font-semibold text-kicker">{binome.reference}</p>
        <BinomeStatusBadge status={binome.status} />
        <span className="text-sm text-muted-foreground">Étape en cours : {BINOME_STEP_LABELS[binome.step] ?? binome.step}</span>
      </div>
      <BinomeStepper step={binome.step} status={binome.status} />
      {binome.confidentialityRequired ? <ConfidentialityForm binome={binome} /> : <BinomeReadOnly binome={binome} />}
    </div>
  );
}

function ConfidentialityForm({ binome }: { binome: Binome }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);

  async function sign(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await apiClient.post(`/co-research/binomes/${binome.id}/confidentialite`, { signatureName: name, accept: true });
      push({ title: "Engagement signé", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["co-research"] });
    } catch (error) {
      push({ title: "Signature impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-testid="binome-confidentiality">
      <CardContent className="space-y-4 p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
            <Lock className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-foreground">Engagement de confidentialité</h2>
            <p className="text-sm text-muted-foreground">
              La technologie et son détenteur vous sont présentés une fois cet engagement signé.
            </p>
          </div>
        </div>
        <p className="whitespace-pre-wrap rounded-lg border border-border bg-surface-muted/50 p-4 text-sm text-foreground">{binome.confidentialityText}</p>
        <form onSubmit={sign} className="space-y-4" noValidate>
          <div className="max-w-md">
            <Label htmlFor="binome-signature">Nom complet (vaut signature)</Label>
            <Input id="binome-signature" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </div>
          <label className="flex items-start gap-2 text-sm text-foreground">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            <span>J&apos;ai lu cet engagement et je l&apos;accepte.</span>
          </label>
          <Button type="submit" loading={busy} disabled={!accepted || name.trim().length < 2}>
            Signer l&apos;engagement
          </Button>
        </form>
        {binome.candidateConfidentialityAt && <p className="text-xs text-muted-foreground">Signé le {formatDateTime(binome.candidateConfidentialityAt)}</p>}
      </CardContent>
    </Card>
  );
}
