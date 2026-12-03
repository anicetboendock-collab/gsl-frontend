"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { solveAltcha } from "@/lib/altcha";
import { PROVINCES } from "@/lib/public-forms";
import {
  DISPONIBILITES,
  DOMAINES,
  PARCOURS_ETUDIANT_PATH,
  PIECE_MAX_BYTES,
  TYPE_OFFRE_PAR_VOIE,
  VOIES,
  ZONES,
  type OffreOuverte,
  type PieceSlot,
  type Voie,
} from "@/lib/carrieres";
import {
  checkEmail,
  checkPhone,
  checkText,
  ErrorSummary,
  FieldShell,
  focusFirstError,
  Honeypot,
  SelectField,
  SuccessPanel,
  TextField,
  type FieldErrors,
} from "@/components/public-forms/form-kit";
import { AccuseReception, COURRIEL_BRANCHE } from "@/components/public/service-notices";

const EMAIL_CARRIERE = "carriere@generationcontenulocal.cd";
const EMAIL_PROTECTION = "protection.donnees@generationcontenulocal.cd";

const EMPTY = {
  nom: "",
  postNom: "",
  prenom: "",
  telephone: "",
  whatsapp: "",
  email: "",
  ville: "",
  province: "",
  zone: "",
  domaine: "",
  domainePrecision: "",
  disponibilite: "",
};

const PIECES: {
  slot: PieceSlot;
  label: string;
  required: boolean;
  help: string;
}[] = [
  {
    slot: "cv",
    label: "CV à jour",
    required: true,
    help: "PDF, 10 Mo au plus.",
  },
  {
    slot: "lettre",
    label: "Lettre de motivation",
    required: true,
    help: "PDF d'une page au plus, 10 Mo au plus.",
  },
  {
    slot: "resume",
    label: "Résumé du sujet de recherche",
    required: false,
    help: "PDF, 10 Mo au plus.",
  },
];

const link =
  "font-medium text-primary underline underline-offset-2 [overflow-wrap:anywhere]";

function failureMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 429)
      return "Trop d'envois depuis votre connexion. Patientez quelques minutes puis réessayez.";
    if (error.status === 413)
      return "Une pièce jointe est trop volumineuse (10 Mo au plus chacune).";
    if (error.status === 400) {
      // Message précis de l'API pour les pièces (PDF attendu, lettre d'une page) ; message général sinon.
      return error.message && !/donn[eé]es invalides/i.test(error.message)
        ? error.message
        : "Certaines informations n'ont pas été acceptées. Vérifiez le formulaire puis réessayez.";
    }
    if (error.status >= 500)
      return "Le service est momentanément indisponible. Vos réponses sont conservées : réessayez dans un instant.";
    return error.message;
  }
  return "La connexion a échoué. Vos réponses sont conservées : vérifiez votre connexion puis cliquez de nouveau sur le bouton.";
}

/**
 * Formulaire de candidature de la page « Carrières et engagement » (note GCL-SITE-2026-11-CAR) : public, sans compte.
 * Un seul envoi multipart après la preuve de travail ALTCHA ; champ piège ; case de consentement obligatoire au texte de
 * la note. `offres` : publications CARRIERES en cours ; `offreInitiale` : offre choisie depuis la liste (?offre=).
 */
