"use client";

import { useState, type ReactNode } from "react";
import { Download, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CFD_INVESTOR_TYPES,
  COMPANY_STATUSES,
  INVESTOR_TYPES,
  NMVF_PROFILES,
  NMVF_ZONES,
  ORGANIZATION_TYPES,
  PARTNERSHIP_TYPES,
  PROVINCES,
} from "@/lib/public-forms";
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

/*
 * Formulaires publics decrits par configuration : un formulaire = une liste de
 * champs (meme nom, memes bornes que le serializer strict de `backend/contact/inputs.py`).
 */

type FieldKind = "text" | "email" | "tel" | "number" | "textarea" | "select";

interface FieldDef {
  name: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  min?: number;
  max: number;
  options?: readonly string[];
  help?: string;
  autoComplete?: string;
  wide?: boolean;
}

export interface FormReceipt {
  reference: string;
  packAvailable?: boolean;
  downloadUrl?: string | null;
}

interface FormConfig {
  endpoint: string;
  submitLabel: string;
  successTitle: string;
  fields: FieldDef[];
  success: (receipt: FormReceipt) => ReactNode;
}

const NAME: FieldDef = { name: "fullName", label: "Nom et prénom", kind: "text", required: true, max: 120, autoComplete: "name" };
const EMAIL: FieldDef = { name: "email", label: "Courriel", kind: "email", required: true, max: 255, autoComplete: "email" };
const PHONE: FieldDef = { name: "phone", label: "Téléphone", kind: "tel", max: 30, autoComplete: "tel" };
const FUNCTION: FieldDef = {
  name: "function",
  label: "Fonction",
  kind: "text",
  required: true,
  max: 120,
  autoComplete: "organization-title",
};
const COMPANY: FieldDef = { name: "company", label: "Entreprise", kind: "text", required: true, max: 200, autoComplete: "organization" };
const ORGANIZATION: FieldDef = {
  name: "organization",
  label: "Organisation",
  kind: "text",
  required: true,
  max: 200,
  autoComplete: "organization",
};
const MESSAGE: FieldDef = { name: "message", label: "Message", kind: "textarea", max: 2000, min: 2, wide: true };

const standardSuccess = () => (
  <>
    <p>Nous répondons sous 5 jours ouvrables.</p>
    <p>Un accusé de réception vous a été adressé par courriel.</p>
  </>
);

