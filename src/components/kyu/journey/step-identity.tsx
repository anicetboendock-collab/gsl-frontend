"use client";

import { useEffect, useMemo, useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { useNationalities, useSetDossier } from "@/lib/kyu/queries";
import { addDaysIso, ageOn, isValidName, normalizeIdNumber, todayIso } from "@/lib/kyu/validation";
import type { KyuApplicantDossier, KyuConfiguration } from "@/lib/kyu/types";
import { Field, IssueList, StepIntro } from "@/components/kyu/journey/common";
import { DivisionSelects, type LocationValue } from "@/components/kyu/journey/division-selects";
import { AnnexError } from "@/components/admin-programme/kit";

/**
 * Etape 2 (spec §5) : identite, localisation, piece d'identite, saisies a la main
 * (aucune lecture automatique). Enregistrement partiel permis (brouillon) ; les
 * regles reprennent celles du serveur pour afficher les erreurs en francais.
 */

type Form = {
  lastName: string;
  postName: string;
  firstNames: string;
  sex: string;
  birthDate: string;
  birthPlace: string;
  nationality: string;
  address: string;
  idType: string;
  idNumber: string;
  idIssueDate: string;
  idExpiryDate: string;
  idIssuingAuthority: string;
  idIssuePlace: string;
} & LocationValue;

type Errors = Partial<Record<keyof Form, string>>;

function fromDossier(d: KyuApplicantDossier): Form {
  const i = d.identity;
  return {
    lastName: i.lastName ?? "",
    postName: i.postName ?? "",
    firstNames: i.firstNames ?? "",
    sex: i.sex ?? "",
    birthDate: i.birthDate ?? "",
    birthPlace: i.birthPlace ?? "",
    nationality: i.nationality ?? "CD",
    provinceId: i.provinceId ?? "",
    cityId: i.cityId ?? "",
    communeId: i.communeId ?? "",
    communeText: i.communeText ?? "",
    address: i.address ?? "",
    idType: i.idType ?? "",
    idNumber: i.idNumber ?? "",
    idIssueDate: i.idIssueDate ?? "",
    idExpiryDate: i.idExpiryDate ?? "",
    idIssuingAuthority: i.idIssuingAuthority ?? "",
    idIssuePlace: i.idIssuePlace ?? "",
  };
}

/** Controle des champs remplis (un champ vide est simplement non enregistre : brouillon). */
export function validateIdentity(f: Form, config: KyuConfiguration): Errors {
  const e: Errors = {};
  const name = "lettres (accents admis), espaces, tirets et apostrophes";
  if (f.lastName && !isValidName(f.lastName, 2, 60)) e.lastName = `Nom : 2 à 60 caractères, ${name}.`;
  if (f.postName && !isValidName(f.postName, 2, 60)) e.postName = `Postnom : 2 à 60 caractères, ${name}.`;
  if (f.firstNames && !isValidName(f.firstNames, 2, 80)) e.firstNames = `Prénom(s) : 2 à 80 caractères, ${name}.`;
  const today = todayIso();
  if (f.birthDate) {
    if (f.birthDate >= today) e.birthDate = "La date de naissance doit être passée.";
    else if (ageOn(new Date(f.birthDate), new Date()) < config.ageMin) e.birthDate = `Âge minimal : ${config.ageMin} ans à la date de soumission.`;
  }
  if (f.birthPlace && (f.birthPlace.trim().length < 2 || f.birthPlace.trim().length > 80)) e.birthPlace = "Lieu de naissance : 2 à 80 caractères.";
  if (f.communeText && (f.communeText.trim().length < 2 || f.communeText.trim().length > 80)) e.communeText = "2 à 80 caractères.";
  if (f.address && (f.address.trim().length < 10 || f.address.trim().length > 200))
    e.address = "Adresse : 10 à 200 caractères (avenue, numéro, quartier…).";
  const idType = config.idTypes.find((t) => t.code === f.idType);
  if (f.idNumber) {
    const norm = normalizeIdNumber(f.idNumber);
    if (norm.length < 3 || f.idNumber.trim().length > 40) e.idNumber = "Numéro de pièce : 3 à 40 caractères.";
    else if (idType && !new RegExp(idType.numberPattern).test(norm)) e.idNumber = `Format invalide pour « ${idType.label} ».`;
  }
  if (f.idIssueDate) {
    if (f.idIssueDate > today) e.idIssueDate = "La date de délivrance ne peut pas être future.";
    else if (f.birthDate && f.idIssueDate <= f.birthDate) e.idIssueDate = "La date de délivrance doit suivre la date de naissance.";
  }
  if (f.idExpiryDate) {
    if (f.idIssueDate && f.idExpiryDate <= f.idIssueDate) e.idExpiryDate = "La date d'expiration doit suivre la date de délivrance.";
    else if (f.idExpiryDate < addDaysIso(config.expiryMarginDays))
      e.idExpiryDate = `La pièce doit rester valide au moins ${config.expiryMarginDays} jours après la soumission.`;
  }
  if (f.idIssuingAuthority && (f.idIssuingAuthority.trim().length < 2 || f.idIssuingAuthority.trim().length > 120))
    e.idIssuingAuthority = "2 à 120 caractères.";
  if (f.idIssuePlace && (f.idIssuePlace.trim().length < 2 || f.idIssuePlace.trim().length > 80)) e.idIssuePlace = "2 à 80 caractères.";
  return e;
}

function payload(f: Form): Record<string, unknown> {
  const text = (v: string) => v.trim();
  const out: Record<string, unknown> = {
    lastName: text(f.lastName),
    postName: text(f.postName),
    firstNames: text(f.firstNames),
    birthDate: f.birthDate || null,
    birthPlace: text(f.birthPlace),
    provinceId: f.provinceId || null,
    cityId: f.cityId || null,
    communeId: f.communeId || null,
    communeText: text(f.communeText),
    address: text(f.address),
    idNumber: text(f.idNumber),
    idIssueDate: f.idIssueDate || null,
    idExpiryDate: f.idExpiryDate || null,
    idIssuingAuthority: text(f.idIssuingAuthority),
    idIssuePlace: text(f.idIssuePlace),
  };
  if (f.sex) out.sex = f.sex;
  if (f.nationality) out.nationality = f.nationality;
  if (f.idType) out.idType = f.idType;
  return out;
}

export function StepIdentity({
  dossier,
  config,
  editable,
  onSaved,
  registerSave,
}: {
  dossier: KyuApplicantDossier;
  config: KyuConfiguration;
  editable: boolean;
  onSaved: () => void;
  /** Permet à la modale du parcours d'enregistrer l'étape (« Suivant »). Renvoie vrai si l'étape est complète. */
  registerSave?: (save: (() => Promise<boolean>) | null) => void;
}) {
  const { push } = useToast();
  const setDossier = useSetDossier();
  const nationalities = useNationalities();
  const [form, setForm] = useState<Form>(() => fromDossier(dossier));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const issues = dossier.steps[1]?.issues ?? [];
  const idType = config.idTypes.find((t) => t.code === form.idType);

  const set = (key: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const sortedCountries = useMemo(() => [...(nationalities.data ?? [])].sort((a, b) => a.nom.localeCompare(b.nom, "fr")), [nationalities.data]);

  async function save(): Promise<boolean> {
    if (!editable) return dossier.steps[1]?.complete ?? false;
    const errs = validateIdentity(form, config);
    setErrors(errs);
    if (Object.keys(errs).length) {
      push({ title: "Corrigez les champs signalés", variant: "warning" });
      return false;
    }
    setSaving(true);
    try {
      const res = await apiClient.patch<KyuApplicantDossier>("/kyu/demandeur/identite", payload(form));
      setDossier(res.data);
      push({ title: "Identité enregistrée", description: "Vous pourrez la compléter plus tard si besoin.", variant: "success" });
      onSaved();
      return res.data?.steps[1]?.complete ?? false;
    } catch (e) {
      push({
        title: "Enregistrement impossible",
        description:
          e instanceof ApiClientError && e.code === "VALIDATION_ERROR"
            ? "Une donnée est invalide (format, hiérarchie province / ville / commune). Vérifiez vos saisies."
            : errorMessage(e),
        variant: "error",
      });
      return false;
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    registerSave?.(save);
    return () => registerSave?.(null);
  });

  const disabled = !editable;

  return (
    <div className="space-y-5">
      <StepIntro title="Étape 2 : Identité">
        Recopiez exactement les informations de votre pièce d&apos;identité : le vérificateur les compare à la photo de la pièce. Les champs
        marqués * sont obligatoires pour soumettre ; vous pouvez enregistrer une saisie partielle.
      </StepIntro>
      <IssueList issues={issues} />

      <Card>
        <CardContent className="space-y-4 pt-5">
          <h3 className="font-semibold text-foreground">Identité</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="lastName" label="Nom" required error={errors.lastName}>
              <Input id="lastName" value={form.lastName} maxLength={60} disabled={disabled} onChange={set("lastName")} />
            </Field>
            <Field id="postName" label="Postnom" error={errors.postName} help="Si présent sur la pièce.">
              <Input id="postName" value={form.postName} maxLength={60} disabled={disabled} onChange={set("postName")} />
            </Field>
            <Field id="firstNames" label="Prénom(s)" required error={errors.firstNames}>
              <Input id="firstNames" value={form.firstNames} maxLength={80} disabled={disabled} onChange={set("firstNames")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="sex" label="Sexe" required error={errors.sex} help="Tel qu'inscrit sur la pièce.">
              <Select id="sex" value={form.sex} disabled={disabled} onChange={set("sex")}>
                <option value="">Choisir…</option>
                <option value="M">M</option>
                <option value="F">F</option>
              </Select>
            </Field>
            <Field id="birthDate" label="Date de naissance" required error={errors.birthDate}>
              <Input id="birthDate" type="date" value={form.birthDate} max={todayIso()} disabled={disabled} onChange={set("birthDate")} />
            </Field>
            <Field id="birthPlace" label="Lieu de naissance" required error={errors.birthPlace}>
              <Input id="birthPlace" value={form.birthPlace} maxLength={80} disabled={disabled} onChange={set("birthPlace")} />
            </Field>
          </div>
          <Field id="nationality" label="Nationalité" required error={errors.nationality} className="sm:max-w-sm">
            <Select id="nationality" value={form.nationality} disabled={disabled} onChange={set("nationality")}>
              <option value="">Choisir…</option>
              {sortedCountries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.nom}
                </option>
              ))}
            </Select>
            <AnnexError query={nationalities} message="La liste des nationalités n'a pas pu être chargée." />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 pt-5">
          <h3 className="font-semibold text-foreground">Localisation</h3>
          <DivisionSelects
            idPrefix="residence"
            value={form}
            disabled={disabled}
            errors={errors}
            onChange={(loc) => setForm((f) => ({ ...f, ...loc }))}
          />
          <Field id="address" label="Adresse de résidence" required error={errors.address} help="Lieu et adresse en un seul champ (10 à 200 caractères).">
            <Textarea id="address" value={form.address} maxLength={200} className="min-h-[72px]" disabled={disabled} onChange={set("address")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 pt-5">
          <h3 className="font-semibold text-foreground">Pièce d&apos;identité</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="idType" label="Type de pièce" required error={errors.idType}>
              <Select id="idType" value={form.idType} disabled={disabled} onChange={set("idType")}>
                <option value="">Choisir…</option>
                {config.idTypes.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              id="idNumber"
              label="Numéro de la pièce"
              required
              error={errors.idNumber}
              help={form.idNumber ? `Enregistré sous la forme : ${normalizeIdNumber(form.idNumber)}` : "Tel qu'imprimé ; espaces et tirets sont ignorés."}
            >
              <Input id="idNumber" value={form.idNumber} maxLength={40} disabled={disabled} onChange={set("idNumber")} />
            </Field>
            <Field id="idIssueDate" label="Date de délivrance" required error={errors.idIssueDate}>
              <Input id="idIssueDate" type="date" value={form.idIssueDate} max={todayIso()} disabled={disabled} onChange={set("idIssueDate")} />
            </Field>
            <Field
              id="idExpiryDate"
              label="Date d'expiration"
              required={!!idType?.expiryRequired}
              error={errors.idExpiryDate}
              help={idType && !idType.expiryRequired ? "Facultative pour ce type de pièce." : undefined}
            >
              <Input id="idExpiryDate" type="date" value={form.idExpiryDate} disabled={disabled} onChange={set("idExpiryDate")} />
            </Field>
            <Field id="idIssuingAuthority" label="Autorité émettrice" required error={errors.idIssuingAuthority}>
              <Input id="idIssuingAuthority" value={form.idIssuingAuthority} maxLength={120} disabled={disabled} onChange={set("idIssuingAuthority")} />
            </Field>
            <Field id="idIssuePlace" label="Lieu de délivrance" required error={errors.idIssuePlace}>
              <Input id="idIssuePlace" value={form.idIssuePlace} maxLength={80} disabled={disabled} onChange={set("idIssuePlace")} />
            </Field>
          </div>
        </CardContent>
      </Card>

      {editable && (
        <div className="flex justify-end">
          <Button type="button" loading={saving} onClick={() => void save()}>
            <Save className="h-4 w-4" /> Enregistrer
          </Button>
        </div>
      )}
    </div>
  );
}
