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

type FormValues = z.infer<typeof requestPasswordResetSchema>;

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(requestPasswordResetSchema) });

  async function onSubmit(values: FormValues) {
    setSubmitting(true);
    try {
      await apiClient.post("/auth/password-reset/request", { ...values, altcha: await solveAltcha() });
    } finally {
      // AUTH-04 : reponse volontairement identique que le compte existe ou non.
      setSubmitting(false);
      setSent(true);
    }
  }

  if (sent) {
    return (
      <div className="text-center">
        <MailCheck className="mx-auto h-12 w-12 text-primary" />
        <h1 className="mt-4 font-display text-2xl font-bold text-foreground">Email envoyé</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Si un compte existe avec cette adresse, un lien de réinitialisation valable 15 minutes vient
          d&apos;être envoyé.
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
        Indiquez votre adresse email, nous vous enverrons un lien de réinitialisation.
      </p>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5" noValidate>
        <div>
          <Label htmlFor="email">Adresse email</Label>
          <Input id="email" type="email" autoComplete="email" {...register("email")} />
          <FieldError message={errors.email?.message} />
        </div>
        <Button type="submit" className="w-full justify-center" size="lg" loading={submitting}>
          Envoyer le lien
        </Button>
      </form>
    </div>
  );
}
