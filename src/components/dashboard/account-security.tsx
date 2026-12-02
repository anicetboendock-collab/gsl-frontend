"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, ShieldCheck, ShieldOff } from "lucide-react";
import type { z } from "zod";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useInvalidateSession } from "@/hooks/use-session";
import { changePasswordSchema } from "@/modules/auth/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

interface MfaSetupResponse {
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

/** Changement de mot de passe : la carte propose un bouton, le formulaire s'ouvre en modale. */
export function ChangePasswordCard() {
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordInput>({ resolver: zodResolver(changePasswordSchema) });

  function close() {
    setOpen(false);
    reset();
  }

  async function onSubmit(values: ChangePasswordInput) {
    setSubmitting(true);
    try {
      await apiClient.post("/auth/change-password", values);
      close();
      push({
        title: "Mot de passe modifié",
        description:
          "Vous serez déconnecté(e) lors de votre prochaine navigation ; reconnectez-vous avec votre nouveau mot de passe.",
        variant: "success",
      });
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
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" aria-hidden />
          Mot de passe
        </CardTitle>
        <CardDescription>Utilisez un mot de passe fort et unique.</CardDescription>
      </CardHeader>
      <CardContent>
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          Changer le mot de passe
        </Button>
      </CardContent>
      <Modal
        open={open}
        onClose={close}
        locked={submitting}
        title="Changer le mot de passe"
        description="Saisissez votre mot de passe actuel puis le nouveau."
        size="sm"
        icon={<KeyRound />}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={close} disabled={submitting} className="text-muted-foreground">
              Annuler
            </Button>
            <Button type="submit" form="change-password-form" loading={submitting}>
              Mettre à jour le mot de passe
            </Button>
          </>
        }
      >
        <form id="change-password-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
        </form>
      </Modal>
    </Card>
  );
}

/** Double authentification : le bouton lance l'activation, le QR et la saisie du code s'affichent en modale. */
export function MfaCard({ mfaEnabled }: { mfaEnabled: boolean }) {
  const { push } = useToast();
  const invalidateSession = useInvalidateSession();
  const [setupData, setSetupData] = useState<MfaSetupResponse | null>(null);
  const [code, setCode] = useState("");
  const [starting, setStarting] = useState(false);
  const [verifying, setVerifying] = useState(false);

  async function handleStartSetup() {
    setStarting(true);
    try {
      // POST /auth/mfa/setup répond sans enveloppe `data` : les deux formes sont acceptées.
      const res = (await apiClient.post<MfaSetupResponse>("/auth/mfa/setup")) as unknown as {
        data?: MfaSetupResponse;
      } & Partial<MfaSetupResponse>;
      const payload =
        res.data ?? (res.qrCodeDataUrl ? { otpauthUrl: res.otpauthUrl ?? "", qrCodeDataUrl: res.qrCodeDataUrl } : null);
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

  function close() {
    setSetupData(null);
    setCode("");
  }

  async function handleVerify() {
    setVerifying(true);
    try {
      await apiClient.post("/auth/mfa/verify", { code });
      push({ title: "Double authentification activée", variant: "success" });
      close();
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
          {mfaEnabled ? (
            <ShieldCheck className="h-5 w-5 text-success" aria-hidden />
          ) : (
            <ShieldOff className="h-5 w-5 text-muted-foreground" aria-hidden />
          )}
          Double authentification
        </CardTitle>
        <CardDescription>Ajoutez une couche de sécurité supplémentaire à votre compte.</CardDescription>
      </CardHeader>
      <CardContent>
        {mfaEnabled ? (
          <Badge tone="success">Activée</Badge>
        ) : (
          <Button onClick={handleStartSetup} loading={starting}>
            Activer la double authentification
          </Button>
        )}
      </CardContent>
      <Modal
        open={setupData !== null}
        onClose={close}
        locked={verifying}
        title="Activer la double authentification"
        description="Scannez le code QR avec votre application d'authentification (Google Authenticator, Authy…), puis saisissez le code à 6 chiffres."
        size="sm"
        icon={<ShieldCheck />}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={close} disabled={verifying} className="text-muted-foreground">
              Annuler
            </Button>
            <Button onClick={handleVerify} loading={verifying} disabled={code.length !== 6}>
              Confirmer
            </Button>
          </>
        }
      >
        {setupData && (
          <div className="space-y-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={setupData.qrCodeDataUrl}
              alt="Code QR de double authentification"
              className="mx-auto h-40 w-40 rounded-lg border border-border"
            />
            <div>
              <Label htmlFor="mfaCode">Code à 6 chiffres</Label>
              <Input
                id="mfaCode"
                inputMode="numeric"
                maxLength={6}
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}
