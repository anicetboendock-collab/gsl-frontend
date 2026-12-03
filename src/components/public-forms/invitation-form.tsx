"use client";

import { useState, type ReactNode } from "react";
import { Send } from "lucide-react";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { FormLauncher } from "@/components/public-forms/form-launcher";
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
import { COURRIEL_BRANCHE, LienContact } from "@/components/public/service-notices";

const EMPTY = { fullName: "", institution: "", function: "", email: "", motive: "" };

/** Bouton + modale « Demander une invitation » ; `defaultOpen` ouvre la modale d'emblée sur la page de l'événement. */
export function InvitationForm({
  eventId,
  eventName,
  defaultOpen = false,
  label = "Ouvrir le formulaire",
  hint,
  testId = "invitation-open",
}: {
  eventId: string;
  /** Rappelé dans la modale quand elle s'ouvre depuis une liste d'événements. */
  eventName?: string;
  defaultOpen?: boolean;
  label?: string;
  /** `null` : aucun texte au-dessus du bouton. */
  hint?: ReactNode;
  testId?: string;
}) {
  return (
    <FormLauncher defaultOpen={defaultOpen} label={label} hint={hint} icon={Send} testId={testId}>
      {(onClose) => <InvitationModal eventId={eventId} eventName={eventName} onClose={onClose} />}
    </FormLauncher>
  );
}

/** Formulaire « Demander une invitation » (B10) : nom, institution, fonction, motif (et courriel pour l'invitation nominative). */
function InvitationModal({ eventId, eventName, onClose }: { eventId: string; eventName?: string; onClose: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [reference, setReference] = useState<string | null>(null);
  const { submit, sending, failure } = usePublicSubmit<{ reference: string }>();
  const set = (key: keyof typeof EMPTY) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  /** Valide le formulaire (une seule étape) ; retourne `false` si une erreur bloque l'envoi. */
  function validate(): boolean {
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
      return false;
    }
    return true;
  }

  async function onSubmit() {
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

  return (
    <MultiStepModal
      open
      onClose={onClose}
      title="Votre demande d'invitation"
      description={`${eventName ? `${eventName}. ` : ""}Le Programme examine chaque demande selon le public visé et le nombre de places disponibles.`}
      size="lg"
      submitLabel="Demander une invitation"
      submitting={sending}
      onSubmit={onSubmit}
      success={
        reference ? (
          <SuccessPanel title="Votre demande d'invitation est enregistrée" reference={reference}>
            {COURRIEL_BRANCHE ? (
              <p>
                Le Programme examine chaque demande selon le public visé et le nombre de places disponibles. Si elle est retenue, vous
                recevrez votre invitation nominative par courriel.
              </p>
            ) : (
              <p>
                Le Programme examine chaque demande selon le public visé et le nombre de places disponibles. L&apos;envoi de courriels
                n&apos;est pas encore actif : une invitation ne vous parviendra pas automatiquement. Conservez votre numéro de
                référence. <LienContact />.
              </p>
            )}
          </SuccessPanel>
        ) : undefined
      }
      steps={[
        {
          id: "invitation",
          label: "Votre demande",
          validate,
          content: (
            <div className="relative grid gap-5 sm:grid-cols-2" data-testid="invitation-form">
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
                help={
                  COURRIEL_BRANCHE
                    ? "L'invitation nominative vous est envoyée à cette adresse."
                    : "L'envoi de courriels n'est pas encore actif : aucune invitation ne part automatiquement à cette adresse."
                }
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
            </div>
          ),
        },
      ]}
    />
  );
}
