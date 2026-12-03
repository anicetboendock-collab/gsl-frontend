"use client";

import { useState } from "react";
import { Handshake } from "lucide-react";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { FormLauncher } from "@/components/public-forms/form-launcher";
import {
  COMBINABLE_SUPPORTS,
  CONFIDENTIALITY_PARTNER,
  CURRENCIES,
  ENGAGEMENT_LEVELS,
  EXPECTED_RETURNS,
  INTEGRITY_DECLARATION,
  PARTNER_DECLARATIONS,
  PARTNER_PIECES,
  PARTNER_SOURCES,
  PARTNER_TYPES,
  PAYMENT_METHODS,
  SUPPORT_FREQUENCIES,
  SUPPORT_NATURES,
} from "@/lib/soutiens";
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
import { CheckGroup, Declarations, Notice, parseAmount, RadioGroup, Section, todayLabel, YesNo, useSessionDraft } from "./fiche-kit";
import { AccuseReception, COURRIEL_BRANCHE, LienContact } from "@/components/public/service-notices";

const DRAFT_KEY = "gcl:fiche-partenaire-sponsor";
const STEPS = ["Identification", "Soutien et engagement", "Valeur et contrepartie", "Réputation et conflits d'intérêts", "Versement et documents", "Déclaration"];
const LAST = STEPS.length - 1;
const ID = (name: string) => `partner-${name}`;
const ACCOUNT = /^[A-Za-z0-9][A-Za-z0-9 .\-/]{3,49}$/;
const REQUIRED_CHOICE = "Choisissez une réponse.";

interface Draft {
  source: string;
  sourceOther: string;
  partnerType: string;
  partnerTypeOther: string;
  fullName: string;
  currentFunction: string;
  institution: string;
  email: string;
  phone: string;
  supportNature: string;
  supportCombination: string[];
  supportCombinationDetails: string;
  engagementLevel: string;
  engagementDuration: string;
  supportAmount: string;
  supportCurrency: string;
  supportFrequency: string;
  supportPeriodicity: string;
  supportValueDetails: string;
  expectedReturns: string[];
  expectedReturnOther: string;
  integrityCertified: boolean;
  integrityDetails: string;
  hasFinancialInterest: "" | "true" | "false";
  financialInterestDetails: string;
  hasPublicFunction: "" | "true" | "false";
  publicFunctionDetails: string;
  paymentMethod: string;
  paymentMethodOther: string;
  accountNumber: string;
  bankNameCountry: string;
  declarations: string[];
  signatureName: string;
}

const INITIAL: Draft = {
  source: "",
  sourceOther: "",
  partnerType: "",
  partnerTypeOther: "",
  fullName: "",
  currentFunction: "",
  institution: "",
  email: "",
  phone: "",
  supportNature: "",
  supportCombination: [],
  supportCombinationDetails: "",
  engagementLevel: "",
  engagementDuration: "",
  supportAmount: "",
  supportCurrency: "",
  supportFrequency: "",
  supportPeriodicity: "",
  supportValueDetails: "",
  expectedReturns: [],
  expectedReturnOther: "",
  integrityCertified: false,
  integrityDetails: "",
  hasFinancialInterest: "",
  financialInterestDetails: "",
  hasPublicFunction: "",
  publicFunctionDetails: "",
  paymentMethod: "",
  paymentMethodOther: "",
  accountNumber: "",
  bankNameCountry: "",
  declarations: [],
  signatureName: "",
};

// Jamais dans le brouillon de session : coordonnees bancaires et declarations (a recocher a chaque visite).
const NOT_SAVED: (keyof Draft)[] = ["accountNumber", "bankNameCountry", "paymentMethodOther", "declarations", "integrityCertified"];

/** Bouton + modale « Fiche partenaire et sponsor » ; `defaultOpen` ouvre la modale d'emblée sur la page dédiée. */
export function PartnerForm({ defaultOpen = false }: { defaultOpen?: boolean }) {
  return (
    <FormLauncher defaultOpen={defaultOpen} label="Ouvrir la fiche" icon={Handshake} testId="partner-open">
      {(onClose) => <PartnerModal onClose={onClose} />}
    </FormLauncher>
  );
}

