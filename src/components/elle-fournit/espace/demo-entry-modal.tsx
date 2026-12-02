"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";

export interface DemoField {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "textarea";
  options?: string[];
  required?: boolean;
}

/**
 * Petite saisie de l'espace participante (journal de mentorat, groupement, contrat, rendez-vous), en modale. Ces écrans
 * de démonstration n'ont pas d'API : la saisie s'ajoute à l'affichage seulement.
 */
export function DemoEntryModal({
  id,
  trigger,
  title,
  submitLabel,
  fields,
  onSubmit,
}: {
  id: string;
  trigger: string;
  title: string;
  submitLabel: string;
  fields: DemoField[];
  onSubmit: (values: Record<string, string>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  function check() {
    const next: Record<string, string> = {};
    for (const f of fields) {
      const value = (values[f.name] ?? "").trim();
      if (f.required && !value) next[f.name] = "Ce champ est obligatoire.";
      else if (f.type === "number" && value && !(Number(value) >= 0)) next[f.name] = "Nombre positif attendu.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  return (
    <>
      <Button type="button" size="sm" onClick={() => setOpen(true)}>
        {trigger}
      </Button>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        description="Démonstration : la saisie s'affiche sur cette page, sans être enregistrée ni transmise."
        submitLabel={submitLabel}
        onSubmit={() => {
          onSubmit(Object.fromEntries(fields.map((f) => [f.name, (values[f.name] ?? "").trim()])));
          setValues({});
          setOpen(false);
        }}
        steps={[
          {
            id,
            label: title,
            validate: check,
            content: (
              <div className="grid gap-4">
                {fields.map((f) => {
                  const fieldId = `${id}-${f.name}`;
                  const common = {
                    id: fieldId,
                    value: values[f.name] ?? "",
                    "aria-invalid": errors[f.name] ? true : undefined,
                    "aria-describedby": errors[f.name] ? `${fieldId}-error` : undefined,
                    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [f.name]: e.target.value })),
                  };
                  return (
                    <div key={f.name}>
                      <Label htmlFor={fieldId}>{f.label}</Label>
                      {f.options ? (
                        <Select {...common}>
                          <option value="">Choisir…</option>
                          {f.options.map((o) => (
                            <option key={o} value={o}>
                              {o}
                            </option>
                          ))}
                        </Select>
                      ) : f.type === "textarea" ? (
                        <Textarea rows={4} {...common} />
                      ) : (
                        <Input type={f.type ?? "text"} {...common} />
                      )}
                      <FieldError id={`${fieldId}-error`} message={errors[f.name]} />
                    </div>
                  );
                })}
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
