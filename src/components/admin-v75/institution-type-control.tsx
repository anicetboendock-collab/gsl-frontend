"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { FormError } from "@/components/admin-programme/kit";

export const INSTITUTION_TYPE_LABELS: Record<string, string> = {
  AUTORITE: "Autorité (ministère, régulateur, organisme de contrôle)",
  ACHETEUR_PUBLIC: "Acheteur public (entreprise ou établissement public)",
};

/**
 * Dossier v7.5 (p. 165) : type d'institution choisi à l'invitation et validé par l'Incubateur. Un acheteur public
 * validé reçoit les outils d'achat du donneur d'ordre ; une autorité n'a pas accès aux classeurs ISF et IIAC.
 * La validation se fait dans une modale (aucune validation au simple changement d'une liste).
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
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(institutionType ?? "AUTORITE");
  const [error, setError] = useState<string | null>(null);
  const current = institutionType ?? "AUTORITE";

  async function validate() {
    setBusy(true);
    setError(null);
    try {
      await apiClient.post(`/admin/institutions/comptes/${userId}/type`, { institutionType: value });
      push({ title: "Type d'institution validé", variant: "success" });
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin", "institutions"] });
    } catch (err) {
      setError(errorMessage(err));
      push({ title: "Validation impossible", description: errorMessage(err), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone="default">{INSTITUTION_TYPE_LABELS[current] ?? "Type non reconnu"}</Badge>
      {validatedAt ? <Badge tone="success">Type validé</Badge> : <Badge tone="warning">Type à valider</Badge>}
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setValue(current);
          setError(null);
          setOpen(true);
        }}
      >
        {validatedAt ? "Modifier le type" : "Valider le type"}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Type d'institution"
        description="Le type détermine les outils proposés à l'institution une fois validé par l'Incubateur."
        size="sm"
        locked={busy}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
              Annuler
            </Button>
            <Button type="button" onClick={() => void validate()} loading={busy}>
              Valider le type
            </Button>
          </>
        }
      >
        <label htmlFor={`institution-type-${userId}`} className="mb-1.5 block text-sm font-medium text-foreground">
          Type d&apos;institution
        </label>
        <Select id={`institution-type-${userId}`} value={value} onChange={(e) => setValue(e.target.value)}>
          {Object.entries(INSTITUTION_TYPE_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </Select>
        <FormError message={error} />
      </Modal>
    </div>
  );
}