/** Modale à 6 étapes ; brouillon conservé dans l'onglet (jamais les coordonnées bancaires), un seul envoi après ALTCHA. */
function PartnerModal({ onClose }: { onClose: () => void }) {
  const { value: d, setValue, restored, clear } = useSessionDraft<Draft>(DRAFT_KEY, INITIAL, NOT_SAVED);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [errorStep, setErrorStep] = useState(0);
  const [recheck, setRecheck] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const { submit, sending, failure } = usePublicSubmit<{ reference: string }>();
  const set = <K extends keyof Draft>(key: K, v: Draft[K]) => setValue((prev) => ({ ...prev, [key]: v }));

  const forms = d.supportNature === "COMBINAISON" ? d.supportCombination : d.supportNature ? [d.supportNature] : [];
  const financial = forms.includes("FINANCIER");
  const valued = financial || forms.includes("NATURE");
  const amount = parseAmount(d.supportAmount);

  function validate(index: number): FieldErrors {
    const e: FieldErrors = {};
    const text = (name: keyof Draft, max: number, required = true) => {
      const err = checkText(String(d[name] ?? ""), { required, max });
      if (err) e[ID(name)] = err;
    };
    if (index === 0) {
      if (!d.source) e[ID("source")] = REQUIRED_CHOICE;
      if (d.source === "AUTRE") text("sourceOther", 200);
      if (!d.partnerType) e[ID("partnerType")] = REQUIRED_CHOICE;
      if (d.partnerType === "AUTRE") text("partnerTypeOther", 200);
      text("fullName", 200);
      text("currentFunction", 200, false);
      text("institution", 200, false);
      const mail = checkEmail(d.email);
      if (mail) e[ID("email")] = mail;
      const phone = checkPhone(d.phone);
      if (phone) e[ID("phone")] = phone;
    }
    if (index === 1) {
      if (!d.supportNature) e[ID("supportNature")] = REQUIRED_CHOICE;
      if (d.supportNature === "COMBINAISON") {
        if (d.supportCombination.length < 2) e[ID("supportCombination")] = "Cochez au moins deux formes de soutien.";
        text("supportCombinationDetails", 500, false);
      }
      if (!d.engagementLevel) e[ID("engagementLevel")] = REQUIRED_CHOICE;
      text("engagementDuration", 200);
    }
    if (index === 2) {
      if (valued) {
        if (!amount) e[ID("supportAmount")] = "Indiquez un montant ou une valeur estimée positive.";
        if (!d.supportCurrency) e[ID("supportCurrency")] = "Précisez la devise.";
        if (!d.supportFrequency) e[ID("supportFrequency")] = REQUIRED_CHOICE;
        if (d.supportFrequency === "RECURRENTE") text("supportPeriodicity", 120);
        text("supportValueDetails", 500, false);
      }
      if (d.expectedReturns.includes("AUCUNE") && d.expectedReturns.length > 1)
        e[ID("expectedReturns")] = "« Aucune contrepartie attendue » ne se combine pas avec une autre réponse.";
      if (d.expectedReturns.includes("AUTRE")) text("expectedReturnOther", 300);
    }
    if (index === 3) {
      if (!d.integrityCertified) e[ID("integrityCertified")] = "Cette déclaration est obligatoire.";
      text("integrityDetails", 3000, false);
      if (!d.hasFinancialInterest) e[ID("hasFinancialInterest")] = REQUIRED_CHOICE;
      if (d.hasFinancialInterest === "true") text("financialInterestDetails", 1000);
      if (!d.hasPublicFunction) e[ID("hasPublicFunction")] = REQUIRED_CHOICE;
      if (d.hasPublicFunction === "true") text("publicFunctionDetails", 1000);
    }
    if (index === 4 && financial) {
      if (!d.paymentMethod) e[ID("paymentMethod")] = REQUIRED_CHOICE;
      if (d.paymentMethod === "AUTRE") text("paymentMethodOther", 200);
      if (!ACCOUNT.test(d.accountNumber.trim())) e[ID("accountNumber")] = "Numéro de compte invalide (4 à 50 caractères : lettres, chiffres, espaces, tirets).";
      text("bankNameCountry", 200);
    }
    if (index === 5) {
      if (PARTNER_DECLARATIONS.some((o) => !d.declarations.includes(o.value))) e[ID("declarations")] = "Toutes les déclarations doivent être cochées.";
      text("signatureName", 200);
      if (!consent) e.consent = "Vous devez accepter les Conditions d'utilisation et la Politique de confidentialité.";
    }
    return e;
  }

  /** Valide une étape, affiche ses erreurs et place le focus sur le premier champ fautif. */
  function check(index: number): boolean {
    const e = validate(index);
    setErrors(e);
    setErrorStep(index);
    setRecheck(null);
    if (Object.keys(e).length) {
      focusFirstError(e);
      return false;
    }
    return true;
  }

  async function onSubmit() {
    // Dernier filet : les étapes précédentes sont revalidées avant l'envoi.
    for (let i = 0; i < LAST; i++) {
      if (Object.keys(validate(i)).length) {
        setRecheck(`L'étape « ${STEPS[i]} » contient une erreur : revenez-y avec « Précédent ».`);
        return;
      }
    }
    const when = (condition: boolean, value: string) => (condition ? value.trim() : "");
    const combination = d.supportNature === "COMBINAISON";
    const body = {
      source: d.source,
      sourceOther: when(d.source === "AUTRE", d.sourceOther),
      partnerType: d.partnerType,
      partnerTypeOther: when(d.partnerType === "AUTRE", d.partnerTypeOther),
      fullName: d.fullName.trim(),
      currentFunction: d.currentFunction.trim(),
      institution: d.institution.trim(),
      email: d.email.trim(),
      phone: d.phone.trim(),
      supportNature: d.supportNature,
      supportCombination: combination ? d.supportCombination : [],
      supportCombinationDetails: when(combination, d.supportCombinationDetails),
      engagementLevel: d.engagementLevel,
      engagementDuration: d.engagementDuration.trim(),
      supportAmount: valued ? amount : null,
      supportCurrency: valued ? d.supportCurrency : "",
      supportFrequency: valued ? d.supportFrequency : "",
      supportPeriodicity: when(valued && d.supportFrequency === "RECURRENTE", d.supportPeriodicity),
      supportValueDetails: when(valued, d.supportValueDetails),
      expectedReturns: d.expectedReturns,
      expectedReturnOther: when(d.expectedReturns.includes("AUTRE"), d.expectedReturnOther),
      integrityCertified: d.integrityCertified,
      integrityDetails: d.integrityDetails.trim(),
      hasFinancialInterest: d.hasFinancialInterest === "true",
      financialInterestDetails: when(d.hasFinancialInterest === "true", d.financialInterestDetails),
      hasPublicFunction: d.hasPublicFunction === "true",
      publicFunctionDetails: when(d.hasPublicFunction === "true", d.publicFunctionDetails),
      // Section 9 : envoyee uniquement pour un soutien financier.
      paymentMethod: financial ? d.paymentMethod : "",
      paymentMethodOther: when(financial && d.paymentMethod === "AUTRE", d.paymentMethodOther),
      accountNumber: when(financial, d.accountNumber),
      bankNameCountry: when(financial, d.bankNameCountry),
      declarations: d.declarations,
      signatureName: d.signatureName.trim(),
      consent: true,
      website,
    };
    const data = await submit("/formulaires/partenaire-sponsor", body);
    if (data) {
      clear();
      setReference(data.reference);
    }
  }

  const field = (name: keyof Draft) => ({
    id: ID(name),
    value: String(d[name] ?? ""),
    onChange: (v: string) => set(name, v as never),
    error: errors[ID(name)],
  });

  const summary = (i: number) => <ErrorSummary errors={errorStep === i ? errors : {}} message={i === LAST ? (failure ?? recheck) : null} />;

  const steps: ModalStep[] = [
    {
      id: "identification",
      label: STEPS[0]!,
      validate: () => check(0),
      content: (
        <div className="space-y-6" data-testid="form-partenaire-sponsor">
          {summary(0)}
          <Notice title="Confidentialité et utilisation des données">
            <p>{CONFIDENTIALITY_PARTNER}</p>
          </Notice>
          <Notice title="À lire avant de remplir" tone="muted">
            <p>
              Ce profil couvre un soutien de nature large (financier, en nature, ou de caution institutionnelle et morale), distinct des
              Entreprises &amp; Donneurs d&apos;Ordres qui déposent des verrous techniques précis en vue d&apos;une commande ferme. Il inclut
              notamment les membres pressentis du Collège des Parrains Institutionnels, dont le rôle engage la crédibilité éthique du Programme.
            </p>
          </Notice>
          {restored && (
            <p className="text-xs text-muted-foreground">
              Vos réponses enregistrées dans cet onglet ont été restaurées.{" "}
              <button type="button" className="underline" onClick={() => { setValue(INITIAL); clear(); }}>
                Effacer le brouillon
              </button>
            </p>
          )}
          <RadioGroup legend="Source de la candidature" options={PARTNER_SOURCES} {...field("source")} />
          {d.source === "AUTRE" && <TextField label="Autre : préciser" required maxLength={200} {...field("sourceOther")} />}
          <Section title="1. Type de partenaire" badge="Obligatoire">
            <RadioGroup legend="Vous êtes" options={PARTNER_TYPES} {...field("partnerType")} />
            {d.partnerType === "AUTRE" && <TextField label="Autre : préciser" required maxLength={200} {...field("partnerTypeOther")} />}
          </Section>
          <Section title="2. Identification" badge="Obligatoire">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Nom et prénom, ou raison sociale"
                required
                maxLength={200}
                autoComplete="name"
                className="sm:col-span-2"
                {...field("fullName")}
              />
              <TextField label="Fonction actuelle, si personnalité" maxLength={200} {...field("currentFunction")} />
              <TextField label="Institution ou structure de rattachement, le cas échéant" maxLength={200} {...field("institution")} />
              <TextField label="E-mail" type="email" required maxLength={255} autoComplete="email" inputMode="email" {...field("email")} />
              <TextField label="Téléphone" type="tel" maxLength={30} autoComplete="tel" inputMode="tel" {...field("phone")} />
            </div>
          </Section>
        </div>
      ),
    },
    {
      id: "soutien",
      label: STEPS[1]!,
      validate: () => check(1),
      content: (
        <div className="space-y-6">
          {summary(1)}
          <Section title="3. Nature du soutien apporté" badge="Obligatoire">
            <RadioGroup legend="Nature du soutien" options={SUPPORT_NATURES} {...field("supportNature")} />
            {d.supportNature === "COMBINAISON" && (
              <>
                <CheckGroup
                  id={ID("supportCombination")}
                  legend="Formes de soutien combinées"
                  options={COMBINABLE_SUPPORTS}
                  values={d.supportCombination}
                  onChange={(v) => set("supportCombination", v)}
                  required
                  error={errors[ID("supportCombination")]}
                />
                <TextField label="Préciser" maxLength={500} {...field("supportCombinationDetails")} />
              </>
            )}
          </Section>
          <Section title="4. Niveau d'engagement souhaité" badge="Obligatoire">
            <RadioGroup legend="Niveau d'engagement" options={ENGAGEMENT_LEVELS} {...field("engagementLevel")} />
            <TextField label="Durée envisagée de l'engagement" required maxLength={200} {...field("engagementDuration")} />
          </Section>
        </div>
      ),
    },
    {
      id: "valeur",
      label: STEPS[2]!,
      validate: () => check(2),
      content: (
        <div className="space-y-6">
          {summary(2)}
          <Section title="5. Valeur du soutien, si financier ou en nature" badge={valued ? "Obligatoire" : "Sans objet pour le soutien choisi"}>
            {valued ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="Montant ou valeur estimée du soutien apporté" required inputMode="numeric" maxLength={20} {...field("supportAmount")} />
                  <SelectField label="Devise" required options={[...CURRENCIES]} {...field("supportCurrency")} />
                </div>
                <TextField label="Précisions sur la valeur estimée" maxLength={500} {...field("supportValueDetails")} />
                <RadioGroup legend="Nature de la contribution" options={SUPPORT_FREQUENCIES} {...field("supportFrequency")} />
                {d.supportFrequency === "RECURRENTE" && <TextField label="Périodicité" required maxLength={120} {...field("supportPeriodicity")} />}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Cette section ne concerne que les soutiens financiers ou en nature.</p>
            )}
          </Section>
          <Section title="6. Contrepartie attendue" badge="Facultatif">
            <CheckGroup
              id={ID("expectedReturns")}
              legend="Contrepartie attendue"
              options={EXPECTED_RETURNS}
              values={d.expectedReturns}
              onChange={(v) => set("expectedReturns", v)}
              error={errors[ID("expectedReturns")]}
            />
            {d.expectedReturns.includes("AUTRE") && <TextField label="Autre : préciser" required maxLength={300} {...field("expectedReturnOther")} />}
          </Section>
        </div>
      ),
    },
    {
      id: "reputation",
      label: STEPS[3]!,
      validate: () => check(3),
      content: (
        <div className="space-y-6">
          {summary(3)}
          <Section title="7. Réputation et intégrité" badge="Obligatoire">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Le Collège des Parrains Institutionnels a vocation à incarner une boussole éthique pour l&apos;ensemble du dispositif GCL. Cette
              section s&apos;applique avec une rigueur particulière aux candidats visant ce niveau d&apos;engagement (section 4), et de façon
              adaptée aux autres profils de soutien.
            </p>
            <Declarations
              id={ID("integrityCertified")}
              legend="Déclaration sur l'honneur"
              options={[{ value: "OUI", label: INTEGRITY_DECLARATION }]}
              values={d.integrityCertified ? ["OUI"] : []}
              onChange={(v) => set("integrityCertified", v.includes("OUI"))}
              error={errors[ID("integrityCertified")]}
            />
            <TextAreaField
              label="Si applicable, précisions volontaires sur tout élément que GCL devrait connaître avant validation"
              maxLength={3000}
              rows={4}
              {...field("integrityDetails")}
            />
          </Section>
          <Section title="8. Conflits d'intérêts" badge="Obligatoire">
            <YesNo
              id={ID("hasFinancialInterest")}
              legend="Avez-vous, ou une structure que vous représentez, un intérêt financier direct dans une entreprise, une MPME ou un projet actuellement candidat au dispositif GCL ?"
              value={d.hasFinancialInterest}
              onChange={(v) => set("hasFinancialInterest", v)}
              yesLabel="Oui, préciser"
              error={errors[ID("hasFinancialInterest")]}
            />
            {d.hasFinancialInterest === "true" && (
              <TextAreaField label="Préciser" required maxLength={1000} rows={3} {...field("financialInterestDetails")} />
            )}
            <YesNo
              id={ID("hasPublicFunction")}
              legend="Occupez-vous, ou avez-vous occupé récemment, une fonction publique susceptible de créer une situation de conflit d'intérêts avec votre rôle de partenaire GCL ?"
              value={d.hasPublicFunction}
              onChange={(v) => set("hasPublicFunction", v)}
              yesLabel="Oui, préciser"
              error={errors[ID("hasPublicFunction")]}
            />
            {d.hasPublicFunction === "true" && (
              <TextAreaField label="Préciser" required maxLength={1000} rows={3} {...field("publicFunctionDetails")} />
            )}
          </Section>
        </div>
      ),
    },
    {
      id: "versement",
      label: STEPS[4]!,
      validate: () => check(4),
      content: (
        <div className="space-y-6">
          {summary(4)}
          {financial ? (
            <Section title="9. Coordonnées de versement" badge="Obligatoire si soutien financier">
              <p className="text-sm text-muted-foreground">
                Ces coordonnées sont chiffrées dès leur réception et consultées uniquement par les personnes habilitées de GCL. Elles ne
                sont pas conservées dans votre navigateur.
              </p>
              <RadioGroup legend="Mode de versement" options={PAYMENT_METHODS} {...field("paymentMethod")} />
              {d.paymentMethod === "AUTRE" && <TextField label="Autre : préciser" required maxLength={200} {...field("paymentMethodOther")} />}
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Numéro de compte" required maxLength={50} autoComplete="off" {...field("accountNumber")} />
                <TextField label="Nom de la banque et pays" required maxLength={200} {...field("bankNameCountry")} />
              </div>
            </Section>
          ) : (
            <Section title="9. Coordonnées de versement" badge="Sans objet">
              <p className="text-sm text-muted-foreground">Cette section ne concerne que les soutiens financiers.</p>
            </Section>
          )}
          <Section title="10. Documents à joindre">
            <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
              {PARTNER_PIECES.map((p) => (
                <li key={p.value}>{p.label}</li>
              ))}
            </ul>
            {COURRIEL_BRANCHE ? (
              <p className="text-sm text-muted-foreground">
                Préparez ces documents : après l&apos;enregistrement de votre fiche, GCL vous adressera par courriel un lien sécurisé et
                personnel pour les joindre à votre dossier.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Préparez ces documents. Ils se joignent au dossier par un lien sécurisé envoyé par courriel, et l&apos;envoi de
                courriels n&apos;est pas encore actif : après l&apos;enregistrement de votre fiche, contactez l&apos;équipe du Programme.
              </p>
            )}
          </Section>
        </div>
      ),
    },
    {
      id: "declaration",
      label: STEPS[5]!,
      validate: () => check(5),
      content: (
        <div className="relative space-y-6">
          {summary(5)}
          <Section title="11. Déclaration et engagement" badge="Obligatoire">
            <Declarations
              id={ID("declarations")}
              legend="Cochez chacune des déclarations"
              options={PARTNER_DECLARATIONS}
              values={d.declarations}
              onChange={(v) => set("declarations", v)}
              error={errors[ID("declarations")]}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Nom (validation électronique)" required maxLength={200} autoComplete="name" {...field("signatureName")} />
              <div className="min-w-0">
                <p className="mb-1.5 text-sm font-medium text-foreground">Date</p>
                <p className="flex h-10 items-center text-sm text-foreground">{todayLabel()}</p>
              </div>
            </div>
            <ConsentField checked={consent} onChange={setConsent} error={errors.consent} />
            <Honeypot value={website} onChange={setWebsite} />
          </Section>
        </div>
      ),
    },
  ];

  return (
    <MultiStepModal
      open
      onClose={onClose}
      title="Fiche d'enregistrement partenaire et sponsor"
      description="Collège des Parrains Institutionnels et Soutiens au Programme, Génération Contenu Local (GCL)."
      size="lg"
      steps={steps}
      onSubmit={onSubmit}
      submitLabel="Envoyer ma candidature"
      submitting={sending}
      success={
        reference ? (
          <SuccessPanel title="Votre candidature est enregistrée" reference={reference}>
            <p>Merci pour votre intérêt pour le Programme Génération Contenu Local.</p>
            {COURRIEL_BRANCHE ? (
              <p>
                GCL examine chaque candidature et vous adressera, le cas échéant, un lien sécurisé pour joindre les documents demandés. Un accusé
                de réception vous a été adressé par courriel.
              </p>
            ) : (
              <>
                <p>
                  GCL examine chaque candidature. Le lien sécurisé pour joindre les documents demandés ne peut pas vous être envoyé
                  pour l&apos;instant. <LienContact />.
                </p>
                <AccuseReception>{null}</AccuseReception>
              </>
            )}
          </SuccessPanel>
        ) : undefined
      }
    />
  );
}