export const FORM_CONFIGS = {
  "pack-maturite": {
    endpoint: "/formulaires/pack-maturite",
    submitLabel: "Recevoir le Pack Maturité 2027",
    successTitle: "Votre demande est enregistrée",
    fields: [NAME, COMPANY, { ...EMAIL, wide: true }],
    success: (receipt) =>
      receipt.packAvailable && receipt.downloadUrl ? (
        <>
          <p>Le lien de téléchargement vous a aussi été envoyé par courriel (valable 30 jours).</p>
          <a
            href={receipt.downloadUrl}
            className="focus-ring inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary-700"
          >
            <Download className="h-4 w-4" aria-hidden /> Télécharger le Pack Maturité 2027 (PDF)
          </a>
        </>
      ) : (
        <p className="font-medium text-foreground">Le Pack Maturité 2027 vous sera envoyé par courriel dès sa publication.</p>
      ),
  },
  "demande-presentation": {
    endpoint: "/formulaires/demande-presentation",
    submitLabel: "Demander une présentation",
    successTitle: "Votre demande de présentation est enregistrée",
    fields: [NAME, COMPANY, FUNCTION, EMAIL, PHONE, { ...MESSAGE, label: "Vos attentes" }],
    success: standardSuccess,
  },
  diagnostic: {
    endpoint: "/formulaires/diagnostic",
    submitLabel: "Demander un diagnostic",
    successTitle: "Votre demande de diagnostic est enregistrée",
    fields: [
      NAME,
      COMPANY,
      FUNCTION,
      EMAIL,
      PHONE,
      { name: "sector", label: "Secteur d'activité", kind: "text", max: 200 },
      { ...MESSAGE, label: "Produits et services importés à examiner" },
    ],
    success: standardSuccess,
  },
  "rendez-vous-investisseur": {
    endpoint: "/formulaires/rendez-vous-investisseur",
    submitLabel: "Prendre rendez-vous",
    successTitle: "Votre demande de rendez-vous est enregistrée",
    fields: [
      NAME,
      ORGANIZATION,
      { name: "investorType", label: "Type d'investisseur", kind: "select", required: true, max: 200, options: INVESTOR_TYPES, wide: true },
      EMAIL,
      PHONE,
      { name: "preferredPeriod", label: "Période souhaitée pour le rendez-vous", kind: "text", max: 120, wide: true },
      { ...MESSAGE, label: "Vos critères, vos secteurs, vos montants d'investissement" },
    ],
    success: standardSuccess,
  },
  "presentation-programme": {
    endpoint: "/formulaires/presentation-programme",
    submitLabel: "Recevoir la présentation du Programme",
    successTitle: "Votre demande est enregistrée",
    fields: [
      NAME,
      ORGANIZATION,
      { name: "investorType", label: "Type d'investisseur", kind: "select", required: true, max: 200, options: INVESTOR_TYPES },
      EMAIL,
    ],
    success: () => <p>La présentation du Programme vous sera adressée par courriel. Nous répondons sous 5 jours ouvrables.</p>,
  },
  "campus-tour": {
    endpoint: "/formulaires/campus-tour",
    submitLabel: "Inviter le Campus Tour",
    successTitle: "Votre invitation est enregistrée",
    fields: [
      {
        name: "institutionName",
        label: "Nom de l'établissement",
        kind: "text",
        required: true,
        max: 200,
        wide: true,
        autoComplete: "organization",
      },
      { name: "province", label: "Province", kind: "select", required: true, max: 60, options: PROVINCES },
      { name: "studentCount", label: "Effectif étudiant", kind: "number", required: true, max: 500000, min: 1 },
      { ...NAME, label: "Nom du contact" },
      { ...FUNCTION, label: "Fonction du contact", required: false },
      { ...EMAIL, label: "Courriel du contact" },
      { ...PHONE, label: "Téléphone du contact" },
      {
        name: "preferredPeriod",
        label: "Période souhaitée",
        kind: "text",
        required: true,
        max: 120,
        wide: true,
        help: "Par exemple : mars 2027, second semestre.",
      },
    ],
    success: () => (
      <p>Le Campus Tour est gratuit pour les étudiants et pour toutes les universités. Nous répondons sous 5 jours ouvrables.</p>
    ),
  },
  ambassadeur: {
    endpoint: "/formulaires/ambassadeur",
    submitLabel: "Envoyer ma candidature",
    successTitle: "Votre candidature est enregistrée",
    fields: [
      NAME,
      EMAIL,
      PHONE,
      { name: "province", label: "Province", kind: "select", required: true, max: 60, options: PROVINCES },
      { name: "university", label: "Université ou institut", kind: "text", required: true, max: 200 },
      { name: "faculty", label: "Faculté ou filière", kind: "text", required: true, max: 200 },
      { name: "studyLevel", label: "Niveau d'études", kind: "text", required: true, max: 80, help: "Par exemple : Licence 2, Master 1." },
      { name: "motivation", label: "Votre motivation", kind: "textarea", required: true, min: 20, max: 2000, wide: true },
    ],
    success: standardSuccess,
  },
  nmvf: {
    endpoint: "/formulaires/nmvf",
    submitLabel: "Candidater au NMVF",
    successTitle: "Votre candidature au NMVF est enregistrée",
    fields: [
      NAME,
      EMAIL,
      PHONE,
      { name: "profile", label: "Vous êtes", kind: "select", required: true, max: 200, options: NMVF_PROFILES },
      { name: "projectName", label: "Nom du projet", kind: "text", required: true, max: 200, wide: true },
      { name: "projectDescription", label: "Description du projet", kind: "textarea", required: true, min: 20, max: 3000, wide: true },
      {
        name: "technologyValidation",
        label: "Validation de la technologie en conditions réelles",
        kind: "textarea",
        required: true,
        min: 20,
        max: 3000,
        wide: true,
        help: "Essais réalisés, lieu, durée, résultats obtenus.",
      },
      { name: "strategicPole", label: "Pôle stratégique", kind: "text", required: true, max: 200 },
      { name: "zone", label: "Zone régionale", kind: "select", required: true, max: 60, options: NMVF_ZONES },
      {
        name: "team",
        label: "Équipe",
        kind: "textarea",
        required: true,
        min: 10,
        max: 2000,
        wide: true,
        help: "Membres, rôles et compétences.",
      },
      {
        name: "companyStatus",
        label: "Statut de la société",
        kind: "select",
        required: true,
        max: 60,
        options: COMPANY_STATUSES,
        wide: true,
      },
    ],
    success: () => (
      <>
        <p>Le NMVF est un programme intensif et gratuit de quatre mois.</p>
        <p>Un accusé de réception vous a été adressé par courriel.</p>
      </>
    ),
  },
  partenariat: {
    endpoint: "/formulaires/partenariat",
    submitLabel: "Proposer un partenariat",
    successTitle: "Votre proposition est enregistrée",
    fields: [
      NAME,
      ORGANIZATION,
      { name: "organizationType", label: "Vous êtes", kind: "select", required: true, max: 60, options: ORGANIZATION_TYPES },
      FUNCTION,
      EMAIL,
      PHONE,
      { name: "partnershipType", label: "Votre proposition", kind: "select", required: true, max: 200, options: PARTNERSHIP_TYPES },
      { name: "city", label: "Ville", kind: "text", max: 120 },
      { name: "message", label: "Message", kind: "textarea", required: true, min: 10, max: 3000, wide: true },
    ],
    success: standardSuccess,
  },
  "cash-flow-direct-investisseurs": {
    endpoint: "/formulaires/cash-flow-direct-investisseurs",
    submitLabel: "M'inscrire",
    successTitle: "Votre inscription est enregistrée",
    fields: [
      NAME,
      EMAIL,
      { ...PHONE, required: true },
      { name: "investorType", label: "Type d'investisseur", kind: "select", required: true, max: 200, options: CFD_INVESTOR_TYPES },
      {
        name: "intendedAmount",
        label: "Montant envisagé (facultatif)",
        kind: "text",
        max: 120,
        wide: true,
        help: "Par exemple : 5 000 USD.",
      },
    ],
    success: () => (
<p>Vous serez informé par courriel de l&apos;ouverture de Cash-Flow Direct aux investisseurs.</p>
    ),
  },
} satisfies Record<string, FormConfig>;

