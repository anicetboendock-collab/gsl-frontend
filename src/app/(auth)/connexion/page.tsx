"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { withNext } from "@/components/auth/registration-logic";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck } from "lucide-react";
import { loginSchema, type LoginInput } from "@/modules/auth/schemas";
import { Button } from "@/components/ui/button";
import { Input, Label, FieldError } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";
import { ResendVerificationLink } from "@/components/kyu/kyu-register-form";
import { useInvalidateSession, type SessionUser } from "@/hooks/use-session";
import { postLoginPath } from "@/lib/role-routes";
import { MOCK_PROFILES } from "@/lib/offline-mock/profiles";
import { useQuery } from "@tanstack/react-query";
import { ShieldAlert, Zap } from "lucide-react";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { push } = useToast();
  const invalidateSession = useInvalidateSession();
  const [needsMfa, setNeedsMfa] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [lockedMessage, setLockedMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    unregister,
    formState: { errors },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  // Double authentification : le curseur passe sur le champ du code des qu'il apparait.
  useEffect(() => {
    if (needsMfa && !submitting) setFocus("mfaCode");
  }, [needsMfa, submitting, setFocus]);

  // Autre adresse : le code demande et les messages concernaient le compte precedent.
  function resetAccountState() {
    setUnverifiedEmail(null);
    setLockedMessage(null);
    if (needsMfa) {
      setNeedsMfa(false);
      unregister("mfaCode");
    }
  }

  async function onSubmit(values: LoginInput) {
    setSubmitting(true);
    setLockedMessage(null);
    try {
      await apiClient.post("/auth/login", values);
      invalidateSession();
      push({ title: "Connexion réussie", variant: "success" });
      // Etudiant au dossier KYU non valide : le parcours KYU est la seule destination (KYU-INS-11).
      const me = await apiClient.get<SessionUser>("/auth/me").catch(() => null);
      router.push(postLoginPath(me?.data, searchParams.get("next")));
    } catch (error) {
      if (error instanceof ApiClientError && error.code === "MFA_REQUIRED") {
        setNeedsMfa(true);
        push({ title: "Code de sécurité requis", description: "Renseignez le code de votre application d'authentification.", variant: "info" });
      } else if (error instanceof ApiClientError && error.code === "EMAIL_NOT_VERIFIED") {
        setUnverifiedEmail(values.email);
        push({ title: "Adresse e-mail non confirmée", description: error.message, variant: "warning" });
      } else if (error instanceof ApiClientError && error.code === "ACCOUNT_LOCKED") {
        // Message du serveur, garde a l'ecran (la notification disparait seule).
        setLockedMessage(error.message);
        push({ title: "Compte verrouillé", description: error.message, variant: "error" });
      } else if (error instanceof ApiClientError) {
        push({ title: "Connexion impossible", description: error.message, variant: "error" });
      } else {
        push({ title: "Erreur", description: "Une erreur inattendue est survenue.", variant: "error" });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={true}
      onClose={() => router.push("/")}
      title="Connexion"
      description="Accédez à votre espace GCL."
      size="sm"
      locked={submitting}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div>
          <Label htmlFor="email">Adresse email</Label>
          <Input id="email" type="email" autoComplete="email" {...register("email", { onChange: resetAccountState })} />
          <FieldError message={errors.email?.message} />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Mot de passe</Label>
            <Link href="/mot-de-passe-oublie" className="text-xs font-medium text-primary hover:underline">
              Mot de passe oublié ?
            </Link>
          </div>
          <Input id="password" type="password" autoComplete="current-password" {...register("password")} />
          <FieldError message={errors.password?.message} />
        </div>

        {needsMfa && (
          <div>
            <Label htmlFor="mfaCode" className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-primary" /> Code d&apos;authentification (6 chiffres)
            </Label>
            <Input id="mfaCode" inputMode="numeric" maxLength={6} autoComplete="one-time-code" {...register("mfaCode")} />
            <FieldError message={errors.mfaCode?.message} />
          </div>
        )}

        <Button type="submit" className="w-full justify-center" size="lg" loading={submitting}>
          Se connecter
        </Button>
      </form>

      <OfflineHelperBox onQuickLogin={(email) => {
        setValue("email", email);
        setValue("password", "Decouverte!2026#GCL");
      }} />

      {lockedMessage && (
        <div role="alert" className="mt-5 rounded-xl bg-danger/10 p-4 text-sm text-foreground" data-testid="account-locked">
          {lockedMessage}
        </div>
      )}

      {unverifiedEmail && (
        <div role="alert" className="mt-5 rounded-xl bg-warning/10 p-4 text-sm">
          <p className="text-foreground">
            Confirmez d&apos;abord votre adresse e-mail en cliquant sur le lien reçu. Vous ne l&apos;avez pas reçu ou il a expiré ?
          </p>
          <ResendVerificationLink email={unverifiedEmail} className="mt-3 w-full justify-center" />
        </div>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Pas encore de compte ?{" "}
        <Link href={withNext("/inscription", searchParams.get("next"))} className="font-medium text-primary hover:underline">
          Rejoindre le programme
        </Link>
      </p>
    </Modal>
  );
}

function OfflineHelperBox({ onQuickLogin }: { onQuickLogin: (email: string) => void }) {
  const { data: health } = useQuery({
    queryKey: ["health-probe"],
    queryFn: async () => {
      try {
        const res = await apiClient.get<{ mode?: string }>("/health");
        return res as unknown as { mode?: string };
      } catch {
        return { mode: "offline_mock" };
      }
    },
    staleTime: 5_000,
  });

  if (health?.mode !== "offline_mock") return null;

  return (
    <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50/80 p-4 text-xs text-amber-900 shadow-sm">
      <div className="flex items-center gap-1.5 font-bold text-amber-800">
        <ShieldAlert className="h-4 w-4 text-amber-600" />
        Backend Django hors-ligne détecté
      </div>
      <p className="mt-1 text-[11px] text-amber-700">
        Le mode hors-ligne est activé. Vous pouvez vous connecter avec n&apos;importe quel e-mail ci-dessous ou utiliser le sélecteur flottant en bas à droite :
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {MOCK_PROFILES.slice(0, 8).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onQuickLogin(p.email)}
            className="flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-900 transition-colors hover:bg-amber-100"
          >
            <Zap className="h-3 w-3 text-amber-500" />
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
