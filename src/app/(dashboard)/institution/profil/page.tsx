"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Building2 } from "lucide-react";
import type { z } from "zod";
import { useSession, useInvalidateSession } from "@/hooks/use-session";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { changePasswordSchema } from "@/modules/auth/schemas";

type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input, Label, FieldError, HelpText } from "@/components/ui/form-fields";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { FicheCallout } from "@/components/registration/fiche-callout";

interface CompanyProfile {
  name?: string;
  rccm?: string;
  nif?: string;
  sector?: string;
  address?: string;
  website?: string;
  description?: string;
}

function ProfileField({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm text-foreground">{value?.trim() ? value : "-"}</p>
    </div>
  );
}

export default function InstitutionProfilPage() {
  const { user, isLoading } = useSession();
  const invalidateSession = useInvalidateSession();
  const { push } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const company = (user?.companyProfile ?? null) as CompanyProfile | null;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordInput>({ resolver: zodResolver(changePasswordSchema) });

  async function onSubmit(values: ChangePasswordInput) {
    setSubmitting(true);
    try {
      await apiClient.post("/auth/change-password", values);
      push({ title: "Mot de passe modifié", variant: "success" });
      reset();
      invalidateSession();
    } catch (error) {
      const description = error instanceof ApiClientError ? error.message : "Une erreur inattendue est survenue.";
      push({ title: "Modification impossible", description, variant: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Mon profil</h1>
        <p className="mt-1 text-sm text-muted-foreground">Informations de votre institution et sécurité du compte.</p>
      </div>

      {/* Fiche d'enregistrement FE-GCL-DONNEUR-ORDRES-2026. */}
      <FicheCallout />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            Informations de l&apos;institution
          </CardTitle>
          <CardDescription>
            Ces informations proviennent de votre inscription. La modification en ligne n&apos;est pas encore
            disponible : contactez l&apos;équipe du programme pour toute correction.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement…</p>
          ) : !company ? (
            <p className="text-sm text-muted-foreground">Aucune information d&apos;institution disponible.</p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              <ProfileField label="Nom de l'institution" value={company.name} />
              <ProfileField label="Secteur" value={company.sector} />
              <ProfileField label="RCCM" value={company.rccm} />
              <ProfileField label="NIF" value={company.nif} />
              <ProfileField label="Adresse" value={company.address} />
              <ProfileField label="Site web" value={company.website} />
              <div className="sm:col-span-2">
                <ProfileField label="Description" value={company.description} />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            Changer le mot de passe
          </CardTitle>
          <CardDescription>Choisissez un mot de passe robuste, différent de vos autres mots de passe.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <div>
              <Label htmlFor="currentPassword">Mot de passe actuel</Label>
              <Input id="currentPassword" type="password" autoComplete="current-password" {...register("currentPassword")} />
              <FieldError message={errors.currentPassword?.message} />
            </div>

            <div>
              <Label htmlFor="newPassword">Nouveau mot de passe</Label>
              <Input id="newPassword" type="password" autoComplete="new-password" {...register("newPassword")} />
              <FieldError message={errors.newPassword?.message} />
              <HelpText>12 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.</HelpText>
            </div>

            <Button type="submit" loading={submitting}>
              Mettre à jour le mot de passe
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
