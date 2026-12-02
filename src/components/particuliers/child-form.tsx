"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formErrors, type FormErrors } from "@/lib/parrain-forms";
import { childAuthorizationSchema, childSchema } from "@/lib/particulier-forms";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";

const EMPTY = { childName: "", childAgeSchool: "", childRelationship: "", authorize: false };

const FIELDS = [
  ["childName", "child-name", "Nom et prénom de l'enfant"],
  ["childAgeSchool", "child-age", "Âge et établissement scolaire"],
  ["childRelationship", "child-relationship", "Lien de parenté"],
] as const;

/** Autorisation écrite du Guichet Adolescent, en modale : l'enfant, puis la signature (case jamais pré-cochée). */
export function ChildAuthorizationForm() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<FormErrors>({});
  const submit = useMutation({
    mutationFn: () => apiClient.post("/particulier/enfant", form),
    onSuccess: () => {
      setForm(EMPTY);
      setOpen(false);
      push({ title: "Autorisation transmise", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["particulier-enfant"] });
    },
    onError: (error) => push({ title: "Envoi impossible", description: errorMessage(error), variant: "error" }),
  });
  const check = (schema: typeof childSchema | typeof childAuthorizationSchema) => () => {
    const next = formErrors(schema, form);
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        Autoriser la participation de mon enfant
      </Button>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Autoriser la participation de mon enfant"
        submitLabel="Signer et transmettre"
        submitting={submit.isPending}
        onSubmit={() => submit.mutate()}
        steps={[
          {
            id: "enfant",
            label: "Mon enfant",
            validate: check(childSchema),
            content: (
              <div className="grid gap-4">
                {FIELDS.map(([key, id, label]) => (
                  <div key={key}>
                    <Label htmlFor={id}>{label}</Label>
                    <Input
                      id={id}
                      aria-invalid={errors[key] ? true : undefined}
                      aria-describedby={errors[key] ? `${id}-error` : undefined}
                      value={form[key]}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    />
                    <FieldError id={`${id}-error`} message={errors[key]} />
                  </div>
                ))}
              </div>
            ),
          },
          {
            id: "signature",
            label: "Autorisation et signature",
            validate: check(childAuthorizationSchema),
            content: (
              <div className="space-y-3 text-sm">
                <p className="break-words">
                  {form.childName} · {form.childAgeSchool} · {form.childRelationship}
                </p>
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1 accent-primary"
                    checked={form.authorize}
                    aria-describedby={errors.authorize ? "child-authorize-error" : undefined}
                    onChange={(e) => setForm({ ...form, authorize: e.target.checked })}
                  />
                  J&apos;autorise par écrit la participation de mon enfant au Guichet Adolescent « Imagine Ton Congo 2035 » (signature en
                  ligne horodatée).
                </label>
                <FieldError id="child-authorize-error" message={errors.authorize} />
                <p className="rounded-lg bg-warning/10 p-3">
                  La signature transmet l&apos;autorisation au Programme ; aucun retrait en ligne n&apos;est proposé ensuite.
                </p>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
