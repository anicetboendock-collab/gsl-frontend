"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileDown, Search } from "lucide-react";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { REGISTRY_NAME, formatDateTime, type Consultation } from "@/lib/ownership-registry";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { MfaSetupRequired } from "@/components/internal/mfa-gate";
import { DeclarationReadView } from "./declaration-view";
import { ErrorNote, PrivateToolNote, RegistryGate, Section, downloadFile } from "./shared";
import { LoadError, isRefusal } from "@/components/admin-programme/kit";

/**
 * Consultation contrôlée par un donneur d'ordres partenaire (Partie F §8 ; Art. 19) : un marché ou un référencement
 * identifié, l'engagement de confidentialité à chaque nouvelle version, l'information de la MPME, la lecture seule,
 * l'export PDF en filigrane d'une seule MPME à la fois.
 */
export function ConsultationHome({ base }: { base: string }) {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-heading">Propriété réelle des fournisseurs</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Consultez, pour un marché ou un référencement identifié, la déclaration des bénéficiaires effectifs d&apos;une MPME au {REGISTRY_NAME}. L&apos;entreprise est informée de chaque consultation.
        </p>
      </header>
      <RegistryGate>
        <ConsultationMfaGate>
          <ConsultationSearch base={base} />
          <MyConsultations base={base} />
        </ConsultationMfaGate>
      </RegistryGate>
      <PrivateToolNote />
    </div>
  );
}

const consultationsQuery = {
  queryKey: ["propriete-reelle", "consultations"],
  queryFn: async () => (await apiClient.get<{ results: Consultation[] }>("/propriete-reelle/consultations")).data!.results,
};

/**
 * La consultation exige la double authentification (Partie F §8 ; l'API répond 403 MFA_REQUIRED) : tant qu'elle
 * n'est pas activée, l'espace affiche l'écran d'activation commun de la plateforme (POST /auth/mfa/setup puis
 * /auth/mfa/verify). L'activation invalide les requêtes : la liste est relue et la consultation s'ouvre.
 */
function ConsultationMfaGate({ children }: { children: ReactNode }) {
  const list = useQuery({ ...consultationsQuery, retry: false });
  if (list.error instanceof ApiClientError && list.error.code === "MFA_REQUIRED") {
    return (
      <MfaSetupRequired
        description={
          <>
            La consultation des déclarations du Registre est réservée aux comptes protégés par la double authentification. Activez-la
            pour continuer ; elle vous sera demandée à chaque connexion.
          </>
        }
      />
    );
  }
  if (list.isLoading) return <Skeleton className="h-40 w-full" />;
  return <>{children}</>;
}

function ConsultationSearch({ base }: { base: string }) {
  const router = useRouter();
  const { push } = useToast();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [selected, setSelected] = useState<{ id: string; name: string } | null>(null);
  const [market, setMarket] = useState("");
  const [motive, setMotive] = useState("");
  const results = useQuery({
    queryKey: ["propriete-reelle", "recherche", term],
    queryFn: async () => (await apiClient.get<{ results: { id: string; name: string; rccm: string; status: string; isExample: boolean }[] }>(`/propriete-reelle/consultations/entreprises?q=${encodeURIComponent(term)}`)).data!.results,
    enabled: term.length >= 3,
  });
  return (
    <Section title="Demander une consultation">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setTerm(q.trim());
        }}
      >
        <div className="min-w-[16rem] flex-1">
          <Label htmlFor="do-search">Dénomination, RCCM ou n° de dossier</Label>
          <Input id="do-search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button type="submit" variant="outline">
          <Search className="h-4 w-4" aria-hidden /> Rechercher
        </Button>
      </form>
      {results.error ? <ErrorNote error={results.error} onRetry={() => void results.refetch()} /> : null}
      {results.data && (
        <ul className="divide-y divide-border text-sm">
          {results.data.length === 0 && <li className="py-2 text-muted-foreground">Aucune MPME décidée ne correspond.</li>}
          {results.data.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {r.name} · {r.rccm} <Badge tone="muted">{r.status}</Badge> {r.isExample && <Badge tone="muted">EXEMPLE</Badge>}
              </span>
              <Button size="sm" variant={selected?.id === r.id ? "primary" : "outline"} onClick={() => setSelected(r)}>
                Choisir
              </Button>
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <form
          className="space-y-3 rounded-xl border border-border p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const c = (await apiClient.post<Consultation>("/propriete-reelle/consultations", { companyId: selected.id, marketReference: market, motive })).data!;
              router.push(`${base}/${c.id}`);
            } catch (error) {
              push({ title: "Demande refusée", description: errorMessage(error), variant: "error" });
            }
          }}
        >
          <p className="text-sm font-semibold">{selected.name}</p>
          <div>
            <Label htmlFor="do-market">Marché ou référencement concerné (n°)</Label>
            <Input id="do-market" required value={market} onChange={(e) => setMarket(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="do-motive">Motif de la consultation</Label>
            <Textarea id="do-motive" required value={motive} onChange={(e) => setMotive(e.target.value)} />
          </div>
          <Button type="submit">Demander la consultation</Button>
        </form>
      )}
    </Section>
  );
}

