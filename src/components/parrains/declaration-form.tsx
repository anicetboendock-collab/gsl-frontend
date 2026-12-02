"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { declarationSchema, formErrors, type FormErrors } from "@/lib/parrain-forms";
import { Button } from "@/components/ui/button";
import { FieldError, Label, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";

const EMPTY = { interests: "", conflict: "" };

/** Déclaration d'intérêts en modale : saisie, puis relecture avant signature (acte définitif). */
export function DeclarationForm() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<FormErrors>({});
  const declare = useMutation({
    mutationFn: () => apiClient.post("/parrain/declarations", form),
    onSuccess: () => {
      setForm(EMPTY);
      setOpen(false);
      push({ title: "Déclaration enregistrée", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["parrain-declarations"] });
      void queryClient.invalidateQueries({ queryKey: ["parrain-dashboard"] });
    },
    onError: (error) => push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" }),
  });
  const check = () => {
    const next = formErrors(declarationSchema, form);
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        Déclarer mes intérêts
      </Button>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Déclarer mes intérêts"
        submitLabel="Signer ma déclaration"
        submitting={declare.isPending}
        onSubmit={() => declare.mutate()}
        steps={[
          {
            id: "saisie",
            label: "Déclaration",
            validate: check,
            content: (
              <div className="grid gap-4">
                <div>
                  <Label htmlFor="decl-interests">Fonctions, mandats, participations et liens d&apos;intérêts</Label>
                  <Textarea
                    id="decl-interests"
                    rows={5}
                    aria-invalid={errors.interests ? true : undefined}
                    aria-describedby={errors.interests ? "decl-interests-error" : undefined}
                    value={form.interests}
                    onChange={(e) => setForm({ ...form, interests: e.target.value })}
                  />
                  <FieldError id="decl-interests-error" message={errors.interests} />
                </div>
                <div>
                  <Label htmlFor="decl-conflict">Signalement d&apos;un conflit d&apos;intérêts (s&apos;il y a lieu)</Label>
                  <Textarea id="decl-conflict" rows={3} value={form.conflict} onChange={(e) => setForm({ ...form, conflict: e.target.value })} />
                </div>
              </div>
            ),
          },
          {
            id: "signature",
            label: "Relecture et signature",
            content: (
              <div className="space-y-3 text-sm">
                <p className="font-medium text-foreground">Relisez avant de signer.</p>
                <p className="whitespace-pre-line break-words">{form.interests}</p>
                <p className="whitespace-pre-line break-words">Conflit d&apos;intérêts signalé : {form.conflict.trim() || "aucun"}</p>
                <p className="rounded-lg bg-warning/10 p-3">
                  La signature enregistre la déclaration avec sa date ; aucune modification ni suppression en ligne n&apos;est proposée
                  ensuite.
                </p>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
