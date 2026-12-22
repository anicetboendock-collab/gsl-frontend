"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MailCheck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ModalStep } from "@/components/ui/multi-step-modal";
import { Input, Label, FieldError, HelpText } from "@/components/ui/form-fields";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { solveAltcha } from "@/lib/altcha";
import { useToast } from "@/components/ui/toast";
import { normalizePhone } from "@/lib/kyu/validation";
import { TermsConsent } from "@/components/auth/terms-consent";
import { PoliciesConsent } from "@/components/auth/policies-consent";
import { KYU_STEP_FIELDS, kyuRegisterBody } from "@/components/auth/registration-logic";
import { COURRIEL_BRANCHE, SMS_BRANCHE } from "@/components/public/service-notices";
import { contactHref } from "@/lib/public-links";
import { cn } from "@/lib/cn";

/**
 * Etape 1 du KYU (KYU-INS-01 a 03, 06) : e-mail, telephone (E.164, +243 par
 * defaut), mot de passe, acceptation de la politique de donnees, preuve
 * anti-robot ALTCHA. Les domaines jetables sont refuses des la saisie.
 */
const kyuRegisterSchema = z.object({
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide.").max(255),
  phone: z
    .string()
    .trim()
    .refine((v) => normalizePhone(v) !== null, "Numéro invalide : format international, +243 par défaut (ex. +243 812 345 678 ou 0812345678)."),
  password: z
    .string()
    .min(12, "Le mot de passe doit contenir au moins 12 caractères.")
    .max(128, "128 caractères au plus.")
    .regex(/[a-z]/, "Le mot de passe doit contenir une minuscule.")
    .regex(/[A-Z]/, "Le mot de passe doit contenir une majuscule.")
    .regex(/[0-9]/, "Le mot de passe doit contenir un chiffre.")
    .regex(/[^a-zA-Z0-9]/, "Le mot de passe doit contenir un caractère spécial."),
  acceptDataPolicy: z.literal(true, { errorMap: () => ({ message: "L'acceptation de la politique de traitement des données est obligatoire." }) }),
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: "Vous devez accepter les Conditions d'utilisation et la Politique de confidentialité." }),
  }),
  acceptPolicies: z.literal(true, {
    errorMap: () => ({ message: "Vous devez accepter la Politique anticorruption et la Politique de tolérance zéro." }),
  }),
});
type KyuRegisterInput = z.infer<typeof kyuRegisterSchema>;

