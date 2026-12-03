"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { passwordSchema } from "@/modules/auth/schemas";
import { Button } from "@/components/ui/button";
import { Input, Label, FieldError, HelpText } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { COURRIEL_BRANCHE, LienContact } from "@/components/public/service-notices";

const formSchema = z.object({ newPassword: passwordSchema });
type FormValues = z.infer<typeof formSchema>;

export default function ResetPasswordPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { push } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema) });

  async function onSubmit(values: FormValues) {
    setSubmitting(true);
    try {
      await apiClient.post("/auth/password-reset/confirm", { token, newPassword: values.newPassword });
      push({ title: "Mot de passe réinitialisé", description: "Vous pouvez maintenant vous connecter.", variant: "success" });
      router.push("/connexion");
    } catch (error) {
      if (error instanceof ApiClientError) {
        push({ title: "Lien invalide ou expiré", description: error.message, variant: "error" });
      } else {
        push({ title: "Réinitialisation impossible", description: "Une erreur inattendue est survenue. Réessayez.", variant: "error" });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={true}
      onClose={() => router.push("/connexion")}
      title="Nouveau mot de passe"
      description="Choisissez un nouveau mot de passe pour votre compte."
      size="sm"
      locked={submitting}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div>
          <Label htmlFor="newPassword">Nouveau mot de passe</Label>
          <Input id="newPassword" type="password" autoComplete="new-password" {...register("newPassword")} />
          <FieldError message={errors.newPassword?.message} />
          <HelpText>12 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.</HelpText>
        </div>
        <Button type="submit" className="w-full justify-center" size="lg" loading={submitting}>
          Réinitialiser le mot de passe
        </Button>
        {!COURRIEL_BRANCHE && (
          <p className="text-sm text-muted-foreground">
            Lien expiré ? L&apos;envoi de courriels n&apos;est pas encore actif : un nouveau lien ne peut pas vous parvenir.{" "}
            <LienContact />.
          </p>
        )}
      </form>
    </Modal>
  );
}
