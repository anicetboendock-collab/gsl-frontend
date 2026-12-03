"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { LoadError } from "@/components/admin-programme/kit";

interface Ligne {
  sequence: number;
  le: string;
  action: string;
  compte: string | null;
  userId: string | null;
  details: Record<string, unknown> | null;
  ip: string | null;
}

const ACTIONS: Record<string, string> = {
  "gd.fiche.creation": "Création de fiche",
  "gd.fiche.modification": "Modification de fiche",
  "gd.fiche.reference-refusee": "Référence refusée (déjà attribuée)",
  "gd.fiche.consultation": "Consultation de fiche",
  "gd.version.depot": "Dépôt de version",
  "gd.version.statut": "Changement de statut",
  "gd.version.remplacee": "Version remplacée",
  "gd.droits.modification": "Modification des droits",
  "gd.droits.titulaires": "Titulaires de la fonction",
  "gd.telechargement": "Téléchargement",
  "gd.telechargement.refuse": "Téléchargement refusé (lecture à l'écran seulement)",
  "gd.lecture-ecran": "Lecture à l'écran",
  "gd.source.telechargement": "Téléchargement de la source Word",
  "gd.acces.refuse": "Accès refusé",
  "gd.accuse-lecture": "Accusé de lecture",
  "gd.alerte.hors-heures": "Alerte : consultation hors des heures de travail",
  "gd.alerte.telechargements-massifs": "Alerte : téléchargements massifs",
};

/**
 * Journal du module Documents (note GCL-SITE-2026-11-DOC, chapitre 11) : F4, Référent protection des données et audit
 * interne. Lignes du journal d'audit de la plateforme, en ajout seul (la base refuse toute modification).
 */
export default function JournalDocumentairePage() {
  const [filtres, setFiltres] = useState({ reference: "", depuis: "", jusqua: "" });
  const [applique, setApplique] = useState(filtres);
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ page: String(page) });
  Object.entries(applique).forEach(([k, v]) => v && params.set(k, v));
  const query = useQuery({
    queryKey: ["documentaire", "journal", params.toString()],
    queryFn: async () => (await apiClient.get<{ total: number; page: number; lignes: Ligne[] }>(`/documentaire/journal?${params}`)).data!,
  });
  const data = query.data;

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Journal du module Documents</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Créations, dépôts, statuts, droits, consultations et téléchargements des documents non publics, refus, accusés de lecture et
          alertes. Conservation d&apos;un an au moins ; lignes protégées contre la modification et chaînées par empreinte.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Filtres</CardTitle>
          <CardDescription>{data ? `${data.total} lignes` : ""}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-4">
          <div>
            <Label htmlFor="gd-j-ref">Référence</Label>
            <Input id="gd-j-ref" value={filtres.reference} onChange={(e) => setFiltres({ ...filtres, reference: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="gd-j-depuis">Depuis</Label>
            <Input id="gd-j-depuis" type="date" value={filtres.depuis} onChange={(e) => setFiltres({ ...filtres, depuis: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="gd-j-jusqua">Jusqu&apos;au</Label>
            <Input id="gd-j-jusqua" type="date" value={filtres.jusqua} onChange={(e) => setFiltres({ ...filtres, jusqua: e.target.value })} />
          </div>
          <div className="flex items-end">
            <Button
              onClick={() => {
                setPage(1);
                setApplique(filtres);
              }}
            >
              Appliquer
            </Button>
          </div>
        </CardContent>
      </Card>
      {query.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : query.isError || !data ? (
        <LoadError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[720px] text-left text-sm" data-testid="gd-journal">
            <thead className="bg-surface-muted text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Compte</th>
                <th className="px-3 py-2">Document</th>
                <th className="px-3 py-2">Détail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.lignes.map((l) => {
                const { reference, version, ...reste } = (l.details ?? {}) as { reference?: string; version?: string } & Record<string, unknown>;
                return (
                  <tr key={l.sequence}>
                    <td className="whitespace-nowrap px-3 py-2">{new Date(l.le).toLocaleString("fr-FR")}</td>
                    <td className="px-3 py-2">{ACTIONS[l.action] ?? l.action}</td>
                    <td className="px-3 py-2">{l.compte ?? "Système"}</td>
                    <td className="px-3 py-2 font-mono text-xs">
                      {reference ?? ""}
                      {version ? ` v${version}` : ""}
                    </td>
                    <td className="max-w-xs px-3 py-2 font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{JSON.stringify(reste)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {data && data.total > 200 && (
        <div className="flex gap-2">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Précédent
          </Button>
          <Button variant="outline" disabled={page * 200 >= data.total} onClick={() => setPage(page + 1)}>
            Suivant
          </Button>
        </div>
      )}
    </div>
  );
}
