"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import type { FormErrors } from "@/lib/parrain-forms";
import { AGE_LABELS, LANGUAGE_LABELS, SEX_LABELS, STAGE_LABELS, USAGE_LABELS, type ParticulierFiche } from "@/lib/particuliers";
import { ficheStepErrors, ficheSteps, ficheToForm, firstInvalidFicheStep, type FicheForm, type FicheStepId } from "@/lib/particulier-forms";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";

const STEP_LABELS: Record<FicheStepId, string> = {
  identite: "1. Identité",
  contact: "2. Contact",
  usages: "3. Usages",
  details: "4. Selon les usages",
  consentements: "5. Consentements",
};

function Radios({ name, legend, value, options, error, onChange }: { name: string; legend: string; value: string; options: Record<string, string>; error?: string; onChange: (v: string) => void }) {
  return (
    <fieldset className="min-w-0" aria-describedby={error ? `fiche-${name}-error` : undefined}>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-4 text-sm">
        {Object.entries(options).map(([v, label]) => (
          <label key={v} className="flex items-center gap-2">
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} className="accent-primary" />
            {label}
          </label>
        ))}
      </div>
      <FieldError id={`fiche-${name}-error`} message={error} />
    </fieldset>
  );
}

/**
 * Fiche d'inscription FE-GCL-PARTICULIER-2026 en modale à étapes (rubriques 1 à 5 de la version papier). La saisie est
 * gardée en mémoire tant que la page est ouverte ; rien n'est stocké dans le navigateur. Ouverte d'office tant que la
 * fiche n'est pas complète.
 */
