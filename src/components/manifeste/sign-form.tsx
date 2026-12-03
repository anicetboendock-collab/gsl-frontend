"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import { PROVINCES } from "@/lib/public-forms";
import {
  ErrorSummary,
  Honeypot,
  SelectField,
  SuccessPanel,
  TextField,
  checkEmail,
  checkPhone,
  checkText,
  focusFirstError,
  usePublicSubmit,
  type FieldErrors,
} from "@/components/public-forms/form-kit";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

/** Catégories de signataires (backend/manifeste/models.py `SignatureCategory`), dans l'ordre du formulaire. */
export const MANIFESTO_CATEGORIES = [
  { value: "CITOYEN", label: "Citoyen" },
  { value: "MPME_ATTESTATION", label: "MPME titulaire de l'Attestation GCL" },
  { value: "UNIVERSITE", label: "Université ou centre de recherche" },
  { value: "ENTREPRISE_PUBLIQUE", label: "Entreprise publique" },
  { value: "MULTINATIONALE", label: "Multinationale ou donneur d'ordres" },
  { value: "CONFESSION", label: "Confession religieuse" },
  { value: "INSTITUTION_FINANCIERE", label: "Institution financière" },
  { value: "INSTITUTION_PUBLIQUE", label: "Institution publique partenaire" },
] as const;

const CHECKS = [
  { id: "acceptOaths", label: <>J&apos;accepte de tenir les quatre serments du Manifeste</> },
  { id: "acceptPublication", label: <>J&apos;accepte que mon nom et ma qualité soient publiés</> },
  {
    id: "acceptPrivacy",
    label: (
      <>
        J&apos;accepte la{" "}
        <Link href="/confidentialite" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2">
          Politique de confidentialité
        </Link>
      </>
    ),
  },
] as const;

type CheckId = (typeof CHECKS)[number]["id"];

const EMPTY = { fullName: "", quality: "", organisation: "", category: "", province: "", email: "", phone: "" };

/**
 * Bouton « Signer le Manifeste » qui ouvre le formulaire (ouvert d'emblée quand l'adresse se termine par #signer).
 * Après l'envoi, un lien de confirmation est adressé au courriel donné ; la signature est publiée après validation
 * par l'Incubateur. Le courriel et le téléphone ne sont jamais publiés.
 */
