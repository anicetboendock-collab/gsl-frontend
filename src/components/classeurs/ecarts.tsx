"use client";

import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/api-client";
import { type ClasseurDepot, type ClasseurEcart, downloadFromApi, NATURE_LIBELLE } from "@/lib/classeurs";

/** Rapport de comparaison (section 7.3) : nature, feuille, cellule, libelles de ligne et de colonne, avant, apres. */
export function EcartsTable({ ecarts }: { ecarts: ClasseurEcart[] }) {
  if (ecarts.length === 0) {
    return <p className="text-sm text-muted-foreground">Aucun écart avec la version enregistrée.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[44rem] text-left text-sm">
        <caption className="sr-only">Écarts cellule par cellule</caption>
        <thead className="bg-surface-muted text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2">Nature</th>
            <th scope="col" className="px-3 py-2">Cellule</th>
            <th scope="col" className="px-3 py-2">Ligne</th>
            <th scope="col" className="px-3 py-2">Colonne</th>
            <th scope="col" className="px-3 py-2">Avant</th>
            <th scope="col" className="px-3 py-2">Après</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border align-top">
          {ecarts.map((e) => (
            <tr key={`${e.feuille}!${e.cellule}`}>
              <td className="px-3 py-2">
                <Badge tone={e.nature === "STRUCTURE" ? "danger" : "primary"}>{NATURE_LIBELLE[e.nature] ?? e.nature}</Badge>
              </td>
              <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">
                {e.feuille}
                {e.cellule ? `!${e.cellule}` : ""}
              </td>
              <td className="px-3 py-2 [overflow-wrap:anywhere]">{e.libelleLigne ?? "-"}</td>
              <td className="px-3 py-2 [overflow-wrap:anywhere]">{e.libelleColonne ?? "-"}</td>
              <td className="px-3 py-2 font-mono text-xs [overflow-wrap:anywhere]">{e.avant ?? "(vide)"}</td>
              <td className="px-3 py-2 font-mono text-xs [overflow-wrap:anywhere]">{e.apres ?? "(vide)"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Issue d'un depot, son rapport et ses telechargements (PDF, CSV neutralise). */
export function DepotResult({ depot }: { depot: ClasseurDepot }) {
  const { push } = useToast();
  const [busy, setBusy] = useState<"pdf" | "csv" | null>(null);
  const base = `/classeurs/exemplaires/${encodeURIComponent(depot.identifiant)}/depots/${depot.id}`;
  const download = async (kind: "pdf" | "csv") => {
    setBusy(kind);
    try {
      await downloadFromApi(`${base}/rapport.${kind}`, `rapport-${depot.identifiant}.${kind}`);
    } catch (error) {
      push({ variant: "error", title: "Téléchargement impossible", description: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="space-y-3" data-testid="classeur-depot-result">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={depot.accepte ? "success" : "danger"}>{depot.issueLibelle}</Badge>
        <span className="text-sm text-muted-foreground">
          Comparé à {depot.versionComparee === 0 ? "l'exemplaire délivré" : `la version ${depot.versionComparee}`}
          {depot.nouvelleVersion !== null ? `, version ${depot.nouvelleVersion} enregistrée` : ""}
        </span>
      </div>
      {depot.issue === "REFUSE_STRUCTURE" && (
        <p className="text-sm text-danger">
          Des cellules verrouillées (formules, libellés, seuils) ont été modifiées : repartez d&apos;un exemplaire neuf téléchargé depuis votre compte.
        </p>
      )}
      <EcartsTable ecarts={depot.ecarts} />
      {depot.recalcul && (
        <p className="text-sm text-muted-foreground">
          Recalcul par la plateforme : {depot.recalcul.statutLibelle}
          {depot.recalcul.ecarts.length > 0 ? `, ${depot.recalcul.ecarts.length} résultat(s) affiché(s) différent(s) du résultat recalculé` : ""}.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => download("pdf")} loading={busy === "pdf"}>
          <FileText className="h-4 w-4" aria-hidden /> Rapport PDF
        </Button>
        <Button size="sm" variant="outline" onClick={() => download("csv")} loading={busy === "csv"}>
          <Download className="h-4 w-4" aria-hidden /> Rapport CSV
        </Button>
      </div>
    </div>
  );
}
