"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { verificationHref, type ReferenceVerification } from "@/lib/reference-documents";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Registre des documents de référence (Note technique GCL-NT-2026-01, Manifeste GCL-MAN-2026-01...), enregistrés par
 * `load_reference_documents` : numéro, version, statut et empreinte figés, vérifiables sur /verification.
 */
export function ReferenceRegister() {
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["admin", "documents-references"],
    queryFn: async () => (await apiClient.get<ReferenceVerification[]>("/admin/documents-references")).data ?? [],
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Documents de référence publiés</CardTitle>
        <CardDescription>
          Numérotés, datés et figés comme les attestations : vérifiables par leur QR code et leur code-barres. Une nouvelle version porte un
          nouveau numéro ; l&apos;ancienne passe « Remplacé ».
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isError && !data ? (
          <LoadError error={error} onRetry={() => void refetch()} />
        ) : !data ? (
          <p className="text-sm text-muted-foreground" role="status">Chargement…</p>
        ) : data.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun document enregistré (commande load_reference_documents).</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.map((d) => (
              <li key={d.ref} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-semibold">{d.ref}</p>
                  <p className="text-sm text-foreground [overflow-wrap:anywhere]">
                    {d.title} ({d.version}, {d.date})
                  </p>
                  <p className="break-all font-mono text-xs text-muted-foreground">SHA-256 {d.sha256}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge tone={d.status === "IN_FORCE" ? "success" : "warning"}>{d.statusLabel}</Badge>
                  <Link href={verificationHref(d.ref)} className="text-sm font-medium text-primary-700 hover:underline">
                    Page de vérification
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
