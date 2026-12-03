"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ShieldCheck } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

interface AccessStatus {
  problemId: string;
  isAnonymous: boolean;
  eligible: boolean;
  capacity: "SUPERVISOR" | "RESEARCH_CENTER" | null;
  undertaking: { version: string; title: string; text: string; acceptedAt: string | null };
}

interface RevealedIdentity {
  capacity: string;
  accessedAt: string;
  company: { name: string; rccm: string | null; sector: string | null; address: string | null; website: string | null };
}

/**
 * Identite d'une entreprise ayant publie un verrou anonyme (charte de confidentialite §2 a §4) :
 * reservee a l'encadreur et au centre de recherche d'un candidat retenu, apres signature d'un
 * engagement de confidentialite ; chaque consultation est nominative et enregistree.
 */
export function IdentityAccessPanel({ problemId }: { problemId: string }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const key = ["problematique", problemId, "acces-identite"];
  const { data: status, isError, error, refetch } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<AccessStatus>(`/problematiques/${problemId}/acces-identite`)).data ?? null,
  });
  const [signatureName, setSignatureName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [identity, setIdentity] = useState<RevealedIdentity | null>(null);

  if (isError && !status && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!status || !status.isAnonymous) return null;

  async function sign(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await apiClient.post(`/problematiques/${problemId}/acces-identite/engagement`, { signatureName: signatureName.trim(), accept: true });
      void queryClient.invalidateQueries({ queryKey: key });
      push({ title: "Engagement signé", variant: "success" });
    } catch (error) {
      push({ title: "Signature impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function reveal() {
    setBusy(true);
    try {
      const res = await apiClient.post<RevealedIdentity>(`/problematiques/${problemId}/acces-identite/consulter`);
      setIdentity(res.data ?? null);
    } catch (error) {
      push({ title: "Consultation impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-testid="identity-access">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4 text-primary" />
          Entreprise confidentielle
        </CardTitle>
        <CardDescription>
          L&apos;entreprise a publié ce verrou sans son nom. Son identité n&apos;est communiquée qu&apos;aux personnes qui en ont besoin
          pour traiter le verrou, sous engagement de confidentialité ; chaque consultation est enregistrée.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!status.eligible ? (
          <p className="text-sm text-muted-foreground">
            L&apos;identité est communiquée à l&apos;encadreur et au centre de recherche une fois le candidat retenu par le Programme.
          </p>
        ) : identity ? (
          <dl className="grid gap-3 sm:grid-cols-2" data-testid="identity-revealed">
            <div className="min-w-0 sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Entreprise</dt>
              <dd className="mt-1 flex items-center gap-1.5 break-words text-sm font-medium text-foreground">
                <Building2 className="h-4 w-4 shrink-0" />
                {identity.company.name}
              </dd>
            </div>
            {identity.company.rccm && (
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">RCCM</dt>
                <dd className="mt-1 break-words text-sm text-foreground">{identity.company.rccm}</dd>
              </div>
            )}
            {identity.company.sector && (
              <div className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Secteur</dt>
                <dd className="mt-1 break-words text-sm text-foreground">{identity.company.sector}</dd>
              </div>
            )}
            {identity.company.address && (
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Adresse</dt>
                <dd className="mt-1 break-words text-sm text-foreground">{identity.company.address}</dd>
              </div>
            )}
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Consultation enregistrée le {new Date(identity.accessedAt).toLocaleString("fr-FR")}.
            </p>
          </dl>
        ) : status.undertaking.acceptedAt ? (
          <Button variant="outline" onClick={() => void reveal()} loading={busy}>
            Consulter l&apos;identité de l&apos;entreprise
          </Button>
        ) : (
          <form onSubmit={sign} className="space-y-4" noValidate>
            <div>
              <p className="text-sm font-medium text-foreground">{status.undertaking.title}</p>
              <div
                className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-border bg-surface-muted/50 p-3 text-sm text-foreground"
                tabIndex={0}
                aria-label="Texte de l'engagement de confidentialité"
              >
                {status.undertaking.text}
              </div>
            </div>
            <div>
              <Label htmlFor="undertakingName">Nom complet</Label>
              <Input id="undertakingName" autoComplete="name" value={signatureName} onChange={(e) => setSignatureName(e.target.value)} />
              <HelpText>La saisie de votre nom vaut signature de l&apos;engagement.</HelpText>
            </div>
            <label className="flex items-start gap-2 text-sm text-foreground" htmlFor="undertakingAccept">
              <input
                id="undertakingAccept"
                type="checkbox"
                className="mt-1 h-4 w-4 shrink-0 accent-primary"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
              />
              <span>Je m&apos;engage à respecter la confidentialité de l&apos;identité de l&apos;entreprise.</span>
            </label>
            <Button type="submit" loading={busy} disabled={!agreed || signatureName.trim().length < 2}>
              Signer l&apos;engagement
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
