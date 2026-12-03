"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/arbitrage/badges";
import { useInvitations } from "@/components/arbitrage/queries";
import { formatDate } from "@/lib/arbitrage";
import { LoadError } from "@/components/admin-programme/kit";

export default function AuditeurMissionsPage() {
  const { data, isLoading, error, refetch } = useInvitations();
  const now = Date.now();
  const items = [...(data ?? [])].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div className="space-y-8">
      <PageHeader
        title="Mes missions d'audit"
        description="Vous accédez à une entité, à ses évaluations et à leurs pièces justificatives uniquement pendant une invitation active. Chaque avis d'audit est signé (empreinte SHA-256) et horodaté."
      />
      <Card>
        <CardHeader>
          <CardTitle>Invitations</CardTitle>
          <CardDescription>Émises par la Coordination Générale ou l&apos;ARSP.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : error ? (
            <LoadError error={error} onRetry={() => void refetch()} />
          ) : items.length === 0 ? (
            <EmptyState title="Aucune mission" description="Vos invitations apparaîtront ici dès leur émission." />
          ) : (
            <ul className="divide-y divide-border">
              {items.map((i) => {
                const active = !i.revokedAt && new Date(i.expiresAt).getTime() > now && new Date(i.startsAt).getTime() <= now;
                const body = (
                  <>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{i.entityName}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Du {formatDate(i.startsAt)} au {formatDate(i.expiresAt)} · {i.mission}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={active ? "success" : "muted"}>{i.revokedAt ? "Révoquée" : active ? "Active" : "Expirée"}</Badge>
                      {active && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                    </div>
                  </>
                );
                return (
                  <li key={i.id}>
                    {active ? (
                      <Link
                        href={`/tableau-de-bord/auditeur/entites/${i.entityId}`}
                        className="focus-ring flex items-center justify-between gap-4 py-4 transition-colors hover:bg-surface-muted/60"
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className="flex items-center justify-between gap-4 py-4 opacity-70">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
