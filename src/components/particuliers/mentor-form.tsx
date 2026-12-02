"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formErrors, type FormErrors } from "@/lib/parrain-forms";
import { mentorEngagementsSchema, mentorSkillsSchema } from "@/lib/particulier-forms";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";

export interface MentorOffer {
  domains: string;
  experience: string;
  availabilityLanguages: string;
  companyLink: string;
  confidentialitySignedAt: string;
  status: "SUBMITTED" | "ACCEPTED" | "DECLINED";
}

const SKILLS = [
  ["domains", "Domaines de compétence"],
  ["experience", "Expérience (années, fonctions)"],
  ["availabilityLanguages", "Disponibilité mensuelle et langues"],
  ["companyLink", "Lien éventuel avec une entreprise accompagnée par le Programme"],
] as const;

const ENGAGEMENTS = [
  ["confidentialityEngagement", "Je signe l'engagement de confidentialité avant tout accès à un dossier et je déclare tout lien avec une entreprise accompagnée."],
  ["noFeeEngagement", "Je ne demande aucune rémunération aux MPME ni aux étudiants."],
] as const;

function initialForm(offer: MentorOffer | null) {
  return {
    domains: offer?.domains ?? "",
    experience: offer?.experience ?? "",
    availabilityLanguages: offer?.availabilityLanguages ?? "",
    companyLink: offer?.companyLink ?? "",
    // Les engagements ne sont jamais pré-cochés : ils sont resignés à chaque enregistrement.
    confidentialityEngagement: false,
    noFeeEngagement: false,
  };
}

/** Proposition de mentorat en modale : compétences, puis engagements signés. */
export function MentorForm({ offer }: { offer: MentorOffer | null }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ReturnType<typeof initialForm> | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const form = draft ?? initialForm(offer);
  const set = (patch: Partial<ReturnType<typeof initialForm>>) => setDraft({ ...form, ...patch });
  const save = useMutation({
    mutationFn: () => apiClient.put("/particulier/mentorat", form),
    onSuccess: () => {
      setDraft(null);
      setOpen(false);
      push({ title: "Proposition enregistrée", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["particulier-mentorat"] });
    },
    onError: (error) => push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" }),
  });
  const check = (schema: typeof mentorSkillsSchema | typeof mentorEngagementsSchema) => () => {
    const next = formErrors(schema, form);
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        {offer ? "Modifier ma proposition" : "Proposer mes compétences"}
      </Button>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title="Proposer mes compétences"
        submitLabel="Enregistrer"
        submitting={save.isPending}
        onSubmit={() => save.mutate()}
        steps={[
          {
            id: "competences",
            label: "Compétences",
            validate: check(mentorSkillsSchema),
            content: (
              <div className="grid gap-4">
                {SKILLS.map(([key, label]) => (
                  <div key={key}>
                    <Label htmlFor={`mentor-${key}`}>{label}</Label>
                    <Input
                      id={`mentor-${key}`}
                      aria-invalid={errors[key] ? true : undefined}
                      aria-describedby={errors[key] ? `mentor-${key}-error` : undefined}
                      value={form[key]}
                      onChange={(e) => set({ [key]: e.target.value })}
                    />
                    <FieldError id={`mentor-${key}-error`} message={errors[key]} />
                  </div>
                ))}
              </div>
            ),
          },
          {
            id: "engagements",
            label: "Engagements",
            validate: check(mentorEngagementsSchema),
            content: (
              <div className="space-y-3 text-sm">
                {ENGAGEMENTS.map(([key, label]) => (
                  <div key={key}>
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        className="mt-1 accent-primary"
                        checked={form[key]}
                        aria-describedby={errors[key] ? `mentor-${key}-error` : undefined}
                        onChange={(e) => set({ [key]: e.target.checked })}
                      />
                      {label}
                    </label>
                    <FieldError id={`mentor-${key}-error`} message={errors[key]} />
                  </div>
                ))}
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