export function ManifestoSignForm() {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(EMPTY);
  const [checks, setChecks] = useState<Record<CheckId, boolean>>({ acceptOaths: false, acceptPublication: false, acceptPrivacy: false });
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [done, setDone] = useState(false);
  const { submit, sending, failure } = usePublicSubmit<{ message: string }>();
  const firstField = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const openFromHash = () => {
      if (window.location.hash === "#signer") setOpen(true);
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, []);

  useEffect(() => {
    if (open) firstField.current?.querySelector("input")?.focus();
  }, [open]);

  const set = (key: keyof typeof EMPTY) => (value: string) => setValues((v) => ({ ...v, [key]: value }));
  const citizen = values.category === "CITOYEN";

  function check(): FieldErrors {
    const e: FieldErrors = {};
    const put = (key: string, error: string | undefined) => {
      if (error) e[key] = error;
    };
    put("fullName", checkText(values.fullName, { max: 160 }));
    put("quality", checkText(values.quality, { max: 160 }));
    put("organisation", checkText(values.organisation, { max: 200, required: !citizen && values.category !== "" }));
    if (!values.category) e.category = "Choisissez une catégorie.";
    if (!values.province) e.province = "Choisissez une province.";
    put("email", checkEmail(values.email));
    put("phone", checkPhone(values.phone, true));
    for (const c of CHECKS) if (!checks[c.id]) e[c.id] = "Cette case est obligatoire.";
    return e;
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const found = check();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstError(found);
      return;
    }
    const res = await submit("/manifeste/signatures", {
      ...values,
      fullName: values.fullName.trim(),
      quality: values.quality.trim(),
      organisation: values.organisation.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
      ...checks,
      website,
    });
    if (res) setDone(true);
  }

  if (done) {
    return (
      <SuccessPanel title="Merci pour votre engagement">
        {COURRIEL_BRANCHE ? (
          <>
            <p>
              Un courriel de confirmation vous a été envoyé à l&apos;adresse indiquée. Ouvrez le lien qu&apos;il contient (valable 72 heures) pour
              confirmer votre signature.
            </p>
            <p>Votre signature sera publiée après sa validation par l&apos;Incubateur Génération Contenu Local.</p>
          </>
        ) : (
          <p>
            L&apos;envoi de courriels n&apos;est pas encore actif : le courriel de confirmation ne vous parviendra pas. Votre signature
            reste en attente de confirmation et ne peut pas encore être validée ni publiée.
          </p>
        )}
      </SuccessPanel>
    );
  }

  if (!open) {
    return (
      <Button size="lg" onClick={() => setOpen(true)} aria-expanded={false} aria-controls="formulaire-signature" className="w-full sm:w-auto">
        <PenLine className="h-4 w-4" aria-hidden />
        Signer le Manifeste
      </Button>
    );
  }

  return (
    <form id="formulaire-signature" noValidate onSubmit={onSubmit} className="relative grid gap-5 sm:grid-cols-2" aria-label="Signer le Manifeste">
      <ErrorSummary errors={errors} message={failure} />
      <div ref={firstField} className="min-w-0">
        <TextField id="fullName" label="Nom et prénom" value={values.fullName} onChange={set("fullName")} required maxLength={160} autoComplete="name" error={errors.fullName} />
      </div>
      <TextField
        id="quality"
        label="Qualité ou fonction"
        value={values.quality}
        onChange={set("quality")}
        required
        maxLength={160}
        autoComplete="organization-title"
        error={errors.quality}
      />
      <SelectField
        id="category"
        label="Catégorie"
        value={values.category}
        onChange={set("category")}
        required
        options={MANIFESTO_CATEGORIES}
        error={errors.category}
      />
      <TextField
        id="organisation"
        label="Organisation"
        value={values.organisation}
        onChange={set("organisation")}
        required={!citizen}
        maxLength={200}
        autoComplete="organization"
        help={citizen ? "Facultative pour un citoyen." : "Pour une organisation, l'Incubateur vérifie son identité avant publication."}
        error={errors.organisation}
      />
      <SelectField id="province" label="Province" value={values.province} onChange={set("province")} required options={PROVINCES} error={errors.province} />
      <TextField
        id="email"
        type="email"
        label="Courriel"
        value={values.email}
        onChange={set("email")}
        required
        maxLength={255}
        autoComplete="email"
        inputMode="email"
        help={
          COURRIEL_BRANCHE
            ? "Un lien de confirmation y sera envoyé. Jamais publié."
            : "L'envoi de courriels n'est pas encore actif : aucun lien de confirmation ne vous parvient pour l'instant. Jamais publié."
        }
        error={errors.email}
      />
      <TextField
        id="phone"
        type="tel"
        label="Téléphone"
        value={values.phone}
        onChange={set("phone")}
        required
        maxLength={30}
        autoComplete="tel"
        inputMode="tel"
        help="Jamais publié."
        error={errors.phone}
      />
      <fieldset className="min-w-0 space-y-3 sm:col-span-2">
        <legend className="mb-1 text-sm font-semibold text-foreground">Engagements</legend>
        {CHECKS.map((c) => (
          <div key={c.id}>
            <div className="flex items-start gap-3">
              <input
                id={c.id}
                name={c.id}
                type="checkbox"
                checked={checks[c.id]}
                onChange={(e) => setChecks((v) => ({ ...v, [c.id]: e.target.checked }))}
                aria-required
                aria-invalid={errors[c.id] ? true : undefined}
                aria-describedby={errors[c.id] ? `${c.id}-error` : undefined}
                className="focus-ring mt-0.5 h-5 w-5 shrink-0 rounded border-border accent-primary"
              />
              <label htmlFor={c.id} className="text-sm leading-relaxed text-foreground">
                {c.label}
              </label>
            </div>
            {errors[c.id] && (
              <p id={`${c.id}-error`} className="mt-1 text-sm text-danger">
                {errors[c.id]}
              </p>
            )}
          </div>
        ))}
      </fieldset>
      <Honeypot value={website} onChange={setWebsite} />
      <p className="text-xs text-muted-foreground sm:col-span-2">
        Seuls votre nom, votre qualité, votre organisation, votre catégorie et votre province sont publiés, après validation par l&apos;Incubateur.
      </p>
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" loading={sending} className="w-full sm:w-auto">
          Envoyer ma signature
        </Button>
      </div>
    </form>
  );
}

/** Page du lien reçu par courriel : la confirmation n'est envoyée qu'au clic (les antivirus de messagerie ouvrent les liens). */
export function ManifestoConfirm({ token }: { token: string | null }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function run() {
    setState("busy");
    try {
      await apiClient.post("/manifeste/signatures/confirmer", { token });
      setState("done");
    } catch (error) {
      const status = (error as { status?: number }).status;
      setMessage(
        status === 404 || status === 400
          ? "Ce lien est invalide, a expiré ou a déjà été utilisé. Vous pouvez signer de nouveau le Manifeste."
          : "La connexion a échoué. Vérifiez votre connexion puis réessayez.",
      );
      setState("error");
    }
  }

  if (!token) return <p className="text-sm text-danger">Ce lien est incomplet. Ouvrez de nouveau le lien reçu par courriel.</p>;
  if (state === "done") {
    return (
      <SuccessPanel title="Signature confirmée">
        <p>Merci. Votre signature sera publiée parmi les signataires après sa validation par l&apos;Incubateur Génération Contenu Local.</p>
        <p>
          <Link href="/manifeste" className="font-medium text-primary underline underline-offset-2">
            Retour au Manifeste
          </Link>
        </p>
      </SuccessPanel>
    );
  }
  return (
    <div className="space-y-4">
      {message && (
        <p role="alert" className="rounded-xl bg-danger/5 p-4 text-sm text-danger">
          {message}
        </p>
      )}
      <Button size="lg" onClick={run} loading={state === "busy"} className="w-full sm:w-auto">
        Confirmer ma signature
      </Button>
    </div>
  );
}
