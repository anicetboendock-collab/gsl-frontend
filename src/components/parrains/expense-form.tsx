"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { expenseFileError, expenseSchema, formErrors, type FormErrors } from "@/lib/parrain-forms";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Select } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";

const EMPTY = { spentOn: "", nature: "", amount: "", currency: "USD" };

/** Note de frais et justificatif, en modale. */
export function ExpenseForm() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const add = useMutation({
    mutationFn: async () => {
      let documentId: string | undefined;
      if (file) {
        const data = new FormData();
        data.append("file", file);
        documentId = (await apiClient.upload<{ id: string }>("/documents", data)).data?.id;
      }
      return apiClient.post("/parrain/frais", { ...form, documentId });
    },
    onSuccess: () => {
      setForm(EMPTY);
      setFile(null);
      setOpen(false);
      push({ title: "Note de frais déposée", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["parrain-frais"] });
    },
    onError: (error) => push({ title: "Dépôt impossible", description: errorMessage(error), variant: "error" }),
  });
  const check = () => {
    const next = formErrors(expenseSchema, form);
    const fileError = expenseFileError(file);
    if (fileError) next.file = fileError;
    setErrors(next);
    return Object.keys(next).length === 0;
  };
  const invalid = (key: string, id: string) => ({
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${id}-error` : undefined,
  });

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        Déposer une note de frais
      </Button>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Déposer une note de frais"
        submitLabel="Déposer"
        submitting={add.isPending}
        onSubmit={() => add.mutate()}
        steps={[
          {
            id: "frais",
            label: "Note de frais",
            validate: check,
            content: (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="exp-date">Date</Label>
                  <Input id="exp-date" type="date" {...invalid("spentOn", "exp-date")} value={form.spentOn} onChange={(e) => setForm({ ...form, spentOn: e.target.value })} />
                  <FieldError id="exp-date-error" message={errors.spentOn} />
                </div>
                <div>
                  <Label htmlFor="exp-nature">Nature</Label>
                  <Input id="exp-nature" {...invalid("nature", "exp-nature")} value={form.nature} onChange={(e) => setForm({ ...form, nature: e.target.value })} />
                  <FieldError id="exp-nature-error" message={errors.nature} />
                </div>
                <div>
                  <Label htmlFor="exp-amount">Montant</Label>
                  <Input id="exp-amount" type="number" min={0} step="0.01" {...invalid("amount", "exp-amount")} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
                  <FieldError id="exp-amount-error" message={errors.amount} />
                </div>
                <div>
                  <Label htmlFor="exp-currency">Devise</Label>
                  <Select id="exp-currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                    <option>USD</option>
                    <option>CDF</option>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="exp-file">Justificatif (PDF ou image)</Label>
                  <input
                    id="exp-file"
                    type="file"
                    accept="application/pdf,image/jpeg,image/png"
                    className="block w-full min-w-0 text-sm"
                    {...invalid("file", "exp-file")}
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                  {file && <p className="mt-1 break-all text-xs text-muted-foreground">Fichier retenu : {file.name}</p>}
                  <FieldError id="exp-file-error" message={errors.file} />
                </div>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
