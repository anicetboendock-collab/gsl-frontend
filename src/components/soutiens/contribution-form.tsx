"use client";

import { useEffect, useMemo, useState } from "react";
import { HandHeart } from "lucide-react";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { FormLauncher } from "@/components/public-forms/form-launcher";
import { apiClient } from "@/lib/api-client";
import {
  ALLOCATIONS,
  CONFIDENTIALITY_CONTRIBUTION,
  CONTRIBUTION_DECLARATIONS,
  CONTRIBUTION_NATURES,
  CONTRIBUTION_PIECES,
  CONTRIBUTION_SOURCES,
  CONTRIBUTOR_TYPES,
  CURRENCIES,
  FUNDS_ORIGINS,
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
  TextField,
  usePublicSubmit,
  type FieldErrors,
} from "@/components/public-forms/form-kit";
import { Declarations, Notice, parseAmount, RadioGroup, Section, todayLabel, YesNo, useSessionDraft } from "./fiche-kit";
import { AnnexError } from "@/components/admin-programme/kit";
import { AccuseReception, COURRIEL_BRANCHE, LienContact } from "@/components/public/service-notices";

const DRAFT_KEY = "gcl:fiche-contributeur-sante";
const STEPS = ["Type et identification", "Montant et modalité", "Origine des fonds", "Affectation", "Transparence", "Déclaration"];
const LAST = STEPS.length - 1;
const ID = (name: string) => `contrib-${name}`;

interface Draft {
  source: string;
  sourceOther: string;
  contributorType: string;
  contributorTypeOther: string;
  fullName: string;
  country: string;
  city: string;
  email: string;
  phone: string;
  amount: string;
  currency: string;
  nature: string;
  periodicity: string;
  fundsOrigin: string;
  fundsOriginOther: string;
  companySector: string;
  companyRegistration: string;
  allocation: string;
  allocationOther: string;
  wantsReport: "" | "true" | "false";
  wantsAttestation: "" | "true" | "false";
  publicListing: "" | "true" | "false";
  declarations: string[];
  signatureName: string;
}

const INITIAL: Draft = {
  // Soumission par le site : « Portail en ligne » preselectionne (decision du client).
  source: "PORTAIL",
  sourceOther: "",
  contributorType: "",
  contributorTypeOther: "",
  fullName: "",
  country: "",
  city: "",
  email: "",
  phone: "",
  amount: "",
  currency: "",
  nature: "",
  periodicity: "",
  fundsOrigin: "",
  fundsOriginOther: "",
  companySector: "",
  companyRegistration: "",
  allocation: "",
  allocationOther: "",
  wantsReport: "",
  wantsAttestation: "",
  publicListing: "",
  declarations: [],
  signatureName: "",
};

interface Threshold {
  currency: string;
  amount: string;
}

const REQUIRED_CHOICE = "Choisissez une réponse.";
const formatAmount = (value: string, currency: string) =>
  `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(Number(value))} ${currency}`;

/** Bouton + modale « Fiche d'enregistrement contributeur » ; `defaultOpen` ouvre la modale d'emblée sur la page dédiée. */
export function ContributionForm({ defaultOpen = false }: { defaultOpen?: boolean }) {
  return (
    <FormLauncher defaultOpen={defaultOpen} label="Ouvrir la fiche" icon={HandHeart} testId="contribution-open">
      {(onClose) => <ContributionModal onClose={onClose} />}
    </FormLauncher>
  );
}