export function FicheEditor({ fiche }: { fiche: ParticulierFiche }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(!fiche.completed);
  const [draft, setDraft] = useState<FicheForm | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const form = draft ?? ficheToForm(fiche);
  const save = useMutation({
    mutationFn: () => apiClient.put<ParticulierFiche>("/particulier/fiche", form),
    onSuccess: () => {
      push({ title: "Fiche enregistrée", variant: "success" });
      setOpen(false);
      setDraft(null);
      void queryClient.invalidateQueries({ queryKey: ["particulier-fiche"] });
      void queryClient.invalidateQueries({ queryKey: ["particulier-dashboard"] });
    },
    onError: (error) => push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" }),
  });

  const set = (patch: Partial<FicheForm>) => setDraft((d) => ({ ...(d ?? ficheToForm(fiche)), ...patch }));
  const has = (u: string) => form.usages.includes(u);
  const check = (step: FicheStepId) => () => {
    const next = ficheStepErrors(step, form);
    setErrors(next);
    return Object.keys(next).length === 0;
  };
  const text = (id: keyof FicheForm, label: string, multiline = false) => (
    <div className="min-w-0">
      <Label htmlFor={`fiche-${id}`}>{label}</Label>
      {multiline ? (
        <Textarea id={`fiche-${id}`} rows={3} value={String(form[id] ?? "")} onChange={(e) => set({ [id]: e.target.value } as Partial<FicheForm>)} />
      ) : (
        <Input id={`fiche-${id}`} value={String(form[id] ?? "")} onChange={(e) => set({ [id]: e.target.value } as Partial<FicheForm>)} />
      )}
    </div>
  );

  const content: Record<FicheStepId, ModalStep["content"]> = {
    identite: (
      <div className="grid gap-4 sm:grid-cols-2">
        {text("fullName", "Nom, post-nom et prénom")}
        <Radios name="sex" legend="Sexe" value={form.sex} options={SEX_LABELS} error={errors.sex} onChange={(v) => set({ sex: v })} />
        <Radios name="ageRange" legend="Tranche d'âge" value={form.ageRange} options={AGE_LABELS} error={errors.ageRange} onChange={(v) => set({ ageRange: v })} />
        {text("nationality", "Nationalité")}
        {text("residence", "Pays, province ou ville de résidence")}
      </div>
    ),
    contact: (
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <Label htmlFor="fiche-email">Courriel</Label>
          <Input id="fiche-email" value={fiche.email} disabled />
        </div>
        {text("phone", "Téléphone (avec indicatif)")}
        <div className="sm:col-span-2">
          <Radios name="preferredLanguage" legend="Langue préférée" value={form.preferredLanguage} options={LANGUAGE_LABELS} error={errors.preferredLanguage} onChange={(v) => set({ preferredLanguage: v })} />
        </div>
      </div>
    ),
    usages: (
      <fieldset aria-describedby={errors.usages ? "fiche-usages-error" : undefined}>
        <legend className="mb-2 text-sm font-medium">Vos usages (au moins un)</legend>
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          {Object.entries(USAGE_LABELS).map(([value, label]) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="checkbox"
                className="accent-primary"
                checked={has(value)}
                onChange={(e) => set({ usages: e.target.checked ? [...form.usages, value] : form.usages.filter((u) => u !== value) })}
              />
              {label}
            </label>
          ))}
        </div>
        <FieldError id="fiche-usages-error" message={errors.usages} />
      </fieldset>
    ),
    details: (
      <div className="space-y-6">
        {has("FOI_PROSPERITE") && (
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 font-semibold">4.1 Foi et Prospérité</legend>
            {text("faithCommunity", "Communauté de foi partenaire")}
            {text("worshipPlace", "Paroisse, église, mosquée ou lieu de culte local")}
          </fieldset>
        )}
        {has("PORTEUR_IDEE") && (
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 font-semibold">4.2 Idée de projet</legend>
            {text("ideaSectorProvince", "Secteur et province")}
            <Radios name="ideaStage" legend="Stade" value={form.ideaStage} options={STAGE_LABELS} onChange={(v) => set({ ideaStage: v })} />
            <div className="sm:col-span-2">{text("ideaDescription", "Description en quelques lignes", true)}</div>
          </fieldset>
        )}
        {has("MENTOR") && (
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 font-semibold">4.3 Mentorat</legend>
            {text("mentorDomains", "Domaines de compétence")}
            {text("mentorExperience", "Expérience (années, fonctions)")}
            {text("mentorAvailabilityLanguages", "Disponibilité mensuelle et langues")}
            {text("mentorCompanyLink", "Lien éventuel avec une entreprise accompagnée par le Programme")}
          </fieldset>
        )}
        {has("PARENT") && (
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 font-semibold">4.4 Parent ou tuteur</legend>
            {text("childName", "Nom et prénom de l'enfant")}
            {text("childAgeSchool", "Âge et établissement scolaire")}
            {text("childRelationship", "Lien de parenté")}
          </fieldset>
        )}
      </div>
    ),
    consentements: (
      <div className="space-y-3 text-sm">
        <div>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-1 accent-primary"
              checked={form.acceptTerms}
              aria-describedby={errors.acceptTerms ? "fiche-acceptTerms-error" : undefined}
              onChange={(e) => set({ acceptTerms: e.target.checked })}
            />
            J&apos;accepte les conditions d&apos;utilisation et la Politique de confidentialité de la plateforme.
          </label>
          <FieldError id="fiche-acceptTerms-error" message={errors.acceptTerms} />
        </div>
        {has("DONATEUR") && (
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2">
              <input type="radio" name="namePublication" className="accent-primary" checked={form.namePublication === "ACCEPT"} onChange={() => set({ namePublication: "ACCEPT" })} />
              Donateurs : j&apos;accepte que mon nom soit publié parmi les donateurs.
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="namePublication" className="accent-primary" checked={form.namePublication === "REFUSE"} onChange={() => set({ namePublication: "REFUSE" })} />
              Je refuse.
            </label>
          </div>
        )}
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-1 accent-primary" checked={form.newsletter} onChange={(e) => set({ newsletter: e.target.checked })} />
          Je souhaite recevoir les informations du Programme (facultatif).
        </label>
        <div className="rounded-lg bg-warning/10 p-3">
          <p className="font-semibold">À SAVOIR</p>
          <p>
            Un don n&apos;est pas un investissement : le Programme ne propose aucun placement et ne promet aucun rendement. Une pièce
            d&apos;identité n&apos;est demandée que si l&apos;usage l&apos;exige (projet Foi et Prospérité, don au-delà du seuil fixé par
            l&apos;Incubateur, mentorat). Vos données ne sont utilisées que pour les usages choisis. Pour un enfant, l&apos;autorisation
            parentale écrite est signée séparément ; l&apos;enfant n&apos;a pas de compte personnel.
          </p>
        </div>
      </div>
    ),
  };

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        {fiche.completed ? "Modifier ma fiche" : "Remplir ma fiche"}
      </Button>
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        title="Fiche d'inscription : Particuliers"
        description="Remplissez les rubriques 1, 2, 3 et 5, et seulement les parties de la rubrique 4 correspondant à vos usages."
        submitLabel="Enregistrer ma fiche"
        submitting={save.isPending}
        onSubmit={() => {
          const invalid = firstInvalidFicheStep(form);
          if (invalid) {
            setErrors(ficheStepErrors(invalid, form));
            push({ title: "Fiche incomplète", description: `Revenez à la rubrique « ${STEP_LABELS[invalid]} ».`, variant: "error" });
            return;
          }
          save.mutate();
        }}
        steps={ficheSteps(form.usages).map((id) => ({ id, label: STEP_LABELS[id], validate: check(id), content: content[id] }))}
      />
    </>
  );
}
