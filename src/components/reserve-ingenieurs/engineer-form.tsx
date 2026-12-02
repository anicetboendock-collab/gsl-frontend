"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, FileText, Plus, Trash2, Upload } from "lucide-react";
import { ApiClientError, apiClient, errorMessage } from "@/lib/api-client";
import {
  ENGINEER_SPACE_PATH,
  PRIVACY_POLICY_PATH,
  RESERVE_API,
  clearStoredCanal,
  formatBytes,
  normalizeCanal,
  readStoredCanal,
  type Answers,
  type Issue,
  type Option,
  type Overview,
  type SlotInfo,
} from "@/lib/reserve-ingenieurs";
import { engineerStepErrors } from "@/lib/dossier-steps";
import { ServerStepsModal } from "@/components/forms/server-steps-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { useEngineerOverview } from "./use-engineer";

const STEP_COUNT = 8;

interface Experience {
  employeur?: string;
  poste?: string;
  duree?: string;
  realisations?: string;
}
interface Langue {
  langue?: string;
  niveau?: string;
  precision?: string;
}

/** Valeurs envoyées à l'API : année convertie, "" efface la réponse ; les horodatages restent l'affaire du serveur. */
function toPayload(answers: Answers): Answers {
  const out: Answers = {};
  for (const [key, value] of Object.entries(answers)) {
    if (key === "horodatage" || key === "version_textes") continue;
    if (key === "diplome_annee") out[key] = value === "" || value === null || value === undefined ? null : Number(value);
    else if (key === "experiences") out[key] = ((value as Experience[]) ?? []).filter((e) => e.employeur || e.poste || e.duree || e.realisations);
    else if (key === "autres_langues") out[key] = ((value as Langue[]) ?? []).filter((l) => l.langue && l.niveau);
    else out[key] = value === undefined ? null : value;
  }
  return out;
}

/**
 * Fiche FE-GCL-INGENIEUR-2026 (note GCL-SITE-2026-11-RIT, chapitre 3) : huit étapes enregistrables, pièces PDF de 10 Mo au
 * plus, recommandation de la PME, déclaration d'engagement, consentement et déclaration d'exactitude (cases jamais
 * pré-cochées, horodatées par le serveur). Un dossier « Inscrit » reste corrigeable jusqu'à la vérification.
 */
