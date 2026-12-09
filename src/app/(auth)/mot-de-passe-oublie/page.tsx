"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { requestPasswordResetSchema } from "@/modules/auth/schemas";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input, Label, FieldError } from "@/components/ui/form-fields";
import { apiClient } from "@/lib/api-client";
import { solveAltcha } from "@/lib/altcha";
import { RESET_ANTIBOT_MESSAGE, passwordResetFailure } from "@/lib/password-reset";
import { COURRIEL_BRANCHE, LienContact } from "@/components/public/service-notices";

type FormValues = z.infer<typeof requestPasswordResetSchema>;

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(requestPasswordResetSchema) });

  async function onSubmit(values: FormValues) {
    setSubmitting(true);
    setFailure(null);
    try {
      let altcha: string;
      try {
        altcha = await solveAltcha();
      } catch {
        setFailure(RESET_ANTIBOT_MESSAGE);
        return;
      }
      await apiClient.post("/auth/password-reset/request", { ...values, altcha });
      setSent(true);
    } catch (error) {
      // AUTH-04 : reponse identique que le compte existe ou non ; seule une panne reelle est annoncee.
      const message = passwordResetFailure(error);
      if (message) setFailure(message);
      else setSent(true);
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <div className="text-center">
        <MailCheck className="mx-auto h-12 w-12 text-primary" />
        <h1 className="mt-4 font-display text-2xl font-bold text-foreground">
          {COURRIEL_BRANCHE ? "Email envoyé" : "Demande enregistrée"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {COURRIEL_BRANCHE ? (
            "Si un compte existe avec cette adresse, un lien de réinitialisation valable 15 minutes vient d'être envoyé."
          ) : (
            <>
              L&apos;envoi de courriels n&apos;est pas encore actif : le lien de réinitialisation ne peut pas vous parvenir. Pour
              retrouver l&apos;accès à votre compte, <LienContact>contactez l&apos;équipe du Programme</LienContact>.
            </>
          )}
        </p>
        <Link href="/connexion">
          <Button className="mt-8 w-full justify-center">Retour à la connexion</Button>
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Mot de passe oublié</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {COURRIEL_BRANCHE
          ? "Indiquez votre adresse email, nous vous enverrons un lien de réinitialisation."
          : "Indiquez votre adresse email. L'envoi automatique de courriels n'est pas encore actif : contactez l'équipe du Programme si vous êtes bloqué."}
      </p>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5" noValidate>
        <div>
          <Label htmlFor="email">Adresse email</Label>
          <Input id="email" type="email" autoComplete="email" {...register("email")} />
          <FieldError message={errors.email?.message} />
        </div>
        {failure && (
          <p role="alert" className="text-sm text-danger" data-testid="reset-failure">
            {failure}
          </p>
        )}
        {!COURRIEL_BRANCHE && (
          <p className="text-sm text-muted-foreground">
            Pour retrouver l&apos;accès à votre compte, <LienContact>contactez l&apos;équipe du Programme</LienContact>.
          </p>
        )}
        <Button type="submit" className="w-full justify-center" size="lg" loading={submitting}>
          {COURRIEL_BRANCHE ? "Envoyer le lien" : "Envoyer la demande"}
        </Button>
      </form>
    </div>
  );
}
