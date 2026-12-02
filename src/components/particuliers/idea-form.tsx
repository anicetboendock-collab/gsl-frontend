"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formErrors, type FormErrors } from "@/lib/parrain-forms";
import { ideaSchema } from "@/lib/particulier-forms";
import { STAGE_LABELS } from "@/lib/particuliers";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";

const EMPTY = { sectorProvince: "", description: "", stage: "IDEE" };

/** Présentation d'une idée à l'Incubateur, en modale. */
export function IdeaForm() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<FormErrors>({});
  const submit = useMutation({
    mutationFn: () => apiClient.post("/particulier/idees", form),
    onSuccess: () => {
      setForm(EMPTY);
      setOpen(false);
      push({ title: "Idée transmise à l'Incubateur", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["particulier-idees"] });
    },
    onError: (error) => push({ title: "Envoi impossible", description: errorMessage(error), variant: "error" }),
  });
  const invalid = (key: string, id: string) => ({
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${id}-error` : undefined,
  });

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        Présenter mon idée
      </Button>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Présenter mon idée"
        submitLabel="Transmettre mon idée"
        submitting={submit.isPending}
        onSubmit={() => submit.mutate()}
        steps={[
          {
            id: "idee",
            label: "Mon idée",
            validate: () => {
              const next = formErrors(ideaSchema, form);
              setErrors(next);
              return Object.keys(next).length === 0;
            },
            content: (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="idea-sector">Secteur et province</Label>
                  <Input id="idea-sector" {...invalid("sectorProvince", "idea-sector")} value={form.sectorProvince} onChange={(e) => setForm({ ...form, sectorProvince: e.target.value })} />
                  <FieldError id="idea-sector-error" message={errors.sectorProvince} />
                </div>
                <div>
                  <Label htmlFor="idea-stage">Stade</Label>
                  <Select id="idea-stage" value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })}>
                    {Object.entries(STAGE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="idea-description">Description en quelques lignes</Label>
                  <Textarea id="idea-description" rows={5} {...invalid("description", "idea-description")} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                  <FieldError id="idea-description-error" message={errors.description} />
                </div>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
