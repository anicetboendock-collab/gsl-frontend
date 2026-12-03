"use client";

import { useState, type ReactNode } from "react";
import { Download, Send } from "lucide-react";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { FormLauncher } from "@/components/public-forms/form-launcher";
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
import { AccuseReception, COURRIEL_BRANCHE, LienContact } from "@/components/public/service-notices";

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
  /** Titre de la modale. */
  title: string;
  /** Formulaire long : étapes (noms de champs) ; sans `steps`, une seule étape. */
  steps?: { label: string; fields: string[] }[];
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
    <AccuseReception>
      <p>Un accusé de réception vous a été adressé par courriel.</p>
    </AccuseReception>
  </>
);

export const FORM_CONFIGS = {
  "pack-maturite": {
    endpoint: "/formulaires/pack-maturite",
    title: "Recevoir le Pack Maturité 2027",
    submitLabel: "Recevoir le Pack Maturité 2027",
    successTitle: "Votre demande est enregistrée",
    fields: [NAME, COMPANY, { ...EMAIL, wide: true }],
    success: (receipt) =>
      receipt.packAvailable && receipt.downloadUrl ? (
        <>
          <p>
            {COURRIEL_BRANCHE
              ? "Le lien de téléchargement vous a aussi été envoyé par courriel (valable 30 jours)."
              : "Téléchargez-le maintenant : l'envoi de courriels n'est pas encore actif, le lien ne vous est pas envoyé."}
          </p>
          <a
            href={receipt.downloadUrl}
            className="focus-ring inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary-700"
          >
            <Download className="h-4 w-4" aria-hidden /> Télécharger le Pack Maturité 2027 (PDF)
          </a>
        </>
      ) : COURRIEL_BRANCHE ? (
        <p className="font-medium text-foreground">Le Pack Maturité 2027 vous sera envoyé par courriel dès sa publication.</p>
      ) : (
        <p className="font-medium text-foreground">
          Le Pack Maturité 2027 n&apos;est pas encore disponible au téléchargement. L&apos;envoi de courriels n&apos;est pas encore
          actif : il ne vous sera pas envoyé automatiquement. <LienContact />.
        </p>
      ),
  },
  "demande-presentation": {
    endpoint: "/formulaires/demande-presentation",
    title: "Demande de présentation",
    submitLabel: "Demander une présentation",
    successTitle: "Votre demande de présentation est enregistrée",
    fields: [NAME, COMPANY, FUNCTION, EMAIL, PHONE, { ...MESSAGE, label: "Vos attentes" }],
    success: standardSuccess,
  },
  diagnostic: {
    endpoint: "/formulaires/diagnostic",
    title: "Demande de diagnostic",
    steps: [{ label: "Vous", fields: "fullName company function email phone".split(" ") }, { label: "Votre demande", fields: "sector message".split(" ") }],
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
    title: "Rendez-vous investisseur",
    steps: [{ label: "Vous", fields: "fullName organization investorType email phone".split(" ") }, { label: "Votre demande", fields: "preferredPeriod message".split(" ") }],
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
    title: "Présentation du Programme",
    submitLabel: "Recevoir la présentation du Programme",
    successTitle: "Votre demande est enregistrée",
    fields: [
      NAME,
      ORGANIZATION,
      { name: "investorType", label: "Type d'investisseur", kind: "select", required: true, max: 200, options: INVESTOR_TYPES },
      EMAIL,
    ],
    success: () => (
      <p>
        {COURRIEL_BRANCHE
          ? "La présentation du Programme vous sera adressée par courriel. Nous répondons sous 5 jours ouvrables."
          : "L'envoi de courriels n'est pas encore actif : la présentation du Programme ne vous est pas envoyée automatiquement. Nous répondons sous 5 jours ouvrables."}
      </p>
    ),
  },
  "campus-tour": {
    endpoint: "/formulaires/campus-tour",
    title: "Inviter le Campus Tour",
    steps: [{ label: "Établissement", fields: "institutionName province studentCount".split(" ") }, { label: "Contact", fields: "fullName function email phone preferredPeriod".split(" ") }],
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
    title: "Candidature ambassadeur",
    steps: [{ label: "Vous", fields: "fullName email phone".split(" ") }, { label: "Votre parcours", fields: "province university faculty studyLevel motivation".split(" ") }],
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
    title: "Candidature au NMVF",
    steps: [{ label: "Vous", fields: "fullName email phone profile".split(" ") }, { label: "Le projet", fields: "projectName projectDescription technologyValidation".split(" ") }, { label: "L'équipe", fields: "strategicPole zone team companyStatus".split(" ") }],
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
        <AccuseReception>
          <p>Un accusé de réception vous a été adressé par courriel.</p>
        </AccuseReception>
      </>
    ),
  },
  partenariat: {
    endpoint: "/formulaires/partenariat",
    title: "Proposition de partenariat",
    steps: [{ label: "Vous", fields: "fullName organization organizationType function email phone".split(" ") }, { label: "Votre proposition", fields: "partnershipType city message".split(" ") }],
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
    title: "Cash-Flow Direct : inscription investisseur",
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
      <p>
        {COURRIEL_BRANCHE
          ? "Vous serez informé par courriel de l'ouverture de Cash-Flow Direct aux investisseurs."
          : "L'envoi de courriels n'est pas encore actif : aucun avis d'ouverture de Cash-Flow Direct ne peut vous être envoyé pour l'instant."}
      </p>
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

/** Bouton + modale du formulaire `slug` (voir `FormLauncher`) : `defaultOpen` l'ouvre d'emblée sur les pages dédiées. */
export function ConfiguredForm({
  slug,
  defaultOpen = false,
  label = "Ouvrir le formulaire",
  hint,
  variant,
}: {
  slug: FormSlug;
  defaultOpen?: boolean;
  label?: string;
  /** `null` : aucun texte au-dessus du bouton. */
  hint?: ReactNode;
  variant?: "primary" | "outline";
}) {
  return (
    <FormLauncher defaultOpen={defaultOpen} label={label} hint={hint} variant={variant} icon={Send} testId={`open-${slug}`}>
      {(onClose) => <ConfiguredFormModal slug={slug} onClose={onClose} />}
    </FormLauncher>
  );
}

/** Modale seule du formulaire `slug`, réutilisable dans les espaces connectés : champs préremplis (modifiables), même requête. */
export function ConfiguredFormModal({
  slug,
  title,
  description,
  initialValues,
  successContent,
  onClose,
}: {
  slug: FormSlug;
  title?: string;
  description?: string;
  initialValues?: Record<string, string>;
  /** Remplace le texte de confirmation du formulaire public. */
  successContent?: ReactNode;
  onClose: () => void;
}) {
  const config: FormConfig = FORM_CONFIGS[slug];
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(config.fields.map((f) => [f.name, initialValues?.[f.name] ?? ""])),
  );
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [receipt, setReceipt] = useState<FormReceipt | null>(null);
  const { submit, sending, failure } = usePublicSubmit<FormReceipt>();
  const fieldId = (name: string) => `${slug}-${name}`;

  // Étapes : celles de la configuration, sinon une seule. Un champ non listé rejoint la dernière étape.
  const groups = (config.steps ?? [{ label: "Vos informations", fields: config.fields.map((f) => f.name) }]).map((step) => ({
    label: step.label,
    fields: config.fields.filter((f) => step.fields.includes(f.name)),
  }));
  const listed = new Set(groups.flatMap((g) => g.fields.map((f) => f.name)));
  groups[groups.length - 1]!.fields.push(...config.fields.filter((f) => !listed.has(f.name)));

  /** Valide les champs d'une étape (et le consentement sur la dernière) ; les erreurs des autres étapes sont conservées. */
  function validateStep(index: number): boolean {
    const group = groups[index]!;
    const next: FieldErrors = {};
    for (const field of group.fields) {
      const error = fieldError(field, values[field.name] ?? "");
      if (error) next[fieldId(field.name)] = error;
    }
    const keys = group.fields.map((f) => fieldId(f.name));
    if (index === groups.length - 1) {
      keys.push("consent");
      if (!consent) next.consent = "Vous devez accepter les Conditions d'utilisation et la Politique de confidentialité.";
    }
    setErrors((prev) => ({ ...Object.fromEntries(Object.entries(prev).filter(([key]) => !keys.includes(key))), ...next }));
    if (Object.keys(next).length) {
      focusFirstError(next);
      return false;
    }
    return true;
  }

  const stepErrors = (index: number): FieldErrors => {
    const keys = groups[index]!.fields.map((f) => fieldId(f.name));
    if (index === groups.length - 1) keys.push("consent");
    return Object.fromEntries(Object.entries(errors).filter(([key]) => keys.includes(key)));
  };

  async function onSubmit() {
    // Dernier filet : toutes les étapes sont revalidées avant l'envoi.
    for (let i = 0; i < groups.length; i++) {
      if (!validateStep(i)) return;
    }
    const body: Record<string, unknown> = { consent: true, website };
    for (const field of config.fields) {
      const raw = (values[field.name] ?? "").trim();
      body[field.name] = field.kind === "number" ? Number(raw) : raw;
    }
    const data = await submit(config.endpoint, body);
    if (data) setReceipt(data);
  }

  const steps: ModalStep[] = groups.map((group, index) => {
    const isLast = index === groups.length - 1;
    return {
      id: `step-${index}`,
      label: group.label,
      validate: () => validateStep(index),
      content: (
        <div className="relative grid gap-5 sm:grid-cols-2" data-testid={index === 0 ? `form-${slug}` : undefined}>
          <ErrorSummary errors={stepErrors(index)} message={isLast ? failure : null} />
          {group.fields.map((field) => {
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
          {isLast && (
            <>
              <ConsentField checked={consent} onChange={setConsent} error={errors.consent} />
              <Honeypot value={website} onChange={setWebsite} />
            </>
          )}
        </div>
      ),
    };
  });

  return (
    <MultiStepModal
      open
      onClose={onClose}
      title={title ?? config.title}
      description={description}
      size="lg"
      steps={steps}
      onSubmit={onSubmit}
      submitLabel={config.submitLabel}
      submitting={sending}
      success={
        receipt ? (
          <SuccessPanel title={config.successTitle} reference={receipt.reference}>
            {successContent ?? config.success(receipt)}
          </SuccessPanel>
        ) : undefined
      }
    />
  );
}
