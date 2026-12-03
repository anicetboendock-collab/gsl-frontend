"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { REPORT_REASONS } from "@/lib/fiches";
import {
  checkEmail,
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

/**
 * Formulaire « Signaler une fiche obsolète ou erronée » (analyse du 9 novembre 2026, §7) et « Écrire au responsable du
 * guichet » (motif QUESTION) : quelle page, ce qui ne va pas, contact facultatif. POST /fiches/signalements (ALTCHA,
 * champ piège, limite par IP) ; routé vers le responsable de suivi du guichet, sinon vers l'Incubateur.
 */
export function FicheReportForm({ page, problemId, question }: { page: string; problemId?: string; question: boolean }) {
  const [pagePath, setPagePath] = useState(page);
  const [reason, setReason] = useState(question ? "QUESTION" : "");
  const [description, setDescription] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [receipt, setReceipt] = useState<{ reference: string; destinataire: string } | null>(null);
  const { submit, sending, failure } = usePublicSubmit<{ reference: string; destinataire: string }>();

  function validateForm(): FieldErrors {
    const next: FieldErrors = {};
    if (!/^\/(?!\/)\S{0,299}$/.test(pagePath.trim())) next["fiche-page"] = "Indiquez l'adresse de la page sur ce site, par exemple /guichets/gcl-mvcs.";
    if (!reason) next["fiche-reason"] = "Choisissez la nature du signalement.";
    const d = checkText(description, { min: 10, max: 3000 });
    if (d) next["fiche-description"] = d;
    const n = checkText(contactName, { required: false, max: 120 });
    if (n) next["fiche-name"] = n;
    if (contactEmail.trim()) {
      const e = checkEmail(contactEmail);
      if (e) next["fiche-email"] = e;
      if (!consent) next.consent = "Pour laisser un courriel, vous devez accepter la Politique de confidentialité.";
    }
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
    const data = await submit("/fiches/signalements", {
      page: pagePath.trim(),
      ...(problemId ? { problemId } : {}),
      reason,
      description: description.trim(),
      contactName: contactName.trim(),
      contactEmail: contactEmail.trim(),
      consent: contactEmail.trim() ? consent : false,
      website,
    });
    if (data) setReceipt(data);
  }

  if (receipt) {
    return (
      <SuccessPanel title={question ? "Votre message a bien été transmis" : "Merci, votre signalement a bien été reçu"} reference={receipt.reference}>
        <p>Il a été transmis à : {receipt.destinataire}.</p>
        {contactEmail.trim() && (
          <AccuseReception>
            <p>Un accusé de réception vous a été adressé par courriel.</p>
          </AccuseReception>
        )}
      </SuccessPanel>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="relative grid gap-5 sm:grid-cols-2" aria-label={question ? "Écrire au responsable du guichet" : "Signaler une fiche"} data-testid="fiche-report-form">
      <ErrorSummary errors={errors} message={failure} />
      <TextField
        id="fiche-page"
        label="Page concernée"
        required
        className="sm:col-span-2"
        maxLength={300}
        value={pagePath}
        onChange={setPagePath}
        error={errors["fiche-page"]}
      />
      {!question && (
        <SelectField
          id="fiche-reason"
          label="Ce qui ne va pas"
          required
          className="sm:col-span-2"
          options={REPORT_REASONS.map((r) => ({ value: r.value, label: r.label }))}
          value={reason}
          onChange={setReason}
          error={errors["fiche-reason"]}
        />
      )}
      <TextAreaField
        id="fiche-description"
        label={question ? "Votre message" : "Précisez l'information à corriger"}
        required
        className="sm:col-span-2"
        maxLength={3000}
        rows={5}
        value={description}
        onChange={setDescription}
        error={errors["fiche-description"]}
      />
      <TextField id="fiche-name" label="Nom" autoComplete="name" maxLength={120} value={contactName} onChange={setContactName} error={errors["fiche-name"]} />
      <TextField
        id="fiche-email"
        label="Courriel, pour recevoir une réponse"
        type="email"
        autoComplete="email"
        inputMode="email"
        maxLength={255}
        value={contactEmail}
        onChange={setContactEmail}
        error={errors["fiche-email"]}
      />
      {contactEmail.trim() && <ConsentField variant="privacy" checked={consent} onChange={setConsent} error={errors.consent} />}
      <Honeypot value={website} onChange={setWebsite} />
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" loading={sending} className="w-full sm:w-auto">
          <Send className="h-4 w-4" aria-hidden /> {question ? "Envoyer mon message" : "Envoyer le signalement"}
        </Button>
      </div>
    </form>
  );
}
