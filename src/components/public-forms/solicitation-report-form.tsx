"use client";

import { useRef, useState } from "react";
import { Send } from "lucide-react";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { FormLauncher } from "@/components/public-forms/form-launcher";
import { Input } from "@/components/ui/form-fields";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { solveAltcha } from "@/lib/altcha";
import {
  checkText,
  ConsentField,
  ErrorSummary,
  FieldShell,
  focusFirstError,
  Honeypot,
  SuccessPanel,
  TextAreaField,
  TextField,
  type FieldErrors,
} from "@/components/public-forms/form-kit";

/** Capture d'écran ou photo (PDF accepté), 10 Mo au plus : mêmes règles que l'API (`contact.sollicitations`). */
const ACCEPT = "image/jpeg,image/png,application/pdf";
const MAX_BYTES = 10 * 1024 * 1024;

const STEP_FIELDS = {
  you: ["sig-fullName", "sig-contact"],
  incident: ["sig-place", "sig-incidentDate", "sig-description", "sig-impersonator"],
  send: ["sig-file", "consent"],
} as const;

type StepId = keyof typeof STEP_FIELDS;

const EMPTY = { fullName: "", contact: "", place: "", incidentDate: "", description: "", impersonator: "" };

function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function failureMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 429) return "Trop d'envois depuis votre connexion. Patientez quelques minutes puis réessayez.";
    if (error.status === 413) return "La pièce jointe est trop volumineuse (10 Mo au plus).";
    if (error.status === 400) return "Certaines informations n'ont pas été acceptées. Vérifiez le formulaire puis réessayez.";
    if (error.status >= 500) return "Le service est momentanément indisponible. Vos réponses sont conservées : réessayez dans un instant.";
    return error.message;
  }
  return "La connexion a échoué. Vos réponses sont conservées : vérifiez votre connexion puis cliquez de nouveau sur le bouton.";
}

/** Bouton + modale « Signaler une sollicitation suspecte » ; `defaultOpen` ouvre la modale d'emblée sur la page dédiée. */
export function SolicitationReportForm({ defaultOpen = false }: { defaultOpen?: boolean }) {
  return (
    <FormLauncher defaultOpen={defaultOpen} label="Ouvrir le formulaire" icon={Send} testId="sollicitation-open">
      {(onClose) => <SolicitationReportModal onClose={onClose} />}
    </FormLauncher>
  );
}

/**
 * « Signaler une sollicitation suspecte » (note GCL-SITE-2026-11-TRA) : signalement anonyme possible (nom et
 * coordonnées facultatifs), pièce jointe facultative. Modale à 3 étapes (Vous / La sollicitation / Pièce jointe) ;
 * un seul envoi multipart après la preuve de travail ALTCHA.
 */
function SolicitationReportModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const inFlight = useRef(false);

  const set = (key: keyof typeof EMPTY) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const identified = Boolean(form.fullName.trim() || form.contact.trim());

  /** Valide les champs d'une étape ; les erreurs des autres étapes sont conservées. */
  function validateStep(stepId: StepId): boolean {
    const next: FieldErrors = {};
    const put = (key: string, error: string | undefined) => {
      if (error) next[key] = error;
    };
    if (stepId === "you") {
      put("sig-fullName", checkText(form.fullName, { required: false, max: 120 }));
      put("sig-contact", checkText(form.contact, { required: false, min: 5, max: 200 }));
    } else if (stepId === "incident") {
      put("sig-place", checkText(form.place, { max: 200 }));
      if (!form.incidentDate) next["sig-incidentDate"] = "Indiquez la date de la sollicitation.";
      else if (form.incidentDate > today()) next["sig-incidentDate"] = "La date ne peut pas être dans le futur.";
      put("sig-description", checkText(form.description, { min: 10, max: 5000 }));
      put("sig-impersonator", checkText(form.impersonator, { max: 200 }));
    } else {
      if (file && file.size > MAX_BYTES) next["sig-file"] = "La pièce jointe dépasse 10 Mo.";
      if (file && !ACCEPT.split(",").includes(file.type)) next["sig-file"] = "Joignez une image JPEG ou PNG, ou un PDF.";
      if (identified && !consent) next.consent = "Pour enregistrer vos coordonnées, acceptez la Politique de confidentialité.";
    }
    const fields: readonly string[] = STEP_FIELDS[stepId];
    setErrors((prev) => ({ ...Object.fromEntries(Object.entries(prev).filter(([key]) => !fields.includes(key))), ...next }));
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
    if (inFlight.current) return;
    // Dernier filet : les étapes précédentes sont revalidées avant l'envoi.
    for (const stepId of ["you", "incident"] as const) {
      if (!validateStep(stepId)) return;
    }
    inFlight.current = true;
    setSending(true);
    setFailure(null);
    try {
      let altcha: string;
      try {
        altcha = await solveAltcha();
      } catch {
        setFailure("La vérification anti-robot n'a pas abouti. Vérifiez votre connexion puis réessayez.");
        return;
      }
      const body = new FormData();
      body.set("fullName", form.fullName.trim());
      body.set("contact", form.contact.trim());
      body.set("place", form.place.trim());
      body.set("incidentDate", form.incidentDate);
      body.set("description", form.description.trim());
      body.set("impersonator", form.impersonator.trim());
      body.set("consent", identified && consent ? "true" : "false");
      body.set("website", website);
      body.set("altcha", altcha);
      if (file) body.set("file", file);
      const res = await apiClient.upload<{ reference: string }>("/formulaires/sollicitation-suspecte", body);
      setReference(res.data?.reference ?? null);
    } catch (error) {
      setFailure(failureMessage(error));
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  const steps: ModalStep[] = [
    {
      id: "you",
      label: "Vous",
      validate: () => validateStep("you"),
      content: (
        <div className="relative grid gap-5 sm:grid-cols-2" data-testid="sollicitation-form">
          <ErrorSummary errors={stepErrors("you")} message={null} />
          <p className="text-sm text-muted-foreground sm:col-span-2">
            Vous pouvez signaler anonymement : votre nom et vos coordonnées sont facultatifs.
          </p>
          <TextField
            id="sig-fullName"
            label="Votre nom"
            autoComplete="name"
            maxLength={120}
            value={form.fullName}
            onChange={set("fullName")}
            error={errors["sig-fullName"]}
          />
          <TextField
            id="sig-contact"
            label="Téléphone ou adresse électronique pour être recontacté"
            autoComplete="email"
            maxLength={200}
            value={form.contact}
            onChange={set("contact")}
            error={errors["sig-contact"]}
          />
        </div>
      ),
    },
    {
      id: "incident",
      label: "La sollicitation",
      validate: () => validateStep("incident"),
      content: (
        <div className="grid gap-5 sm:grid-cols-2">
          <ErrorSummary errors={stepErrors("incident")} message={null} />
          <TextField
            id="sig-place"
            label="Lieu"
            required
            maxLength={200}
            value={form.place}
            onChange={set("place")}
            error={errors["sig-place"]}
            help="Ville, quartier, ou « appel téléphonique », « WhatsApp », « Facebook »…"
          />
          <FieldShell id="sig-incidentDate" label="Date" required error={errors["sig-incidentDate"]}>
            <Input
              id="sig-incidentDate"
              name="sig-incidentDate"
              type="date"
              max={today()}
              value={form.incidentDate}
              aria-required
              aria-invalid={errors["sig-incidentDate"] ? true : undefined}
              aria-describedby={errors["sig-incidentDate"] ? "sig-incidentDate-error" : undefined}
              onChange={(e) => set("incidentDate")(e.target.value)}
            />
          </FieldShell>
          <TextAreaField
            id="sig-description"
            label="Description de la sollicitation"
            required
            className="sm:col-span-2"
            maxLength={5000}
            rows={6}
            value={form.description}
            onChange={set("description")}
            error={errors["sig-description"]}
          />
          <TextField
            id="sig-impersonator"
            label="Nom ou numéro utilisé par la personne"
            required
            className="sm:col-span-2"
            maxLength={200}
            value={form.impersonator}
            onChange={set("impersonator")}
            error={errors["sig-impersonator"]}
          />
        </div>
      ),
    },
    {
      id: "send",
      label: "Pièce jointe",
      validate: () => validateStep("send"),
      content: (
        <div className="relative grid gap-5 sm:grid-cols-2">
          <ErrorSummary errors={stepErrors("send")} message={failure} />
          <FieldShell
            id="sig-file"
            label="Pièce jointe (capture d'écran, photo)"
            className="sm:col-span-2"
            error={errors["sig-file"]}
            help="Image JPEG ou PNG, ou PDF, 10 Mo au plus. Le fichier est vérifié et chiffré."
          >
            <input
              id="sig-file"
              name="sig-file"
              type="file"
              accept={ACCEPT}
              aria-invalid={errors["sig-file"] ? true : undefined}
              aria-describedby={errors["sig-file"] ? "sig-file-help sig-file-error" : "sig-file-help"}
              className="focus-ring mt-1 block w-full text-sm text-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </FieldShell>
          {identified && <ConsentField variant="privacy" checked={consent} onChange={setConsent} error={errors.consent} />}
          <Honeypot value={website} onChange={setWebsite} />
        </div>
      ),
    },
  ];

  return (
    <MultiStepModal
      open
      onClose={onClose}
      title="Signaler une sollicitation"
      description="Votre signalement est transmis à la Coordination Générale du Programme."
      size="lg"
      steps={steps}
      onSubmit={onSubmit}
      submitLabel="Envoyer le signalement"
      submitting={sending}
      success={
        reference ? (
          <SuccessPanel title="Votre signalement a bien été transmis" reference={reference}>
            <p>Il est transmis à la Coordination Générale du Programme. Merci de votre vigilance.</p>
            <p>Ne payez rien. Le Programme ne vous demandera jamais d&apos;argent.</p>
          </SuccessPanel>
        ) : undefined
      }
    />
  );
}
