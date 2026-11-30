"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { solveAltcha } from "@/lib/altcha";
import { useToast } from "@/components/ui/toast";
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { FormLauncher } from "@/components/public-forms/form-launcher";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { GRIEVANCE_CATEGORY_LABELS } from "@/lib/arbitrage";
import { suiviHref } from "@/lib/barometre";
import { errorMessage } from "@/components/arbitrage/queries";

/** Valeur du choix « Autre entreprise ou site » (saisie libre, hors de la liste des concessions). */
const OTHER = "__autre__";
/** Photo facultative : mêmes règles que l'API (`doleances.services`). */
const ACCEPT = "image/jpeg,image/png,application/pdf";
const MAX_BYTES = 10 * 1024 * 1024;

function failureMessage(err: unknown): string {
  if (err instanceof ApiClientError && err.status === 413) return "La photo est trop volumineuse (10 Mo au plus).";
  if (err instanceof ApiClientError && err.status === 429) return "Trop d'envois depuis votre connexion. Patientez quelques minutes puis réessayez.";
  return errorMessage(err);
}

type Concessions = { id: string; name: string; territory: string }[];

const STEP_FIELDS = {
  site: ["entityId", "otherEntity", "chefferie"],
  faits: ["category", "description"],
  envoi: ["photo"],
} as const;
type StepId = keyof typeof STEP_FIELDS;

/**
 * Bouton + modale « Faire entendre votre voix » (règle : tout formulaire s'ouvre en modale). `defaultOpen` ouvre la
 * modale d'emblée sur la page dédiée, qui garde son URL.
 */
export function GrievanceForm({ concessions, defaultOpen = true }: { concessions: Concessions; defaultOpen?: boolean }) {
  return (
    <FormLauncher defaultOpen={defaultOpen} label="Ouvrir le formulaire" icon={Send} testId="barometre-open">
      {(onClose) => <GrievanceModal concessions={concessions} onClose={onClose} />}
    </FormLauncher>
  );
}

/**
 * Formulaire « Faire entendre votre voix » du Baromètre citoyen (note GCL-SITE-2026-11-BAR, section 3) : sans compte,
 * un code de suivi par signalement. L'entreprise ou le site se choisit dans la liste des concessions enregistrées
 * (lien avec le moteur d'arbitrage et la LSO) ou se saisit librement (« Autre entreprise ou site »).
 * Modale à 3 étapes (Le site / Les faits / Photo et contact) ; le code de suivi s'affiche à la fin, dans la modale.
 */