/** Modale à 6 étapes ; brouillon conservé dans l'onglet, un seul envoi après la preuve de travail ALTCHA. */
function ContributionModal({ onClose }: { onClose: () => void }) {
  const { value: d, setValue, restored, clear } = useSessionDraft<Draft>(DRAFT_KEY, INITIAL, ["declarations", "fundsOrigin", "fundsOriginOther", "signatureName"]);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [errorStep, setErrorStep] = useState(0);
  const [recheck, setRecheck] = useState<string | null>(null);
  const [thresholds, setThresholds] = useState<Threshold[] | null>(null);
  const [thresholdsFailed, setThresholdsFailed] = useState(false);
  const [thresholdsAttempt, setThresholdsAttempt] = useState(0);
  const [receipt, setReceipt] = useState<{ reference: string; enhancedRequired?: boolean } | null>(null);
  const { submit, sending, failure } = usePublicSubmit<{ reference: string; enhancedRequired?: boolean }>();
  const set = <K extends keyof Draft>(key: K, v: Draft[K]) => setValue((prev) => ({ ...prev, [key]: v }));

  useEffect(() => {
    let alive = true;
    apiClient
      .get<{ thresholds: Threshold[] }>("/formulaires/contribution-sante/parametres")
      .then((res) => {
        if (!alive) return;
        setThresholds(res.data?.thresholds ?? []);
        setThresholdsFailed(false);
      })
      .catch(() => {
        if (!alive) return;
        setThresholds([]);
        setThresholdsFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [thresholdsAttempt]);

  const threshold = useMemo(() => thresholds?.find((t) => t.currency === d.currency) ?? null, [thresholds, d.currency]);
  const amount = parseAmount(d.amount);
  const enhanced = Boolean(threshold && amount && Number(amount) >= Number(threshold.amount));

  function validate(index: number): FieldErrors {
    const e: FieldErrors = {};
    const text = (name: keyof Draft, max: number, required = true) => {
      const err = checkText(String(d[name] ?? ""), { required, max });
      if (err) e[ID(name)] = err;
    };
    const other = (choice: keyof Draft, field: keyof Draft, trigger = "AUTRE") => {
      if (d[choice] === trigger) text(field, 200);
    };
    if (index === 0) {
      if (!d.source) e[ID("source")] = REQUIRED_CHOICE;
      other("source", "sourceOther");
      if (!d.contributorType) e[ID("contributorType")] = REQUIRED_CHOICE;
      other("contributorType", "contributorTypeOther");
      text("fullName", 200);
      text("country", 120);
      text("city", 120);
      const mail = checkEmail(d.email);
      if (mail) e[ID("email")] = mail;
      const phone = checkPhone(d.phone);
      if (phone) e[ID("phone")] = phone;
    }
    if (index === 1) {
      if (!amount) e[ID("amount")] = "Indiquez un montant positif (deux décimales au plus).";
      if (!d.currency) e[ID("currency")] = "Précisez la devise.";
      if (!d.nature) e[ID("nature")] = REQUIRED_CHOICE;
      if (d.nature === "RECURRENT") text("periodicity", 120);
    }
    if (index === 2) {
      if (enhanced && !d.fundsOrigin) e[ID("fundsOrigin")] = "Au-delà du seuil, l'origine des fonds est obligatoire.";
      other("fundsOrigin", "fundsOriginOther");
      text("companySector", 200, false);
      text("companyRegistration", 120, false);
    }
    if (index === 3) {
      if (!d.allocation) e[ID("allocation")] = REQUIRED_CHOICE;
      other("allocation", "allocationOther");
    }
    if (index === 4) {
      for (const key of ["wantsReport", "wantsAttestation", "publicListing"] as const) if (!d[key]) e[ID(key)] = REQUIRED_CHOICE;
    }
    if (index === 5) {
      if (CONTRIBUTION_DECLARATIONS.some((o) => !d.declarations.includes(o.value)))
        e[ID("declarations")] = "Toutes les déclarations doivent être cochées.";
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
    // Dernier filet : les étapes précédentes sont revalidées avant l'envoi (brouillon restauré, réponses modifiées).
    for (let i = 0; i < LAST; i++) {
      if (Object.keys(validate(i)).length) {
        setRecheck(`L'étape « ${STEPS[i]} » contient une erreur : revenez-y avec « Précédent ».`);
        return;
      }
    }
    const keep = (choice: string, field: string, trigger = "AUTRE") => (choice === trigger ? field.trim() : "");
    const body = {
      source: d.source,
      sourceOther: keep(d.source, d.sourceOther),
      contributorType: d.contributorType,
      contributorTypeOther: keep(d.contributorType, d.contributorTypeOther),
      fullName: d.fullName.trim(),
      country: d.country.trim(),
      city: d.city.trim(),
      email: d.email.trim(),
      phone: d.phone.trim(),
      amount,
      currency: d.currency,
      nature: d.nature,
      periodicity: keep(d.nature, d.periodicity, "RECURRENT"),
      fundsOrigin: d.fundsOrigin,
      fundsOriginOther: keep(d.fundsOrigin, d.fundsOriginOther),
      companySector: d.companySector.trim(),
      companyRegistration: d.companyRegistration.trim(),
      allocation: d.allocation,
      allocationOther: keep(d.allocation, d.allocationOther),
      wantsReport: d.wantsReport === "true",
      wantsAttestation: d.wantsAttestation === "true",
      publicListing: d.publicListing === "true",
      declarations: d.declarations,
      signatureName: d.signatureName.trim(),
      consent: true,
      website,
    };
    const data = await submit("/formulaires/contribution-sante", body);
    if (data) {
      clear();
      setReceipt(data);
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
      id: "type",
      label: STEPS[0]!,
      validate: () => check(0),
      content: (
        <div className="space-y-6" data-testid="form-contribution-sante">
          {summary(0)}
          <Notice title="Confidentialité et utilisation des données">
            <p>{CONFIDENTIALITY_CONTRIBUTION}</p>
          </Notice>
          <Notice title="À lire avant de contribuer" tone="muted">
            <p>
              Cette fiche s&apos;adapte au montant de votre contribution. Les contributeurs de petits montants remplissent uniquement les
              sections 1 à 3, 6, 7 et 9. Les sections 4 et 5, plus détaillées, ne s&apos;appliquent qu&apos;au-delà du seuil indiqué en section
              3 : une exigence standard de toute collecte de fonds sérieuse, non spécifique à votre situation personnelle.
            </p>
            <p>Cette fiche ne comporte aucun paiement : elle enregistre votre engagement.</p>
          </Notice>
          {restored && (
            <p className="text-xs text-muted-foreground">
              Vos réponses enregistrées dans cet onglet ont été restaurées.{" "}
              <button type="button" className="underline" onClick={() => { setValue(INITIAL); clear(); }}>
                Effacer le brouillon
              </button>
            </p>
          )}
          <RadioGroup legend="Source de la contribution" options={CONTRIBUTION_SOURCES} {...field("source")} />
          {d.source === "AUTRE" && <TextField label="Autre : préciser" required maxLength={200} {...field("sourceOther")} />}
          <Section title="1. Type de contributeur" badge="Obligatoire">
            <RadioGroup legend="Vous êtes" options={CONTRIBUTOR_TYPES} {...field("contributorType")} />
            {d.contributorType === "AUTRE" && <TextField label="Autre : préciser" required maxLength={200} {...field("contributorTypeOther")} />}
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
              <TextField label="Pays de résidence" required maxLength={120} autoComplete="country-name" {...field("country")} />
              <TextField label="Ville de résidence" required maxLength={120} autoComplete="address-level2" {...field("city")} />
              <TextField label="E-mail" type="email" required maxLength={255} autoComplete="email" inputMode="email" {...field("email")} />
              <TextField label="Téléphone" type="tel" maxLength={30} autoComplete="tel" inputMode="tel" {...field("phone")} />
            </div>
          </Section>
        </div>
      ),
    },
    {
      id: "montant",
      label: STEPS[1]!,
      validate: () => check(1),
      content: (
        <div className="space-y-6">
          {summary(1)}
          <Section title="3. Montant et modalité de la contribution" badge="Obligatoire">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Montant de la contribution"
                required
                inputMode="numeric"
                maxLength={20}
                help="Montant que vous vous engagez à verser ; aucun paiement n'est effectué sur ce formulaire."
                {...field("amount")}
              />
              <SelectField label="Devise" required options={[...CURRENCIES]} {...field("currency")} />
            </div>
            {/* Un echec de lecture n'est pas un seuil « à confirmer » : on le dit, la fiche reste utilisable. */}
            <AnnexError
              query={{ isError: thresholdsFailed, error: null, data: undefined, refetch: () => setThresholdsAttempt((n) => n + 1) }}
              message="Le seuil des sections 4 et 5 n'a pas pu être chargé."
            />
            <p className="text-sm text-muted-foreground" data-testid="threshold-notice" hidden={thresholdsFailed}>
              {threshold
                ? `Seuil défini par GCL pour cette devise : ${formatAmount(threshold.amount, threshold.currency)}. Au-delà, les sections 4 et 5 deviennent obligatoires.`
                : "Seuil des sections 4 et 5 : à confirmer par GCL. À ce jour, ces sections sont facultatives ; leurs informations peuvent être demandées par GCL."}
            </p>
            <RadioGroup legend="Nature de la contribution" options={CONTRIBUTION_NATURES} {...field("nature")} />
            {d.nature === "RECURRENT" && (
              <TextField label="Périodicité" required maxLength={120} help="Par exemple : mensuelle, trimestrielle." {...field("periodicity")} />
            )}
          </Section>
        </div>
      ),
    },
    {
      id: "origine",
      label: STEPS[2]!,
      validate: () => check(2),
      content: (
        <div className="space-y-6">
          {summary(2)}
          <Section title="4. Origine des fonds" badge={enhanced ? "Obligatoire au-delà du seuil défini en section 3" : "Peut être demandé par GCL"}>
            {enhanced && (
              <p className="rounded-lg bg-warning/10 p-3 text-sm text-foreground">
                Le montant indiqué atteint le seuil défini par GCL : les sections 4 et 5 sont obligatoires.
              </p>
            )}
            <RadioGroup legend="Origine principale des fonds contribués" options={FUNDS_ORIGINS} required={enhanced} {...field("fundsOrigin")} />
            {d.fundsOrigin === "AUTRE" && <TextField label="Autre : préciser" required maxLength={200} {...field("fundsOriginOther")} />}
            {(d.contributorType === "ENTREPRISE" || d.contributorType === "ASSOCIATION") && (
              <div className="grid gap-4 sm:grid-cols-2">
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  Pour les entreprises et institutions : secteur d&apos;activité et numéro d&apos;immatriculation, si applicable.
                </p>
                <TextField label="Secteur d'activité" maxLength={200} {...field("companySector")} />
                <TextField label="Numéro d'immatriculation" maxLength={120} {...field("companyRegistration")} />
              </div>
            )}
          </Section>
          <Section title="5. Pièce justificative" badge={enhanced ? "Obligatoire au-delà du seuil défini en section 3" : "Peut être demandé par GCL"}>
            <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
              {CONTRIBUTION_PIECES.map((p) => (
                <li key={p.value}>{p.label}</li>
              ))}
            </ul>
            {COURRIEL_BRANCHE ? (
              <p className="text-sm text-muted-foreground">
                Aucune pièce n&apos;est jointe sur ce formulaire : si elles sont nécessaires, GCL vous adressera par courriel un lien sécurisé et
                personnel pour les transmettre.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Aucune pièce n&apos;est jointe sur ce formulaire. Elles se transmettent par un lien sécurisé envoyé par courriel, et
                l&apos;envoi de courriels n&apos;est pas encore actif : si elles sont nécessaires, contactez l&apos;équipe du Programme.
              </p>
            )}
          </Section>
        </div>
      ),
    },
    {
      id: "affectation",
      label: STEPS[3]!,
      validate: () => check(3),
      content: (
        <div className="space-y-6">
          {summary(3)}
          <Section title="6. Affectation souhaitée de la contribution" badge="Obligatoire">
            <RadioGroup legend="Affectation souhaitée" options={ALLOCATIONS} {...field("allocation")} />
            {d.allocation === "AUTRE" && <TextField label="Thématique : préciser" required maxLength={200} {...field("allocationOther")} />}
          </Section>
        </div>
      ),
    },
    {
      id: "transparence",
      label: STEPS[4]!,
      validate: () => check(4),
      content: (
        <div className="space-y-6">
          {summary(4)}
          <Section title="7. Transparence et reconnaissance">
            <YesNo
              id={ID("wantsReport")}
              legend="Souhaitez-vous recevoir un rapport périodique sur l'utilisation des fonds de la campagne ?"
              value={d.wantsReport}
              onChange={(v) => set("wantsReport", v)}
              error={errors[ID("wantsReport")]}
            />
            <YesNo
              id={ID("wantsAttestation")}
              legend="Souhaitez-vous une attestation de don ?"
              value={d.wantsAttestation}
              onChange={(v) => set("wantsAttestation", v)}
              error={errors[ID("wantsAttestation")]}
            />
            <YesNo
              id={ID("publicListing")}
              legend="Consentez-vous à figurer, nommément, dans la liste publique des contributeurs à la campagne ?"
              value={d.publicListing}
              onChange={(v) => set("publicListing", v)}
              noLabel="Non, je souhaite rester anonyme"
              error={errors[ID("publicListing")]}
            />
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
          <Section title="9. Déclaration et engagement" badge="Obligatoire">
            <Declarations
              id={ID("declarations")}
              legend="Cochez chacune des déclarations"
              options={CONTRIBUTION_DECLARATIONS}
              values={d.declarations}
              onChange={(v) => set("declarations", v)}
              error={errors[ID("declarations")]}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Nom (validation électronique de la contribution en ligne)"
                required
                maxLength={200}
                autoComplete="name"
                {...field("signatureName")}
              />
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
      title="Fiche d'enregistrement contributeur"
      description="Campagne « Soutenir la Santé » : cette fiche enregistre votre engagement, sans paiement."
      size="lg"
      steps={steps}
      onSubmit={onSubmit}
      submitLabel="Enregistrer ma contribution"
      submitting={sending}
      success={
        receipt ? (
          <SuccessPanel title="Votre contribution est enregistrée" reference={receipt.reference}>
            <p>Merci pour votre soutien à la campagne « Soutenir la Santé ».</p>
            <p>Cette fiche enregistre votre engagement : elle ne déclenche aucun paiement.</p>
            <AccuseReception>
              <p>Un accusé de réception vous a été adressé par courriel.</p>
            </AccuseReception>
            {receipt.enhancedRequired &&
              (COURRIEL_BRANCHE ? (
                <p>Au regard du montant indiqué, GCL vous adressera un lien sécurisé pour transmettre les pièces justificatives (section 5).</p>
              ) : (
                <p>
                  Au regard du montant indiqué, des pièces justificatives sont demandées (section 5). Le lien sécurisé pour les
                  transmettre ne peut pas vous être envoyé pour l&apos;instant. <LienContact />.
                </p>
              ))}
            <p>L&apos;Incubateur ne vous demandera jamais de verser de l&apos;argent sur un compte personnel.</p>
          </SuccessPanel>
        ) : undefined
      }
    />
  );
}
