"use client";

import { Fragment, Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, PlusCircle } from "lucide-react";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select, Label } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { ROLE_LABELS, ROLE_OPTIONS as SHARED_ROLE_OPTIONS, USER_STATUS_LABELS } from "@/lib/status-labels";
import type { SessionRole } from "@/hooks/use-session";
import { LoadError, AnnexError } from "@/components/admin-programme/kit";

type RoleValue = SessionRole["role"];

interface User {
  id: string;
  email: string;
  fullName: string;
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
  roles: { role: RoleValue; guichetId: string | null }[];
}

interface Guichet {
  id: string;
  name: string;
  code: string;
}

const ROLE_OPTIONS: { value: RoleValue; label: string }[] = [...SHARED_ROLE_OPTIONS];

const STATUS_ACTIONS: { value: "ACTIVE" | "LOCKED" | "DISABLED"; label: string }[] = [
  { value: "ACTIVE", label: "Activer" },
  { value: "LOCKED", label: "Verrouiller" },
  { value: "DISABLED", label: "Désactiver" },
];

export default function AdminUtilisateursPage() {
  return (
    <Suspense>
      <AdminUtilisateurs />
    </Suspense>
  );
}

/** `?search=` : lien direct vers un compte (ex. depuis /admin/institutions). */
function AdminUtilisateurs() {
  const initialSearch = useSearchParams().get("search") ?? "";
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState(initialSearch);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [newRole, setNewRole] = useState<RoleValue>("STUDENT");
  const [newGuichetId, setNewGuichetId] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: users, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin", "users", roleFilter, statusFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (search) params.set("search", search);
      const qs = params.toString();
      const res = await apiClient.get<User[]>(`/admin/users${qs ? `?${qs}` : ""}`);
      return res.data ?? [];
    },
  });

  const guichetsQuery = useQuery({
    queryKey: ["admin", "guichets", "picker"],
    queryFn: async () => {
      const res = await apiClient.get<Guichet[]>("/guichets");
      return res.data ?? [];
    },
  });
  const guichets = guichetsQuery.data;

  function refetchUsers() {
    queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
  }

  async function changeStatus(userId: string, status: "ACTIVE" | "LOCKED" | "DISABLED") {
    setBusy(true);
    try {
      await apiClient.post(`/admin/users/${userId}/status`, { status });
      push({ title: "Statut mis à jour", variant: "success" });
      refetchUsers();
    } catch (error) {
      if (error instanceof ApiClientError) {
        push({ title: "Action impossible", description: error.message, variant: "error" });
      }
    } finally {
      setBusy(false);
    }
  }

  async function addRole(userId: string) {
    setBusy(true);
    try {
      await apiClient.post(`/admin/users/${userId}/roles`, {
        role: newRole,
        guichetId: newGuichetId || undefined,
      });
      push({ title: "Rôle ajouté", variant: "success" });
      refetchUsers();
      setNewGuichetId("");
    } catch (error) {
      if (error instanceof ApiClientError) {
        push({ title: "Ajout impossible", description: error.message, variant: "error" });
      }
    } finally {
      setBusy(false);
    }
  }

  const list = users ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Utilisateurs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Gérez les comptes, statuts et rôles des utilisateurs de la plateforme.
        </p>
      </div>

      <Card>
        <div className="grid gap-4 p-5 sm:grid-cols-3">
          <div>
            <Label htmlFor="filter-role">Rôle</Label>
            <Select id="filter-role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="">Tous les rôles</option>
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="filter-status">Statut</Label>
            <Select id="filter-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">Tous les statuts</option>
              {Object.entries(USER_STATUS_LABELS).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="filter-search">Recherche</Label>
            <Input
              id="filter-search"
              placeholder="Nom ou email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </Card>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : isError && !users ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : list.length === 0 ? (
        <EmptyState title="Aucun utilisateur trouvé" description="Ajustez les filtres pour élargir la recherche." />
      ) : (
        <Card>
          <div className="overflow-x-auto max-sm:px-4">
            <table className="w-full min-w-[820px] text-left text-sm table-stack">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Utilisateur</th>
                  <th className="px-5 py-3 font-medium">Rôles</th>
                  <th className="px-5 py-3 font-medium">Statut</th>
                  <th className="px-5 py-3 font-medium">Inscrit le</th>
                  <th className="px-5 py-3 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {list.map((user) => {
                  const status = USER_STATUS_LABELS[user.status] ?? {
                    label: user.status,
                    tone: "default" as const,
                  };
                  const isExpanded = expandedId === user.id;
                  return (
                    <Fragment key={user.id}>
                      <tr className="transition-colors hover:bg-surface-muted/60">
                        <td data-primary className="px-5 py-4">
                          <p className="font-medium text-foreground">{user.fullName}</p>
                          <p className="text-xs text-muted-foreground">{user.email}</p>
                        </td>
                        <td data-label="Rôles" className="px-5 py-4">
                          <div className="flex flex-wrap gap-1.5 max-sm:justify-end">
                            {user.roles.length === 0 ? (
                              <span className="text-xs text-muted-foreground">-</span>
                            ) : (
                              user.roles.map((r, idx) => (
                                <Badge key={`${r.role}-${r.guichetId ?? "none"}-${idx}`} tone="default">
                                  {ROLE_LABELS[r.role] ?? r.role}
                                </Badge>
                              ))
                            )}
                          </div>
                        </td>
                        <td data-label="Statut" className="px-5 py-4">
                          <Badge tone={status.tone}>{status.label}</Badge>
                        </td>
                        <td data-label="Inscrit le" className="px-5 py-4 text-muted-foreground">
                          {new Date(user.createdAt).toLocaleDateString("fr-FR")}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setExpandedId(isExpanded ? null : user.id)}
                          >
                            Gérer
                            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </Button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td data-primary colSpan={5} className="bg-surface-muted/40 px-5 py-5">
                            <div className="grid gap-6 sm:grid-cols-2">
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                  Changer le statut
                                </p>
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {STATUS_ACTIONS.map((action) => (
                                    <Button
                                      key={action.value}
                                      size="sm"
                                      variant="outline"
                                      disabled={busy || user.status === action.value}
                                      onClick={() => changeStatus(user.id, action.value)}
                                    >
                                      {action.label}
                                    </Button>
                                  ))}
                                </div>
                              </div>

                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                  Ajouter un rôle
                                </p>
                                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                                  <Select
                                    value={newRole}
                                    onChange={(e) => setNewRole(e.target.value as RoleValue)}
                                    className="sm:max-w-[160px]"
                                  >
                                    {ROLE_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </Select>
                                  <Select
                                    value={newGuichetId}
                                    onChange={(e) => setNewGuichetId(e.target.value)}
                                    className="sm:max-w-[200px]"
                                  >
                                    <option value="">Aucun guichet</option>
                                    {(guichets ?? []).map((g) => (
                                      <option key={g.id} value={g.id}>
                                        {g.code} · {g.name}
                                      </option>
                                    ))}
                                  </Select>
                                  <Button size="sm" disabled={busy} onClick={() => addRole(user.id)}>
                                    <PlusCircle className="h-4 w-4" />
                                    Ajouter
                                  </Button>
                                </div>
                                <AnnexError query={guichetsQuery} message="La liste des guichets n'a pas pu être chargée." />
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
