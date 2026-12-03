"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { HOLDER_TYPES, useHolderProfile, type HolderProfile } from "@/lib/technologies";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { PageHeading } from "@/components/technologies/shared";
import { LoadError } from "@/components/admin-programme/kit";

type ProfileForm = {
  fullName: string;
  phone: string;
  organization: string;
  holderType: string;
  country: string;
  website: string;
  function: string;
  description: string;
};

function toForm(profile: HolderProfile): ProfileForm {
  return {
    fullName: profile.fullName,
    phone: profile.phone ?? "",
    organization: profile.organization,
    holderType: profile.holderType ?? "",
    country: profile.country ?? "",
    website: profile.website ?? "",
    function: profile.function ?? "",
    description: profile.description ?? "",
  };
}

/** Profil du detenteur et de son organisation (premiere action du message de bienvenue). */
export function HolderProfileForm() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data: profile, isLoading, isError, error, refetch } = useHolderProfile();
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile && form === null) setForm(toForm(profile));
  }, [profile, form]);

  function set<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) {
    setForm((f) => (f ? { ...f, [key]: value } : f));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const payload: Record<string, string | null> = {
        organization: form.organization,
        holderType: form.holderType || null,
        country: form.country,
        website: form.website,
        function: form.function,
        description: form.description,
        phone: form.phone,
      };
      if (form.fullName.trim().length >= 2) payload.fullName = form.fullName.trim();
      const res = await apiClient.patch<HolderProfile>("/detenteur/profil", payload);
      if (res.data) setForm(toForm(res.data));
      void queryClient.invalidateQueries({ queryKey: ["detenteur"] });
      void queryClient.invalidateQueries({ queryKey: ["session"] });
      push({ title: "Profil enregistré", variant: "success" });
    } catch (error) {
      push({ title: "Enregistrement impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6">
      <PageHeading title="Mon profil" description="Votre profil et celui de votre organisation." />
      {isError && !profile ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : isLoading || !form ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <form onSubmit={save} className="space-y-6" noValidate>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Organisation</CardTitle>
              <CardDescription>Entreprise, université, centre de recherche ou agence que vous représentez.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <Label htmlFor="organization">Nom de l&apos;organisation</Label>
                <Input id="organization" value={form.organization} onChange={(e) => set("organization", e.target.value)} />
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
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Signataire</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="min-w-0">
                  <Label htmlFor="fullName">Nom complet</Label>
                  <Input id="fullName" autoComplete="name" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} />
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
                Adresse e-mail du compte : <span className="font-medium text-foreground">{profile?.email}</span>
              </p>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              Enregistrer mon profil
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
