"use client";

import { errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/misc";

/** Chargement, ou échec de lecture avec nouvel essai (espaces Parrain et Particuliers). */
export function QueryState({ query }: { query: { isError: boolean; error: unknown; refetch: () => unknown } }) {
  if (!query.isError) {
    return (
      <div role="status" aria-label="Chargement">
        <Spinner />
      </div>
    );
  }
  return (
    <div role="alert" className="space-y-3 rounded-xl border border-danger/40 bg-danger/5 p-4 text-sm">
      <p className="text-danger">{errorMessage(query.error)}</p>
      <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>
        Réessayer
      </Button>
    </div>
  );
}
