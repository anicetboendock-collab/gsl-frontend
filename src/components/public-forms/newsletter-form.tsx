"use client";

import { useState } from "react";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { FormLauncher } from "@/components/public-forms/form-launcher";
import { apiClient } from "@/lib/api-client";
import { NEWSLETTER_LISTS } from "@/lib/public-forms";
import {
  checkEmail,
  ConsentField,
  ErrorSummary,
  focusFirstError,
  Honeypot,
  SuccessPanel,
  TextField,
  usePublicSubmit,
  type FieldErrors,
} from "@/components/public-forms/form-kit";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

type ListSlug = keyof typeof NEWSLETTER_LISTS;

/** Abonnement a double consentement : rien n'est envoye avant le clic sur le lien de confirmation. */
export function NewsletterForm({
  initialList,
  defaultOpen = false,
  label = "Ouvrir le formulaire",
}: {
  initialList: ListSlug;
  defaultOpen?: boolean;
  label?: string;
}) {
  return (
    <FormLauncher defaultOpen={defaultOpen} label={label} icon={Mail} testId="newsletter-open">
      {(onClose) => <NewsletterModal initialList={initialList} onClose={onClose} />}
    </FormLauncher>
  );
}

function NewsletterModal({ initialList, onClose }: { initialList: ListSlug; onClose: () => void }) {
  const [list, setList] = useState<ListSlug>(initialList);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [done, setDone] = useState(false);
  const { submit, sending, failure } = usePublicSubmit<{ message: string }>();

  /** Valide le formulaire (une seule étape) ; retourne `false` si une erreur bloque l'envoi. */
  function validate(): boolean {
    const next: FieldErrors = {};
    const emailError = checkEmail(email);
    if (emailError) next["newsletter-email"] = emailError;
    if (!consent) next.consent = "Vous devez accepter les Conditions d'utilisation et la Politique de confidentialité.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstError(next);
      return false;
    }
    return true;
  }

  async function onSubmit() {
    const data = await submit("/formulaires/newsletter", {
      list: NEWSLETTER_LISTS[list].value,
      email: email.trim(),
      consent: true,
      website,
    });
    if (data) setDone(true);
  }

  return (
    <MultiStepModal
      open
      onClose={onClose}
      title="Recevoir nos messages"
      description={
        COURRIEL_BRANCHE
          ? "Un courriel de confirmation vous sera envoyé : rien n'est enregistré avant votre clic sur le lien."
          : "L'envoi de courriels n'est pas encore actif : une inscription ne peut pas être confirmée pour l'instant."
      }
      size="md"
      submitLabel="M'inscrire"
      submitting={sending}
      onSubmit={onSubmit}
      success={
        done ? (
          COURRIEL_BRANCHE ? (
            <SuccessPanel title="Vérifiez votre boîte de réception">
              <p>
                Un courriel de confirmation vous a été envoyé. Ouvrez le lien qu&apos;il contient pour confirmer votre inscription
                (valable 7 jours).
              </p>
              <p>Sans confirmation de votre part, vous ne recevrez aucun message.</p>
            </SuccessPanel>
          ) : (
            <SuccessPanel title="Votre demande est transmise">
              <p>
                L&apos;envoi de courriels n&apos;est pas encore actif : le courriel de confirmation ne vous parviendra pas et votre
                inscription ne peut pas être confirmée pour l&apos;instant.
              </p>
              <p>Sans confirmation, vous ne recevrez aucun message.</p>
            </SuccessPanel>
          )
        ) : undefined
      }
      steps={[
        {
          id: "newsletter",
          label: "Inscription",
          validate,
          content: (
            <div className="relative grid gap-5" data-testid="newsletter-form">
              <ErrorSummary errors={errors} message={failure} />
              <fieldset className="min-w-0">
                <legend className="mb-2 text-sm font-medium text-foreground">Je souhaite</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(Object.keys(NEWSLETTER_LISTS) as ListSlug[]).map((slug) => (
                    <label
                      key={slug}
                      className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5"
                    >
                      <input
                        type="radio"
                        name="list"
                        value={slug}
                        checked={list === slug}
                        onChange={() => setList(slug)}
                        className="mt-0.5 h-4 w-4 accent-primary"
                      />
                      <span>{NEWSLETTER_LISTS[slug].label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <TextField
                id="newsletter-email"
                label="Courriel"
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                maxLength={255}
                value={email}
                onChange={setEmail}
                error={errors["newsletter-email"]}
                help="Seuls votre adresse et votre consentement sont conservés. Vous pourrez vous désinscrire à tout moment."
              />
              <ConsentField checked={consent} onChange={setConsent} error={errors.consent} />
              <Honeypot value={website} onChange={setWebsite} />
            </div>
          ),
        },
      ]}
    />
  );
}

/** Confirmation ou desinscription : un clic explicite (les liens ouverts par un antivirus de messagerie ne suffisent pas). */
export function NewsletterTokenAction({ token, action }: { token: string | null; action: "confirmer" | "desinscrire" }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const confirm = action === "confirmer";

  async function run() {
    setState("busy");
    try {
      await apiClient.post(`/formulaires/newsletter/${action}`, { token });
      setState("done");
    } catch (error) {
      const status = (error as { status?: number }).status;
      setMessage(
        status === 404 || status === 400
          ? "Ce lien est invalide ou a expiré. Vous pouvez renouveler votre demande d'inscription."
          : "La connexion a échoué. Vérifiez votre connexion puis réessayez.",
      );
      setState("error");
    }
  }

  if (!token) {
    return <p className="text-sm text-danger">Ce lien est incomplet. Ouvrez de nouveau le lien reçu par courriel.</p>;
  }
  if (state === "done") {
    return (
      <SuccessPanel title={confirm ? "Inscription confirmée" : "Désinscription enregistrée"}>
        <p>{confirm ? "Vous recevrez désormais nos messages par courriel." : "Vous ne recevrez plus nos messages par courriel."}</p>
      </SuccessPanel>
    );
  }
  return (
    <div className="space-y-4">
      {message && (
        <p role="alert" className="rounded-xl bg-danger/5 p-4 text-sm text-danger">
          {message}
        </p>
      )}
      <Button size="lg" onClick={run} loading={state === "busy"} variant={confirm ? "primary" : "outline"} className="w-full sm:w-auto">
        {confirm ? "Confirmer mon inscription" : "Me désinscrire"}
      </Button>
    </div>
  );
}
