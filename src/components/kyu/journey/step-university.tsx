"use client";

import { useEffect, useState } from "react";
import { Building2, Search, Save, CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { useSetDossier } from "@/lib/kyu/queries";
import { currentAcademicYear } from "@/lib/kyu/labels";
import { isCurrentAcademicYear } from "@/lib/kyu/validation";
import type { KyuApplicantDossier, KyuConfiguration, KyuUniversity } from "@/lib/kyu/types";
import { Field, IssueList, StepIntro } from "@/components/kyu/journey/common";
import { DivisionSelects, type LocationValue } from "@/components/kyu/journey/division-selects";

/**
 * Etape 5 (KYU-UNI-01/02, spec §9) : recherche obligatoire dans le referentiel
 * (nom, sigle, ville) ; la fiche nouvelle n'est proposee qu'apres une recherche
 * infructueuse et cree une entree « a verifier » invisible des autres demandeurs.
 */

type Fiche = {
  name: string;
  acronym: string;
  foundedYear: string;
  officialCode: string;
  address: string;
  officialEmail: string;
  website: string;
  phone: string;
} & LocationValue;

const EMPTY_FICHE: Fiche = {
  name: "",
  acronym: "",
  foundedYear: "",
  officialCode: "",
  address: "",
  officialEmail: "",
  website: "",
  phone: "",
  provinceId: "",
  cityId: "",
  communeId: "",
  communeText: "",
};

function validateFiche(f: Fiche): Partial<Record<keyof Fiche, string>> {
  const e: Partial<Record<keyof Fiche, string>> = {};
  if (f.name.trim().length < 3 || f.name.trim().length > 200) e.name = "Nom officiel : 3 à 200 caractères.";
  if (f.acronym.length > 40) e.acronym = "40 caractères au plus.";
  const year = Number(f.foundedYear);
  if (!Number.isInteger(year) || year < 1800 || year > new Date().getFullYear()) e.foundedYear = "Année de création invalide.";
  if (f.officialCode.trim().length < 2 || f.officialCode.trim().length > 80) e.officialCode = "Numéro ou code officiel obligatoire (2 à 80 caractères).";
  if (!f.provinceId) e.provinceId = "Province obligatoire.";
  if (!f.cityId) e.cityId = "Ville ou territoire obligatoire.";
  if (!f.communeId && f.communeText.trim().length < 2) e.communeId = e.communeText = "Commune, secteur ou chefferie obligatoire.";
  if (f.address.trim().length < 10 || f.address.trim().length > 255) e.address = "Adresse physique : 10 à 255 caractères.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.officialEmail.trim())) e.officialEmail = "E-mail officiel invalide.";
  try {
    const u = new URL(f.website.trim());
    if (!/^https?:$/.test(u.protocol)) throw new Error();
  } catch {
    e.website = "Adresse du site web invalide (ex. https://www.unikin.ac.cd).";
  }
  if (!/^\+?[0-9\s-]{8,20}$/.test(f.phone.trim())) e.phone = "Téléphone invalide (8 à 20 chiffres, + facultatif).";
  return e;
}

function UniversityLine({ u }: { u: KyuUniversity }) {
  return (
    <span className="min-w-0">
      <span className="font-medium text-foreground">{u.name}</span>
      {u.acronym ? ` (${u.acronym})` : ""}
      <span className="block text-xs text-muted-foreground">
        {[u.city, u.province].filter(Boolean).join(", ")}
      </span>
    </span>
  );
}

export function StepUniversity({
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
  const a = dossier.academic;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<KyuUniversity[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<KyuUniversity | null>(a.university);
  const [showFiche, setShowFiche] = useState(false);
  const [fiche, setFiche] = useState<Fiche>(EMPTY_FICHE);
  const [ficheErrors, setFicheErrors] = useState<Partial<Record<keyof Fiche, string>>>({});
  const [form, setForm] = useState({
    faculty: a.faculty ?? "",
    department: a.department ?? "",
    level: a.level ?? "",
    studentNumber: a.studentNumber ?? "",
    academicYear: a.academicYear || currentAcademicYear(),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const issues = dossier.steps[4]?.issues ?? [];

  async function search() {
    setSearching(true);
    try {
      const res = await apiClient.get<KyuUniversity[]>(`/kyu/demandeur/universites?q=${encodeURIComponent(query.trim())}`);
      setResults(res.data ?? []);
    } catch (e) {
      push({ title: "Recherche impossible", description: errorMessage(e), variant: "error" });
    } finally {
      setSearching(false);
    }
  }

  function validate() {
    const e: Record<string, string> = {};
    for (const [k, label] of [
      ["faculty", "Faculté"],
      ["department", "Département / filière"],
    ] as const) {
      const v = form[k].trim();
      if (v && (v.length < 2 || v.length > 150)) e[k] = `${label} : 2 à 150 caractères.`;
    }
    const sn = form.studentNumber.trim();
    if (sn && (sn.length < 2 || sn.length > 40)) e.studentNumber = "Matricule : 2 à 40 caractères.";
    if (form.academicYear && !isCurrentAcademicYear(form.academicYear)) e.academicYear = "Année académique en cours attendue, au format AAAA-AAAA.";
    return e;
  }

  async function save(): Promise<boolean> {
    if (!editable) return dossier.steps[4]?.complete ?? false;
    const e = validate();
    setErrors(e);
    let newUniversity: Record<string, unknown> | undefined;
    if (showFiche) {
      const fe = validateFiche(fiche);
      setFicheErrors(fe);
      if (Object.keys(fe).length) {
        push({ title: "Complétez la fiche de l'établissement", variant: "warning" });
        return false;
      }
      newUniversity = {
        name: fiche.name.trim(),
        acronym: fiche.acronym.trim(),
        foundedYear: Number(fiche.foundedYear),
        officialCode: fiche.officialCode.trim(),
        provinceId: fiche.provinceId,
        cityId: fiche.cityId,
        communeId: fiche.communeId || null,
        communeText: fiche.communeText.trim(),
        address: fiche.address.trim(),
        officialEmail: fiche.officialEmail.trim(),
        website: fiche.website.trim(),
        phone: fiche.phone.trim(),
      };
    }
    if (Object.keys(e).length) return false;
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        faculty: form.faculty.trim(),
        department: form.department.trim(),
        level: form.level,
        studentNumber: form.studentNumber.trim(),
      };
      if (form.academicYear) body.academicYear = form.academicYear;
      if (newUniversity) body.newUniversity = newUniversity;
      else if (selected && selected.id !== a.university?.id) body.universityId = selected.id;
      const res = await apiClient.patch<KyuApplicantDossier>("/kyu/demandeur/parcours", body);
      setDossier(res.data);
      setShowFiche(false);
      setSelected(res.data?.academic.university ?? selected);
      push({ title: "Parcours enregistré", variant: "success" });
      onSaved();
      return res.data?.steps[4]?.complete ?? false;
    } catch (err) {
      const message =
        err instanceof ApiClientError && err.code === "KYU_STEP_LOCKED"
          ? "Cherchez d'abord votre établissement dans la liste avant d'en proposer un nouveau."
          : err instanceof ApiClientError && err.code === "VALIDATION_ERROR"
            ? "Une donnée est invalide. Vérifiez vos saisies."
            : errorMessage(err);
      push({ title: "Enregistrement impossible", description: message, variant: "error" });
      return false;
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    registerSave?.(save);
    return () => registerSave?.(null);
  });

  const setF = (k: keyof Fiche) => (e: { target: { value: string } }) => setFiche((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="space-y-5">
      <StepIntro title="Étape 5 : Université et parcours">
        Cherchez votre établissement par son nom, son sigle ou sa ville. S&apos;il n&apos;apparaît pas, vous pourrez en saisir la fiche
        complète : elle sera vérifiée par un agent auprès d&apos;une source officielle.
      </StepIntro>
      <IssueList issues={issues} />

      <Card>
        <CardContent className="space-y-4 pt-5">
          <h3 className="font-semibold text-foreground">Établissement</h3>
          {selected && !showFiche && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted/40 p-3" data-testid="selected-university">
              <UniversityLine u={selected} />
              {selected.status === "VERIFIED" ? (
                <Badge tone="success">
                  <CheckCircle2 className="h-3 w-3" /> Référencé
                </Badge>
              ) : (
                <Badge tone="warning">
                  <Clock className="h-3 w-3" /> En attente de vérification
                </Badge>
              )}
            </div>
          )}

          {editable && (
            <>
              <form
                className="flex flex-col gap-2 sm:flex-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  void search();
                }}
              >
                <Input
                  id="university-search"
                  aria-label="Rechercher un établissement"
                  placeholder="Nom, sigle ou ville (ex. UNIKIN, Lubumbashi)"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <Button type="submit" variant="outline" loading={searching}>
                  <Search className="h-4 w-4" /> Rechercher
                </Button>
              </form>

              {results && (
                <div className="space-y-2" data-testid="university-results">
                  {results.length === 0 && <p className="text-sm text-muted-foreground">Aucun établissement ne correspond à cette recherche.</p>}
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {results.map((u) => (
                      <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                        <UniversityLine u={u} />
                        <Button
                          type="button"
                          size="sm"
                          variant={selected?.id === u.id ? "primary" : "outline"}
                          onClick={() => {
                            setSelected(u);
                            setShowFiche(false);
                          }}
                        >
                          {selected?.id === u.id ? "Sélectionné" : "Choisir"}
                        </Button>
                      </li>
                    ))}
                  </ul>
                  {!showFiche && (
                    <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setShowFiche(true)}>
                      Mon établissement n&apos;est pas dans la liste
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {showFiche && (
            <div className="space-y-4 rounded-xl border border-dashed border-border p-4" data-testid="university-fiche">
              <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Building2 className="h-4 w-4 text-primary" /> Fiche du nouvel établissement
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="u-name" label="Nom officiel" required error={ficheErrors.name}>
                  <Input id="u-name" value={fiche.name} maxLength={200} onChange={setF("name")} />
                </Field>
                <Field id="u-acronym" label="Sigle" error={ficheErrors.acronym}>
                  <Input id="u-acronym" value={fiche.acronym} maxLength={40} onChange={setF("acronym")} />
                </Field>
                <Field id="u-year" label="Année de création" required error={ficheErrors.foundedYear}>
                  <Input id="u-year" inputMode="numeric" value={fiche.foundedYear} maxLength={4} onChange={setF("foundedYear")} />
                </Field>
                <Field id="u-code" label="Numéro ou code officiel d'identification" required error={ficheErrors.officialCode}>
                  <Input id="u-code" value={fiche.officialCode} maxLength={80} onChange={setF("officialCode")} />
                </Field>
              </div>
              <DivisionSelects idPrefix="u" value={fiche} errors={ficheErrors} onChange={(loc) => setFiche((f) => ({ ...f, ...loc }))} />
              <Field id="u-address" label="Adresse physique" required error={ficheErrors.address}>
                <Input id="u-address" value={fiche.address} maxLength={255} onChange={setF("address")} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field id="u-email" label="E-mail officiel" required error={ficheErrors.officialEmail}>
                  <Input id="u-email" type="email" value={fiche.officialEmail} onChange={setF("officialEmail")} />
                </Field>
                <Field id="u-website" label="Site web officiel" required error={ficheErrors.website}>
                  <Input id="u-website" type="url" placeholder="https://" value={fiche.website} onChange={setF("website")} />
                </Field>
                <Field id="u-phone" label="Téléphone" required error={ficheErrors.phone}>
                  <Input id="u-phone" type="tel" value={fiche.phone} onChange={setF("phone")} />
                </Field>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowFiche(false)}>
                Revenir à la recherche
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 pt-5">
          <h3 className="font-semibold text-foreground">Parcours</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="faculty" label="Faculté" required error={errors.faculty}>
              <Input id="faculty" value={form.faculty} maxLength={150} disabled={!editable} onChange={(e) => setForm({ ...form, faculty: e.target.value })} />
            </Field>
            <Field id="department" label="Département / Filière" required error={errors.department}>
              <Input id="department" value={form.department} maxLength={150} disabled={!editable} onChange={(e) => setForm({ ...form, department: e.target.value })} />
            </Field>
            <Field id="level" label="Niveau (année terminale)" required error={errors.level} help="Seules les années terminales sont admises.">
              <Select id="level" value={form.level} disabled={!editable} onChange={(e) => setForm({ ...form, level: e.target.value })}>
                <option value="">Choisir…</option>
                {config.terminalLevels.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} : {l.transcripts} relevé{l.transcripts > 1 ? "s" : ""} de cotes
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="studentNumber" label="Matricule étudiant" required error={errors.studentNumber}>
              <Input id="studentNumber" value={form.studentNumber} maxLength={40} disabled={!editable} onChange={(e) => setForm({ ...form, studentNumber: e.target.value })} />
            </Field>
            <Field id="academicYear" label="Année académique en cours" required error={errors.academicYear} help="Format AAAA-AAAA.">
              <Input
                id="academicYear"
                value={form.academicYear}
                maxLength={9}
                placeholder={currentAcademicYear()}
                disabled={!editable}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
              />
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
