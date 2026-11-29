"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";

export const INSTITUTION_TYPE_LABELS: Record<string, string> = {
  AUTORITE: "Autorité (ministère, régulateur, organisme de contrôle)",
  ACHETEUR_PUBLIC: "Acheteur public (entreprise ou établissement public)",
};

/**
 * Dossier v7.5 (p. 165) : type d'institution choisi à l'invitation et validé par l'Incubateur. Un acheteur public
 * validé reçoit les outils d'achat du donneur d'ordre ; une autorité n'a pas accès aux classeurs ISF et IIAC.
 */
export function InstitutionTypeControl({
  userId,
  institutionType,
  validatedAt,
}: {
  userId: string;
  institutionType?: string | null;
  validatedAt?: string | null;
}) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function validate(value: string) {
    setBusy(true);
    try {
      await apiClient.post(`/admin/institutions/comptes/${userId}/type`, { institutionType: value });
      push({ title: "Type d'institution validé", variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["admin", "institutions"] });
    } catch (error) {
      push({ title: "Validation impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        aria-label="Type d'institution"
        disabled={busy}
        value={institutionType ?? "AUTORITE"}
        onChange={(e) => void validate(e.target.value)}
        className="h-8 text-xs"
      >
        {Object.entries(INSTITUTION_TYPE_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      {validatedAt ? (
        <Badge tone="success">Type validé</Badge>
      ) : (
        <button type="button" disabled={busy} className="text-xs font-medium text-primary hover:underline" onClick={() => void validate(institutionType ?? "AUTORITE")}>
          Valider le type choisi
        </button>
      )}
    </div>
  );
}
