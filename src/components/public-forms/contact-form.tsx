"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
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
import { AccuseReception } from "@/components/public/service-notices";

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

const STEP_FIELDS = {
  you: ["contact-fullName", "contact-organization", "contact-function", "contact-email", "contact-phone"],
  message: ["contact-audience", "contact-subject", "contact-message"],
  consent: ["consent"],
} as const;

type StepId = keyof typeof STEP_FIELDS;
type ContactFormProps = { initialAudience?: AudienceValue; initialSubject?: SubjectValue };

/**
 * Bouton « Écrivez-nous » + modale à étapes (règle : tout formulaire s'ouvre en modale).
 * `defaultOpen` ouvre la modale d'emblée (liens `/contact?objet=…` des pages publiques).
 * Le formulaire n'est monté que modale ouverte : une réouverture repart d'un formulaire vierge.
 */
export function ContactFormModal({
  defaultOpen = false,
  label = "Écrivez-nous",
  ...preset
}: ContactFormProps & { defaultOpen?: boolean; label?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <Button type="button" size="lg" onClick={() => setOpen(true)} data-testid="contact-open">
        <Send className="h-4 w-4" aria-hidden /> {label}
      </Button>
      {open && <ContactForm open onClose={() => setOpen(false)} {...preset} />}
    </>
  );
}

/** Formulaire « Écrivez-nous » (B12) en modale à 3 étapes : Vous / Votre message / Consentement. */
export function ContactForm({
  open,
  onClose,
  initialAudience,
  initialSubject,
}: ContactFormProps & { open: boolean; onClose: () => void }) {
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

  /** Valide les champs d'une étape ; les erreurs des autres étapes sont conservées. */
  function validateStep(stepId: StepId): boolean {
    const next: FieldErrors = {};
    const put = (key: string, error: string | undefined) => {
      if (error) next[key] = error;
    };
    if (stepId === "you") {
      put("contact-fullName", checkText(form.fullName, { max: 120 }));
      put("contact-organization", checkText(form.organization, { required: false, max: 200 }));
      put("contact-function", checkText(form.function, { required: false, max: 120 }));
      put("contact-email", checkEmail(form.email));
      put("contact-phone", checkPhone(form.phone));
    } else if (stepId === "message") {
      if (!form.audience) next["contact-audience"] = "Indiquez qui vous êtes.";
      if (!form.subject) next["contact-subject"] = "Choisissez l'objet de votre message.";
      put("contact-message", checkText(form.message, { min: 10, max: 5000 }));
    } else if (!consent) {
      next.consent = "Vous devez accepter la Politique de confidentialité.";
    }
    const fields: readonly string[] = STEP_FIELDS[stepId];
    setErrors((prev) => {
      const kept = Object.fromEntries(Object.entries(prev).filter(([key]) => !fields.includes(key)));
      return { ...kept, ...next };
    });
    if (Object.keys(next).length) {
      focusFirstError(next);
      return false;
    }
    return true;
  }

  const stepErrors = (stepId: StepId): FieldErrors => {
    const fields: readonly string[] = STEP_FIELDS[stepId];
    return Object.fromEntries(Object.entries(errors).filter(([key]) => fields.includes(key)));
  };

  async function onSubmit() {
    // Dernier filet : les étapes précédentes sont revalidées avant l'envoi.
    for (const stepId of ["you", "message"] as const) {
      if (!validateStep(stepId)) return;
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

  const steps: ModalStep[] = [
    {
      id: "you",
      label: "Vous",
      validate: () => validateStep("you"),
      content: (
        <div className="grid gap-5 sm:grid-cols-2">
          <ErrorSummary errors={stepErrors("you")} message={null} />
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
        </div>
      ),
    },
    {
      id: "message",
      label: "Votre message",
      validate: () => validateStep("message"),
      content: (
        <div className="grid gap-5 sm:grid-cols-2">
          <ErrorSummary errors={stepErrors("message")} message={null} />
          <SelectField
            id="contact-audience"
            label="Je suis…"
            required
            className="sm:col-span-2"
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
        </div>
      ),
    },
    {
      id: "consent",
      label: "Consentement",
      validate: () => validateStep("consent"),
      content: (
        <div className="relative grid gap-5" data-testid="contact-form">
          <ErrorSummary errors={stepErrors("consent")} message={failure} />
          <ConsentField variant="privacy" checked={consent} onChange={setConsent} error={errors.consent} />
          <Honeypot value={website} onChange={setWebsite} />
          <p className="text-sm text-muted-foreground">Nous répondons sous 5 jours ouvrables.</p>
        </div>
      ),
    },
  ];

  return (
    <MultiStepModal
      open={open}
      onClose={onClose}
      title="Écrivez-nous"
      description="Votre message sera transmis directement à la bonne personne."
      size="lg"
      steps={steps}
      onSubmit={onSubmit}
      submitLabel="Envoyer mon message"
      submitting={sending}
      success={
        reference ? (
          <SuccessPanel title="Votre message a bien été envoyé" reference={reference}>
            <p>Nous répondons sous 5 jours ouvrables.</p>
            <AccuseReception>
              <p>Un accusé de réception vous a été adressé par courriel.</p>
            </AccuseReception>
          </SuccessPanel>
        ) : undefined
      }
    />
  );
}
