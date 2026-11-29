"use client";

import { FicheCallout } from "@/components/registration/fiche-callout";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { KeyRound, UserCircle2 } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { changePasswordSchema } from "@/modules/auth/schemas";

type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, FieldError } from "@/components/ui/form-fields";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/misc";
import { Reveal } from "@/components/motion/reveal";

interface MentorProfile {
  type?: string;
  organization?: string | null;
  department?: string | null;
  title?: string | null;
  expertiseAreas?: string[] | null;
}

const MENTOR_TYPE_LABELS: Record<string, string> = {
  PROFESSOR: "Professeur",
  EXPERT: "Expert",
};

export default function ProfesseurProfilPage() {
  const { user, isLoading } = useSession();
  const mentorProfile = user?.mentorProfile as MentorProfile | null;
  const fields: [string, string | null | undefined][] = [
    ["Nom", user?.fullName],
    [
      "Profil",
      mentorProfile?.type
        ? (MENTOR_TYPE_LABELS[mentorProfile.type] ?? mentorProfile.type)
        : null,
    ],
    ["Email", user?.email],
    ["Établissement ou organisation", mentorProfile?.organization],
    ["Département", mentorProfile?.department],
    ["Titre", mentorProfile?.title],
  ];

  return (
    <div className="space-y-8">
      <Reveal>
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">
            Mon profil
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Vos informations de mentor et vos paramètres de sécurité.
          </p>
        </div>
      </Reveal>

      {/* Fiche d'enregistrement du profil (FE-GCL-*-2026). */}
      <FicheCallout />

      <Reveal delay={0.05}>
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <UserCircle2 className="h-5 w-5 text-primary" />
              <CardTitle>Informations de mentor</CardTitle>
            </div>
            <CardDescription>
              Ces informations sont gérées par l&apos;équipe du programme.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="h-5 w-2/3" />
              </div>
            ) : (
              <dl className="grid gap-4 sm:grid-cols-2">
                {fields.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {label}
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-foreground">
                      {value || "-"}
                    </dd>
                  </div>
                ))}
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Domaines d&apos;expertise
                  </dt>
                  <dd className="mt-1.5 flex flex-wrap gap-1.5">
                    {mentorProfile?.expertiseAreas &&
                    mentorProfile.expertiseAreas.length > 0 ? (
                      mentorProfile.expertiseAreas.map((area) => (
                        <Badge key={area} tone="accent">
                          {area}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-sm text-muted-foreground">-</span>
                    )}
                  </dd>
                </div>
              </dl>
            )}
          </CardContent>
        </Card>
      </Reveal>

      <Reveal delay={0.1}>
        <ChangePasswordCard />
      </Reveal>
    </div>
  );
}

function ChangePasswordCard() {
  const { push } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
  });

  async function onSubmit(values: ChangePasswordInput) {
    setSubmitting(true);
    try {
      await apiClient.post("/auth/change-password", values);
      push({ title: "Mot de passe mis à jour", variant: "success" });
      reset();
    } catch (error) {
      if (error instanceof ApiClientError) {
        push({
          title: "Impossible de changer le mot de passe",
          description: error.message,
          variant: "error",
        });
      } else {
        push({
          title: "Erreur",
          description: "Une erreur inattendue est survenue.",
          variant: "error",
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-primary" />
          <CardTitle>Changer le mot de passe</CardTitle>
        </div>
        <CardDescription>
          Choisissez un mot de passe fort et unique pour votre compte.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="max-w-md space-y-4"
          noValidate
        >
          <div>
            <Label htmlFor="currentPassword">Mot de passe actuel</Label>
            <Input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              {...register("currentPassword")}
            />
            <FieldError message={errors.currentPassword?.message} />
          </div>
          <div>
            <Label htmlFor="newPassword">Nouveau mot de passe</Label>
            <Input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              {...register("newPassword")}
            />
            <FieldError message={errors.newPassword?.message} />
          </div>
          <Button type="submit" loading={submitting}>
            Mettre à jour le mot de passe
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