export function ResendVerificationLink({ email, className }: { email: string; className?: string }) {
  const { push } = useToast();
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  async function resend() {
    setBusy(true);
    try {
      const res = await apiClient.post<never>("/kyu/inscription/renvoi-lien", { email, altcha: await solveAltcha() });
      push({ title: "Lien renvoyé", description: (res.message as string | undefined) ?? undefined, variant: "info" });
      setCooldown(60);
    } catch (error) {
      push({ title: "Renvoi impossible", description: error instanceof Error ? error.message : undefined, variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  // Courriel non branché : un renvoi n'arriverait pas, le recours est le Programme.
  if (!COURRIEL_BRANCHE) {
    return (
      <Link href={contactHref("technique")} className={cn("focus-ring inline-flex min-h-10 items-center rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface-muted", className)}>
        Contacter l&apos;équipe du Programme
      </Link>
    );
  }

  return (
    <Button type="button" variant="outline" className={className} loading={busy} disabled={cooldown > 0} onClick={() => void resend()}>
      {cooldown > 0 ? `Renvoyer le lien (${cooldown} s)` : "Renvoyer le lien de confirmation"}
    </Button>
  );
}

/** Rappel affiche des la premiere etape, quand le profil « Étudiant » est choisi. */
export function KyuNotice() {
  return (
    <div className="rounded-xl bg-primary-50/60 p-3 text-xs text-primary-800">
      <p className="flex items-start gap-2">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        Le compte étudiant n&apos;est actif qu&apos;après vérification de votre identité et de votre statut d&apos;étudiant (72 h au plus
        après la soumission du dossier).
      </p>
    </div>
  );
}

/** Ecran de fin de l'inscription etudiante (le titre est porte par la modale, ou passe en prop hors modale). */
export function KyuRegisterDone({
  email,
  title,
  headingLevel = "h2",
}: {
  email: string;
  title?: string;
  headingLevel?: "h1" | "h2";
}) {
  const Heading = headingLevel;
  return (
    <div className="text-center">
      <MailCheck className="mx-auto h-12 w-12 text-success" />
      {title && <Heading className="mt-4 font-display text-2xl font-bold text-foreground">{title}</Heading>}
      {COURRIEL_BRANCHE ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Un lien de confirmation a été envoyé à <span className="font-medium text-foreground">{email}</span>. Il est valable 24 heures.
          Cliquez dessus avant toute autre étape : sans confirmation, la connexion reste impossible.
        </p>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          Votre inscription avec <span className="font-medium text-foreground">{email}</span> est enregistrée. L&apos;envoi de
          courriels n&apos;est pas encore actif : le lien de confirmation ne peut pas vous parvenir, et sans confirmation la
          connexion reste impossible. Contactez l&apos;équipe du Programme.
        </p>
      )}
      <p className="mt-3 text-sm text-muted-foreground">
        Vous poursuivrez ensuite votre dossier de vérification : téléphone, application d&apos;authentification, identité, pièces et vidéo.
      </p>
      <div className="mt-8 flex flex-col gap-3">
        <ResendVerificationLink email={email} className="w-full justify-center" />
        <Link href="/connexion" className="text-sm font-medium text-primary hover:underline">
          Aller à la connexion
        </Link>
      </div>
    </div>
  );
}

/** Logique partagee entre l'inscription etudiante en ligne (`KyuRegisterForm`) et sa version en modale (`useKyuRegistration`). */
function useKyuFormState(onDone?: (email: string) => void) {
  const { push } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [doneEmail, setDoneEmail] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    trigger,
    getValues,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<KyuRegisterInput>({
    resolver: zodResolver(kyuRegisterSchema),
    defaultValues: { phone: "+243 " },
  });

  // KYU-INS-03 : controle du domaine jetable des la saisie (liste locale du serveur).
  async function checkEmail(value: string) {
    const email = value.trim().toLowerCase();
    if (!z.string().email().safeParse(email).success) return true;
    try {
      const res = await apiClient.get<{ valid: boolean; disposable: boolean }>(`/kyu/verification-email?email=${encodeURIComponent(email)}`);
      if (res.data?.disposable) {
        setError("email", { message: "Les adresses e-mail jetables ne sont pas acceptées. Utilisez une adresse personnelle durable." });
        return false;
      }
      clearErrors("email");
    } catch {
      // Le serveur refusera de toute facon a l'inscription (400 DISPOSABLE_EMAIL).
    }
    return true;
  }

  async function send(values: KyuRegisterInput) {
    setSubmitting(true);
    try {
      if (!(await checkEmail(values.email))) return;
      await apiClient.post("/kyu/inscription", { ...kyuRegisterBody(values), altcha: await solveAltcha() });
      setDoneEmail(values.email);
      onDone?.(values.email);
    } catch (error) {
      if (error instanceof ApiClientError && error.code === "DISPOSABLE_EMAIL") {
        setError("email", { message: "Les adresses e-mail jetables ne sont pas acceptées. Utilisez une adresse personnelle durable." });
      } else if (error instanceof ApiClientError && error.status === 409) {
        setError("email", { message: "Un compte existe déjà avec cette adresse. Connectez-vous ou réinitialisez votre mot de passe." });
      } else if (error instanceof ApiClientError && error.code === "RATE_LIMITED") {
        push({ title: "Trop d'inscriptions", description: "Trop de comptes ont été créés depuis cet appareil ou ce réseau. Réessayez dans une heure.", variant: "error" });
      } else if (error instanceof ApiClientError && error.code === "VALIDATION_ERROR") {
        setError("password", {
          message: "Mot de passe refusé : il doit respecter les règles ci-dessous et ne pas figurer dans une liste de mots de passe compromis.",
        });
      } else {
        push({ title: "Inscription impossible", description: error instanceof Error ? error.message : undefined, variant: "error" });
      }
    } finally {
      setSubmitting(false);
    }
  }

  const contactFields = (
    <>
      <div>
        <Label htmlFor="email">Adresse e-mail</Label>
        <Input id="email" type="email" autoComplete="email" {...register("email", { onBlur: (e) => void checkEmail(e.target.value) })} />
        <FieldError message={errors.email?.message} />
      </div>

      <div>
        <Label htmlFor="phone">Téléphone mobile</Label>
        <Input id="phone" type="tel" autoComplete="tel" inputMode="tel" {...register("phone")} />
        <FieldError message={errors.phone?.message} />
        <HelpText>
          {SMS_BRANCHE
            ? "Format international, +243 par défaut. Un code de vérification vous sera envoyé par SMS."
            : "Format international, +243 par défaut. L'envoi de SMS n'est pas encore actif."}
        </HelpText>
      </div>
    </>
  );

  function securityFields(showStepReturnHint: boolean) {
    return (
      <>
        {/* Refus du serveur portant sur l'etape precedente : il doit rester visible ici. */}
        {showStepReturnHint && (errors.email || errors.phone) && (
          <div role="alert" className="rounded-xl bg-warning/10 p-3 text-sm text-foreground">
            <p>{errors.email?.message ?? errors.phone?.message}</p>
            <p className="mt-1 text-muted-foreground">Revenez à l&apos;étape « Coordonnées » avec « Précédent » pour corriger.</p>
          </div>
        )}

        <div>
          <Label htmlFor="password">Mot de passe</Label>
          <Input id="password" type="password" autoComplete="new-password" {...register("password")} />
          <FieldError message={errors.password?.message} />
          <HelpText>12 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial ; les mots de passe compromis sont refusés.</HelpText>
        </div>

        <div>
          <label className="flex items-start gap-2 text-sm text-foreground" htmlFor="acceptDataPolicy">
            <input id="acceptDataPolicy" type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-primary" {...register("acceptDataPolicy")} />
            <span>
              J&apos;accepte la{" "}
              <Link href="/confidentialite" target="_blank" className="font-medium text-primary hover:underline">
                politique de traitement des données
              </Link>{" "}
              : mes données d&apos;identité, mes pièces et ma vidéo sont traitées pour vérifier mon identité et mon statut d&apos;étudiant.
            </span>
          </label>
          <FieldError message={errors.acceptDataPolicy?.message} />
        </div>

        <TermsConsent error={errors.acceptTerms?.message} {...register("acceptTerms")} />
        <PoliciesConsent error={errors.acceptPolicies?.message} {...register("acceptPolicies")} />
      </>
    );
  }

  return { trigger, getValues, checkEmail, handleSubmit, send, submitting, doneEmail, contactFields, securityFields };
}

/** Formulaire d'inscription etudiante (KYU, etape 1) rendu directement dans la page `/inscription`. */
export function KyuRegisterForm({ onDone }: { onDone?: (email: string) => void } = {}) {
  const { handleSubmit, send, submitting, doneEmail, contactFields, securityFields } = useKyuFormState(onDone);

  if (doneEmail) {
    return (
      <KyuRegisterDone
        email={doneEmail}
        title={COURRIEL_BRANCHE ? "Vérifiez votre boîte mail" : "Inscription enregistrée"}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit(send)} className="space-y-5" noValidate data-testid="kyu-register-form">
      <KyuNotice />
      {contactFields}
      {securityFields(false)}
      <Button type="submit" className="w-full justify-center" size="lg" loading={submitting}>
        Créer mon compte
      </Button>
    </form>
  );
}

/**
 * Inscription etudiante (KYU, etape 1) decoupee en etapes de modale. Le formulaire vit dans ce hook : la saisie est
 * conservee d'une etape a l'autre, et meme si le profil choisi change en cours de route.
 */
export function useKyuRegistration() {
  const { push } = useToast();
  const { trigger, getValues, checkEmail, handleSubmit, send, submitting, doneEmail, contactFields, securityFields } =
    useKyuFormState();

  const steps: ModalStep[] = [
    {
      id: "kyu-coordonnees",
      label: "Coordonnées",
      validate: async () =>
        (await trigger(KYU_STEP_FIELDS.coordonnees, { shouldFocus: true })) && (await checkEmail(getValues("email"))),
      content: (
        <div className="space-y-5" data-testid="kyu-register-form">
          {contactFields}
        </div>
      ),
    },
    {
      id: "kyu-securite",
      label: "Mot de passe et accords",
      validate: () => trigger(KYU_STEP_FIELDS.securite, { shouldFocus: true }),
      content: <div className="space-y-5">{securityFields(true)}</div>,
    },
  ];

  const submit = handleSubmit(send, () =>
    push({ title: "Formulaire incomplet", description: "Vérifiez les champs signalés, y compris aux étapes précédentes.", variant: "warning" }),
  );

  return { steps, submit: () => submit(), submitting, doneEmail };
}
