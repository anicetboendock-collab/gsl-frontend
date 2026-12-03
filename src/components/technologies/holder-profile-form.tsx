"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, UserCog } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { HOLDER_TYPE_LABELS, HOLDER_TYPES, useHolderProfile, type HolderProfile } from "@/lib/technologies";
import {
  holderOrganizationSchema,
  holderProfilePayload,
  holderSignerSchema,
  holderStepErrors,
  toHolderValues,
  type HolderProfileValues,
} from "@/lib/holder-forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { PageHeading, ReadOnlyField } from "@/components/technologies/shared";
import { FormError, LoadError } from "@/components/admin-programme/kit";

/** Profil du detenteur et de son organisation (premiere action du message de bienvenue) : lecture, modification en modale. */
export function HolderProfileForm() {
  const { data: profile, isLoading, isError, error, refetch } = useHolderProfile();
  const [editing, setEditing] = useState(false);

  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6">
      <PageHeading
        title="Mon profil"
        description="Votre profil et celui de votre organisation."
        aside={
          profile ? (
            <Button type="button" onClick={() => setEditing(true)} data-testid="holder-profile-edit">
              <Pencil className="h-4 w-4" aria-hidden />
              Modifier mon profil
            </Button>
          ) : undefined
        }
      />
      {isError && !profile ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : isLoading || !profile ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Organisation</CardTitle>
              <CardDescription>Entreprise, université, centre de recherche ou agence que vous représentez.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-5 sm:grid-cols-2">
                <ReadOnlyField label="Nom de l'organisation">{profile.organization || "-"}</ReadOnlyField>
                <ReadOnlyField label="Type d'organisation">
                  {profile.holderType ? (HOLDER_TYPE_LABELS[profile.holderType] ?? profile.holderType) : "-"}
                </ReadOnlyField>
                <ReadOnlyField label="Pays">{profile.country || "-"}</ReadOnlyField>
                <ReadOnlyField label="Site internet">{profile.website || "-"}</ReadOnlyField>
                <div className="sm:col-span-2">
                  <ReadOnlyField label="Présentation de l'organisation">{profile.description || "-"}</ReadOnlyField>
                </div>
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Signataire</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-5 sm:grid-cols-2">
                <ReadOnlyField label="Nom complet">{profile.fullName || "-"}</ReadOnlyField>
                <ReadOnlyField label="Fonction">{profile.function || "-"}</ReadOnlyField>
                <ReadOnlyField label="Téléphone">{profile.phone || "-"}</ReadOnlyField>
                <ReadOnlyField label="Adresse e-mail du compte">{profile.email}</ReadOnlyField>
              </dl>
            </CardContent>
          </Card>
          {editing && <HolderProfileModal profile={profile} onClose={() => setEditing(false)} />}
        </>
      )}
    </div>
  );
}

function HolderProfileModal({ profile, onClose }: { profile: HolderProfile; onClose: () => void }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<HolderProfileValues>(() => toHolderValues(profile));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof HolderProfileValues>(key: K, value: HolderProfileValues[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function check(schema: typeof holderOrganizationSchema | typeof holderSignerSchema, field: keyof HolderProfileValues) {
    const found = holderStepErrors(schema, form);
    setErrors((previous) => ({ ...previous, [field]: found[field] ?? "" }));
    if (found[field]) {
      document.getElementById(field)?.focus();
      return false;
    }
    return true;
  }

  async function save() {
    setSaving(true);
    setFailure(null);
    try {
      await apiClient.patch<HolderProfile>("/detenteur/profil", holderProfilePayload(form));
      void queryClient.invalidateQueries({ queryKey: ["detenteur"] });
      void queryClient.invalidateQueries({ queryKey: ["session"] });
      push({ title: "Profil enregistré", variant: "success" });
      onClose();
    } catch (error) {
      setFailure(errorMessage(error));
      push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  const steps: ModalStep[] = [
    {
      id: "organisation",
      label: "Organisation",
      validate: () => check(holderOrganizationSchema, "organization"),
      content: (
        <div className="space-y-5">
          <div>
            <Label htmlFor="organization">Nom de l&apos;organisation</Label>
            <Input
              id="organization"
              value={form.organization}
              aria-invalid={Boolean(errors.organization)}
              aria-describedby={errors.organization ? "organization-error" : undefined}
              onChange={(e) => set("organization", e.target.value)}
            />
            <FieldError id="organization-error" message={errors.organization} />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="min-w-0">
              <Label htmlFor="holderType">Type d&apos;organisation</Label>
              <Select id="holderType" value={form.holderType} onChange={(e) => set("holderType", e.target.value)}>
                <option value="">Choisir…</option>
                {HOLDER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0">
              <Label htmlFor="country">Pays</Label>
              <Input id="country" value={form.country} onChange={(e) => set("country", e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="website">Site internet</Label>
            <Input id="website" type="url" inputMode="url" value={form.website} onChange={(e) => set("website", e.target.value)} />
          </div>
          <div>
            <Label htmlFor="description">Présentation de l&apos;organisation</Label>
            <Textarea id="description" rows={4} value={form.description} onChange={(e) => set("description", e.target.value)} />
          </div>
        </div>
      ),
    },
    {
      id: "signataire",
      label: "Signataire",
      validate: () => check(holderSignerSchema, "fullName"),
      content: (
        <div className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="min-w-0">
              <Label htmlFor="fullName">Nom complet</Label>
              <Input
                id="fullName"
                autoComplete="name"
                value={form.fullName}
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? "fullName-error" : undefined}
                onChange={(e) => set("fullName", e.target.value)}
              />
              <FieldError id="fullName-error" message={errors.fullName} />
            </div>
            <div className="min-w-0">
              <Label htmlFor="function">Fonction</Label>
              <Input id="function" value={form.function} onChange={(e) => set("function", e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="phone">Téléphone</Label>
            <Input id="phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
            <HelpText>Format international (ex. +51 1 234 5678).</HelpText>
          </div>
          <p className="text-sm text-muted-foreground">
            Adresse e-mail du compte : <span className="font-medium text-foreground">{profile.email}</span>
          </p>
          <FormError message={failure} />
        </div>
      ),
    },
  ];

  return (
    <MultiStepModal
      open
      onClose={onClose}
      title="Modifier mon profil"
      icon={<UserCog />}
      size="lg"
      steps={steps}
      onSubmit={save}
      submitLabel="Enregistrer mon profil"
      submitting={saving}
    />
  );
}
