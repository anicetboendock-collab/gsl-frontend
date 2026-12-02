"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  checkEmail,
  ErrorSummary,
  focusFirstError,
  Honeypot,
  SuccessPanel,
  TextField,
  usePublicSubmit,
  type FieldErrors,
} from "@/components/public-forms/form-kit";

const CONSENT =
  "J'accepte que l'Incubateur Génération Contenu Local utilise mon adresse électronique pour m'informer de la publication de l'index LSO. Je peux me désinscrire à tout moment.";

/**
 * « Être averti de la publication » (specification GCL-LSO-2026-01-DEV, section 7) : double confirmation par courriel,
 * case de consentement obligatoire, anti-robot (ALTCHA et champ piege). Un courriel unique est envoye a l'ouverture.
 */
export function IndexAlertForm() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [organization, setOrganization] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [done, setDone] = useState(false);
  const { submit, sending, failure } = usePublicSubmit<{ message: string }>();

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const next: FieldErrors = {};
    const emailError = checkEmail(email);
    if (emailError) next["alerte-email"] = emailError;
    if (!consent) next["alerte-consentement"] = "Cochez la case de consentement pour être averti.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstError(next);
      return;
    }
    const data = await submit("/formulaires/newsletter", {
      list: "INDEX_LSO",
      email: email.trim(),
      fullName: fullName.trim(),
      organization: organization.trim(),
      consent: true,
      website,
    });
    if (data) setDone(true);
  }

  return (
    <>
      <Button size="lg" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="alerte-index-lso">
        <Bell className="h-4 w-4" aria-hidden /> Être averti de la publication
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Être averti de la publication"
        description="Double confirmation par courriel ; votre adresse sert uniquement à cet avis."
        size="md"
        locked={sending}
        footer={
          done ? (
            <Button type="button" onClick={() => setOpen(false)}>
              Fermer
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={sending}>
                Annuler
              </Button>
              <Button type="submit" form="alerte-index-lso" loading={sending}>
                <Bell className="h-4 w-4" aria-hidden /> M&apos;avertir
              </Button>
            </>
          )
        }
      >
        {done ? (
          <SuccessPanel title="Vérifiez votre boîte de réception">
            <p>Un courriel de confirmation vous a été envoyé. Votre inscription n&apos;est valable qu&apos;après un clic sur le lien qu&apos;il contient.</p>
          </SuccessPanel>
        ) : (
          <form id="alerte-index-lso" onSubmit={onSubmit} noValidate className="relative grid gap-5" data-testid="index-alert-form">
            <ErrorSummary errors={errors} message={failure} />
            <TextField
              id="alerte-email"
              label="Adresse électronique"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              maxLength={255}
              value={email}
              onChange={setEmail}
              error={errors["alerte-email"]}
            />
            <TextField id="alerte-nom" label="Nom" autoComplete="name" maxLength={120} value={fullName} onChange={setFullName} />
            <TextField
              id="alerte-organisation"
              label="Organisation"
              autoComplete="organization"
              maxLength={200}
              value={organization}
              onChange={setOrganization}
            />
            <div>
              <div className="flex items-start gap-3">
                <input
                  id="alerte-consentement"
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  aria-invalid={errors["alerte-consentement"] ? true : undefined}
                  aria-describedby={errors["alerte-consentement"] ? "alerte-consentement-error" : undefined}
                  className="focus-ring mt-0.5 h-5 w-5 shrink-0 rounded border-border accent-primary"
                />
                <label htmlFor="alerte-consentement" className="text-sm leading-relaxed text-foreground">
                  {CONSENT}
                </label>
              </div>
              {errors["alerte-consentement"] && (
                <p id="alerte-consentement-error" className="mt-1.5 text-sm text-danger">
                  {errors["alerte-consentement"]}
                </p>
              )}
            </div>
            <Honeypot value={website} onChange={setWebsite} />
            <p className="text-sm text-muted-foreground">
              Votre adresse ne sert qu&apos;à cet avis et n&apos;est transmise à personne. Chaque courriel contient un lien de désinscription.{" "}
              <Link href="/confidentialite" className="font-medium text-primary underline underline-offset-2">
                Politique de protection des données
              </Link>{" "}
              ·{" "}
              <a href="mailto:protection.donnees@generationcontenulocal.cd" className="font-medium text-primary underline underline-offset-2">
                protection.donnees@generationcontenulocal.cd
              </a>
            </p>
          </form>
        )}
      </Modal>
    </>
  );
}
