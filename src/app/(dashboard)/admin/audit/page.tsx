"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, Label } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { auditActionLabel, auditResourceLabel, checkHashChain, shortHash, shortId } from "@/lib/audit-display";

interface AuditLog {
  id: string;
  userId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  ipAddress: string | null;
  createdAt: string;
  user: { fullName: string; email: string } | null;
  /** Facultatifs : affichés seulement si l'API les renvoie. */
  hash?: string | null;
  previousHash?: string | null;
}

interface AuditListResponse {
  data?: AuditLog[];
  page?: number;
  pageSize?: number;
  total?: number;
}

const PAGE_SIZE = 20;

export default function AdminAuditPage() {
  const [page, setPage] = useState(1);
  const [resourceType, setResourceType] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "audit", page, resourceType],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (resourceType) params.set("resourceType", resourceType);
      const res = (await apiClient.get<AuditLog[]>(`/admin/audit?${params.toString()}`)) as AuditListResponse;
      return res;
    },
  });

  // Echantillon distinct, non filtre, pour peupler les options du filtre sans
  // deviner une liste de types de ressources qui pourrait etre incorrecte.
  const { data: sample } = useQuery({
    queryKey: ["admin", "audit", "resource-types-sample"],
    queryFn: async () => {
      const res = (await apiClient.get<AuditLog[]>(`/admin/audit?page=1&pageSize=100`)) as AuditListResponse;
      return res.data ?? [];
    },
  });

  const resourceTypeOptions = useMemo(() => {
    const set = new Set((sample ?? []).map((entry) => entry.resourceType).filter(Boolean));
    return Array.from(set).sort();
  }, [sample]);

  const entries = data?.data ?? [];
  const total = data?.total ?? 0;
  const pageSize = data?.pageSize ?? PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const chain = checkHashChain(entries);
  const showHash = chain.state !== "none";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Journal d&apos;audit</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Historique des actions effectuées sur la plateforme, à des fins de traçabilité.
        </p>
      </div>

      <Card>
        <div className="grid gap-4 p-5 sm:max-w-xs">
          <div>
            <Label htmlFor="filter-resource-type">Type de ressource</Label>
            <Select
              id="filter-resource-type"
              value={resourceType}
              onChange={(e) => {
                setResourceType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tous les types</option>
              {resourceTypeOptions.map((type) => (
                <option key={type} value={type}>
                  {auditResourceLabel(type)}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {isError ? (
        <EmptyState
          title="Journal indisponible"
          description="Le journal d'audit n'a pas pu être chargé. Aucune donnée n'a été modifiée."
          action={
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Réessayer
            </Button>
          }
        />
      ) : isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          title="Aucune entrée d'audit"
          description={resourceType ? "Aucune action enregistrée pour ce type de ressource." : "Aucune action n'a encore été enregistrée."}
        />
      ) : (
        <>
          <p className="text-xs text-muted-foreground" data-testid="audit-integrity" role="status">
            {chain.state === "none" &&
              "Empreintes d'intégrité : non fournies par l'API pour le moment ; le contrôle d'intégrité du journal n'est donc pas affiché."}
            {chain.state === "partial" && "Empreintes d'intégrité : fournies pour une partie seulement des entrées ; contrôle de continuité impossible."}
            {chain.state === "ok" &&
              `Continuité des empreintes de cette page : conforme (${chain.checked} liaison(s) contrôlée(s)). Contrôle local à la page, il ne remplace pas la vérification du serveur.`}
            {chain.state === "broken" &&
              `Continuité des empreintes de cette page : ${chain.brokenIds.length} rupture(s) détectée(s), signalées ci-dessous. À faire vérifier par l'équipe technique.`}
          </p>
          <Card>
            <div className="overflow-x-auto max-sm:px-4">
              <table className="w-full min-w-[820px] text-left text-sm table-stack">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-5 py-3 font-medium">Horodatage</th>
                    <th className="px-5 py-3 font-medium">Utilisateur</th>
                    <th className="px-5 py-3 font-medium">Action</th>
                    <th className="px-5 py-3 font-medium">Ressource</th>
                    <th className="px-5 py-3 font-medium">Adresse IP</th>
                    {showHash && <th className="px-5 py-3 font-medium">Empreinte</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {entries.map((entry) => (
                    <tr key={entry.id} className="transition-colors hover:bg-surface-muted/60">
                      <td data-label="Horodatage" className="px-5 py-4 whitespace-nowrap text-muted-foreground">
                        {new Date(entry.createdAt).toLocaleString("fr-FR", { timeZone: "Africa/Kinshasa" })}
                      </td>
                      <td data-label="Utilisateur" className="px-5 py-4">
                        {entry.user ? (
                          <div className="min-w-0 break-words">
                            <p className="font-medium text-foreground">{entry.user.fullName}</p>
                            <p className="text-xs text-muted-foreground">{entry.user.email}</p>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">Système</span>
                        )}
                      </td>
                      <td data-primary className="px-5 py-4 text-foreground">
                        <p className="font-medium" title={entry.action}>{auditActionLabel(entry.action)}</p>
                        <p className="font-mono text-xs text-muted-foreground">{entry.action}</p>
                      </td>
                      <td data-label="Ressource" className="px-5 py-4 text-muted-foreground">
                        <span title={entry.resourceType}>
                          {auditResourceLabel(entry.resourceType)}
                          {entry.resourceId && (
                            <span className="ml-1 font-mono text-xs" title={entry.resourceId}>#{shortId(entry.resourceId)}</span>
                          )}
                        </span>
                      </td>
                      <td data-label="Adresse IP" className="px-5 py-4 text-muted-foreground">{entry.ipAddress ?? "-"}</td>
                      {showHash && (
                        <td data-label="Empreinte" className="px-5 py-4 font-mono text-xs text-muted-foreground" title={entry.hash ?? undefined}>
                          {shortHash(entry.hash)}
                          {chain.brokenIds.includes(entry.id) && <span className="ml-2 font-sans font-semibold text-danger">rupture</span>}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Page {page} sur {totalPages} · {total} entrée(s)
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Précédent
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Suivant
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
