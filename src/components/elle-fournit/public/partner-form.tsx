"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Send } from "lucide-react";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { solveAltcha } from "@/lib/altcha";
import { cn } from "@/lib/cn";
import {
  EF_HTML_LANG,
  normalizeCanal,
  readStoredCanal,
  type EfLang,
} from "@/lib/elle-fournit-public";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { PARTNER_STEP_COUNT, firstPartnerErrorStep, partnerStepErrors } from "@/lib/dossier-steps";
import { EF_TEXTS } from "./texts";

/**
 * Formulaire « Je deviens partenaire » (note GCL-SITE-2026-11-EF, chapitre 6) et, avec le type « acheteur », formulaire
 * « Je suis acheteur, je veux participer » de la page acheteurs. Protections des formulaires publics du site : preuve de
 * travail ALTCHA, limite de débit (serveur), champ piège, case de consentement jamais pré-cochée, texte brut seulement.
 * Les règles reprennent celles du serveur (backend/elle_fournit/partenariats_api.py), qui reste seul juge.
 */
type Kind = "PARTENAIRE" | "ACHETEUR";

const HTML_TAG = /<\s*\/?\s*[a-zA-Z!?]|&#?[a-zA-Z0-9]+;/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ().-]{6,30}$/;
const SUBMIT_TIMEOUT_MS = 30_000;
const FORMULAS = [
  "OFFICIEL",
  "ACTIVITE",
  "PAVILLON_KOLWEZI",
  "PAVILLON_KINSHASA",
  "EN_NATURE",
  "MEDIA",
  "A_DISCUTER",
] as const;
const ACTIVITIES = [
  "CLINIQUE",
  "ACADEMIE",
  "MENTORAT",
  "FONDS_TRANSPORT",
  "INDICE",
  "PRIX",
] as const;
const PARTNER_TYPES = [
  "PRIVEE",
  "PUBLIQUE",
  "PTF",
  "FONDATION",
  "MEDIA",
  "SOCIETE_CIVILE",
] as const;
const BUYER_TYPES = ["PRIVEE", "PUBLIQUE"] as const;

const EMPTY = {
  organization: "",
  sector: "",
  organizationType: "",
  contactName: "",
  contactFunction: "",
  phone: "",
  whatsapp: "",
  email: "",
  formula: "",
  activity: "",
  message: "",
};
type Field = keyof typeof EMPTY;
type Errors = Record<string, string>;

/** Libellés de la modale à étapes, dans la langue de la page. */
const STEP_UI: Record<EfLang, { steps: string[]; previous: string; next: string; progress: (n: number, total: number) => string }> = {
  fr: { steps: ["Organisation", "Contact", "Demande"], previous: "Précédent", next: "Suivant", progress: (n, total) => `Étape ${n} sur ${total}` },
  en: { steps: ["Organisation", "Contact", "Request"], previous: "Previous", next: "Next", progress: (n, total) => `Step ${n} of ${total}` },
  zh: { steps: ["机构", "联系人", "申请内容"], previous: "上一步", next: "下一步", progress: (n, total) => `第 ${n} 步，共 ${total} 步` },
};

/** Habillage rose des pages Elle Fournit, repris sur les boutons de la modale. */
const ROSE = "rounded-full bg-[#d6336c] text-white hover:bg-[#a61e55]";

