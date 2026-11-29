"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  checkEmail,
  checkText,
  ConsentField,
  ErrorSummary,
  focusFirstError,
  Honeypot,
  SuccessPanel,
  TextAreaField,
  TextField,
  usePublicSubmit,
  type FieldErrors,
} from "@/components/public-forms/form-kit";

const EMPTY = { fullName: "", institution: "", function: "", email: "", motive: "" };

/** Formulaire « Demander une invitation » (B10) : nom, institution, fonction, motif (et courriel pour l'invitation nominative). */
export function InvitationForm({ eventId }: { eventId: string }) {
  const [form, setForm] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [reference, setReference] = useState<string | null>(null);
  const { submit, sending, failure } = usePublicSubmit<{ reference: string }>();
  const set = (key: keyof typeof EMPTY) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const next: FieldErrors = {};
    const put = (key: string, error: string | undefined) => {
      if (error) next[key] = error;
    };
    put("invitation-fullName", checkText(form.fullName, { max: 120 }));
    put("invitation-institution", checkText(form.institution, { max: 200 }));
    put("invitation-function", checkText(form.function, { max: 120 }));
    put("invitation-email", checkEmail(form.email));
    put("invitation-motive", checkText(form.motive, { min: 10, max: 2000 }));
    if (!consent) next.consent = "Vous devez accepter les Conditions d'utilisation et la Politique de confidentialité.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstError(next);
      return;
    }
    const data = await submit(`/formulaires/evenements/${encodeURIComponent(eventId)}/invitation`, {
      fullName: form.fullName.trim(),
      institution: form.institution.trim(),
      function: form.function.trim(),
      email: form.email.trim(),
      motive: form.motive.trim(),
      consent: true,
      website,
    });
    if (data) setReference(data.reference);
  }

  if (reference) {
    return (
      <SuccessPanel title="Votre demande d'invitation est enregistrée" reference={reference}>
        <p>
          Le Programme examine chaque demande selon le public visé et le nombre de places disponibles. Si elle est retenue, vous recevrez
          votre invitation nominative par courriel.
        </p>
      </SuccessPanel>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="relative grid gap-5 sm:grid-cols-2" data-testid="invitation-form">
      <ErrorSummary errors={errors} message={failure} />
      <TextField
        id="invitation-fullName"
        label="Nom"
        required
        autoComplete="name"
        maxLength={120}
        value={form.fullName}
        onChange={set("fullName")}
        error={errors["invitation-fullName"]}
      />
      <TextField
        id="invitation-institution"
        label="Institution"
        required
        autoComplete="organization"
        maxLength={200}
        value={form.institution}
        onChange={set("institution")}
        error={errors["invitation-institution"]}
      />
      <TextField
        id="invitation-function"
        label="Fonction"
        required
        autoComplete="organization-title"
        maxLength={120}
        value={form.function}
        onChange={set("function")}
        error={errors["invitation-function"]}
      />
      <TextField
        id="invitation-email"
        label="Courriel"
        type="email"
        required
        autoComplete="email"
        inputMode="email"
        maxLength={255}
        value={form.email}
        onChange={set("email")}
        error={errors["invitation-email"]}
        help="L'invitation nominative vous est envoyée à cette adresse."
      />
      <TextAreaField
        id="invitation-motive"
        label="Motif"
        required
        className="sm:col-span-2"
        maxLength={2000}
        value={form.motive}
        onChange={set("motive")}
        error={errors["invitation-motive"]}
      />
      <ConsentField checked={consent} onChange={setConsent} error={errors.consent} />
      <Honeypot value={website} onChange={setWebsite} />
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" loading={sending} className="w-full sm:w-auto">
          <Send className="h-4 w-4" aria-hidden /> Demander une invitation
        </Button>
      </div>
    </form>
  );
}
