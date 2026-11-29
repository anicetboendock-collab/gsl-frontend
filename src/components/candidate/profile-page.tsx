"use client";

import { FicheCallout } from "@/components/registration/fiche-callout";
import { useState } from "react";
import { ResearcherProfileCard } from "@/components/candidate/researcher-profile-card";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useSession, useInvalidateSession } from "@/hooks/use-session";
import { changePasswordSchema } from "@/modules/auth/schemas";
import type { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, FieldError } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { Reveal } from "@/components/motion/reveal";
import { useToast } from "@/components/ui/toast";

type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

interface MfaSetupResponse {
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

/** Profil du candidat : compte et securite ; le chercheur y renseigne en plus son affiliation. */
export default function CandidateProfilePage() {
  const { user, isLoading, hasRole } = useSession();
  const { push } = useToast();

  if (isLoading || !user) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Reveal>
        <h1 className="font-display text-2xl font-bold text-foreground">Mon profil</h1>
        <p className="mt-1 text-sm text-muted-foreground">Gérez vos informations de connexion et votre sécurité.</p>
      </Reveal>

      {/* Fiche d'enregistrement du profil (FE-GCL-*-2026). */}
      <FicheCallout />

      <Reveal delay={0.05}>
        <Card>
          <CardHeader>
            <CardTitle>Informations du compte</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Nom complet</p>
                <p className="mt-1 text-sm text-foreground">{user.fullName}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Email</p>
                <p className="mt-1 text-sm text-foreground">{user.email}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Double authentification
              </p>
              <div className="mt-1">
                {user.mfaEnabled ? (
                  <Badge tone="success">Activée</Badge>
                ) : (
                  <Badge tone="muted">Désactivée</Badge>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </Reveal>

      {hasRole("RESEARCHER") && (
        <Reveal delay={0.08}>
          <ResearcherProfileCard />
        </Reveal>
      )}

      <Reveal delay={0.1}>
        <ChangePasswordCard onDone={(msg) => push({ title: "Mot de passe modifié", description: msg, variant: "success" })} />
      </Reveal>

      <Reveal delay={0.15}>
        <MfaCard mfaEnabled={user.mfaEnabled} />
      </Reveal>
    </div>
  );
}

function ChangePasswordCard({ onDone }: { onDone: (msg: string) => void }) {
  const { push } = useToast();
  const [submitting, setSubmitting] = useState(false);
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
      reset();
      onDone("Vous serez déconnecté(e) lors de votre prochaine navigation ; reconnectez-vous avec votre nouveau mot de passe.");
    } catch (error) {
      push({
        title: "Échec du changement de mot de passe",
        description: error instanceof ApiClientError ? error.message : "Réessayez.",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Changer le mot de passe</CardTitle>
        <CardDescription>Utilisez un mot de passe fort et unique.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <Label htmlFor="currentPassword">Mot de passe actuel</Label>
            <Input id="currentPassword" type="password" autoComplete="current-password" {...register("currentPassword")} />
            <FieldError message={errors.currentPassword?.message} />
          </div>
          <div>
            <Label htmlFor="newPassword">Nouveau mot de passe</Label>
            <Input id="newPassword" type="password" autoComplete="new-password" {...register("newPassword")} />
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

function MfaCard({ mfaEnabled }: { mfaEnabled: boolean }) {
  const { push } = useToast();
  const invalidateSession = useInvalidateSession();
  const [setupData, setSetupData] = useState<MfaSetupResponse | null>(null);
  const [code, setCode] = useState("");
  const [starting, setStarting] = useState(false);
  const [verifying, setVerifying] = useState(false);

  async function handleStartSetup() {
    setStarting(true);
    try {
      // POST /auth/mfa/setup repond sans enveloppe `data` (accounts/api.py MfaSetupView) : les deux formes sont acceptees.
      const res = (await apiClient.post<MfaSetupResponse>("/auth/mfa/setup")) as unknown as { data?: MfaSetupResponse } & Partial<MfaSetupResponse>;
      const payload = res.data ?? (res.qrCodeDataUrl ? { otpauthUrl: res.otpauthUrl ?? "", qrCodeDataUrl: res.qrCodeDataUrl } : null);
      if (payload) setSetupData(payload);
    } catch (error) {
      push({
        title: "Impossible d'initier la double authentification",
        description: error instanceof ApiClientError ? error.message : "Réessayez.",
        variant: "error",
      });
    } finally {
      setStarting(false);
    }
  }

  async function handleVerify() {
    setVerifying(true);
    try {
      await apiClient.post("/auth/mfa/verify", { code });
      push({ title: "Double authentification activée", variant: "success" });
      setSetupData(null);
      setCode("");
      invalidateSession();
    } catch (error) {
      push({
        title: "Code invalide",
        description: error instanceof ApiClientError ? error.message : "Réessayez.",
        variant: "error",
      });
    } finally {
      setVerifying(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {mfaEnabled ? <ShieldCheck className="h-5 w-5 text-success" /> : <ShieldOff className="h-5 w-5 text-muted-foreground" />}
          Double authentification
        </CardTitle>
        <CardDescription>Ajoutez une couche de sécurité supplémentaire à votre compte.</CardDescription>
      </CardHeader>
      <CardContent>
        {mfaEnabled ? (
          <Badge tone="success">Activée</Badge>
        ) : setupData ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Scannez ce code QR avec votre application d&apos;authentification (Google Authenticator, Authy...) puis
              saisissez le code à 6 chiffres généré.
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setupData.qrCodeDataUrl} alt="Code QR de double authentification" className="h-40 w-40 rounded-lg border border-border" />
            <div className="max-w-xs">
              <Label htmlFor="mfaCode">Code à 6 chiffres</Label>
              <Input
                id="mfaCode"
                inputMode="numeric"
                maxLength={6}
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <Button onClick={handleVerify} loading={verifying} disabled={code.length !== 6}>
              Confirmer
            </Button>
          </div>
        ) : (
          <Button onClick={handleStartSetup} loading={starting}>
            Activer la double authentification
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