export function CandidatureForm({
  offres,
  offreInitiale,
}: {
  offres: OffreOuverte[];
  offreInitiale?: string;
}) {
  const initial = offres.find((o) => o.id === offreInitiale);
  const initialVoie =
    (initial &&
      (Object.entries(TYPE_OFFRE_PAR_VOIE).find(
        ([, type]) => type === initial.typePublication,
      )?.[0] as Voie | undefined)) ||
    "";
  const [voie, setVoie] = useState<Voie | "">(initialVoie);
  const [offre, setOffre] = useState(initial?.id ?? "");
  const [form, setForm] = useState(EMPTY);
  const [files, setFiles] = useState<Partial<Record<PieceSlot, File>>>({});
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const inFlight = useRef(false);

  const set = (key: keyof typeof EMPTY) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const offresVoie = useMemo(() => {
    const type = voie ? TYPE_OFFRE_PAR_VOIE[voie] : undefined;
    return type ? offres.filter((o) => o.typePublication === type) : [];
  }, [voie, offres]);
  const emploisOuverts = offres.some((o) => o.typePublication === "EMPLOI");

  function chooseVoie(value: Voie) {
    setVoie(value);
    const type = TYPE_OFFRE_PAR_VOIE[value];
    const candidates = type
      ? offres.filter((o) => o.typePublication === type)
      : [];
    setOffre((current) => {
      if (candidates.some((o) => o.id === current)) return current;
      return value === "EMPLOI_OFFRE" && candidates.length === 1
        ? (candidates[0]?.id ?? "")
        : "";
    });
  }

  function validateForm(): FieldErrors {
    const next: FieldErrors = {};
    const put = (key: string, error: string | undefined) => {
      if (error) next[key] = error;
    };
    if (!voie) next["car-voie-EMPLOI_OFFRE"] = "Choisissez votre voie.";
    if (voie === "EMPLOI_OFFRE" && !offre)
      next["car-offre"] = "Choisissez l'offre à laquelle vous répondez.";
    put("car-nom", checkText(form.nom, { max: 80 }));
    put("car-postNom", checkText(form.postNom, { required: false, max: 80 }));
    put("car-prenom", checkText(form.prenom, { max: 80 }));
    put("car-telephone", checkPhone(form.telephone, true));
    put("car-whatsapp", checkPhone(form.whatsapp));
    put("car-email", checkEmail(form.email));
    put("car-ville", checkText(form.ville, { max: 80 }));
    if (!form.province) next["car-province"] = "Choisissez votre province.";
    if (!form.zone) next["car-zone"] = "Choisissez votre zone.";
    if (!form.domaine)
      next["car-domaine"] = "Choisissez votre domaine de compétence principal.";
    if (form.domaine === "AUTRE")
      put(
        "car-domainePrecision",
        checkText(form.domainePrecision, { required: false, max: 120 }),
      );
    if (!form.disponibilite)
      next["car-disponibilite"] = "Indiquez votre disponibilité.";
    for (const piece of PIECES) {
      const file = files[piece.slot];
      const id = `car-${piece.slot}`;
      if (!file) {
        if (piece.required) next[id] = `${piece.label} : pièce obligatoire.`;
        continue;
      }
      const pdf =
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf");
      if (!pdf) next[id] = `${piece.label} : joignez un fichier PDF.`;
      else if (file.size > PIECE_MAX_BYTES)
        next[id] = `${piece.label} : 10 Mo au plus.`;
    }
    if (!consent)
      next.consent =
        "Cochez la case de consentement pour envoyer votre candidature.";
    return next;
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    const next = validateForm();
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstError(next);
      return;
    }
    inFlight.current = true;
    setSending(true);
    setFailure(null);
    try {
      let altcha: string;
      try {
        altcha = await solveAltcha();
      } catch {
        setFailure(
          "La vérification anti-robot n'a pas abouti. Vérifiez votre connexion puis réessayez.",
        );
        return;
      }
      const body = new FormData();
      body.set("voie", voie);
      if (offre && offresVoie.some((o) => o.id === offre))
        body.set("offre", offre);
      for (const [key, value] of Object.entries(form)) {
        if (key === "domainePrecision" && form.domaine !== "AUTRE") continue;
        body.set(key, value.trim());
      }
      body.set("consent", consent ? "true" : "false");
      body.set("website", website);
      body.set("altcha", altcha);
      for (const piece of PIECES) {
        const file = files[piece.slot];
        if (file) body.set(piece.slot, file);
      }
      const res = await apiClient.upload<{ reference: string }>(
        "/carrieres/candidatures",
        body,
      );
      setReference(res.data?.reference ?? null);
    } catch (error) {
      setFailure(failureMessage(error));
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  if (reference) {
    return (
      <SuccessPanel
        title="Votre candidature a bien été envoyée"
        reference={reference}
      >
        <AccuseReception>
          <p>Un accusé de réception vous est adressé par courriel.</p>
        </AccuseReception>
        <p>
          Le Programme ne demande aucune somme d&apos;argent pour un
          recrutement, un stage ou une inscription. Pour toute question :{" "}
          <a href={`mailto:${EMAIL_CARRIERE}`} className={link}>
            {EMAIL_CARRIERE}
          </a>
          .
        </p>
      </SuccessPanel>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="relative grid gap-5 sm:grid-cols-2"
      aria-label="Formulaire de candidature"
      data-testid="candidature-form"
    >
      <ErrorSummary errors={errors} message={failure} />

      <fieldset className="min-w-0 sm:col-span-2">
        <legend className="text-sm font-semibold text-foreground">
          Choisissez votre voie
        </legend>
        <div className="mt-2 grid gap-2">
          {VOIES.map((v) => {
            const disabled = v.value === "EMPLOI_OFFRE" && !emploisOuverts;
            return (
              <label
                key={v.value}
                className={`flex min-h-11 items-start gap-3 rounded-md border border-border px-3 py-2.5 text-sm ${disabled ? "opacity-60" : "cursor-pointer hover:bg-foreground/[0.03]"}`}
              >
                <input
                  id={`car-voie-${v.value}`}
                  type="radio"
                  name="voie"
                  value={v.value}
                  checked={voie === v.value}
                  disabled={disabled}
                  onChange={() => chooseVoie(v.value)}
                  className="focus-ring mt-0.5 h-4 w-4 shrink-0 accent-primary"
                />
                <span>
                  {v.label}
                  {disabled && (
                    <span className="block text-xs text-muted-foreground">
                      Aucune offre d&apos;emploi publiée pour le moment.
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
        {errors["car-voie-EMPLOI_OFFRE"] && (
          <p className="mt-1 text-sm text-danger">
            {errors["car-voie-EMPLOI_OFFRE"]}
          </p>
        )}
        <p className="mt-3 text-sm text-muted-foreground">
          Pour le Mémoire-projet d&apos;entreprise, rendez-vous dans le{" "}
          <Link href={PARCOURS_ETUDIANT_PATH} className={link}>
            parcours étudiant de la plateforme
          </Link>
          .
        </p>
      </fieldset>

      {offresVoie.length > 0 && (
        <SelectField
          id="car-offre"
          label="Offre concernée"
          required={voie === "EMPLOI_OFFRE"}
          className="sm:col-span-2"
          placeholder={
            voie === "EMPLOI_OFFRE"
              ? "Choisir l'offre…"
              : "Aucune offre en particulier"
          }
          options={offresVoie.map((o) => ({
            value: o.id,
            label: `${o.objet} (${o.reference})`,
          }))}
          value={offre}
          onChange={setOffre}
          error={errors["car-offre"]}
        />
      )}

      <h3 className="font-display text-lg font-bold text-heading sm:col-span-2">
        Informations personnelles
      </h3>
      <TextField
        id="car-nom"
        label="Nom"
        required
        autoComplete="family-name"
        maxLength={80}
        value={form.nom}
        onChange={set("nom")}
        error={errors["car-nom"]}
      />
      <TextField
        id="car-postNom"
        label="Post-nom"
        maxLength={80}
        value={form.postNom}
        onChange={set("postNom")}
        error={errors["car-postNom"]}
      />
      <TextField
        id="car-prenom"
        label="Prénom"
        required
        autoComplete="given-name"
        maxLength={80}
        value={form.prenom}
        onChange={set("prenom")}
        error={errors["car-prenom"]}
      />
      <TextField
        id="car-telephone"
        label="Téléphone"
        type="tel"
        required
        autoComplete="tel"
        inputMode="tel"
        maxLength={30}
        value={form.telephone}
        onChange={set("telephone")}
        error={errors["car-telephone"]}
      />
      <TextField
        id="car-whatsapp"
        label="WhatsApp"
        type="tel"
        inputMode="tel"
        maxLength={30}
        value={form.whatsapp}
        onChange={set("whatsapp")}
        error={errors["car-whatsapp"]}
      />
      <TextField
        id="car-email"
        label="Adresse électronique"
        type="email"
        required
        autoComplete="email"
        inputMode="email"
        maxLength={254}
        value={form.email}
        onChange={set("email")}
        error={errors["car-email"]}
        help={
          COURRIEL_BRANCHE
            ? "L'accusé de réception vous est envoyé à cette adresse."
            : "L'envoi de courriels n'est pas encore actif : aucun accusé de réception n'est envoyé pour l'instant."
        }
      />
      <TextField
        id="car-ville"
        label="Ville"
        required
        autoComplete="address-level2"
        maxLength={80}
        value={form.ville}
        onChange={set("ville")}
        error={errors["car-ville"]}
      />
      <SelectField
        id="car-province"
        label="Province"
        required
        options={PROVINCES}
        value={form.province}
        onChange={set("province")}
        error={errors["car-province"]}
      />
      <SelectField
        id="car-zone"
        label="Zone"
        required
        options={ZONES}
        value={form.zone}
        onChange={set("zone")}
        error={errors["car-zone"]}
      />

      <SelectField
        id="car-domaine"
        label="Domaine de compétence principal"
        required
        options={DOMAINES}
        value={form.domaine}
        onChange={set("domaine")}
        error={errors["car-domaine"]}
      />
      {form.domaine === "AUTRE" && (
        <TextField
          id="car-domainePrecision"
          label="Précisez votre domaine"
          maxLength={120}
          value={form.domainePrecision}
          onChange={set("domainePrecision")}
          error={errors["car-domainePrecision"]}
        />
      )}
      <SelectField
        id="car-disponibilite"
        label="Disponibilité"
        required
        options={DISPONIBILITES}
        value={form.disponibilite}
        onChange={set("disponibilite")}
        error={errors["car-disponibilite"]}
      />

      <h3 className="font-display text-lg font-bold text-heading sm:col-span-2">
        Pièces jointes (PDF)
      </h3>
      {PIECES.map((piece) => {
        const id = `car-${piece.slot}`;
        return (
          <FieldShell
            key={piece.slot}
            id={id}
            label={piece.label}
            required={piece.required}
            className="sm:col-span-2"
            error={errors[id]}
            help={piece.help}
          >
            <input
              id={id}
              name={piece.slot}
              type="file"
              accept="application/pdf,.pdf"
              aria-required={piece.required || undefined}
              aria-invalid={errors[id] ? true : undefined}
              aria-describedby={`${id}-help${errors[id] ? ` ${id}-error` : ""}`}
              className="focus-ring mt-1 block w-full text-sm text-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium"
              onChange={(e) => {
                const file = e.target.files?.[0];
                setFiles((f) => {
                  const nextFiles = { ...f };
                  if (file) nextFiles[piece.slot] = file;
                  else delete nextFiles[piece.slot];
                  return nextFiles;
                });
              }}
            />
          </FieldShell>
        );
      })}
      <p className="text-xs text-muted-foreground sm:col-span-2">
        Les fichiers sont vérifiés, chiffrés et analysés avant d&apos;être
        transmis à l&apos;équipe de recrutement.
      </p>

      <div className="min-w-0 sm:col-span-2">
        <div className="flex items-start gap-3">
          <input
            id="consent"
            name="consent"
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            aria-required
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby={errors.consent ? "consent-error" : undefined}
            className="focus-ring mt-0.5 h-5 w-5 shrink-0 rounded border-border accent-primary"
          />
          <label
            htmlFor="consent"
            className="text-sm leading-relaxed text-foreground"
          >
            J&apos;accepte que mes données soient traitées par l&apos;Incubateur
            Génération Contenu Local pour ma candidature et conservées douze
            mois dans le vivier de talents. Contact :{" "}
            <a href={`mailto:${EMAIL_PROTECTION}`} className={link}>
              {EMAIL_PROTECTION}
            </a>
          </label>
        </div>
        {errors.consent && (
          <p id="consent-error" className="mt-1 text-sm text-danger">
            {errors.consent}
          </p>
        )}
      </div>

      <Honeypot value={website} onChange={setWebsite} />
      <div className="sm:col-span-2">
        <Button
          type="submit"
          size="lg"
          loading={sending}
          className="w-full sm:w-auto"
        >
          <Send className="h-4 w-4" aria-hidden /> Envoyer ma candidature
        </Button>
      </div>
    </form>
  );
}