export function EngineerForm() {
  const { push } = useToast();
  const router = useRouter();
  const { data: overview, isLoading, isError, error, refresh, refetch } = useEngineerOverview();
  const [answers, setAnswers] = useState<Answers>({});
  const [step, setStep] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverIssues, setServerIssues] = useState<Issue[] | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [canal, setCanal] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const [stepErrors, setStepErrors] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);

  const dossier = overview?.dossier ?? null;
  const submitted = !!dossier && dossier.status !== "DRAFT";

  useEffect(() => {
    setCanal(normalizeCanal(new URLSearchParams(window.location.search).get("canal")) ?? readStoredCanal());
  }, []);

  // Premier chargement : réponses enregistrées, sinon coordonnées du compte (les cases ne sont jamais pré-cochées).
  useEffect(() => {
    if (!overview || loaded) return;
    if (dossier) setAnswers(dossier.answers ?? {});
    else setAnswers({ email: overview.account.email, ...(overview.account.phone ? { telephone: overview.account.phone } : {}) });
    setLoaded(true);
  }, [overview, dossier, loaded]);

  const issues = useMemo(() => serverIssues ?? dossier?.issues ?? [], [serverIssues, dossier]);
  const flagged = useMemo(() => new Set(issues.map((i) => i.field)), [issues]);
  const issuesByStep = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const i of issues) counts[i.step] = (counts[i.step] ?? 0) + 1;
    return counts;
  }, [issues]);

  if (isLoading) return <Skeleton className="h-96" />;
  if (isError || !overview) {
    return (
      <div role="alert" className="space-y-3 text-sm">
        <p className="text-danger">{errorMessage(error)}</p>
        <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
          Réessayer
        </Button>
      </div>
    );
  }
  if (!loaded) return <Skeleton className="h-96" />;
  const { catalog } = overview;

  if (submitted && !dossier!.editable) {
    return (
      <Card>
        <CardContent className="space-y-3 pt-5 text-sm">
          <p className="text-foreground">
            Votre dossier {dossier!.reference} est au statut « {dossier!.statusLabel} » : la vérification a commencé, il ne peut plus être
            corrigé en ligne.
          </p>
          <Link href={ENGINEER_SPACE_PATH} className="text-primary underline">
            Retour au tableau de bord
          </Link>
        </CardContent>
      </Card>
    );
  }

  const set = (key: string, value: unknown) => setAnswers((prev) => ({ ...prev, [key]: value }));
  const str = (key: string) => (answers[key] === undefined || answers[key] === null ? "" : String(answers[key]));
  const list = (key: string) => (Array.isArray(answers[key]) ? (answers[key] as string[]) : []);
  const bool = (key: string) => answers[key] === true;
  const yesNo = (key: string) => (answers[key] === true ? "OUI" : answers[key] === false ? "NON" : "");
  const setYesNo = (key: string, v: string) => set(key, v === "OUI" ? true : v === "NON" ? false : null);
  const flag = (key: string) => flagged.has(key);
  const experiences = (answers.experiences as Experience[] | undefined) ?? [];
  const langues = (answers.autres_langues as Langue[] | undefined) ?? [];
  const stepIssues = issues.filter((i) => i.step === step);

  async function save(quiet = false): Promise<boolean> {
    setSaving(true);
    try {
      const res = await apiClient.patch<Overview>(RESERVE_API, { answers: toPayload(answers), ...(canal ? { canal } : {}) });
      refresh(res.data);
      if (canal) clearStoredCanal();
      setServerIssues(null);
      if (!quiet) {
        push(
          submitted
            ? { title: "Corrections enregistrées", description: "Votre dossier est à jour.", variant: "success" }
            : { title: "Étape enregistrée", description: "Vous pouvez reprendre votre candidature à tout moment.", variant: "success" },
        );
      }
      return true;
    } catch (e) {
      if (e instanceof ApiClientError && Array.isArray(e.details?.issues)) setServerIssues(e.details.issues as Issue[]);
      push({ title: "Enregistrement impossible", description: errorMessage(e), variant: "error" });
      return false;
    } finally {
      setSaving(false);
    }
  }

  /** Change d'étape après enregistrement ; vers l'avant, les valeurs manifestement fausses bloquent. */
  async function goTo(target: number) {
    if (target > step) {
      const errors = engineerStepErrors(step, answers);
      setStepErrors(errors);
      if (errors.length) return;
    } else {
      setStepErrors([]);
    }
    if (await save(true)) setStep(Math.max(1, Math.min(STEP_COUNT, target)));
  }

  /** Enregistre d'abord, puis demande confirmation : la soumission ne se retire pas en ligne. */
  async function requestSubmit() {
    if (await save(true)) setConfirming(true);
  }

  async function submit() {
    setSubmitting(true);
    try {
      const res = await apiClient.post<Overview>(`${RESERVE_API}/soumettre`);
      refresh(res.data);
      setOpen(false);
      push({ title: "Dossier soumis", description: "Suivez son statut dans votre tableau de bord.", variant: "success" });
      router.push(ENGINEER_SPACE_PATH);
    } catch (e) {
      if (e instanceof ApiClientError && Array.isArray(e.details?.issues)) setServerIssues(e.details.issues as Issue[]);
      push({ title: "Dossier non soumis", description: errorMessage(e), variant: "error" });
    } finally {
      setConfirming(false);
      setSubmitting(false);
    }
  }

  async function uploadPiece(slot: SlotInfo, file: File | undefined) {
    if (!file) return;
    if (file.size > catalog.maxPieceBytes) {
      push({
        title: "Fichier trop volumineux",
        description: `« ${file.name} » pèse ${formatBytes(file.size)} : ${formatBytes(catalog.maxPieceBytes)} au plus par fichier. Compressez le PDF puis déposez-le à nouveau.`,
        variant: "error",
      });
      return;
    }
    if (file.type && file.type !== "application/pdf") {
      push({ title: "Format refusé", description: "Les pièces sont acceptées au format PDF uniquement.", variant: "error" });
      return;
    }
    const form = new FormData();
    form.append("slot", slot.code);
    form.append("file", file);
    setUploading(slot.code);
    try {
      refresh((await apiClient.upload<Overview>(`${RESERVE_API}/pieces`, form)).data);
    } catch (e) {
      push({ title: "Pièce non déposée", description: errorMessage(e), variant: "error" });
    } finally {
      setUploading(null);
    }
  }

  async function removePiece(id: string) {
    try {
      refresh((await apiClient.delete<Overview>(`${RESERVE_API}/pieces/${id}`)).data);
    } catch (e) {
      push({ title: "Pièce non retirée", description: errorMessage(e), variant: "error" });
    }
  }

  return (
    <div className="space-y-6">
      {submitted ? (
        <Card>
          <CardContent className="flex items-start gap-3 pt-5 text-sm">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
            <p className="text-foreground">
              Dossier {dossier!.reference} soumis : statut « {dossier!.statusLabel} ». Vous pouvez le corriger jusqu&apos;au début de la
              vérification ; chaque correction est enregistrée et le dossier doit rester complet.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="space-y-2 pt-5 text-sm text-muted-foreground">
            <p>
              Huit étapes, enregistrées une par une : vous pouvez reprendre plus tard, sur téléphone ou sur ordinateur. Les champs
              marqués d&apos;un astérisque (*) sont obligatoires. La candidature est gratuite.
            </p>
            {!overview.window.isOpen && (
              <p className="text-foreground">
                Les inscriptions ouvrent le <strong>{overview.window.opensLabel}</strong> : vous pouvez préparer votre dossier dès
                maintenant et le soumettre à partir de cette date.
              </p>
            )}
            <p>
              Dossiers complets reçus avant le {overview.window.firstWaveLabel} : traités en priorité. Vos données sont traitées selon notre{" "}
              <Link href={PRIVACY_POLICY_PATH} className="text-primary underline" target="_blank">
                politique de confidentialité
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={() => {
            setStepErrors([]);
            setOpen(true);
          }}
        >
          {submitted ? "Corriger mon dossier" : dossier ? "Continuer ma candidature" : "Commencer ma candidature"}
        </Button>
        <Link href={ENGINEER_SPACE_PATH} className="text-sm text-primary underline">
          Retour au tableau de bord
        </Link>
      </div>

      <ServerStepsModal
        open={open}
        onClose={() => {
          setConfirming(false);
          setOpen(false);
        }}
        title="Fiche d'enregistrement à la Réserve"
        description="Fiche FE-GCL-INGENIEUR-2026"
        testId="engineer-form"
        navTestId="engineer-steps"
        steps={catalog.steps.map((s) => ({ n: s.step, label: s.label, issues: issuesByStep[s.step] }))}
        step={step}
        onJump={(n) => void goTo(n)}
        onPrevious={() => void goTo(step - 1)}
        onNext={() => void goTo(step + 1)}
        onSave={() => void save()}
        saveLabel="Enregistrer"
        saving={saving}
        submitting={submitting}
        errors={stepErrors}
        submit={
          submitted
            ? undefined
            : {
                label: "Soumettre mon dossier",
                confirmLabel: "Confirmer la soumission",
                confirmText:
                  "La soumission transmet votre dossier au Programme et aucun retrait en ligne n'est proposé. Vous pourrez le corriger jusqu'au début de la vérification.",
                disabled: !overview.window.isOpen,
                confirming,
                onRequest: () => void requestSubmit(),
                onCancel: () => setConfirming(false),
                onConfirm: () => void submit(),
              }
        }
      >
      {step === 1 && (
        <Section n={1} title="Identité et coordonnées">
          <Grid>
            <TextField id="nom" label="Nom" required value={str("nom")} onChange={set} flagged={flag("nom")} />
            <TextField id="post_nom" label="Post-nom" value={str("post_nom")} onChange={set} />
            <TextField id="prenom" label="Prénom" required value={str("prenom")} onChange={set} flagged={flag("prenom")} />
            <RadioGroup id="sexe" label="Sexe" required options={catalog.sexes} value={str("sexe")} onChange={set} flagged={flag("sexe")} />
            <TextField id="date_naissance" label="Date de naissance" type="date" required value={str("date_naissance")} onChange={set} flagged={flag("date_naissance")} />
            <SelectField
              id="nationalite"
              label="Nationalité"
              required
              options={catalog.nationalites}
              value={str("nationalite")}
              onChange={set}
              flagged={flag("nationalite")}
              help="La Réserve est ouverte aux personnes de nationalité congolaise, au pays ou dans la diaspora."
            />
            <SelectField
              id="province"
              label="Province de résidence"
              required={str("situation") !== "DIASPORA"}
              options={catalog.provinces.map((p) => ({ value: p, label: p }))}
              value={str("province")}
              onChange={set}
              flagged={flag("province")}
              help="Diaspora : facultatif (le pays de résidence est demandé à l'étape 5)."
            />
            <TextField id="ville" label="Ville" required value={str("ville")} onChange={set} flagged={flag("ville")} />
            <TextField id="adresse" label="Adresse" required value={str("adresse")} onChange={set} flagged={flag("adresse")} />
            <TextField id="telephone" label="Téléphone" type="tel" required value={str("telephone")} onChange={set} flagged={flag("telephone")} help="Exemple : +243 812 345 678" />
            <TextField id="email" label="Courriel" type="email" required value={str("email")} onChange={set} flagged={flag("email")} />
          </Grid>
        </Section>
      )}

      {step === 2 && (
        <Section n={2} title="Formation">
          <Grid>
            <SelectField id="diplome_niveau" label="Diplôme le plus élevé" required options={catalog.diplomes} value={str("diplome_niveau")} onChange={set} flagged={flag("diplome_niveau")} />
            <TextField id="diplome_discipline" label="Discipline" required value={str("diplome_discipline")} onChange={set} flagged={flag("diplome_discipline")} help="Discipline technique ou scientifique (mécanique, chimie, agronomie...)." />
            <TextField id="diplome_etablissement" label="Établissement" required value={str("diplome_etablissement")} onChange={set} flagged={flag("diplome_etablissement")} />
            <TextField id="diplome_annee" label="Année d'obtention" type="number" min={1950} max={2100} required value={str("diplome_annee")} onChange={set} flagged={flag("diplome_annee")} />
          </Grid>
          <TextAreaField id="autres_diplomes" label="Autres diplômes et certifications" value={str("autres_diplomes")} onChange={set} maxLength={2000} />
        </Section>
      )}

      {step === 3 && (
        <Section n={3} title="Expérience professionnelle">
          <p className="text-sm text-muted-foreground">
            Employeurs, postes, durées et principales réalisations, du plus récent au plus ancien. Facultatif pour les jeunes
            diplômés ; si vous déclarez une expérience, joignez des références d&apos;employeurs à l&apos;étape 7.
          </p>
          {experiences.map((exp, i) => (
            <div key={i} className={cn("space-y-3 rounded-xl border border-border p-4", flag("experiences") && "border-warning")}>
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-foreground">Expérience {i + 1}</p>
                <Button variant="ghost" size="sm" onClick={() => set("experiences", experiences.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                  Retirer
                </Button>
              </div>
              <Grid>
                {(["employeur", "poste", "duree"] as const).map((k) => (
                  <Field key={k} id={`exp-${k}-${i}`} label={{ employeur: "Employeur", poste: "Poste", duree: "Durée" }[k]} required>
                    <Input
                      id={`exp-${k}-${i}`}
                      value={exp[k] ?? ""}
                      placeholder={k === "duree" ? "Exemple : 3 ans" : undefined}
                      onChange={(e) => set("experiences", experiences.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))}
                    />
                  </Field>
                ))}
              </Grid>
              <Field id={`exp-realisations-${i}`} label="Principales réalisations">
                <Textarea
                  id={`exp-realisations-${i}`}
                  rows={2}
                  maxLength={1500}
                  value={exp.realisations ?? ""}
                  onChange={(e) => set("experiences", experiences.map((x, j) => (j === i ? { ...x, realisations: e.target.value } : x)))}
                />
              </Field>
            </div>
          ))}
          {experiences.length < 10 && (
            <Button variant="outline" onClick={() => set("experiences", [...experiences, {}])}>
              <Plus className="h-4 w-4" aria-hidden />
              Ajouter une expérience
            </Button>
          )}
        </Section>
      )}

      {step === 4 && (
        <Section n={4} title="Secteurs, fonctions et langues">
          <CheckboxGroup
            id="secteurs"
            label={`Secteurs de compétence (jusqu'à ${catalog.maxSecteurs}) *`}
            options={catalog.secteurs}
            values={list("secteurs")}
            max={catalog.maxSecteurs}
            onChange={(v) => set("secteurs", v)}
            flagged={flag("secteurs")}
          />
          <CheckboxGroup id="fonctions" label="Fonctions *" options={catalog.fonctions} values={list("fonctions")} onChange={(v) => set("fonctions", v)} flagged={flag("fonctions")} />
          <Grid>
            <SelectField id="francais_niveau" label="Niveau de français" required options={catalog.niveaux} value={str("francais_niveau")} onChange={set} flagged={flag("francais_niveau")} />
            <SelectField
              id="anglais_niveau"
              label="Niveau d'anglais déclaré"
              required
              options={catalog.niveaux}
              value={str("anglais_niveau")}
              onChange={set}
              flagged={flag("anglais_niveau")}
              help="Déclaratif : aucun score n'est demandé à l'inscription. Le relevé TOEFL iBT (4,0 sur 6 au moins) l'est seulement avant un départ en formation."
            />
          </Grid>
          <div className="space-y-3">
            <p className="text-sm font-medium text-foreground">Autres langues</p>
            {langues.map((l, i) => (
              <div key={i} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                <Select aria-label={`Langue ${i + 1}`} value={l.langue ?? ""} onChange={(e) => set("autres_langues", langues.map((x, j) => (j === i ? { ...x, langue: e.target.value } : x)))}>
                  <option value="">Langue…</option>
                  {catalog.autresLangues.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
                <Select aria-label={`Niveau ${i + 1}`} value={l.niveau ?? ""} onChange={(e) => set("autres_langues", langues.map((x, j) => (j === i ? { ...x, niveau: e.target.value } : x)))}>
                  <option value="">Niveau…</option>
                  {catalog.niveaux.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
                <Button variant="ghost" size="icon" aria-label={`Retirer la langue ${i + 1}`} onClick={() => set("autres_langues", langues.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </Button>
                {l.langue === "AUTRE" && (
                  <Input
                    aria-label="Préciser la langue"
                    placeholder="Préciser la langue"
                    className="sm:col-span-2"
                    value={l.precision ?? ""}
                    onChange={(e) => set("autres_langues", langues.map((x, j) => (j === i ? { ...x, precision: e.target.value } : x)))}
                  />
                )}
              </div>
            ))}
            {langues.length < 8 && (
              <Button variant="outline" onClick={() => set("autres_langues", [...langues, {}])}>
                <Plus className="h-4 w-4" aria-hidden />
                Ajouter une langue
              </Button>
            )}
          </div>
        </Section>
      )}

      {step === 5 && (
        <Section n={5} title="Disponibilité et situation">
          <Grid>
            <RadioGroup id="passeport" label="Passeport" required options={YES_NO} value={yesNo("passeport")} onChange={(_, v) => setYesNo("passeport", String(v))} flagged={flag("passeport")} />
            {bool("passeport") && (
              <TextField id="passeport_expiration" label="Date d'expiration du passeport" type="date" required value={str("passeport_expiration")} onChange={set} flagged={flag("passeport_expiration")} />
            )}
            <SelectField id="disponibilite" label="Disponibilité pour une formation à l'étranger (durée maximale acceptée)" required options={catalog.disponibilites} value={str("disponibilite")} onChange={set} flagged={flag("disponibilite")} />
            <SelectField id="situation" label="Situation" required options={catalog.situations} value={str("situation")} onChange={set} flagged={flag("situation")} />
            {str("situation") === "EMPLOYE" && (
              <TextField id="situation_entreprise" label="Entreprise qui vous emploie" required value={str("situation_entreprise")} onChange={set} flagged={flag("situation_entreprise")} />
            )}
            {str("situation") === "DIASPORA" && (
              <TextField id="situation_pays" label="Pays de résidence" required value={str("situation_pays")} onChange={set} flagged={flag("situation_pays")} />
            )}
          </Grid>
          <Grid>
            <RadioGroup id="laureat_memoire_projet" label="Lauréat du Mémoire-projet d'entreprise" required options={YES_NO} value={yesNo("laureat_memoire_projet")} onChange={(_, v) => setYesNo("laureat_memoire_projet", String(v))} flagged={flag("laureat_memoire_projet")} />
            <RadioGroup id="laureat_nmvf" label="Lauréat ou résident du NMVF" required options={YES_NO} value={yesNo("laureat_nmvf")} onChange={(_, v) => setYesNo("laureat_nmvf", String(v))} flagged={flag("laureat_nmvf")} />
          </Grid>
        </Section>
      )}

      {step === 6 && (
        <Section n={6} title="Recommandation de la PME">
          <p className="text-sm text-muted-foreground">
            Une PME congolaise en activité, immatriculée au RCCM, qui vous connaît. Elle ne peut recommander ni son dirigeant, ni ses
            associés, ni un membre de leur famille. Le Programme contactera la PME pour confirmer sa recommandation.
          </p>
          <Grid>
            <TextField id="pme_raison_sociale" label="Raison sociale" required value={str("pme_raison_sociale")} onChange={set} flagged={flag("pme_raison_sociale")} />
            <TextField id="pme_rccm" label="Numéro RCCM" required value={str("pme_rccm")} onChange={set} flagged={flag("pme_rccm")} help={`Format : ${catalog.rccmExample}`} />
            <TextField id="pme_id_nat" label="Identification nationale" required value={str("pme_id_nat")} onChange={set} flagged={flag("pme_id_nat")} />
            <TextField id="pme_numero_impot" label="Numéro d'impôt" required value={str("pme_numero_impot")} onChange={set} flagged={flag("pme_numero_impot")} />
            <TextField id="pme_dirigeant_nom" label="Nom du dirigeant signataire" required value={str("pme_dirigeant_nom")} onChange={set} flagged={flag("pme_dirigeant_nom")} />
            <TextField id="pme_dirigeant_fonction" label="Fonction du dirigeant signataire" required value={str("pme_dirigeant_fonction")} onChange={set} flagged={flag("pme_dirigeant_fonction")} />
            <TextField id="pme_telephone" label="Téléphone de la PME" type="tel" required value={str("pme_telephone")} onChange={set} flagged={flag("pme_telephone")} />
            <TextField id="pme_email" label="Courriel de la PME" type="email" required value={str("pme_email")} onChange={set} flagged={flag("pme_email")} />
            <SelectField id="pme_lien" label="Lien de la PME avec vous" required options={catalog.liensPme} value={str("pme_lien")} onChange={set} flagged={flag("pme_lien")} />
            <RadioGroup
              id="pme_disposee_accueil"
              label="La PME est-elle disposée à étudier votre rattachement comme entreprise d'accueil ?"
              required
              options={YES_NO}
              value={yesNo("pme_disposee_accueil")}
              onChange={(_, v) => setYesNo("pme_disposee_accueil", String(v))}
              flagged={flag("pme_disposee_accueil")}
            />
          </Grid>
          <p className="text-sm text-muted-foreground">
            La lettre signée et cachetée (modèle GCL-RIT-2026-03, à télécharger sur la page de la Réserve) se dépose à l&apos;étape 7 :
            sans elle, le dossier ne peut pas être soumis.
          </p>
        </Section>
      )}

      {step === 7 && (
        <Section n={7} title="Pièces justificatives">
          <p className="text-sm text-muted-foreground">
            Format PDF uniquement, {formatBytes(catalog.maxPieceBytes)} au plus par fichier, {catalog.maxFilesPerSlot} fichiers au plus par
            pièce. Les pièces sont chiffrées et ne sont lues que par l&apos;équipe de vérification du Programme.
          </p>
          <div className="space-y-3">
            {catalog.slots.map((slot) => {
              const pieces = (dossier?.pieces ?? []).filter((p) => p.slot === slot.code);
              const required = slot.required || (slot.code === "REFERENCES" && experiences.length > 0);
              return (
                <div key={slot.code} className={cn("rounded-xl border border-border p-4", flag(slot.code) && "border-warning")}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {slot.label}
                        {required && <span className="text-danger"> *</span>}
                      </p>
                      <p className="text-sm text-muted-foreground">{slot.help}</p>
                    </div>
                    {pieces.length < catalog.maxFilesPerSlot && (
                      <label className={cn("focus-ring inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm", uploading && "pointer-events-none opacity-60")}>
                        <Upload className="h-4 w-4" aria-hidden />
                        {uploading === slot.code ? "Envoi…" : "Déposer un PDF"}
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          className="sr-only"
                          aria-label={`Déposer : ${slot.label}`}
                          onChange={(e) => {
                            void uploadPiece(slot, e.target.files?.[0]);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                  </div>
                  {pieces.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {pieces.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-3 text-sm">
                          <span className="flex min-w-0 items-center gap-2">
                            <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                            <span className="truncate">{p.originalName}</span>
                            <span className="shrink-0 text-muted-foreground">{formatBytes(p.sizeBytes)}</span>
                            {p.scanStatus === "PENDING" && <Badge tone="muted">Analyse en cours</Badge>}
                            {(p.scanStatus === "INFECTED" || p.scanStatus === "SCAN_ERROR") && <Badge tone="danger">Refusée par l&apos;antivirus</Badge>}
                          </span>
                          <Button variant="ghost" size="icon" aria-label={`Retirer ${p.originalName}`} onClick={() => removePiece(p.id)}>
                            <Trash2 className="h-4 w-4" aria-hidden />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {step === 8 && (
        <Section n={8} title="Engagement et signature">
          <fieldset className={cn("space-y-3 rounded-xl border border-border p-4", catalog.engagements.some((o) => flag(o.value)) && "border-warning")}>
            <legend className="px-1 text-sm font-semibold text-foreground">Déclaration d&apos;engagement *</legend>
            <p className="text-sm text-muted-foreground">Si je suis retenu(e) pour une formation chez un détenteur de technologie, je m&apos;engage à :</p>
            {catalog.engagements.map((o) => (
              <CheckField key={o.value} id={o.value} label={o.label} checked={bool(o.value)} onChange={set} />
            ))}
            <TextField
              id="engagement_signature"
              label="Signature : votre nom complet"
              required
              value={str("engagement_signature")}
              onChange={set}
              flagged={flag("engagement_signature")}
              help="En saisissant votre nom, vous signez en ligne cette déclaration (date et heure enregistrées)."
            />
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="mb-1 text-sm font-semibold text-foreground">Consentement et déclarations *</legend>
            {catalog.declarations.map((o) => (
              <CheckField key={o.value} id={o.value} label={o.label} checked={bool(o.value)} onChange={set} flagged={flag(o.value)} />
            ))}
          </fieldset>
          <p className="text-xs text-muted-foreground">Textes : {catalog.textsVersion}.</p>
        </Section>
      )}

      {stepIssues.length > 0 && (
        <div className="rounded-xl border border-warning/40 bg-warning/5 p-4 text-sm" role="status">
          <p className="flex items-center gap-2 font-medium text-foreground">
            <AlertTriangle className="h-4 w-4 text-warning" aria-hidden />À compléter dans cette étape
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            {stepIssues.map((i, k) => (
              <li key={`${i.field}-${k}`}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}

      {step === STEP_COUNT && !submitted && issues.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Il reste {issues.length} point{issues.length > 1 ? "s" : ""} à compléter (le nombre figure à côté de chaque étape).
        </p>
      )}
      {step === STEP_COUNT && !submitted && !overview.window.isOpen && (
        <p className="text-sm text-muted-foreground">La soumission sera possible à partir du {overview.window.opensLabel}.</p>
      )}
      </ServerStepsModal>
    </div>
  );
}

// --- Champs ----------------------------------------------------------------------------------------------------------------

const YES_NO: Option[] = [
  { value: "OUI", label: "Oui" },
  { value: "NON", label: "Non" },
];

type Setter = (key: string, value: unknown) => void;

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
          Étape {n} sur {STEP_COUNT}
        </p>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 md:grid-cols-2">{children}</div>;
}

function Field({ id, label, required, flagged, help, children }: { id: string; label: string; required?: boolean; flagged?: boolean; help?: string; children: ReactNode }) {
  return (
    <div className={cn("min-w-0", flagged && "[&_input]:border-warning [&_select]:border-warning [&_textarea]:border-warning")}>
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-danger"> *</span>}
      </Label>
      {children}
      {help && <HelpText>{help}</HelpText>}
    </div>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  required,
  flagged,
  help,
  type = "text",
  min,
  max,
}: {
  id: string;
  label: string;
  value: string;
  onChange: Setter;
  required?: boolean;
  flagged?: boolean;
  help?: string;
  type?: string;
  min?: number;
  max?: number;
}) {
  return (
    <Field id={id} label={label} required={required} flagged={flagged} help={help}>
      <Input id={id} name={id} type={type} min={min} max={max} value={value} onChange={(e) => onChange(id, e.target.value)} />
    </Field>
  );
}

function TextAreaField({ id, label, value, onChange, maxLength }: { id: string; label: string; value: string; onChange: Setter; maxLength: number }) {
  return (
    <Field id={id} label={label}>
      <Textarea id={id} name={id} rows={3} maxLength={maxLength} value={value} onChange={(e) => onChange(id, e.target.value)} />
    </Field>
  );
}

function SelectField({ id, label, options, value, onChange, required, flagged, help }: { id: string; label: string; options: Option[]; value: string; onChange: Setter; required?: boolean; flagged?: boolean; help?: string }) {
  return (
    <Field id={id} label={label} required={required} flagged={flagged} help={help}>
      <Select id={id} name={id} value={value} onChange={(e) => onChange(id, e.target.value)}>
        <option value="">Choisir…</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function CheckField({ id, label, checked, onChange, flagged }: { id: string; label: string; checked: boolean; onChange: Setter; flagged?: boolean }) {
  return (
    <label className={cn("flex gap-3 text-sm", flagged && "text-warning")} htmlFor={id}>
      <input id={id} type="checkbox" className="mt-1" checked={checked} onChange={(e) => onChange(id, e.target.checked)} />
      <span className="text-foreground">{label}</span>
    </label>
  );
}

function RadioGroup({ id, label, options, value, onChange, required, flagged }: { id: string; label: string; options: Option[]; value: string; onChange: Setter; required?: boolean; flagged?: boolean }) {
  return (
    <fieldset className="min-w-0">
      <legend className={cn("mb-2 text-sm font-medium text-foreground", flagged && "text-warning")}>
        {label}
        {required && <span className="text-danger"> *</span>}
      </legend>
      <div className="flex flex-wrap gap-4">
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2 text-sm">
            <input type="radio" name={id} value={o.value} checked={value === o.value} onChange={() => onChange(id, o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CheckboxGroup({
  id,
  label,
  options,
  values,
  onChange,
  max,
  flagged,
}: {
  id: string;
  label: string;
  options: Option[];
  values: string[];
  onChange: (v: string[]) => void;
  max?: number;
  flagged?: boolean;
}) {
  const full = max !== undefined && values.length >= max;
  return (
    <fieldset id={id}>
      <legend className={cn("mb-2 text-sm font-medium text-foreground", flagged && "text-warning")}>{label}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => {
          const checked = values.includes(o.value);
          return (
            <label key={o.value} className={cn("flex items-center gap-2 text-sm", full && !checked && "opacity-50")}>
              <input
                type="checkbox"
                name={id}
                value={o.value}
                checked={checked}
                disabled={full && !checked}
                onChange={(e) => onChange(e.target.checked ? [...values, o.value] : values.filter((v) => v !== o.value))}
              />
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
