"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { engagementSchema, formErrors, type FormErrors } from "@/lib/parrain-forms";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";

const EMPTY = { front: "", period: "", actions: "" };

/** Compte rendu d'actions du parrain, en modale. */
export function EngagementForm({ fronts }: { fronts: string[] }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<FormErrors>({});
  const add = useMutation({
    mutationFn: () => apiClient.post("/parrain/engagement", form),
    onSuccess: () => {
      setForm(EMPTY);
      setOpen(false);
      push({ title: "Compte rendu enregistré", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["parrain-engagement"] });
    },
    onError: (error) => push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" }),
  });
  const check = () => {
    const next = formErrors(engagementSchema, form);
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
        Rendre compte de mes actions
      </Button>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Rendre compte de mes actions"
        submitLabel="Enregistrer le compte rendu"
        submitting={add.isPending}
        onSubmit={() => add.mutate()}
        steps={[
          {
            id: "compte-rendu",
            label: "Compte rendu",
            validate: check,
            content: (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="eng-front">Front d&apos;engagement</Label>
                  <Select id="eng-front" {...invalid("front", "eng-front")} value={form.front} onChange={(e) => setForm({ ...form, front: e.target.value })}>
                    <option value="">Choisir</option>
                    {fronts.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                    <option value="Autre">Autre</option>
                  </Select>
                  <FieldError id="eng-front-error" message={errors.front} />
                </div>
                <div>
                  <Label htmlFor="eng-period">Période</Label>
                  <Input id="eng-period" placeholder="T4 2026" {...invalid("period", "eng-period")} value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} />
                  <FieldError id="eng-period-error" message={errors.period} />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="eng-actions">Actions menées</Label>
                  <Textarea id="eng-actions" rows={5} {...invalid("actions", "eng-actions")} value={form.actions} onChange={(e) => setForm({ ...form, actions: e.target.value })} />
                  <FieldError id="eng-actions-error" message={errors.actions} />
                </div>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
