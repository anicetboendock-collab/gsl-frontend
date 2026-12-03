"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { requestPasswordResetSchema } from "@/modules/auth/schemas";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input, Label, FieldError } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { apiClient } from "@/lib/api-client";
import { solveAltcha } from "@/lib/altcha";
import { RESET_ANTIBOT_MESSAGE, passwordResetFailure } from "@/lib/password-reset";
import { COURRIEL_BRANCHE, LienContact } from "@/components/public/service-notices";

type FormValues = z.infer<typeof requestPasswordResetSchema>;

export default function ForgotPasswordPage() {
  const router = useRouter();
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

  return (
    <Modal
      open={true}
      onClose={() => router.push("/connexion")}
      title={sent ? (COURRIEL_BRANCHE ? "Email envoyé" : "Demande transmise") : "Mot de passe oublié"}
      description={
        sent
          ? undefined
          : COURRIEL_BRANCHE
            ? "Indiquez votre adresse email, nous vous enverrons un lien de réinitialisation."
            : "L'envoi de courriels n'est pas encore actif : le lien de réinitialisation ne vous parviendra pas."
      }
      size="sm"
      locked={submitting}
    >
      {sent ? (
        <div className="text-center">
          <MailCheck className="mx-auto h-12 w-12 text-primary" />
          {COURRIEL_BRANCHE ? (
            <p className="mt-4 text-sm text-muted-foreground">
              Si un compte existe avec cette adresse, un lien de réinitialisation valable 15 minutes vient
              d&apos;être envoyé.
            </p>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              L&apos;envoi de courriels n&apos;est pas encore actif : aucun lien de réinitialisation ne vous parviendra. Pour
              retrouver l&apos;accès à votre compte, <LienContact>contactez l&apos;équipe du Programme</LienContact>.
            </p>
          )}
          <Link href="/connexion">
            <Button className="mt-6 w-full justify-center">Retour à la connexion</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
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
      )}
    </Modal>
  );
}