function MyConsultations({ base }: { base: string }) {
  const { data, isError, error, refetch } = useQuery(consultationsQuery);
  if (isError && !data && !isRefusal(error)) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data?.length) return null;
  return (
    <Section title="Mes consultations">
      <ul className="divide-y divide-border text-sm">
        {data.map((c) => (
          <li key={c.id} className="flex flex-wrap justify-between gap-2 py-2">
            <span>
              {c.company.name} · marché {c.marketReference} · {formatDateTime(c.createdAt)}
            </span>
            <Link className="text-primary-700 hover:underline" href={`${base}/${c.id}`}>
              Ouvrir
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function ConsultationPage({ id, base }: { id: string; base: string }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [accepted, setAccepted] = useState(false);
  const list = useQuery(consultationsQuery);
  const meta = list.data?.find((c) => c.id === id);
  const view = useQuery({
    queryKey: ["propriete-reelle", "consultation", id],
    queryFn: async () => (await apiClient.get<Consultation>(`/propriete-reelle/consultations/${id}`)).data!,
    enabled: !!meta?.engaged,
    retry: false,
  });
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-heading">Consultation contrôlée</h1>
        <Link href={base} className="text-sm text-primary-700 hover:underline">
          Retour
        </Link>
      </header>
      <RegistryGate>
        <ConsultationMfaGate>
          {list.isError && !list.data ? (
            <LoadError error={list.error} onRetry={() => void list.refetch()} />
          ) : !meta ? (
            <Skeleton className="h-40 w-full" />
          ) : !meta.engaged && meta.engagementText ? (
            <Section title="Engagement de confidentialité" description={`Version ${meta.engagementText.version}${meta.engagementText.provisional ? " (texte provisoire)" : ""}. Rien n'est affiché avant votre acceptation.`}>
              <blockquote className="whitespace-pre-line rounded-lg bg-surface-muted/60 p-4 text-sm">{meta.engagementText.body}</blockquote>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                J&apos;accepte cet engagement au nom de mon organisation ({meta.organisation}).
              </label>
              <Button
                disabled={!accepted}
                onClick={async () => {
                  try {
                    await apiClient.post(`/propriete-reelle/consultations/${id}/engagement`, { textId: meta.engagementText!.id, accepted: true });
                    await queryClient.invalidateQueries({ queryKey: ["propriete-reelle", "consultations"] });
                  } catch (e) {
                    push({ title: "Engagement non enregistré", description: errorMessage(e), variant: "error" });
                  }
                }}
              >
                Accepter et consulter
              </Button>
            </Section>
          ) : view.isLoading ? (
            <Skeleton className="h-96 w-full" />
          ) : view.error ? (
            <ErrorNote error={view.error instanceof ApiClientError ? view.error : new Error("Consultation impossible.")} onRetry={() => void view.refetch()} />
          ) : view.data?.declaration ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {view.data.company.name} · marché {view.data.marketReference}. Lecture seule ; l&apos;entreprise a été informée de votre consultation.
              </p>
              <Button variant="outline" onClick={() => downloadFile(`/propriete-reelle/consultations/${id}/pdf`, "consultation.pdf").catch((e) => push({ title: "Export impossible", description: errorMessage(e), variant: "error" }))}>
                <FileDown className="h-4 w-4" aria-hidden /> Export PDF (filigrane « Confidentiel : usage limité au marché n° {view.data.marketReference} »)
              </Button>
              <DeclarationReadView detail={view.data.declaration} viewer="PRINCIPAL" />
            </div>
          ) : null}
        </ConsultationMfaGate>
      </RegistryGate>
    </div>
  );
}
