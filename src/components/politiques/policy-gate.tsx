"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface PolicyStatus {
  required: boolean;
  engagementText: string;
  policies: { code: string; version: string; title: string; href: string; acceptedAt: string | null }[];
}

/**
 * Comptes existants (dossier v7.5, p. 162) : à la connexion suivante, écran d'acceptation obligatoire de la
 * Politique anticorruption (GCL-POL-COR-2026-05) et de la Politique de tolérance zéro (GCL-POL-ETH-2026-02).
 * Les nouveaux comptes les acceptent en ligne à l'inscription.
 */
export function PolicyGate({ children }: { children: ReactNode }) {
  const query = useQuery({
    queryKey: ["policy-status"],
    queryFn: async () => (await apiClient.get<PolicyStatus>("/politiques/acceptation")).data ?? null,
    staleTime: 5 * 60_000,
  });
  if (query.isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }
  if (query.data?.required) return <PolicyAcceptance status={query.data} />;
  return <>{children}</>;
}

function PolicyAcceptance({ status }: { status: PolicyStatus }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [accept, setAccept] = useState(false);
  const [adult, setAdult] = useState(false);
  const mutation = useMutation({
    mutationFn: async () => (await apiClient.post<PolicyStatus>("/politiques/acceptation", { accept, certifyAdult: adult })).data,
    onSuccess: (data) => queryClient.setQueryData(["policy-status"], data),
    onError: (error) => push({ title: "Acceptation impossible", description: errorMessage(error), variant: "error" }),
  });
  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" /> Politiques du Programme à accepter
        </CardTitle>
        <CardDescription>
          Chaque utilisateur de 18 ans ou plus accepte en ligne ces deux politiques avant de poursuivre. Votre acceptation est horodatée.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <ul className="space-y-2">
          {status.policies.map((p) => (
            <li key={p.code}>
              <a href={p.href} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
                {p.title} ({p.code})
              </a>
            </li>
          ))}
        </ul>
        <label className="flex items-start gap-2" htmlFor="policy-accept">
          <input id="policy-accept" type="checkbox" className="mt-1 accent-primary" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
          <span>J&apos;ai lu et j&apos;accepte la Politique anticorruption et la Politique de tolérance zéro, et je signe en ligne l&apos;acte d&apos;engagement individuel.</span>
        </label>
        <label className="flex items-start gap-2" htmlFor="policy-adult">
          <input id="policy-adult" type="checkbox" className="mt-1 accent-primary" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
          <span>Je certifie avoir 18 ans révolus.</span>
        </label>
        <Button disabled={!accept || !adult} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          J&apos;accepte et je continue
        </Button>
      </CardContent>
    </Card>
  );
}