export type FormSlug = keyof typeof FORM_CONFIGS;

function fieldError(field: FieldDef, value: string): string | undefined {
  if (field.kind === "email") return checkEmail(value);
  if (field.kind === "tel") return checkPhone(value, field.required);
  if (field.kind === "select") return field.required && !value ? "Choisissez une option." : undefined;
  if (field.kind === "number") {
    if (!value.trim()) return field.required ? "Ce champ est obligatoire." : undefined;
    const n = Number(value);
    if (!Number.isInteger(n) || n < (field.min ?? 0) || n > field.max)
      return `Nombre entier entre ${field.min ?? 0} et ${field.max} attendu.`;
    return undefined;
  }
  return checkText(value, { required: field.required, min: field.min ?? 2, max: field.max });
}

export function ConfiguredForm({ slug }: { slug: FormSlug }) {
  const config: FormConfig = FORM_CONFIGS[slug];
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(config.fields.map((f) => [f.name, ""])));
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [receipt, setReceipt] = useState<FormReceipt | null>(null);
  const { submit, sending, failure } = usePublicSubmit<FormReceipt>();
  const fieldId = (name: string) => `${slug}-${name}`;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const next: FieldErrors = {};
    for (const field of config.fields) {
      const error = fieldError(field, values[field.name] ?? "");
      if (error) next[fieldId(field.name)] = error;
    }
    if (!consent) next.consent = "Vous devez accepter les Conditions d'utilisation et la Politique de confidentialité.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstError(next);
      return;
    }
    const body: Record<string, unknown> = { consent: true, website };
    for (const field of config.fields) {
      const raw = (values[field.name] ?? "").trim();
      body[field.name] = field.kind === "number" ? Number(raw) : raw;
    }
    const data = await submit(config.endpoint, body);
    if (data) setReceipt(data);
  }

  if (receipt) {
    return (
      <SuccessPanel title={config.successTitle} reference={receipt.reference}>
        {config.success(receipt)}
      </SuccessPanel>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="relative grid gap-5 sm:grid-cols-2" data-testid={`form-${slug}`}>
      <ErrorSummary errors={errors} message={failure} />
      {config.fields.map((field) => {
        const common = {
          id: fieldId(field.name),
          label: field.label,
          required: field.required,
          value: values[field.name] ?? "",
          onChange: (value: string) => setValues((v) => ({ ...v, [field.name]: value })),
          error: errors[fieldId(field.name)],
          help: field.help,
          className: field.wide ? "sm:col-span-2" : undefined,
        };
        if (field.kind === "textarea") return <TextAreaField key={field.name} {...common} maxLength={field.max} />;
        if (field.kind === "select") return <SelectField key={field.name} {...common} options={field.options ?? []} />;
        return (
          <TextField
            key={field.name}
            {...common}
            type={field.kind}
            maxLength={field.kind === "number" ? undefined : field.max}
            min={field.kind === "number" ? field.min : undefined}
            max={field.kind === "number" ? field.max : undefined}
            inputMode={field.kind === "number" ? "numeric" : field.kind === "email" ? "email" : field.kind === "tel" ? "tel" : undefined}
            autoComplete={field.autoComplete}
          />
        );
      })}
      <ConsentField checked={consent} onChange={setConsent} error={errors.consent} />
      <Honeypot value={website} onChange={setWebsite} />
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" loading={sending} className="w-full sm:w-auto">
          <Send className="h-4 w-4" aria-hidden /> {config.submitLabel}
        </Button>
      </div>
    </form>
  );
}
