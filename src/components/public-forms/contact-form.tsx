"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AUDIENCES, SUBJECTS, type AudienceValue, type SubjectValue } from "@/lib/public-forms";
import {
  checkEmail,
  checkPhone,
  checkText,
  ConsentField,
  ErrorSummary,
  focusFirstError,
  Honeypot,
  SelectField,
  SuccessPanel,
  TextAreaField,
  TextField,
  usePublicSubmit,
  type FieldErrors,
} from "@/components/public-forms/form-kit";

const EMPTY = {
  fullName: "",
  organization: "",
  function: "",
  email: "",
  phone: "",
  audience: "" as AudienceValue | "",
  subject: "" as SubjectValue | "",
  message: "",
};

/** Formulaire « Écrivez-nous » (B12) : champs dans l'ordre du dossier. */
export function ContactForm({ initialAudience, initialSubject }: { initialAudience?: AudienceValue; initialSubject?: SubjectValue }) {
  const [form, setForm] = useState({ ...EMPTY, audience: initialAudience ?? "", subject: initialSubject ?? "" });
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [reference, setReference] = useState<string | null>(null);
  const { submit, sending, failure } = usePublicSubmit<{ reference: string }>();

  const set = (key: keyof typeof EMPTY) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  function chooseAudience(value: string) {
    const audience = AUDIENCES.find((a) => a.value === value);
    // Le « Vous êtes… » propose l'objet correspondant de la fiche B12, sans ecraser un objet pre-rempli (abus, manquement).
    setForm((f) => ({
      ...f,
      audience: (audience?.value ?? "") as AudienceValue | "",
      subject: f.subject && ["ABUS", "MANQUEMENT", "DONNEES", "CFD_CONVENTION"].includes(f.subject) ? f.subject : (audience?.subject ?? f.subject),
    }));
  }

  function validateForm(): FieldErrors {
    const next: FieldErrors = {};
    const put = (key: string, error: string | undefined) => {
      if (error) next[key] = error;
    };
    put("contact-fullName", checkText(form.fullName, { max: 120 }));
    put("contact-organization", checkText(form.organization, { required: false, max: 200 }));
    put("contact-function", checkText(form.function, { required: false, max: 120 }));
    put("contact-email", checkEmail(form.email));
    put("contact-phone", checkPhone(form.phone));
    if (!form.audience) next["contact-audience"] = "Indiquez qui vous êtes.";
    if (!form.subject) next["contact-subject"] = "Choisissez l'objet de votre message.";
    put("contact-message", checkText(form.message, { min: 10, max: 5000 }));
    if (!consent) next.consent = "Vous devez accepter la Politique de confidentialité.";
    return next;
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const next = validateForm();
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstError(next);
      return;
    }
    const data = await submit("/contact/messages", {
      fullName: form.fullName.trim(),
      organization: form.organization.trim(),
      function: form.function.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      audience: form.audience,
      subject: form.subject,
      message: form.message.trim(),
      consent: true,
      website,
    });
    if (data) setReference(data.reference);
  }

  if (reference) {
    return (
      <SuccessPanel title="Votre message a bien été envoyé" reference={reference}>
        <p>Nous répondons sous 5 jours ouvrables.</p>
        <p>Un accusé de réception vous a été adressé par courriel.</p>
      </SuccessPanel>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="relative grid gap-5 sm:grid-cols-2"
      aria-label="Écrivez-nous"
      data-testid="contact-form"
    >
      <ErrorSummary errors={errors} message={failure} />
      <TextField
        id="contact-fullName"
        label="Nom et prénom"
        required
        autoComplete="name"
        maxLength={120}
        value={form.fullName}
        onChange={set("fullName")}
        error={errors["contact-fullName"]}
      />
      <TextField
        id="contact-organization"
        label="Institution ou entreprise"
        autoComplete="organization"
        maxLength={200}
        value={form.organization}
        onChange={set("organization")}
        error={errors["contact-organization"]}
      />
      <TextField
        id="contact-function"
        label="Fonction"
        autoComplete="organization-title"
        maxLength={120}
        value={form.function}
        onChange={set("function")}
        error={errors["contact-function"]}
      />
      <TextField
        id="contact-email"
        label="Courriel"
        type="email"
        required
        autoComplete="email"
        inputMode="email"
        maxLength={255}
        value={form.email}
        onChange={set("email")}
        error={errors["contact-email"]}
      />
      <TextField
        id="contact-phone"
        label="Téléphone"
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        maxLength={30}
        value={form.phone}
        onChange={set("phone")}
        error={errors["contact-phone"]}
      />
      <SelectField
        id="contact-audience"
        label="Je suis…"
        required
        options={AUDIENCES.map((a) => ({ value: a.value, label: a.label }))}
        value={form.audience}
        onChange={chooseAudience}
        error={errors["contact-audience"]}
      />
      <SelectField
        id="contact-subject"
        label="Objet"
        required
        className="sm:col-span-2"
        options={SUBJECTS}
        value={form.subject}
        onChange={set("subject")}
        error={errors["contact-subject"]}
      />
      <TextAreaField
        id="contact-message"
        label="Message"
        required
        className="sm:col-span-2"
        maxLength={5000}
        rows={6}
        value={form.message}
        onChange={set("message")}
        error={errors["contact-message"]}
      />
      <ConsentField variant="privacy" checked={consent} onChange={setConsent} error={errors.consent} />
      <Honeypot value={website} onChange={setWebsite} />
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" loading={sending} className="w-full sm:w-auto">
          <Send className="h-4 w-4" aria-hidden /> Envoyer mon message
        </Button>
        <p className="mt-3 text-sm text-muted-foreground">Nous répondons sous 5 jours ouvrables.</p>
      </div>
    </form>
  );
}