export function ElleFournitPartnerForm({
  lang,
  kind,
}: {
  lang: EfLang;
  kind: Kind;
}) {
  const t = EF_TEXTS[lang].form;
  const texts = EF_TEXTS[lang];
  const id = (name: string) => `ef-${name}`;
  const [form, setForm] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const inFlight = useRef(false);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [focusId, setFocusId] = useState<string | null>(null);
  const ui = STEP_UI[lang];
  const formId = `ef-form-${kind.toLowerCase()}`;
  const last = step === PARTNER_STEP_COUNT - 1;
  // Le champ en erreur n'est focalisable qu'une fois son étape affichée.
  useEffect(() => {
    if (!focusId) return;
    document.getElementById(focusId)?.focus();
    setFocusId(null);
  }, [focusId]);
  const focusFirst = (found: Errors) => {
    const first = Object.keys(found)[0] ?? "";
    setFocusId(first === id("formula") ? id("formula-OFFICIEL") : first);
  };
  function goNext() {
    const found = partnerStepErrors(step, validate());
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length) focusFirst(found);
    else goTo(step + 1);
  }
  /** Change d'étape et place le focus sur son premier champ. */
  function goTo(target: number) {
    const firsts = ["organization", "contactName", kind === "PARTENAIRE" ? "formula-OFFICIEL" : "message"];
    setStep(target);
    setFocusId(id(firsts[target]!));
  }
  const set = (key: Field) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  function checkText(
    value: string,
    {
      required = true,
      min = 2,
      max,
    }: { required?: boolean; min?: number; max: number },
  ) {
    const text = value.trim();
    if (!text) return required ? t.errors.required : undefined;
    if (text.length < min) return t.errors.tooShort(min);
    if (text.length > max) return t.errors.tooLong(max);
    if (HTML_TAG.test(text)) return t.errors.html;
    return undefined;
  }
  function checkPhone(value: string, required: boolean) {
    if (!value.trim()) return required ? t.errors.required : undefined;
    return PHONE.test(value.trim()) ? undefined : t.errors.phone;
  }

  function validate(): Errors {
    const next: Errors = {};
    const put = (key: string, error: string | undefined) => {
      if (error) next[id(key)] = error;
    };
    put("organization", checkText(form.organization, { max: 200 }));
    put("sector", checkText(form.sector, { max: 120 }));
    if (!form.organizationType) next[id("organizationType")] = t.errors.choose;
    put("contactName", checkText(form.contactName, { max: 120 }));
    put("contactFunction", checkText(form.contactFunction, { max: 120 }));
    put("phone", checkPhone(form.phone, true));
    put("whatsapp", checkPhone(form.whatsapp, false));
    if (!form.email.trim()) next[id("email")] = t.errors.required;
    else if (!EMAIL.test(form.email.trim())) next[id("email")] = t.errors.email;
    if (kind === "PARTENAIRE") {
      if (!form.formula) next[id("formula")] = t.errors.choose;
      else if (form.formula === "ACTIVITE" && !form.activity)
        next[id("activity")] = t.errors.choose;
    }
    put(
      "message",
      checkText(form.message, { required: false, min: 0, max: 3000 }),
    );
    if (!consent) next[id("consent")] = t.errors.consent;
    return next;
  }

  function networkMessage(error: unknown): string {
    if (error instanceof ApiClientError) {
      if (error.status === 429) return t.errors.tooMany;
      if (error.status === 400) return t.errors.rejected;
      if (error.status >= 500) return t.errors.server;
    }
    return t.errors.network;
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    // Touche Entrée avant la dernière étape : même effet que « Suivant ».
    if (!last) {
      goNext();
      return;
    }
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length) {
      setStep(firstPartnerErrorStep(next));
      focusFirst(next);
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setFailure(null);
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => controller.abort(),
      SUBMIT_TIMEOUT_MS,
    );
    try {
      let altcha: string;
      try {
        altcha = await solveAltcha();
      } catch {
        setFailure(t.errors.altcha);
        return;
      }
      const canal =
        normalizeCanal(
          new URLSearchParams(window.location.search).get("canal"),
        ) ??
        readStoredCanal() ??
        "";
      const res = await apiClient.post<{ reference: string }>(
        "/elle-fournit/demandes",
        {
          kind,
          organization: form.organization.trim(),
          sector: form.sector.trim(),
          organizationType: form.organizationType,
          contactName: form.contactName.trim(),
          contactFunction: form.contactFunction.trim(),
          phone: form.phone.trim(),
          whatsapp: form.whatsapp.trim(),
          email: form.email.trim(),
          formula: kind === "PARTENAIRE" ? form.formula : "",
          activity:
            kind === "PARTENAIRE" && form.formula === "ACTIVITE"
              ? form.activity
              : "",
          message: form.message.trim(),
          lang,
          canal,
          consent: true,
          website,
          altcha,
        },
        controller.signal,
      );
      if (res.data) setReference(res.data.reference);
    } catch (error) {
      setFailure(networkMessage(error));
    } finally {
      window.clearTimeout(timer);
      inFlight.current = false;
      setSending(false);
    }
  }

  const success = reference && (
    <div
      role="status"
      className="rounded-2xl bg-success/5 p-6 text-center sm:p-8"
      data-testid="ef-form-success"
    >
      <CheckCircle2 className="mx-auto h-12 w-12 text-success" aria-hidden />
      <h3 className="mt-4 font-display text-xl font-bold text-foreground">
        {t.successTitle}
      </h3>
      <p className="mx-auto mt-3 max-w-prose text-sm leading-relaxed text-muted-foreground">
        {kind === "PARTENAIRE" ? t.successPartner : t.successBuyer}
      </p>
      <p className="mt-4 text-sm text-muted-foreground">
        {t.reference}
        {texts.colon}
        <span className="select-all font-mono font-semibold text-foreground">
          {reference}
        </span>
      </p>
    </div>
  );

  const count = Object.keys(errors).length;
  const types = kind === "ACHETEUR" ? BUYER_TYPES : PARTNER_TYPES;
  const label = kind === "PARTENAIRE" ? texts.buttons.partenaire : texts.buttons.acheteurParticiper;
  const stepClass = (n: number) => cn("grid gap-5 sm:col-span-2 sm:grid-cols-2", step !== n && "hidden");

  const footer = reference ? undefined : (
    <>
      {step > 0 && (
        <Button type="button" variant="outline" className="rounded-full" disabled={sending} onClick={() => goTo(step - 1)}>
          <ArrowLeft className="h-4 w-4" aria-hidden /> {ui.previous}
        </Button>
      )}
      {last ? (
        <Button key="send" type="submit" form={formId} loading={sending} className={ROSE}>
          <Send className="h-4 w-4" aria-hidden /> {texts.buttons.envoyer}
        </Button>
      ) : (
        <Button key="next" type="button" onClick={goNext} className={ROSE}>
          {ui.next} <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      )}
    </>
  );

  return (
    <div>
      {reference && !open ? (
        <p role="status" className="text-sm text-foreground">
          {t.successTitle} {t.reference}
          {texts.colon}
          <span className="select-all font-mono font-semibold">{reference}</span>
        </p>
      ) : (
        <Button
          type="button"
          size="lg"
          className={ROSE}
          onClick={() => setOpen(true)}
          data-testid={kind === "PARTENAIRE" ? "ef-open-partner-form" : "ef-open-buyer-form"}
        >
          {label}
        </Button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} locked={sending} size="lg" title={label} footer={footer} className="border-[#d6336c]">
        <div lang={EF_HTML_LANG[lang]}>
          {success || (
            <>
              <p className="mb-4 text-sm font-semibold text-foreground" aria-live="polite">
                {ui.progress(step + 1, PARTNER_STEP_COUNT)}
                {texts.colon}
                {ui.steps[step]}
              </p>
              <form
                id={formId}
                onSubmit={onSubmit}
                noValidate
                className="relative grid gap-5 sm:grid-cols-2"
                aria-label={label}
                data-testid={kind === "PARTENAIRE" ? "ef-partner-form" : "ef-buyer-form"}
              >
      {(failure || count > 0) && (
        <div
          role="alert"
          className="flex gap-3 rounded-xl bg-danger/5 p-4 text-sm text-danger sm:col-span-2"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <div className="min-w-0">
            <p className="font-medium">
              {failure ??
                (count === 1
                  ? t.errors.summaryOne
                  : t.errors.summaryMany(count))}
            </p>
            {count > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {Object.entries(errors).map(([field, message]) => (
                  <li key={field}>
                    <a
                      href={`#${field === id("formula") ? id("formula-OFFICIEL") : field}`}
                      className="underline underline-offset-2"
                    >
                      {message}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <div className={stepClass(0)}>
      <TextInput
        id={id("organization")}
        label={t.organization}
        value={form.organization}
        onChange={set("organization")}
        error={errors[id("organization")]}
        required
        maxLength={200}
        autoComplete="organization"
        optional={t.optional}
      />
      <TextInput
        id={id("sector")}
        label={t.sector}
        value={form.sector}
        onChange={set("sector")}
        error={errors[id("sector")]}
        required
        maxLength={120}
        help={t.sectorHelp}
        optional={t.optional}
      />
      <Shell
        id={id("organizationType")}
        label={t.organizationType}
        error={errors[id("organizationType")]}
        required
        optional={t.optional}
        className="sm:col-span-2"
      >
        <Select
          id={id("organizationType")}
          name="organizationType"
          value={form.organizationType}
          aria-required
          aria-invalid={errors[id("organizationType")] ? true : undefined}
          aria-describedby={
            errors[id("organizationType")]
              ? `${id("organizationType")}-error`
              : undefined
          }
          className={cn(
            "h-auto min-h-10 py-2",
            errors[id("organizationType")] && "border-danger",
          )}
          onChange={(e) => set("organizationType")(e.target.value)}
        >
          <option value="">{t.choose}</option>
          {types.map((value) => (
            <option key={value} value={value}>
              {t.organizationTypes[value]}
            </option>
          ))}
        </Select>
      </Shell>
      </div>
      <div className={stepClass(1)}>
      <TextInput
        id={id("contactName")}
        label={t.contactName}
        value={form.contactName}
        onChange={set("contactName")}
        error={errors[id("contactName")]}
        required
        maxLength={120}
        autoComplete="name"
        optional={t.optional}
      />
      <TextInput
        id={id("contactFunction")}
        label={t.contactFunction}
        value={form.contactFunction}
        onChange={set("contactFunction")}
        error={errors[id("contactFunction")]}
        required
        maxLength={120}
        autoComplete="organization-title"
        optional={t.optional}
      />
      <TextInput
        id={id("phone")}
        label={t.phone}
        type="tel"
        inputMode="tel"
        value={form.phone}
        onChange={set("phone")}
        error={errors[id("phone")]}
        required
        maxLength={30}
        autoComplete="tel"
        optional={t.optional}
      />
      <TextInput
        id={id("whatsapp")}
        label={t.whatsapp}
        type="tel"
        inputMode="tel"
        value={form.whatsapp}
        onChange={set("whatsapp")}
        error={errors[id("whatsapp")]}
        maxLength={30}
        optional={t.optional}
      />
      <TextInput
        id={id("email")}
        label={t.email}
        type="email"
        inputMode="email"
        value={form.email}
        onChange={set("email")}
        error={errors[id("email")]}
        required
        maxLength={255}
        autoComplete="email"
        optional={t.optional}
        className="sm:col-span-2"
      />

      </div>
      <div className={stepClass(2)}>
      {kind === "PARTENAIRE" && (
        <fieldset
          className="min-w-0 sm:col-span-2"
          aria-describedby={
            errors[id("formula")] ? `${id("formula")}-error` : undefined
          }
          aria-invalid={errors[id("formula")] ? true : undefined}
        >
          <legend className="mb-1.5 block text-sm font-medium text-foreground">
            {t.formula}
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {FORMULAS.map((value) => (
              <label
                key={value}
                className={cn(
                  "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border bg-surface px-3 py-2.5 text-sm",
                  form.formula === value &&
                    "border-primary ring-1 ring-primary",
                )}
              >
                <input
                  id={id(`formula-${value}`)}
                  type="radio"
                  name="formula"
                  value={value}
                  checked={form.formula === value}
                  onChange={() =>
                    setForm((f) => ({
                      ...f,
                      formula: value,
                      activity: value === "ACTIVITE" ? f.activity : "",
                    }))
                  }
                  className="focus-ring mt-0.5 h-4 w-4 shrink-0 accent-primary"
                />
                <span>{t.formulas[value]}</span>
              </label>
            ))}
          </div>
          {errors[id("formula")] && (
            <p
              id={`${id("formula")}-error`}
              className="mt-1 text-sm text-danger"
            >
              {errors[id("formula")]}
            </p>
          )}
        </fieldset>
      )}
      {kind === "PARTENAIRE" && form.formula === "ACTIVITE" && (
        <Shell
          id={id("activity")}
          label={t.activity}
          error={errors[id("activity")]}
          required
          optional={t.optional}
          className="sm:col-span-2"
        >
          <Select
            id={id("activity")}
            name="activity"
            value={form.activity}
            aria-required
            aria-invalid={errors[id("activity")] ? true : undefined}
            aria-describedby={
              errors[id("activity")] ? `${id("activity")}-error` : undefined
            }
            className={cn(
              "h-auto min-h-10 py-2",
              errors[id("activity")] && "border-danger",
            )}
            onChange={(e) => set("activity")(e.target.value)}
          >
            <option value="">{t.choose}</option>
            {ACTIVITIES.map((value) => (
              <option key={value} value={value}>
                {t.activities[value]}
              </option>
            ))}
          </Select>
        </Shell>
      )}

      <Shell
        id={id("message")}
        label={t.message}
        error={errors[id("message")]}
        optional={t.optional}
        help={t.chars(form.message.length, 3000)}
        className="sm:col-span-2"
      >
        <Textarea
          id={id("message")}
          name="message"
          rows={5}
          maxLength={3000}
          value={form.message}
          aria-invalid={errors[id("message")] ? true : undefined}
          aria-describedby={[
            `${id("message")}-help`,
            errors[id("message")] ? `${id("message")}-error` : "",
          ]
            .filter(Boolean)
            .join(" ")}
          className={cn(errors[id("message")] && "border-danger")}
          onChange={(e) => set("message")(e.target.value)}
        />
      </Shell>

      <div className="min-w-0 sm:col-span-2">
        <div className="flex items-start gap-3">
          <input
            id={id("consent")}
            name="consent"
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            aria-invalid={errors[id("consent")] ? true : undefined}
            aria-describedby={
              errors[id("consent")] ? `${id("consent")}-error` : undefined
            }
            className="focus-ring mt-0.5 h-5 w-5 shrink-0 rounded border-border accent-primary"
          />
          <label
            htmlFor={id("consent")}
            className="text-sm leading-relaxed text-foreground"
          >
            {t.consent((text) => (
              <Link
                href="/confidentialite"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary underline underline-offset-2"
              >
                {text}
              </Link>
            ))}
          </label>
        </div>
        {errors[id("consent")] && (
          <p id={`${id("consent")}-error`} className="mt-1 text-sm text-danger">
            {errors[id("consent")]}
          </p>
        )}
      </div>

      </div>

      {/* Champ piège : invisible et hors tabulation pour un humain. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden"
      >
        <label htmlFor="ef-website">{t.honeypot}</label>
        <input
          id="ef-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

    </form>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}

function Shell({
  id,
  label,
  error,
  required,
  optional,
  help,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  required?: boolean;
  optional: string;
  help?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <Label htmlFor={id}>
        {label}
        {!required && (
          <span className="font-normal text-muted-foreground">{optional}</span>
        )}
      </Label>
      {children}
      {help && (
        <p id={`${id}-help`} className="mt-1 text-xs text-muted-foreground">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function TextInput({
  id,
  label,
  value,
  onChange,
  error,
  required,
  optional,
  help,
  className,
  type = "text",
  inputMode,
  maxLength,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  optional: string;
  help?: string;
  className?: string;
  type?: "text" | "email" | "tel";
  inputMode?: "text" | "email" | "tel";
  maxLength: number;
  autoComplete?: string;
}) {
  const describedBy =
    [help ? `${id}-help` : "", error ? `${id}-error` : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <Shell
      id={id}
      label={label}
      error={error}
      required={required}
      optional={optional}
      help={help}
      className={className}
    >
      <Input
        id={id}
        name={id}
        type={type}
        value={value}
        maxLength={maxLength}
        autoComplete={autoComplete}
        inputMode={inputMode}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(error && "border-danger")}
        onChange={(e) => onChange(e.target.value)}
      />
    </Shell>
  );
}
