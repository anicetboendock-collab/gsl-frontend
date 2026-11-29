"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { AGE_LABELS, LANGUAGE_LABELS, SEX_LABELS, STAGE_LABELS, USAGE_LABELS, type ParticulierFiche } from "@/lib/particuliers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

type Form = Required<Omit<ParticulierFiche, "formCode" | "completed" | "reference" | "email">> & { acceptTerms: boolean };

const EMPTY: Form = {
  fullName: "", sex: "", ageRange: "", nationality: "", residence: "", phone: "", preferredLanguage: "", usages: [],
  faithCommunity: "", worshipPlace: "", ideaSectorProvince: "", ideaDescription: "", ideaStage: "", mentorDomains: "",
  mentorExperience: "", mentorAvailabilityLanguages: "", mentorCompanyLink: "", childName: "", childAgeSchool: "",
  childRelationship: "", namePublication: "", newsletter: false, acceptTerms: false,
};

function Radios({ name, value, options, onChange }: { name: string; value: string; options: Record<string, string>; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-4 text-sm">
      {Object.entries(options).map(([v, label]) => (
        <label key={v} className="flex items-center gap-2">
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} className="accent-primary" required />
          {label}
        </label>
      ))}
    </div>
  );
}

/** Fiche d'inscription FE-GCL-PARTICULIER-2026 : libellés repris de la version papier du formulaire en ligne. */
export default function ParticulierFichePage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["particulier-fiche"], queryFn: async () => (await apiClient.get<ParticulierFiche>("/particulier/fiche")).data });
  const [form, setForm] = useState<Form>(EMPTY);
  useEffect(() => {
    const f = query.data;
    if (!f) return;
    setForm((prev) => ({
      ...prev,
      ...Object.fromEntries(Object.entries(f).filter(([k, v]) => k in EMPTY && v !== undefined && v !== null)),
      acceptTerms: f.completed,
    }));
  }, [query.data]);
  const save = useMutation({
    mutationFn: () => apiClient.put<ParticulierFiche>("/particulier/fiche", form),
    onSuccess: () => {
      push({ title: "Fiche enregistrée", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["particulier-fiche"] });
      void queryClient.invalidateQueries({ queryKey: ["particulier-dashboard"] });
    },
    onError: (error) => push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" }),
  });
  if (!query.data) return <Spinner />;
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const has = (u: string) => form.usages.includes(u);
  const text = (id: keyof Form, label: string, multiline = false) => (
    <div>
      <Label htmlFor={`fiche-${id}`}>{label}</Label>
      {multiline ? (
        <Textarea id={`fiche-${id}`} rows={3} value={String(form[id] ?? "")} onChange={(e) => set({ [id]: e.target.value } as Partial<Form>)} />
      ) : (
        <Input id={`fiche-${id}`} value={String(form[id] ?? "")} onChange={(e) => set({ [id]: e.target.value } as Partial<Form>)} />
      )}
    </div>
  );
  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <header>
        <h1 className="font-display text-2xl font-bold">Fiche d&apos;inscription : Particuliers</h1>
        <p className="text-sm text-muted-foreground">
          FE-GCL-PARTICULIER-2026{query.data.reference ? ` · N° d'inscription : ${query.data.reference}` : ""}. Pour les personnes de 18 ans
          révolus, en RDC ou dans la diaspora. Inscription gratuite : personne n&apos;est autorisé à demander un paiement au nom du Programme.
          Remplissez les rubriques 1, 2, 3 et 5, et seulement les parties de la rubrique 4 correspondant à vos usages.
        </p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">1. Identité</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {text("fullName", "Nom, post-nom et prénom")}
          <div>
            <p className="mb-1 text-sm font-medium">Sexe</p>
            <Radios name="sex" value={form.sex} options={SEX_LABELS} onChange={(v) => set({ sex: v })} />
          </div>
          <div>
            <p className="mb-1 text-sm font-medium">Tranche d&apos;âge</p>
            <Radios name="ageRange" value={form.ageRange} options={AGE_LABELS} onChange={(v) => set({ ageRange: v })} />
          </div>
          {text("nationality", "Nationalité")}
          {text("residence", "Pays, province ou ville de résidence")}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">2. Contact</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="fiche-email">Courriel</Label>
            <Input id="fiche-email" value={query.data.email} disabled />
          </div>
          {text("phone", "Téléphone (avec indicatif)")}
          <div className="sm:col-span-2">
            <p className="mb-1 text-sm font-medium">Langue préférée</p>
            <Radios name="preferredLanguage" value={form.preferredLanguage} options={LANGUAGE_LABELS} onChange={(v) => set({ preferredLanguage: v })} />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">3. Vos usages (au moins un)</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-4 text-sm">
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
        </CardContent>
      </Card>
      {(has("FOI_PROSPERITE") || has("PORTEUR_IDEE") || has("MENTOR") || has("PARENT")) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">4. Selon les usages cochés</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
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
                <div>
                  <p className="mb-1 text-sm font-medium">Stade</p>
                  <Radios name="ideaStage" value={form.ideaStage} options={STAGE_LABELS} onChange={(v) => set({ ideaStage: v })} />
                </div>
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
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">5. Consentements</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1 accent-primary" checked={form.acceptTerms} onChange={(e) => set({ acceptTerms: e.target.checked })} />
            J&apos;accepte les conditions d&apos;utilisation et la Politique de confidentialité de la plateforme.
          </label>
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
              l&apos;Incubateur, mentorat). Vos données ne sont utilisées que pour les usages choisis. Pour un enfant, l&apos;autorisation parentale
              écrite est signée séparément ; l&apos;enfant n&apos;a pas de compte personnel.
            </p>
          </div>
        </CardContent>
      </Card>
      <Button type="submit" loading={save.isPending} disabled={!form.acceptTerms || form.usages.length === 0}>
        Enregistrer ma fiche
      </Button>
    </form>
  );
}