function GrievanceModal({ concessions, onClose }: { concessions: Concessions; onClose: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState({ entityId: "", otherEntity: "", chefferie: "", category: "", description: "", contact: "" });
  const [photo, setPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const inFlight = useRef(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const other = form.entityId === OTHER || concessions.length === 0;

  /** Valide les champs d'une étape ; les erreurs des autres étapes sont conservées. */
  function validateStep(stepId: StepId): boolean {
    const next: Record<string, string> = {};
    if (stepId === "site") {
      if (!other && !form.entityId) next.entityId = "Choisissez l'entreprise ou le site concerné.";
      if (other && form.otherEntity.trim().length < 2) next.otherEntity = "Indiquez le nom de l'entreprise ou du site.";
      if (form.chefferie.trim().length < 2) next.chefferie = "Indiquez le lieu.";
    } else if (stepId === "faits") {
      if (!form.category) next.category = "Choisissez une catégorie.";
      if (form.description.trim().length < 20) next.description = "Décrivez les faits (20 caractères au moins).";
    } else {
      if (photo && photo.size > MAX_BYTES) next.photo = "La photo dépasse 10 Mo.";
      else if (photo && !ACCEPT.split(",").includes(photo.type)) next.photo = "Joignez une image JPEG ou PNG, ou un PDF.";
    }
    const fields: readonly string[] = STEP_FIELDS[stepId];
    setErrors((prev) => ({ ...Object.fromEntries(Object.entries(prev).filter(([key]) => !fields.includes(key))), ...next }));
    return Object.keys(next).length === 0;
  }

  async function onSubmit() {
    if (inFlight.current) return;
    // Dernier filet : les étapes précédentes sont revalidées avant l'envoi.
    for (const stepId of ["site", "faits"] as const) {
      if (!validateStep(stepId)) {
        push({ title: "Formulaire incomplet", description: "Revenez en arrière pour corriger les champs signalés.", variant: "error" });
        return;
      }
    }
    inFlight.current = true;
    setBusy(true);
    try {
      const body = new FormData();
      if (other) body.set("otherEntity", form.otherEntity.trim());
      else body.set("entityId", form.entityId);
      body.set("chefferie", form.chefferie.trim());
      body.set("category", form.category);
      body.set("description", form.description.trim());
      body.set("contact", form.contact.trim());
      body.set("altcha", await solveAltcha());
      if (photo) body.set("photo", photo);
      const res = await apiClient.upload<{ trackingCode: string; status: string }>("/doleances", body);
      setCode(res.data?.trackingCode ?? null);
    } catch (err) {
      push({ title: "Envoi impossible", description: failureMessage(err), variant: "error" });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const steps: ModalStep[] = [
    {
      id: "site",
      label: "Le site",
      validate: () => validateStep("site"),
      content: (
        <div className="grid gap-5" data-testid="barometre-form">
          <div>
            <Label htmlFor="g-entity">Entreprise ou site concerné</Label>
            {concessions.length > 0 && (
              <Select id="g-entity" value={form.entityId} onChange={set("entityId")}>
                <option value="">Choisir…</option>
                {concessions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.territory ? ` · ${c.territory}` : ""}
                  </option>
                ))}
                <option value={OTHER}>Autre entreprise ou site</option>
              </Select>
            )}
            <FieldError message={errors.entityId} />
            {other && (
              <div className={concessions.length > 0 ? "mt-3" : undefined}>
                {concessions.length > 0 && (
                  <Label htmlFor="g-other-entity" className="text-sm font-normal text-muted-foreground">
                    Nom de l&apos;entreprise ou du site
                  </Label>
                )}
                <Input
                  id={concessions.length > 0 ? "g-other-entity" : "g-entity"}
                  maxLength={200}
                  value={form.otherEntity}
                  onChange={set("otherEntity")}
                />
                <FieldError message={errors.otherEntity} />
              </div>
            )}
          </div>
          <div>
            <Label htmlFor="g-chefferie">Province, ville ou territoire, commune, quartier, chefferie ou village</Label>
            <Input id="g-chefferie" maxLength={200} value={form.chefferie} onChange={set("chefferie")} />
            <FieldError message={errors.chefferie} />
          </div>
        </div>
      ),
    },
    {
      id: "faits",
      label: "Les faits",
      validate: () => validateStep("faits"),
      content: (
        <div className="grid gap-5">
          <div>
            <Label htmlFor="g-category">Catégorie</Label>
            <Select id="g-category" value={form.category} onChange={set("category")}>
              <option value="">Choisir…</option>
              {Object.entries(GRIEVANCE_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <FieldError message={errors.category} />
          </div>
          <div>
            <Label htmlFor="g-description">Description</Label>
            <Textarea
              id="g-description"
              className="min-h-[160px]"
              maxLength={3000}
              value={form.description}
              onChange={set("description")}
              aria-describedby="g-description-help"
            />
            <p id="g-description-help" className="mt-1 text-xs text-muted-foreground">
              Que s&apos;est-il passé ? Décrivez les faits : quoi, où, quand, qui est touché. Joignez une photo si vous le pouvez.
            </p>
            <FieldError message={errors.description} />
          </div>
        </div>
      ),
    },
    {
      id: "envoi",
      label: "Photo et contact",
      validate: () => validateStep("envoi"),
      content: (
        <div className="grid gap-5">
          <div>
            <Label htmlFor="g-photo">Photo (facultatif)</Label>
            <input
              id="g-photo"
              name="g-photo"
              type="file"
              accept={ACCEPT}
              aria-describedby="g-photo-help"
              className="focus-ring mt-1 block w-full text-sm text-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium"
              onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
            />
            <p id="g-photo-help" className="mt-1 text-xs text-muted-foreground">
              Image JPEG ou PNG, ou PDF, 10 Mo au plus. Le fichier est vérifié et chiffré.
            </p>
            <FieldError message={errors.photo} />
          </div>
          <div>
            <Label htmlFor="g-contact">Contact (facultatif)</Label>
            <Input id="g-contact" maxLength={120} placeholder="Téléphone ou e-mail" value={form.contact} onChange={set("contact")} />
            <HelpText>Chiffré, jamais affiché ; utilisé seulement pour vous recontacter si nécessaire.</HelpText>
          </div>
        </div>
      ),
    },
  ];

  return (
    <MultiStepModal
      open
      onClose={onClose}
      title="Faire entendre votre voix"
      description="Sans compte, gratuitement. Vous recevez un code de suivi."
      size="lg"
      steps={steps}
      onSubmit={onSubmit}
      submitLabel="Envoyer le signalement"
      submitting={busy}
      success={
        code ? (
          <div className="p-2 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-success" aria-hidden />
            <h3 className="mt-4 font-display text-xl font-bold text-foreground">Signalement enregistré</h3>
            <p className="mt-2 text-sm text-muted-foreground">Conservez précieusement votre code de suivi :</p>
            <p className="mt-4 select-all font-mono text-3xl font-bold tracking-widest text-primary" data-testid="tracking-code">
              {code}
            </p>
            <Link href={suiviHref(code)} className="mt-6 inline-block text-sm font-medium text-primary hover:underline">
              Suivre mon dossier
            </Link>
          </div>
        ) : undefined
      }
    />
  );
}
